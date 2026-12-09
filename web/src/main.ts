import { SonicAnimName, SonicAnimator } from './engine/animator';
import { Camera } from './engine/camera';
import { FIXED_DT, PHYS, SCREEN_HEIGHT, SCREEN_WIDTH, byteAngleToRad } from './engine/constants';
import { Player } from './engine/player';
import { TailsSidekick } from './engine/sidekick';
import { MusicTrack, SoundManager } from './game/audio';
import { BonusStage } from './game/bonusStage';
import type { LevelEditor } from './game/editor';
import { bindFullscreenButtons, toggleFullscreen } from './game/fullscreen';
import { LazyLoader } from './game/lazyLoad';
import { resetBoss } from './game/objects';
import { GhostRecorder } from './game/ghost';
import { InputManager } from './game/input';
import { LevelData } from './game/levelEmeraldCoast';
import {
  BuiltInStageId,
  LEVEL_SELECT_ROWS,
  LevelSelectRow,
  STAGES,
  buildStage,
  moveSpawnToBoss,
  musicForBiome,
  nextCampaignStep,
} from './game/stages';
import {
  cloneLevelData,
  deserializeLevel,
  hasCustomLevelInStorage,
  loadCustomLevelFromStorage,
} from './game/levelSerializer';
import { decodeLevelFromShareCode } from './game/levelShare';
import { registerBuiltinPlugins } from './game/builtinPlugins';
import { registerOfflineSupport } from './game/offline';
import {
  KeyBindings,
  accessibility,
  keyHintText,
  loadBindings,
  onSystemReducedMotionChange,
  saveBindings,
  systemPrefersReducedMotion,
} from './game/accessibility';
import {
  activateControlsRow,
  captureControlsKey,
  controlsRowAt,
  createControlsState,
  moveControls,
  tickControls,
} from './game/controlsScreen';
import { SpecialStage } from './game/specialStage';
import {
  SOUND_CHECK_UNLOCK_TRACK,
  buildMusicEntries,
  buildSfxEntries,
  createSoundCheckState,
  exitSoundCheck,
  hitSoundCheck,
  moveSoundCheck,
  pageSoundCheck,
  playSoundCheckEntry,
  switchSoundCheckTab,
} from './game/soundCheck';
import { clientToScreen } from './engine/screenCoords';
import { createSpriteAtlas } from './gfx/pixelAtlas';
import {
  ActClearTallyState,
  CampaignSavePreview,
  HeroChoice,
  LevelSelectState,
  OptionsScreenState,
  OPTIONS_ROWS,
  OptionsRow,
  optionsRowAt,
  optionsVolumeTap,
  PAUSE_MENU_ITEMS,
  PauseMenuState,
  PixelRenderer,
  SelectScreenState,
  StageRecord,
  heroChoiceToChar,
  fitLevelSelectScroll,
  levelSelectRowY,
} from './gfx/renderer';

const SETTINGS_KEY = 'sonic3_settings_v2';
const RECORDS_KEY = 'sonic3_records_v1';
const CAMPAIGN_SAVE_KEY = 'sonic3_campaign_save_v1';
const BOSS_RUSH_KEY = 'sonic3_boss_rush_v1';

const BOSS_RUSH_STAGES: readonly BuiltInStageId[] = [
  'act2',
  'ruins2',
  'foundry2',
  'glacier2',
  'jungle2',
  'desert2',
  'neon2',
  'fortress2',
];

interface SavedSettings {
  heroChoice: HeroChoice;
  musicVolume: number;
  sfxVolume: number;
  dropDash: boolean;
  peelOut: boolean;
  timeAttackGhost: boolean;
  crtScanlines: boolean;
  aspect43: boolean;
  debugMode: boolean;
  emeralds: number;
  /** «Riduci lampi e scossoni»; null = segue l'impostazione del sistema. */
  reduceFlashes: boolean | null;
}

type SavedRecords = Partial<Record<BuiltInStageId, StageRecord>>;

function loadSettings(): SavedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedSettings>;
      const validHero =
        p.heroChoice === 'sonic_tails' ||
        p.heroChoice === 'sonic' ||
        p.heroChoice === 'tails' ||
        p.heroChoice === 'knuckles'
          ? p.heroChoice
          : 'sonic_tails';
      return {
        heroChoice: validHero,
        musicVolume: typeof p.musicVolume === 'number' ? Math.max(0, Math.min(1, p.musicVolume)) : 0.7,
        sfxVolume: typeof p.sfxVolume === 'number' ? Math.max(0, Math.min(1, p.sfxVolume)) : 0.7,
        dropDash: p.dropDash !== undefined ? Boolean(p.dropDash) : true,
        peelOut: p.peelOut !== undefined ? Boolean(p.peelOut) : true,
        timeAttackGhost: p.timeAttackGhost !== undefined ? Boolean(p.timeAttackGhost) : true,
        crtScanlines: Boolean(p.crtScanlines),
        aspect43: Boolean(p.aspect43),
        debugMode: Boolean(p.debugMode),
        emeralds: typeof p.emeralds === 'number' ? Math.max(0, Math.min(7, Math.floor(p.emeralds))) : 0,
        reduceFlashes: typeof p.reduceFlashes === 'boolean' ? p.reduceFlashes : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    heroChoice: 'sonic_tails',
    musicVolume: 0.7,
    sfxVolume: 0.7,
    dropDash: true,
    peelOut: true,
    timeAttackGhost: true,
    crtScanlines: false,
    aspect43: false,
    debugMode: false,
    emeralds: 0,
    reduceFlashes: null,
  };
}

function saveSettings(s: SavedSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function loadRecords(): SavedRecords {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (raw) return JSON.parse(raw) as SavedRecords;
  } catch {
    // ignore
  }
  return {};
}

function saveRecord(stageId: BuiltInStageId, score: number, timeFrames: number): void {
  const recs = loadRecords();
  const cur = recs[stageId];
  if (!cur || score > cur.bestScore || (score === cur.bestScore && timeFrames < cur.bestTimeFrames)) {
    recs[stageId] = {
      bestScore: Math.max(score, cur?.bestScore ?? 0),
      bestTimeFrames: cur ? Math.min(timeFrames, cur.bestTimeFrames) : timeFrames,
    };
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(recs));
    } catch {
      // ignore
    }
  }
}

function loadCampaignSave(): CampaignSavePreview | null {
  try {
    const raw = localStorage.getItem(CAMPAIGN_SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<CampaignSavePreview>;
    if (typeof p.stageId === 'string' && STAGES.some((s) => s.id === p.stageId)) {
      return {
        stageId: p.stageId as BuiltInStageId,
        score: typeof p.score === 'number' ? Math.max(0, Math.floor(p.score)) : 0,
        lives: typeof p.lives === 'number' ? Math.max(1, Math.floor(p.lives)) : 3,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function saveCampaignSave(save: CampaignSavePreview): void {
  try {
    localStorage.setItem(CAMPAIGN_SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore
  }
  selectState.campaignSave = save;
}

function clearCampaignSave(): void {
  try {
    localStorage.removeItem(CAMPAIGN_SAVE_KEY);
  } catch {
    // ignore
  }
  selectState.campaignSave = null;
}

function loadBestBossRush(): number | null {
  try {
    const raw = localStorage.getItem(BOSS_RUSH_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  } catch {
    return null;
  }
}

function saveBestBossRush(frames: number): void {
  const cur = loadBestBossRush();
  if (cur === null || frames < cur) {
    try {
      localStorage.setItem(BOSS_RUSH_KEY, String(Math.floor(frames)));
    } catch {
      // ignore
    }
    selectState.bestBossRushFrames = Math.floor(frames);
  }
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
const stageFrame = document.getElementById('stage-frame') as HTMLElement | null;
canvas.width = SCREEN_WIDTH;
canvas.height = SCREEN_HEIGHT;
const ctx = canvas.getContext('2d')!;
ctx.imageSmoothingEnabled = false;

const gamepadEl = document.getElementById('gamepad-status');

const atlas = createSpriteAtlas();
const renderer = new PixelRenderer(atlas);
const audio = new SoundManager();
const input = new InputManager();
const ghostRecorder = new GhostRecorder();
const specialStage = new SpecialStage();
const bonusStage = new BonusStage();

const settings = loadSettings();
const records = loadRecords();

function applyVisualSettings(): void {
  audio.setMusicVolume(settings.musicVolume);
  audio.setSfxVolume(settings.sfxVolume);
  if (stageFrame) {
    stageFrame.classList.toggle('crt-on', settings.crtScanlines);
    stageFrame.classList.toggle('aspect-43', settings.aspect43);
  }
}
applyVisualSettings();

type GameScreen =
  | 'title'
  | 'select'
  | 'levelselect'
  | 'options'
  | 'soundcheck'
  | 'controls'
  | 'editor'
  | 'special'
  | 'bonus'
  | 'ending'
  | 'playing';
let screen: GameScreen = 'title';
let titleIntroTimer = 0;
let endingTimer = 0;

const HERO_ORDER: HeroChoice[] = ['sonic_tails', 'sonic', 'tails', 'knuckles'];

const selectState: SelectScreenState = {
  selectedSlot: 0,
  zonePick: 'ruins',
  heroChoice: settings.heroChoice,
  campaignSubMode: 'continue',
  campaignSave: loadCampaignSave(),
  slot1SubMode: 'all',
  bestBossRushFrames: loadBestBossRush(),
  customSubMode: 'editor',
  hasCustomLevel: hasCustomLevelInStorage(),
  emeralds: settings.emeralds,
  timeAttackGhost: settings.timeAttackGhost,
  records,
};

let bossRushActive = false;
let bossRushIndex = 0;
let bossRushFrames = 0;

const levelSelectState: LevelSelectState = {
  index: 0,
  heroChoice: settings.heroChoice,
  startAtBoss: false,
  superTest: false,
  emeralds: settings.emeralds,
  records,
  scroll: 0,
};
let levelSelectReturn: 'title' | 'select' = 'select';
/** Super Sonic test picked in the Level Select: 7 emeralds + 50 rings for this run only (never saved). */
let superTestRun = false;
/** Special/Bonus Stage launched from the Level Select: return there instead of to a level. */
let extraStageFromLevelSelect = false;

function effectiveEmeralds(): number {
  return superTestRun ? 7 : settings.emeralds;
}

const optionsState: OptionsScreenState = {
  selectedIndex: 0,
  musicVolume: settings.musicVolume,
  sfxVolume: settings.sfxVolume,
  dropDash: settings.dropDash,
  peelOut: settings.peelOut,
  timeAttackGhost: settings.timeAttackGhost,
  crtScanlines: settings.crtScanlines,
  aspect43: settings.aspect43,
  debugMode: settings.debugMode,
  reduceFlashes: false,
};

const fadeState: { phase: 'none' | 'out' | 'in'; alpha: number; color: 'black' | 'white'; onMid?: () => void } = {
  phase: 'none',
  alpha: 0,
  color: 'black',
};

function transitionTo(action: () => void, color: 'black' | 'white' = 'black'): void {
  if (fadeState.phase === 'out') return;
  fadeState.phase = 'out';
  fadeState.alpha = 0;
  fadeState.color = color;
  fadeState.onMid = action;
}

let currentStageId: BuiltInStageId = 'act1';
/** Current act was started in front of its boss (Level Select): RESTART ACT keeps that. */
let currentStartAtBoss = false;
let isCustomStage = false;
let customSourceTemplate: LevelData | null = null;
let returnToEditorAfterTest = false;

function stageTrackFor(lvl: LevelData): MusicTrack {
  return musicForBiome(lvl.biome, lvl.actNumber, lvl.theme);
}

let level: LevelData = buildStage('act1');
let player = new Player(level.spawnX, level.spawnY, heroChoiceToChar(selectState.heroChoice));
let sidekick: TailsSidekick | null = null;
const animator = new SonicAnimator();
let currentAnim: { sprite: SonicAnimName; frame: number } = { sprite: 'spr_sonic_idle', frame: 0 };
const camera = new Camera();

/** «Riduci lampi e scossoni»: la scelta del giocatore o, se non l'ha mai fatta, quella del sistema. */
function applyAccessibility(): void {
  accessibility.reduceFlashes = settings.reduceFlashes ?? systemPrefersReducedMotion();
  optionsState.reduceFlashes = accessibility.reduceFlashes;
  camera.shakeEnabled = !accessibility.reduceFlashes;
  if (!camera.shakeEnabled) {
    camera.shakeTimer = 0;
    camera.shakeX = 0;
    camera.shakeY = 0;
  }
}
applyAccessibility();
// Finché il giocatore non sceglie, l'opzione segue il sistema anche se cambia a partita aperta.
onSystemReducedMotionChange(() => {
  if (settings.reduceFlashes === null) applyAccessibility();
});
camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight);

const gameState = {
  score: 0,
  rings: 0,
  lives: 3,
  nextLifeRings: 100,
  timeFrames: 0,
  respawnX: level.spawnX,
  respawnY: level.spawnY,
  actClear: false,
};

let titleCardTimer = 0;
let seamlessTitleCard = false;
let gameOverTimer = 0;
let oneUpTimer = 0;
let bossActive = false;
let actClearTally: ActClearTallyState | null = null;
const pauseState: PauseMenuState = { active: false, selectedIndex: 0 };
let tick = 0;
let lastSkidSfxTick = -30;
let hitstopFrames = 0;
let hitstopJumpBuffer = false;
/** Il tasto R arriva fuori dal passo fisso: lo registriamo e lo applica `stepPlaying`. */
let respawnRequested = false;

// Nemici e gimmick di esempio della Plugin API: prima dell'editor, così compaiono nella tavolozza.
registerBuiltinPlugins();
// Gioco offline (solo nella versione pubblicata).
registerOfflineSupport();

/**
 * L'editor si scarica solo la prima volta che serve (è un file a parte): il gioco parte più leggero.
 * Finché non è pronto la sua schermata mostra «CARICAMENTO EDITOR». Due aperture mentre si scarica fanno un solo
 * scaricamento, e se nel frattempo si è usciti dall'editor non si apre più (vedi LazyLoader).
 */
let editor: LevelEditor | null = null;
const editorLoader = new LazyLoader<LevelEditor>(() =>
  import('./game/editor').then(({ LevelEditor: Editor }) => {
    const created: LevelEditor = new Editor(canvas, {
      onPlaytest: (editedLevel) => {
        created.close();
        returnToEditorAfterTest = true;
        startCustomStage(editedLevel);
      },
      onExitToMenu: () => {
        created.close();
        selectState.hasCustomLevel = hasCustomLevelInStorage();
        screen = 'select';
        audio.playMusic('select');
      },
      onPlaySfx: (name) => audio.play(name),
    });
    editor = created;
    return created;
  }),
);

function startStage(stageId: BuiltInStageId, keepProgress = false, atBoss = false): void {
  editor?.close();
  isCustomStage = false;
  customSourceTemplate = null;
  returnToEditorAfterTest = false;
  currentStageId = stageId;
  level = buildStage(stageId);
  currentStartAtBoss = atBoss && moveSpawnToBoss(level);
  beginStageCommon(keepProgress);
}

function startCustomStage(customLevel: LevelData): void {
  editor?.close();
  superTestRun = false;
  bossRushActive = false;
  currentStartAtBoss = false;
  isCustomStage = true;
  customSourceTemplate = cloneLevelData(customLevel);
  level = cloneLevelData(customLevel);
  beginStageCommon(false);
}

function startBossRush(): void {
  superTestRun = false;
  bossRushActive = true;
  bossRushIndex = 0;
  bossRushFrames = 0;
  startStage(BOSS_RUSH_STAGES[0], false, true);
  gameState.rings = Math.max(gameState.rings, 10);
}

function beginStageCommon(keepProgress: boolean): void {
  if (!keepProgress) {
    gameState.score = 0;
    gameState.lives = 3;
  }
  gameState.rings = superTestRun ? 50 : bossRushActive ? 10 : 0;
  gameState.nextLifeRings = 100;
  gameState.timeFrames = 0;
  gameState.respawnX = level.spawnX;
  gameState.respawnY = level.spawnY;
  gameState.actClear = false;
  actClearTally = null;
  pauseState.active = false;
  pauseState.selectedIndex = 0;
  bossActive = false;
  hitstopFrames = 0;
  hitstopJumpBuffer = false;
  respawnRequested = false;
  gameOverTimer = 0;
  oneUpTimer = 0;
  seamlessTitleCard = false;
  titleCardTimer = 130;

  const charId = heroChoiceToChar(selectState.heroChoice);
  player.character = charId;
  player.dropDashEnabled = settings.dropDash;
  player.peelOutEnabled = settings.peelOut;
  player.reset(level.spawnX, level.spawnY, !keepProgress);
  animator.reset();

  if (selectState.heroChoice === 'sonic_tails') {
    sidekick = new TailsSidekick(level.spawnX, level.spawnY);
  } else {
    sidekick = null;
  }

  const stageKey = isCustomStage ? 'custom' : currentStageId;
  ghostRecorder.startRun(stageKey, charId);

  camera.unlockArena();
  camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight);
  screen = 'playing';

  const track = stageTrackFor(level);
  audio.setSpeedShoesRate(false);
  audio.unlock(track);
  audio.playMusic(track);
}

/**
 * Authentic Sonic 3 & Knuckles / Sonic Mania Seamless Act 1 -> Act 2 Transition!
 * No black fade cut: preserves score, lives, rings, and elemental shield, launches running with live Title Card!
 */
function startAct2Seamlessly(nextStageId: BuiltInStageId): void {
  const prevShield = player.shield;
  const prevRings = gameState.rings;
  const prevNextLife = gameState.nextLifeRings;
  isCustomStage = false;
  customSourceTemplate = null;
  returnToEditorAfterTest = false;
  currentStageId = nextStageId;
  currentStartAtBoss = false;
  level = buildStage(nextStageId);

  gameState.rings = prevRings;
  gameState.nextLifeRings = prevNextLife;
  gameState.timeFrames = 0;
  gameState.respawnX = level.spawnX;
  gameState.respawnY = level.spawnY;
  gameState.actClear = false;
  actClearTally = null;
  pauseState.active = false;
  pauseState.selectedIndex = 0;
  bossActive = false;
  hitstopFrames = 0;
  hitstopJumpBuffer = false;
  respawnRequested = false;
  gameOverTimer = 0;
  oneUpTimer = 0;
  seamlessTitleCard = true;
  titleCardTimer = 130;

  const charId = heroChoiceToChar(selectState.heroChoice);
  player.character = charId;
  player.dropDashEnabled = settings.dropDash;
  player.peelOutEnabled = settings.peelOut;
  player.reset(level.spawnX, level.spawnY, false);
  player.shield = prevShield;
  player.gsp = 6.0;
  player.xsp = 6.0;
  player.facing = 1;
  animator.reset();

  if (selectState.heroChoice === 'sonic_tails') {
    sidekick = new TailsSidekick(level.spawnX - 24, level.spawnY);
  } else {
    sidekick = null;
  }

  ghostRecorder.startRun(currentStageId, charId);
  camera.unlockArena();
  camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight);
  screen = 'playing';

  const track = stageTrackFor(level);
  audio.setSpeedShoesRate(false);
  audio.playMusic(track);
}

function openEditorOn(source?: LevelData, fromPlaytest = false): void {
  pauseState.active = false;
  bossActive = false;
  bossRushActive = false;
  screen = 'editor';
  audio.setSpeedShoesRate(false);
  editorLoader.request(
    (ed) => ed.open(source, { fromPlaytest }),
    // Senza rete l'editor non si scarica; alcuni browser non riprovano finché non si ricarica la pagina
    (err) =>
      handleLoopError(
        new Error(`EDITOR NON DISPONIBILE (RICARICA LA PAGINA): ${err instanceof Error ? err.message : String(err)}`),
      ),
    () => screen === 'editor',
  );
}

/** Dal gioco all'editor: il livello di partenza, non quello già giocato; dopo un playtest, stessa cronologia. */
function openEditorFromPlay(): void {
  const template = isCustomStage ? customSourceTemplate : null;
  openEditorOn(template ?? level, template !== null && returnToEditorAfterTest);
}

function respawnPlayer(fullReset = false): void {
  if (screen !== 'playing') return;
  if (fullReset) {
    if (bossRushActive) {
      startBossRush();
    } else if (isCustomStage && customSourceTemplate) {
      startCustomStage(customSourceTemplate);
    } else {
      startStage(currentStageId, false, currentStartAtBoss);
    }
    return;
  }
  gameState.rings = superTestRun ? 50 : bossRushActive ? 10 : 0;
  pauseState.active = false;
  level.objects.resetLavaRise();
  level.objects.resetZoneGimmicks();
  // Un boss già battuto (anche se sta ancora esplodendo) resta battuto; gli altri ripartono da capo.
  const boss = level.objects.boss;
  if (boss && boss.state !== 'defeated' && boss.state !== 'dying') {
    resetBoss(boss);
    level.objects.projectiles.length = 0;
  }
  bossActive = false;
  hitstopFrames = 0;
  hitstopJumpBuffer = false;
  camera.unlockArena();
  player.dropDashEnabled = settings.dropDash;
  player.peelOutEnabled = settings.peelOut;
  player.reset(gameState.respawnX, gameState.respawnY, true);
  if (sidekick) sidekick.reset(gameState.respawnX, gameState.respawnY);
  animator.reset();
  camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight);
  audio.setSpeedShoesRate(false);
  audio.playMusic(stageTrackFor(level));
}

function desiredInitialTrackForScreen(): MusicTrack {
  if (screen === 'playing') return stageTrackFor(level);
  // Nel Sound Check la musica la sceglie l'utente: lo sblocco dell'audio non ne fa partire nessuna.
  if (screen === 'soundcheck') return SOUND_CHECK_UNLOCK_TRACK;
  if (screen === 'select' || screen === 'levelselect' || screen === 'options' || screen === 'controls' || screen === 'editor') return 'select';
  if (screen === 'special') return 'special';
  if (screen === 'bonus') return 'bonus';
  if (screen === 'ending') return settings.emeralds >= 7 ? 'emerald' : 'act_clear';
  return 'title';
}

input.onAnyKey = () => audio.unlock(desiredInitialTrackForScreen());

// Start loading & playing Title Screen music immediately on open (and wake instantly on first gesture if autoplay-blocked!)
audio.unlock('title');
window.addEventListener('pointerdown', () => audio.unlock(desiredInitialTrackForScreen()), { passive: true });
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyB' && screen === 'levelselect') {
    audio.play('menu_confirm');
    transitionTo(() => startBossRush());
  }
});
window.addEventListener('pagehide', () => audio.dispose());
window.addEventListener('beforeunload', () => audio.dispose());

input.onToggleDebug = () => {
  settings.debugMode = !settings.debugMode;
  optionsState.debugMode = settings.debugMode;
  saveSettings(settings);
};

input.onToggleEditor = () => {
  if (screen === 'editor') {
    editor?.close();
    selectState.hasCustomLevel = hasCustomLevelInStorage();
    screen = 'select';
    audio.playMusic('select');
  } else if (screen === 'playing') {
    openEditorFromPlay();
  } else if (screen !== 'special' && screen !== 'bonus' && screen !== 'ending') {
    if (screen === 'soundcheck') exitSoundCheck(audio);
    if (screen === 'controls') cancelKeyCapture();
    openEditorOn();
  }
};

input.onRespawn = () => {
  if (screen === 'playing') respawnRequested = true;
};
input.onToggleMute = () => audio.toggleMute();
input.onToggleFullscreen = toggleFullscreen;
bindFullscreenButtons();

/** Punto cliccato → pixel dello schermo di gioco, tenendo conto delle bande del 4:3. */
function eventToScreen(e: MouseEvent): { cx: number; cy: number } {
  const p = clientToScreen(e.clientX, e.clientY, canvas.getBoundingClientRect(), SCREEN_WIDTH, SCREEN_HEIGHT);
  return { cx: p.x, cy: p.y };
}

canvas.addEventListener('click', (e) => {
  audio.unlock(desiredInitialTrackForScreen());
  if (screen === 'title') {
    if (titleIntroTimer < 52) {
      titleIntroTimer = 54;
      audio.play('menu_move');
      return;
    }
    audio.play('menu_confirm');
    transitionTo(() => {
      selectState.hasCustomLevel = hasCustomLevelInStorage();
      selectState.records = loadRecords();
      selectState.emeralds = settings.emeralds;
      screen = 'select';
      audio.playMusic('select');
    });
  } else if (screen === 'select') {
    const { cx, cy } = eventToScreen(e);
    if (cy >= 36 && cy <= 200) {
      const slotIdx = Math.max(0, Math.min(4, Math.floor(((cx - 10) / 404) * 5)));
      if (slotIdx === 0 && selectState.selectedSlot === 0 && cy <= 66 && selectState.campaignSave && selectState.campaignSave.stageId !== 'act1') {
        selectState.campaignSubMode = selectState.campaignSubMode === 'continue' ? 'new' : 'continue';
        audio.play('menu_move');
      } else if (slotIdx === 1 && selectState.selectedSlot === 1 && cy <= 66) {
        selectState.slot1SubMode = selectState.slot1SubMode === 'all' ? 'boss_rush' : 'all';
        audio.play('menu_move');
      } else if (slotIdx === 2 && selectState.selectedSlot === 2 && cy <= 66) {
        cycleZonePick();
      } else if (slotIdx === selectState.selectedSlot) {
        confirmSelectSlot();
      } else {
        selectState.selectedSlot = slotIdx;
        audio.play('menu_move');
      }
    }
  } else if (screen === 'options') {
    const { cx, cy } = eventToScreen(e);
    const row = optionsRowAt(cy);
    if (row < 0 || cx < 46 || cx > SCREEN_WIDTH - 46) return;
    if (row !== optionsState.selectedIndex) {
      optionsState.selectedIndex = row;
      audio.play('menu_move');
    } else if (OPTIONS_ROWS[row] === 'music' || OPTIONS_ROWS[row] === 'sfx') {
      // Volume: tocco sulla metà sinistra della barra abbassa, sulla destra alza.
      const delta = optionsVolumeTap(cx);
      if (delta !== 0) adjustOption(OPTIONS_ROWS[row], delta);
    } else {
      activateOption(OPTIONS_ROWS[row]);
    }
  } else if (screen === 'controls') {
    const { cx, cy } = eventToScreen(e);
    // Un tocco mentre si aspetta un tasto annulla l'attesa (senza tastiera non si resta bloccati).
    if (controlsState.capturing) {
      cancelKeyCapture();
      audio.play('menu_move');
      return;
    }
    const row = controlsRowAt(cx, cy);
    if (row < 0) return;
    if (row !== controlsState.selectedIndex) {
      controlsState.selectedIndex = row;
      audio.play('menu_move');
    } else {
      activateControls();
    }
  } else if (screen === 'soundcheck') {
    const { cx, cy } = eventToScreen(e);
    const st = soundCheckState;
    const total = st.tab === 'music' ? soundCheckMusic.length : soundCheckSfx.length;
    const hit = hitSoundCheck(st, total, cx, cy);
    if (!hit) return;
    if (hit.kind === 'back') leaveSoundCheck();
    else if (hit.kind === 'tab') {
      if (hit.tab !== st.tab) switchSoundCheckTab(st);
    } else if (hit.kind === 'page') pageSoundCheck(st, total, hit.dir);
    else if (hit.index === st.index[st.tab]) playSoundCheckEntry(st, soundCheckMusic, soundCheckSfx, audio, tick);
    else st.index[st.tab] = hit.index;
  } else if (screen === 'levelselect') {
    const { cx, cy } = eventToScreen(e);
    if (cx < 10 || cx > 268) return;
    const rowIdx = LEVEL_SELECT_ROWS.findIndex((_, i) => {
      const ry = levelSelectRowY(i, levelSelectState.scroll);
      return ry !== null && cy >= ry - 10 && cy <= ry + 4;
    });
    if (rowIdx < 0) return;
    if (rowIdx === levelSelectState.index) {
      confirmLevelSelectRow();
    } else {
      levelSelectState.index = rowIdx;
      audio.play('menu_move');
    }
  } else if (screen === 'ending' && endingTimer > 45) {
    audio.play('menu_confirm');
    transitionTo(() => {
      selectState.hasCustomLevel = hasCustomLevelInStorage();
      selectState.records = loadRecords();
      selectState.emeralds = settings.emeralds;
      screen = 'select';
      audio.playMusic('select');
    });
  }
});

function cycleZonePick(): void {
  const curZone = STAGES.find((s) => s.id === selectState.zonePick)?.zoneNumber ?? 1;
  const nextZone = (curZone % 8) + 1;
  const target = STAGES.find((s) => s.zoneNumber === nextZone && s.act === 1);
  selectState.zonePick = target ? target.id : 'act1';
  audio.play('menu_move');
}

function cycleStagePick(dir: 1 | -1): void {
  const idx = STAGES.findIndex((s) => s.id === selectState.zonePick);
  const nextIdx = ((idx < 0 ? 0 : idx) + dir + STAGES.length) % STAGES.length;
  selectState.zonePick = STAGES[nextIdx].id;
  audio.play('menu_move');
}

function cycleHero(dir: 1 | -1): void {
  const idx = HERO_ORDER.indexOf(selectState.heroChoice);
  selectState.heroChoice = HERO_ORDER[(idx + dir + HERO_ORDER.length) % HERO_ORDER.length];
  levelSelectState.heroChoice = selectState.heroChoice;
  settings.heroChoice = selectState.heroChoice;
  saveSettings(settings);
  audio.play('menu_move');
}

function confirmSelectSlot(): void {
  audio.play('menu_confirm');
  superTestRun = false;
  bossRushActive = false;
  if (selectState.selectedSlot === 0) {
    const save = selectState.campaignSave;
    if (save && save.stageId !== 'act1' && selectState.campaignSubMode === 'continue') {
      transitionTo(() => {
        gameState.score = save.score;
        gameState.lives = save.lives;
        startStage(save.stageId, true);
      });
    } else {
      transitionTo(() => {
        clearCampaignSave();
        startStage('act1', false);
      });
    }
  } else if (selectState.selectedSlot === 1) {
    if (selectState.slot1SubMode === 'boss_rush') {
      transitionTo(() => startBossRush());
    } else {
      openLevelSelect('select');
    }
  } else if (selectState.selectedSlot === 2) {
    const target: BuiltInStageId = selectState.zonePick;
    transitionTo(() => startStage(target, false));
  } else if (selectState.selectedSlot === 3) {
    if (selectState.customSubMode === 'play' && selectState.hasCustomLevel) {
      const saved = loadCustomLevelFromStorage();
      if (saved) {
        returnToEditorAfterTest = false;
        transitionTo(() => startCustomStage(saved));
        return;
      }
    }
    transitionTo(() => openEditorOn());
  } else if (selectState.selectedSlot === 4) {
    optionsState.selectedIndex = 0;
    screen = 'options';
  }
}

function stepTitle(): void {
  titleIntroTimer++;
  const inp = input.poll();
  if (gamepadEl) {
    gamepadEl.textContent = input.gamepadConnected ? 'Gamepad: CONNESSO' : 'Gamepad: pronto';
  }
  if (titleIntroTimer < 52) {
    if (inp.startPressed) {
      audio.unlock('title');
      titleIntroTimer = 54;
    }
    return;
  }
  if (inp.levelSelectPressed) {
    audio.unlock('select');
    audio.play('menu_confirm');
    openLevelSelect('title');
    return;
  }
  if (inp.leftPressed) cycleHero(-1);
  if (inp.rightPressed) cycleHero(1);
  if (inp.startPressed && titleIntroTimer > 58) {
    audio.unlock('select');
    audio.play('menu_confirm');
    transitionTo(() => {
      selectState.hasCustomLevel = hasCustomLevelInStorage();
      selectState.records = loadRecords();
      selectState.emeralds = settings.emeralds;
      screen = 'select';
      audio.playMusic('select');
    });
  }
}

function stepSelect(): void {
  const inp = input.poll();
  if (gamepadEl) {
    gamepadEl.textContent = input.gamepadConnected ? 'Gamepad: CONNESSO' : 'Gamepad: pronto';
  }
  if (inp.leftPressed) {
    selectState.selectedSlot = (selectState.selectedSlot + 4) % 5;
    audio.play('menu_move');
  } else if (inp.rightPressed) {
    selectState.selectedSlot = (selectState.selectedSlot + 1) % 5;
    audio.play('menu_move');
  }

  if (inp.upPressed || inp.downPressed) {
    const dir: 1 | -1 = inp.downPressed ? 1 : -1;
    if (selectState.selectedSlot === 2) {
      // Quick Stage Pick card: Up/Down steps through ALL 16 stages across all 8 Zones!
      cycleStagePick(dir);
    } else if (selectState.selectedSlot < 2) {
      cycleHero(dir);
    } else if (selectState.selectedSlot === 3 && selectState.hasCustomLevel) {
      selectState.customSubMode = selectState.customSubMode === 'editor' ? 'play' : 'editor';
      audio.play('menu_move');
    }
  }

  if (inp.tabPressed) {
    if (selectState.selectedSlot === 0 && selectState.campaignSave && selectState.campaignSave.stageId !== 'act1') {
      selectState.campaignSubMode = selectState.campaignSubMode === 'continue' ? 'new' : 'continue';
      audio.play('menu_move');
    } else if (selectState.selectedSlot === 1) {
      selectState.slot1SubMode = selectState.slot1SubMode === 'all' ? 'boss_rush' : 'all';
      audio.play('menu_move');
    } else if (selectState.selectedSlot === 2) {
      cycleZonePick();
    }
  }

  if (inp.levelSelectPressed) {
    audio.play('menu_confirm');
    openLevelSelect('select');
    return;
  }

  if (inp.pausePressed) {
    audio.play('menu_move');
    transitionTo(() => {
      titleIntroTimer = 78;
      screen = 'title';
      audio.playMusic('title');
    });
    return;
  }

  if (inp.startPressed) {
    confirmSelectSlot();
  }
}

function goToDataSelect(): void {
  bossRushActive = false;
  selectState.hasCustomLevel = hasCustomLevelInStorage();
  selectState.records = loadRecords();
  selectState.campaignSave = loadCampaignSave();
  selectState.bestBossRushFrames = loadBestBossRush();
  selectState.emeralds = settings.emeralds;
  screen = 'select';
  audio.playMusic('select');
}

function openLevelSelect(returnTo: 'title' | 'select'): void {
  bossRushActive = false;
  levelSelectReturn = returnTo;
  levelSelectState.heroChoice = selectState.heroChoice;
  levelSelectState.emeralds = settings.emeralds;
  levelSelectState.records = loadRecords();
  pauseState.active = false;
  bossActive = false;
  audio.setSpeedShoesRate(false);
  screen = 'levelselect';
  audio.playMusic('select');
}

function changeLevelSelectRow(row: LevelSelectRow, dir: 1 | -1): void {
  if (row.kind === 'hero') {
    cycleHero(dir);
  } else if (row.kind === 'start' || row.kind === 'stage') {
    levelSelectState.startAtBoss = !levelSelectState.startAtBoss;
    audio.play('menu_move');
  } else if (row.kind === 'super') {
    levelSelectState.superTest = !levelSelectState.superTest;
    audio.play(levelSelectState.superTest ? 'ring' : 'menu_move');
  }
}

function confirmLevelSelectRow(): void {
  const row = LEVEL_SELECT_ROWS[levelSelectState.index];
  if (!row) return;
  if (row.kind === 'hero' || row.kind === 'start' || row.kind === 'super') {
    changeLevelSelectRow(row, 1);
    return;
  }
  audio.play('menu_confirm');
  superTestRun = levelSelectState.superTest;
  if (row.kind === 'stage') {
    bossRushActive = false;
    const id = row.stage.id;
    const atBoss = levelSelectState.startAtBoss;
    transitionTo(() => startStage(id, false, atBoss));
    return;
  }
  const charId = heroChoiceToChar(selectState.heroChoice);
  audio.play('warp_enter');
  transitionTo(() => {
    player.character = charId;
    extraStageFromLevelSelect = true;
    if (row.kind === 'special') {
      specialStage.start(charId, settings.emeralds);
      screen = 'special';
      audio.playMusic('special');
    } else {
      bonusStage.start(charId);
      screen = 'bonus';
      audio.playMusic('bonus');
    }
  }, 'white');
}

/** Sonic 2-style Level Select: every Act from the STAGES registry, Special/Bonus Stage and test options. */
function stepLevelSelect(): void {
  const inp = input.poll();
  const n = LEVEL_SELECT_ROWS.length;
  if (inp.upPressed) {
    levelSelectState.index = (levelSelectState.index + n - 1) % n;
    audio.play('menu_move');
  } else if (inp.downPressed) {
    levelSelectState.index = (levelSelectState.index + 1) % n;
    audio.play('menu_move');
  }
  levelSelectState.scroll = fitLevelSelectScroll(levelSelectState.index, levelSelectState.scroll);
  const row = LEVEL_SELECT_ROWS[levelSelectState.index];
  if (inp.leftPressed) changeLevelSelectRow(row, -1);
  else if (inp.rightPressed) changeLevelSelectRow(row, 1);

  if (inp.pausePressed || inp.levelSelectPressed) {
    audio.play('menu_move');
    if (levelSelectReturn === 'title') {
      titleIntroTimer = 78;
      screen = 'title';
      audio.playMusic('title');
    } else {
      goToDataSelect();
    }
    return;
  }
  if (inp.startPressed) confirmLevelSelectRow();
}

function stepOptions(): void {
  const inp = input.poll();
  const totalRows = OPTIONS_ROWS.length;
  if (inp.upPressed) {
    optionsState.selectedIndex = (optionsState.selectedIndex + totalRows - 1) % totalRows;
    audio.play('menu_move');
  } else if (inp.downPressed) {
    optionsState.selectedIndex = (optionsState.selectedIndex + 1) % totalRows;
    audio.play('menu_move');
  }

  const current = OPTIONS_ROWS[optionsState.selectedIndex];
  if (inp.rightPressed) adjustOption(current, 1);
  else if (inp.leftPressed) adjustOption(current, -1);

  if (inp.pausePressed) {
    leaveOptions();
  } else if (inp.startPressed) {
    activateOption(current);
  }
}

function leaveOptions(): void {
  audio.play('menu_move');
  screen = 'select';
}

/** Enter (o tocco sulla riga già scelta) su una riga delle Opzioni. */
function activateOption(row: OptionsRow): void {
  if (row === 'back') leaveOptions();
  else if (row === 'soundCheck') openSoundCheck();
  else if (row === 'controls') openControls();
  else if (row !== 'music' && row !== 'sfx') adjustOption(row, 1);
}

/** Frecce sinistra/destra su una riga delle Opzioni: regola il volume o cambia l'interruttore. */
function adjustOption(row: OptionsRow, delta: number): void {
  if (row === 'music') {
    optionsState.musicVolume = Math.round(Math.max(0, Math.min(1, optionsState.musicVolume + delta * 0.1)) * 10) / 10;
    settings.musicVolume = optionsState.musicVolume;
    applyVisualSettings();
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'sfx') {
    optionsState.sfxVolume = Math.round(Math.max(0, Math.min(1, optionsState.sfxVolume + delta * 0.1)) * 10) / 10;
    settings.sfxVolume = optionsState.sfxVolume;
    applyVisualSettings();
    saveSettings(settings);
    audio.play('ring');
  } else if (row === 'dropDash') {
    optionsState.dropDash = !optionsState.dropDash;
    settings.dropDash = optionsState.dropDash;
    player.dropDashEnabled = settings.dropDash;
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'peelOut') {
    optionsState.peelOut = !optionsState.peelOut;
    settings.peelOut = optionsState.peelOut;
    player.peelOutEnabled = settings.peelOut;
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'ghost') {
    optionsState.timeAttackGhost = !optionsState.timeAttackGhost;
    settings.timeAttackGhost = optionsState.timeAttackGhost;
    selectState.timeAttackGhost = settings.timeAttackGhost;
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'crt') {
    optionsState.crtScanlines = !optionsState.crtScanlines;
    settings.crtScanlines = optionsState.crtScanlines;
    applyVisualSettings();
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'aspect') {
    optionsState.aspect43 = !optionsState.aspect43;
    settings.aspect43 = optionsState.aspect43;
    applyVisualSettings();
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'debug') {
    optionsState.debugMode = !optionsState.debugMode;
    settings.debugMode = optionsState.debugMode;
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'reduceFlash') {
    // Da qui in poi vale la scelta del giocatore, non più quella del sistema.
    settings.reduceFlashes = !accessibility.reduceFlashes;
    applyAccessibility();
    saveSettings(settings);
    audio.play('menu_move');
  }
}

// --- TASTI: rimappare i comandi della tastiera ---
const controlsState = createControlsState();
let keyBindings: KeyBindings = loadBindings();
input.setBindings(keyBindings);
updateKeyHints();

/** Le scritte dei comandi sotto lo schermo seguono la mappatura dei tasti. */
function updateKeyHints(): void {
  const text = keyHintText(keyBindings);
  for (const el of document.querySelectorAll<HTMLElement>('[data-keyhint]')) {
    const key = el.dataset.keyhint as keyof typeof text;
    if (key in text) el.textContent = text[key];
  }
}

function setKeyBindings(next: KeyBindings): void {
  keyBindings = next;
  input.setBindings(next);
  saveBindings(next);
  updateKeyHints();
}

function openControls(): void {
  audio.play('menu_confirm');
  controlsState.selectedIndex = 0;
  controlsState.capturing = null;
  controlsState.messageTimer = 0;
  screen = 'controls';
}

function cancelKeyCapture(): void {
  input.cancelCapture();
  if (controlsState.capturing) {
    controlsState.capturing = null;
    controlsState.message = 'ANNULLATO';
    controlsState.messageTone = 'warn';
    controlsState.messageTimer = 120;
  }
}

function leaveControls(): void {
  cancelKeyCapture();
  audio.play('menu_move');
  optionsState.selectedIndex = OPTIONS_ROWS.indexOf('controls');
  screen = 'options';
}

/** Invio (o tocco sulla riga già scelta) nella schermata TASTI. */
function activateControls(): void {
  const res = activateControlsRow(controlsState);
  if (res.kind === 'back') {
    leaveControls();
  } else if (res.kind === 'reset') {
    if (res.bindings) setKeyBindings(res.bindings);
    audio.play('menu_confirm');
  } else {
    audio.play('menu_move');
    input.captureNextKey((code) => {
      const next = captureControlsKey(controlsState, keyBindings, code);
      if (next) {
        setKeyBindings(next);
        audio.play('menu_confirm');
      } else {
        audio.play('menu_move');
      }
    });
  }
}

function stepControls(): void {
  const inp = input.poll();
  tickControls(controlsState);
  if (controlsState.capturing) {
    // Pulsante Start del gamepad (o pausa touch): annulla l'attesa.
    if (inp.pausePressed) cancelKeyCapture();
    return;
  }
  if (inp.upPressed) {
    moveControls(controlsState, -1);
    audio.play('menu_move');
  } else if (inp.downPressed) {
    moveControls(controlsState, 1);
    audio.play('menu_move');
  }
  if (inp.pausePressed) leaveControls();
  else if (inp.startPressed) activateControls();
}

// --- Sound Check: ascoltare una per una musiche ed effetti ---
const soundCheckState = createSoundCheckState();
const soundCheckMusic = buildMusicEntries(audio.musicFiles);
const soundCheckSfx = buildSfxEntries(audio.sfxFiles);
const soundCheckLevels = new Uint8Array(16);

function openSoundCheck(): void {
  audio.play('menu_confirm');
  screen = 'soundcheck';
}

function leaveSoundCheck(): void {
  exitSoundCheck(audio);
  optionsState.selectedIndex = OPTIONS_ROWS.indexOf('soundCheck');
  screen = 'options';
}

function stepSoundCheck(): void {
  const inp = input.poll();
  const st = soundCheckState;
  const total = st.tab === 'music' ? soundCheckMusic.length : soundCheckSfx.length;
  // Niente suoni di navigazione: si sente solo ciò che si sta provando.
  if (inp.upPressed) moveSoundCheck(st, total, -1);
  else if (inp.downPressed) moveSoundCheck(st, total, 1);
  if (inp.leftPressed || inp.rightPressed || inp.tabPressed) switchSoundCheckTab(st);
  if (inp.pausePressed) leaveSoundCheck();
  else if (inp.startPressed) playSoundCheckEntry(st, soundCheckMusic, soundCheckSfx, audio, tick);
}

function stepSpecialStage(): void {
  const inp = input.poll();
  const res = specialStage.step(inp);
  for (const ev of specialStage.events) {
    if (ev === 'emerald_win') {
      audio.playMusic('emerald', true);
    } else if (ev === 'fail') {
      audio.play('hurt');
    } else {
      audio.play(ev);
    }
  }
  if (res) {
    audio.play('warp_exit');
    transitionTo(() => {
      if (res.won) {
        settings.emeralds = Math.min(7, settings.emeralds + 1);
        selectState.emeralds = settings.emeralds;
        saveSettings(settings);
        gameState.rings += 50;
        gameState.score += 2000;
      }
      if (extraStageFromLevelSelect) {
        extraStageFromLevelSelect = false;
        openLevelSelect(levelSelectReturn);
        return;
      }
      screen = 'playing';
      audio.playMusic(stageTrackFor(level));
    }, 'white');
  }
}

function stepBonusStage(): void {
  const inp = input.poll();
  if (inp.pausePressed && !bonusStage.clearing) {
    bonusStage.timerFrames = 0;
  }
  bonusStage.step(inp);
  for (const ev of bonusStage.events) {
    if (ev === 'bonus_clear') {
      audio.play('tally_done');
    } else {
      audio.play(ev);
    }
  }
  if (bonusStage.done && bonusStage.result) {
    const res = bonusStage.result;
    audio.play('warp_exit');
    transitionTo(() => {
      if (extraStageFromLevelSelect) {
        extraStageFromLevelSelect = false;
        openLevelSelect(levelSelectReturn);
        return;
      }
      gameState.rings += res.ringsEarned;
      gameState.score += res.ringsEarned * 10;
      if (res.shieldWon) {
        player.shield = res.shieldWon;
      }
      player.x = gameState.respawnX;
      player.y = gameState.respawnY;
      player.xsp = 0;
      player.ysp = 0;
      player.gsp = 0;
      player.grounded = true;
      camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight);
      screen = 'playing';
      audio.playMusic(stageTrackFor(level));
    }, 'white');
  }
}

function stepEnding(): void {
  endingTimer++;
  const inp = input.poll();
  if (endingTimer > 45 && (inp.startPressed || inp.pausePressed)) {
    audio.play('menu_confirm');
    transitionTo(() => {
      selectState.hasCustomLevel = hasCustomLevelInStorage();
      selectState.records = loadRecords();
      selectState.emeralds = settings.emeralds;
      screen = 'select';
      audio.playMusic('select');
    });
  }
}

/** La pausa si apre solo in gioco attivo: non durante title card, morte, Game Over o fine atto. */
function canOpenPauseMenu(): boolean {
  return !gameState.actClear && !player.dead && gameOverTimer === 0 && titleCardTimer <= 95;
}

function stepPlaying(): void {
  const inp = input.poll();

  if (gamepadEl) {
    gamepadEl.textContent = input.gamepadConnected ? 'Gamepad: CONNESSO' : 'Gamepad: pronto';
  }

  // Da morti o durante il Game Over, R non salva la vita: la morte fa il suo corso.
  const wantsRespawn = respawnRequested;
  respawnRequested = false;
  if (wantsRespawn && !pauseState.active && !player.dead && gameOverTimer === 0) {
    respawnPlayer(gameState.actClear);
    return;
  }

  if (canOpenPauseMenu()) {
    if (inp.pausePressed) {
      pauseState.active = !pauseState.active;
      pauseState.selectedIndex = 0;
      audio.play('menu_move');
      return;
    }
  }

  if (pauseState.active) {
    const n = PAUSE_MENU_ITEMS.length;
    const item = inp.levelSelectPressed ? 'level_select' : inp.startPressed ? PAUSE_MENU_ITEMS[pauseState.selectedIndex] : null;
    if (inp.upPressed) {
      pauseState.selectedIndex = (pauseState.selectedIndex + n - 1) % n;
      audio.play('menu_move');
    } else if (inp.downPressed) {
      pauseState.selectedIndex = (pauseState.selectedIndex + 1) % n;
      audio.play('menu_move');
    } else if (item === 'resume') {
      pauseState.active = false;
      audio.play('menu_move');
    } else if (item === 'restart') {
      audio.play('menu_confirm');
      respawnPlayer(true);
    } else if (item === 'level_select') {
      audio.play('menu_confirm');
      pauseState.active = false;
      bossActive = false;
      audio.setSpeedShoesRate(false);
      transitionTo(() => openLevelSelect('select'));
    } else if (item === 'editor') {
      audio.play('menu_confirm');
      openEditorFromPlay();
    } else if (item === 'music') {
      audio.toggleMute();
      audio.play('menu_move');
    } else if (item === 'data_select') {
      pauseState.active = false;
      bossActive = false;
      audio.setSpeedShoesRate(false);
      transitionTo(() => goToDataSelect());
    }
    return;
  }

  if (gameOverTimer > 0) {
    gameOverTimer--;
    if (gameOverTimer === 0 || inp.startPressed) {
      transitionTo(() => goToDataSelect());
    }
    return;
  }

  if (titleCardTimer > 0) {
    titleCardTimer--;
    if (titleCardTimer === 0) seamlessTitleCard = false;
  }
  if (oneUpTimer > 0) oneUpTimer--;

  // Crisp 2-3 frame Sonic Mania / Celeste tactile hitstop on heavy impacts (buffers jumpPressed so no input is lost!)
  if (hitstopFrames > 0) {
    if (inp.jumpPressed) hitstopJumpBuffer = true;
    hitstopFrames--;
    camera.update(player, level.terrain.pixelWidth, level.terrain.pixelHeight);
    return;
  }

  const controlsLocked = (!seamlessTitleCard && titleCardTimer > 95) || gameState.actClear || player.dead;
  const bufferedJump = inp.jumpPressed || hitstopJumpBuffer;
  hitstopJumpBuffer = false;
  const effectiveInput = controlsLocked
    ? { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false }
    : { ...inp, jumpPressed: bufferedJump };

  // Super Sonic transformation check! (Sonic mid-air jump press with >= 3 Emeralds & >= 50 Rings)
  if (
    !controlsLocked &&
    player.character === 'sonic' &&
    !player.isSuper &&
    player.jumping &&
    effectiveInput.jumpPressed &&
    effectiveEmeralds() >= 3 &&
    gameState.rings >= 50
  ) {
    player.tryTransformSuper(gameState.rings, effectiveEmeralds());
  }

  const wasGrounded = player.grounded;
  const preStepYsp = player.ysp;
  player.step(effectiveInput, level.terrain);
  player.updateWater(level.waterLevelY, level.terrain);
  if (!wasGrounded && player.grounded && preStepYsp >= 4.2 && !player.underwater && !player.skimmingWater) {
    level.objects.spawnLandDust(player.x, player.y + player.heightRadius);
    level.objects.spawnBiomeBurst(player.x, player.y + player.heightRadius, level.biome, 5);
  }

  // Super Sonic ring drain (1/sec grounded, faster ~1.7/sec in active flight) + world-space star trail!
  if (player.isSuper && !player.dead && !gameState.actClear) {
    player.superRingTick--;
    if (player.superRingTick <= 0) {
      player.superRingTick = player.superFlying ? PHYS.SUPER_FLY_RING_TICKS : 60;
      if (gameState.rings > 0) {
        gameState.rings--;
      }
      if (gameState.rings <= 0) {
        player.isSuper = false;
        player.superFlying = false;
        player.superDashTimer = 0;
      }
    }
    // Keep flying Super Sonic inside the locked boss arena viewport ceiling
    if (player.superFlying && camera.arenaLocked) {
      const minY = camera.y + 24;
      if (player.y < minY) {
        player.y = minY;
        if (player.ysp < 0) player.ysp = 0;
      }
    }
    // Authentic S3&K world-space trailing golden sparkles
    const sparkleStep = player.superFlying ? (player.superDashTimer > 0 ? 2 : 5) : 9;
    if (player.superTransformTimer === 0 && tick % sparkleStep === 0) {
      level.objects.spawnSuperSparkle(
        player.x + (Math.random() - 0.5) * 16,
        player.y + (Math.random() - 0.5) * 16
      );
    }
  }

  if (sidekick && !player.dead) {
    sidekick.step(player, effectiveInput, level.terrain, gameState.actClear);
    sidekick.player.updateWater(level.waterLevelY, level.terrain);
    sidekick.player.airTimer = 1080; // Tails AI never drowns!
    if (sidekick.carryingLeader) {
      for (const sev of sidekick.player.events) {
        if (sev === 'flight' || sev === 'flight_tired') audio.play(sev);
      }
    }
  }

  if (!player.dead && player.y > level.terrain.pixelHeight + 32) {
    player.y = level.terrain.pixelHeight + 24;
    player.die();
  }

  if (!player.dead) {
    const pushInputDir: -1 | 0 | 1 =
      effectiveInput.right && !effectiveInput.left
        ? 1
        : effectiveInput.left && !effectiveInput.right
          ? -1
          : 0;
    level.objects.update(player, level.terrain, gameState, level.waterLevelY, sidekick?.player, pushInputDir);
    // Volcano Foundry Act 2: the climbing lava keeps the ground trembling
    if (level.objects.lavaRise?.state === 'rising' && tick % 30 === 0) camera.triggerShake(5);
  }

  for (const ev of player.events) {
    if (ev === 'death' || ev === 'drown') {
      audio.stopMusic();
      audio.play(ev);
    } else if (ev === 'spindash_rev') {
      audio.play('spindash_rev', 1.0 + player.spindashRev * 0.065);
    } else if (ev === 'drop_dash') {
      level.objects.spawnDropDashDust(player.x, player.y + player.heightRadius, player.facing);
      level.objects.spawnBiomeBurst(player.x, player.y + player.heightRadius, level.biome, 6);
      audio.play('drop_dash');
    } else if (ev === 'splash') {
      if (level.waterLevelY !== undefined) {
        level.objects.spawnWaterSplash(player.x, level.waterLevelY);
      }
      audio.play('splash');
    } else if (ev === 'lightning_jump') {
      level.objects.spawnLightningSparks(player.x, player.y);
      audio.play('lightning_jump');
    } else if (ev === 'skid') {
      if (tick % 4 === 0) {
        level.objects.spawnBiomeBurst(player.x, player.y + player.heightRadius, level.biome, 2);
      }
      if (tick - lastSkidSfxTick > 18) {
        audio.play('skid');
        lastSkidSfxTick = tick;
      }
    } else if (ev === 'super_fly') {
      level.objects.spawnSuperDashBurst(player.x, player.y);
      audio.play('dash_pad', 1.18);
    } else if (ev === 'super_dash') {
      if (gameState.rings > PHYS.SUPER_DASH_RING_COST) {
        gameState.rings -= PHYS.SUPER_DASH_RING_COST;
      } else {
        gameState.rings = 0;
        player.isSuper = false;
        player.superFlying = false;
        player.superDashTimer = 0;
      }
      level.objects.spawnSuperDashBurst(player.x, player.y);
      camera.triggerShake(6);
      audio.play('dash_pad', 1.38);
    } else if (ev === 'water_trail') {
      audio.play('water_trail');
    } else {
      audio.play(ev);
    }
  }

  for (const ev of level.objects.events) {
    if (ev === 'boss_start' && level.objects.boss) {
      const b = level.objects.boss;
      bossActive = true;
      camera.lockArena(b.arenaMinX, b.arenaMaxX, Math.max(0, b.homeY - 76));
      audio.setSpeedShoesRate(false);
      audio.playMusic('boss');
    } else if (ev === 'boss_hit') {
      hitstopFrames = 3;
      camera.triggerShake(8);
      audio.play('boss_hit');
    } else if (ev === 'explosion') {
      hitstopFrames = Math.max(hitstopFrames, 2);
      audio.play('explosion');
    } else if (ev === 'boss_explode') {
      camera.triggerShake(12);
      audio.play('boss_explode');
    } else if (ev === 'boss_defeated') {
      bossActive = false;
      camera.unlockArena();
      audio.playMusic(stageTrackFor(level));
    } else if (ev === 'giant_ring') {
      audio.play('giant_ring');
      audio.play('warp_enter');
      transitionTo(() => {
        specialStage.start(player.character, settings.emeralds);
        screen = 'special';
        audio.playMusic('special');
      }, 'white');
      return;
    } else if (ev === 'bonus_warp') {
      audio.play('warp_enter');
      transitionTo(() => {
        bonusStage.start(player.character);
        screen = 'bonus';
        audio.playMusic('bonus');
      }, 'white');
      return;
    } else if (ev === 'laser_beam') {
      camera.triggerShake(6);
      audio.play('lightning_jump');
    } else if (ev === 'boss_slam') {
      camera.triggerShake(12);
      audio.play('wall_break');
    } else if (ev === 'lava_rumble') {
      camera.triggerShake(50);
      audio.play('boss_explode');
    } else if (ev === 'bumper') {
      audio.play('bumper');
    } else if (ev === 'push') {
      audio.play('push');
    } else if (ev === 'act_clear') {
      bossActive = false;
      audio.setSpeedShoesRate(false);
      audio.playActClear();
      ghostRecorder.finishRunAndMaybeSave(gameState.timeFrames);
      const secs = Math.floor(gameState.timeFrames / 60);
      const timeBonus =
        secs < 30 ? 50000 : secs < 45 ? 10000 : secs < 60 ? 5000 : secs < 90 ? 4000 : secs < 120 ? 3000 : 1000;
      const ringBonus = gameState.rings * 100;
      actClearTally = {
        timer: 1,
        timeBonus,
        ringBonus,
        totalAdded: 0,
        done: false,
      };
    } else if (ev === 'wall_break' || ev === 'break_ledge') {
      if (ev === 'wall_break') hitstopFrames = Math.max(hitstopFrames, 2);
      camera.triggerShake(8);
      audio.play(ev);
    } else if (ev === 'extra_life') {
      oneUpTimer = 140;
      audio.play('extra_life');
    } else {
      audio.play(ev);
    }
  }

  if (!player.dead && !gameState.actClear && !bossActive) {
    audio.setSpeedShoesRate(player.speedShoesTimer > 0);
    const drowningDanger =
      player.underwater && !player.isSuper && player.shield !== 'bubble' && player.airTimer <= 600;
    if (drowningDanger) {
      if (audio.getTrack() !== 'drowning') audio.playMusic('drowning');
    } else if (player.isSuper) {
      if (audio.getTrack() !== 'super') audio.playMusic('super');
    } else if (player.invincibilityTimer > 0) {
      if (audio.getTrack() !== 'invincibility') audio.playMusic('invincibility');
    } else if (
      audio.getTrack() === 'invincibility' ||
      audio.getTrack() === 'super' ||
      audio.getTrack() === 'drowning'
    ) {
      audio.playMusic(stageTrackFor(level));
    }
  }

  if (player.dead) {
    currentAnim = animator.update(player, false);
    if (player.deathTimer >= 120) {
      gameState.lives--;
      if (gameState.lives <= 0) {
        gameOverTimer = 180;
        audio.playMusic('game_over');
      } else {
        respawnPlayer(false);
      }
    }
    return;
  }

  if (gameState.actClear && actClearTally) {
    actClearTally.timer++;
    // Wait for the ~1.6s celebration + overlay slide-in (95f delay + 30f slide) before ticking points!
    if (actClearTally.timer > 125 && !actClearTally.done) {
      // Pressing Jump or Enter during tally finishes the count instantaneously (without skipping the screen)!
      if (inp.startPressed || inp.jumpPressed) {
        const rem = actClearTally.timeBonus + actClearTally.ringBonus;
        actClearTally.timeBonus = 0;
        actClearTally.ringBonus = 0;
        actClearTally.totalAdded += rem;
        gameState.score += rem;
        actClearTally.done = true;
        audio.play('tally_done');
        if (!isCustomStage) {
          saveRecord(currentStageId, gameState.score, gameState.timeFrames);
          selectState.records = loadRecords();
        }
      } else {
        // Progressive acceleration: starts crisp (100/f), ramps smoothly up to 2500/f so huge bonuses finish fast!
        const elapsed = actClearTally.timer - 125;
        const step = elapsed < 24 ? 100 : elapsed < 48 ? 400 : elapsed < 72 ? 1000 : 2500;
        let ticked = false;
        if (actClearTally.timeBonus > 0) {
          const take = Math.min(step, actClearTally.timeBonus);
          actClearTally.timeBonus -= take;
          actClearTally.totalAdded += take;
          gameState.score += take;
          ticked = true;
        }
        if (actClearTally.ringBonus > 0) {
          const take = Math.min(step, actClearTally.ringBonus);
          actClearTally.ringBonus -= take;
          actClearTally.totalAdded += take;
          gameState.score += take;
          ticked = true;
        }
        if (ticked) {
          if (actClearTally.timer % 3 === 0) audio.play('tally_tick');
        } else {
          actClearTally.done = true;
          audio.play('tally_done');
          if (!isCustomStage) {
            saveRecord(currentStageId, gameState.score, gameState.timeFrames);
            selectState.records = loadRecords();
          }
        }
      }
    } else if (actClearTally.done && (inp.startPressed || inp.jumpPressed)) {
      audio.play('menu_confirm');
      if (returnToEditorAfterTest && customSourceTemplate) {
        transitionTo(() => openEditorOn(customSourceTemplate!, true));
      } else if (bossRushActive) {
        bossRushIndex++;
        if (bossRushIndex < BOSS_RUSH_STAGES.length) {
          const nextBossStage = BOSS_RUSH_STAGES[bossRushIndex];
          transitionTo(() => {
            startStage(nextBossStage, true, true);
            gameState.rings = Math.max(gameState.rings, 10);
          });
        } else {
          saveBestBossRush(bossRushFrames);
          bossRushActive = false;
          transitionTo(() => {
            endingTimer = 0;
            screen = 'ending';
            audio.playMusic(settings.emeralds >= 7 ? 'emerald' : 'act_clear', true);
          }, 'white');
        }
      } else if (!isCustomStage) {
        // Campaign order comes from the stage registry: Act 1 → Act 2 runs on seamlessly,
        // a new zone fades in, the last act (Orbital Fortress Act 2) leads to the ending.
        const step = nextCampaignStep(currentStageId);
        if (step.kind === 'seamless') {
          saveCampaignSave({ stageId: step.stage, score: gameState.score, lives: gameState.lives });
          startAct2Seamlessly(step.stage);
        } else if (step.kind === 'fade') {
          saveCampaignSave({ stageId: step.stage, score: gameState.score, lives: gameState.lives });
          transitionTo(() => startStage(step.stage, true));
        } else {
          clearCampaignSave();
          transitionTo(() => {
            endingTimer = 0;
            screen = 'ending';
            audio.playMusic(settings.emeralds >= 7 ? 'emerald' : 'act_clear', true);
          }, 'white');
        }
      } else {
        transitionTo(() => goToDataSelect());
      }
      return;
    }
  } else if (titleCardTimer <= 95) {
    gameState.timeFrames++;
    if (bossRushActive) bossRushFrames++;
    ghostRecorder.recordFrame(
      gameState.timeFrames,
      player.x,
      player.y,
      player.facing,
      currentAnim.sprite,
      currentAnim.frame
    );
  }

  currentAnim = animator.update(player, gameState.actClear);

  if ((player.speedShoesTimer > 0 || player.flameDashTimer > 0 || (player.isSuper && player.superTransformTimer === 0)) && tick % 2 === 0) {
    const isBall = player.rolling || player.jumping || player.spindashing;
    const ang = player.superFlying
      ? Math.max(-0.34, Math.min(0.34, player.ysp * 0.055)) * player.facing
      : !isBall && player.visualAngle > 8 && player.visualAngle < 248
        ? -byteAngleToRad(player.visualAngle)
        : 0;
    player.afterimages.push({
      x: player.x,
      y: player.y,
      facing: player.facing,
      sprite: currentAnim.sprite,
      frame: currentAnim.frame,
      angle: ang,
    });
    if (player.afterimages.length > 5) player.afterimages.shift();
  } else if (player.speedShoesTimer === 0 && player.flameDashTimer === 0 && !player.isSuper && player.afterimages.length > 0) {
    player.afterimages.shift();
  }

  camera.update(player, level.terrain.pixelWidth, level.terrain.pixelHeight);
}

function stepFixed(): void {
  tick++;
  // Un'attesa di tasto vale solo nella schermata TASTI (per esempio un link #level= la chiude).
  if (screen !== 'controls' && input.capturing) cancelKeyCapture();

  if (fadeState.phase === 'out') {
    fadeState.alpha += 0.08;
    if (fadeState.alpha >= 1) {
      fadeState.alpha = 1;
      fadeState.phase = 'in';
      const cb = fadeState.onMid;
      fadeState.onMid = undefined;
      cb?.();
    }
    return;
  } else if (fadeState.phase === 'in') {
    fadeState.alpha -= 0.08;
    if (fadeState.alpha <= 0) {
      fadeState.alpha = 0;
      fadeState.phase = 'none';
    }
  }

  if (screen === 'title') {
    stepTitle();
  } else if (screen === 'select') {
    stepSelect();
  } else if (screen === 'levelselect') {
    stepLevelSelect();
  } else if (screen === 'options') {
    stepOptions();
  } else if (screen === 'soundcheck') {
    stepSoundCheck();
  } else if (screen === 'controls') {
    stepControls();
  } else if (screen === 'editor') {
    editor?.step();
  } else if (screen === 'special') {
    stepSpecialStage();
  } else if (screen === 'bonus') {
    stepBonusStage();
  } else if (screen === 'ending') {
    stepEnding();
  } else {
    stepPlaying();
  }
}

let accumulator = 0;
let lastTime = performance.now();

// Scheda nascosta: musica ferma e pausa aperta; al ritorno nessun passo di recupero.
document.addEventListener('visibilitychange', () => {
  const hidden = document.visibilityState === 'hidden';
  audio.setPageHidden(hidden);
  if (hidden) {
    if (screen === 'playing' && canOpenPauseMenu() && !pauseState.active) {
      pauseState.active = true;
      pauseState.selectedIndex = 0;
    }
  } else {
    lastTime = performance.now();
    accumulator = 0;
  }
});

/** Ultimo errore del ciclo di gioco: finché è impostato si vede la schermata d'errore. */
let crashMessage: string | null = null;

function handleLoopError(err: unknown): void {
  console.error('[Sonic Engine] Errore nel ciclo di gioco:', err);
  crashMessage = err instanceof Error ? err.message : String(err);
  accumulator = 0;
  fadeState.phase = 'none';
  fadeState.alpha = 0;
  fadeState.onMid = undefined;
  pauseState.active = false;
  try {
    audio.setSpeedShoesRate(false);
    audio.stopMusic();
  } catch {
    // L'audio non deve impedire di mostrare l'errore.
  }
}

/** Invio, Salto o Pausa riportano al Data Select. */
function stepCrashScreen(): void {
  const inp = input.poll();
  if (!inp.startPressed && !inp.jumpPressed && !inp.pausePressed) return;
  crashMessage = null;
  if (screen === 'editor') editor?.close();
  bossActive = false;
  goToDataSelect();
}

function renderCrashScreen(message: string): void {
  const text = message.length > 64 ? `${message.slice(0, 61)}...` : message;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = '#040614';
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd820';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText('ERRORE DEL GIOCO', SCREEN_WIDTH / 2, 92);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '9px "Courier New", monospace';
  ctx.fillText(text, SCREEN_WIDTH / 2, 116);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('INVIO, SALTO O PAUSA: TORNA AL MENU', SCREEN_WIDTH / 2, 144);
  ctx.restore();
}

function frame(now: number): void {
  // Il frame successivo si prenota per primo: un errore qui sotto non deve fermare il gioco.
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;

  try {
    if (crashMessage !== null) {
      stepCrashScreen();
    } else {
      accumulator += dt;
      while (accumulator >= FIXED_DT) {
        stepFixed();
        accumulator -= FIXED_DT;
      }
    }
    if (crashMessage !== null) renderCrashScreen(crashMessage);
    else renderScreen();
  } catch (err) {
    handleLoopError(err);
    renderCrashScreen(crashMessage ?? '');
  }
}

function renderScreen(): void {
  if (screen === 'title') {
    renderer.renderTitleScreen(ctx, tick, titleIntroTimer, selectState.heroChoice, audio.isSuspended());
  } else if (screen === 'select') {
    renderer.renderSelectScreen(ctx, tick, selectState);
  } else if (screen === 'levelselect') {
    renderer.renderLevelSelect(ctx, tick, levelSelectState);
  } else if (screen === 'options') {
    renderer.renderOptionsScreen(ctx, tick, optionsState);
  } else if (screen === 'controls') {
    renderer.renderControls(ctx, tick, controlsState, keyBindings);
  } else if (screen === 'soundcheck') {
    const playing = audio.getTrack();
    renderer.renderSoundCheck(ctx, tick, {
      state: soundCheckState,
      music: soundCheckMusic,
      sfx: soundCheckSfx,
      playingTrack: playing === 'none' ? null : playing,
      trackStatus: (id) => audio.trackStatus(id as MusicTrack),
      trackDuration: (id) => audio.trackDuration(id as MusicTrack),
      sfxDuration: (id) => audio.sfxDuration(id),
      levels: soundCheckLevels,
      audioActive: audio.getLevels(soundCheckLevels),
      muted: audio.muted,
    });
  } else if (screen === 'editor' && !editor) {
    ctx.fillStyle = '#040614';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    atlas.drawSmallText(ctx, 'CARICAMENTO EDITOR...', SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 - 4, '#a8c8f8', 'center');
  } else if (screen === 'editor' && editor) {
    renderer.renderEditorWorld(
      ctx,
      editor.level,
      editor.camX,
      editor.camY,
      tick,
      heroChoiceToChar(selectState.heroChoice)
    );
    editor.renderOverlay(ctx, atlas, tick);
  } else if (screen === 'special') {
    specialStage.render(ctx, atlas, tick);
  } else if (screen === 'bonus') {
    bonusStage.render(ctx, atlas);
  } else if (screen === 'ending') {
    renderer.renderEndingScreen(
      ctx,
      tick,
      heroChoiceToChar(selectState.heroChoice),
      gameState.score,
      settings.emeralds
    );
  } else {
    const ghostSample = settings.timeAttackGhost
      ? ghostRecorder.getPlaybackSample(gameState.timeFrames)
      : null;
    renderer.render(
      ctx,
      level.terrain,
      player,
      currentAnim,
      level.objects,
      camera,
      tick,
      gameState.score,
      gameState.rings,
      gameState.lives,
      gameState.timeFrames,
      level.actNumber,
      level.zoneName,
      level.theme ?? (level.actNumber === 2 ? 'sunset' : 'morning'),
      level.biome ?? 'emerald',
      level.waterLevelY,
      sidekick ? { player: sidekick.player, anim: sidekick.currentAnim } : null,
      ghostSample,
      effectiveEmeralds(),
      titleCardTimer,
      actClearTally,
      gameOverTimer,
      pauseState,
      audio.muted,
      oneUpTimer,
      settings.debugMode,
      seamlessTitleCard,
      bossRushActive ? { index: bossRushIndex, total: BOSS_RUSH_STAGES.length, frames: bossRushFrames } : null
    );
  }

  if (fadeState.phase !== 'none') {
    renderer.renderFadeOverlay(ctx, fadeState.alpha, fadeState.color);
  }
}

// Auto-load shared custom level if URL contains `#level=<code>`!
async function checkSharedLevelHash(): Promise<void> {
  if (screen === 'editor') return;
  const hash = window.location.hash;
  if (!hash.startsWith('#level=')) return;
  const code = hash.slice('#level='.length);
  if (!code) return;
  const parsed = await decodeLevelFromShareCode(code);
  if (!parsed) {
    console.warn('[Sonic Engine] Link #level= non valido: livello ignorato.');
    return;
  }
  try {
    const sharedLevel = deserializeLevel(parsed);
    returnToEditorAfterTest = false;
    startCustomStage(sharedLevel);
  } catch (err) {
    console.warn('[Sonic Engine] Il livello del link non si carica:', err);
  }
}
void checkSharedLevelHash();
window.addEventListener('hashchange', () => {
  void checkSharedLevelHash();
});

requestAnimationFrame(frame);
