import { SonicAnimName, SonicAnimator } from './engine/animator';
import { FIXED_DT, SCREEN_HEIGHT, SCREEN_WIDTH } from './engine/constants';
import {
  FrameInterpolator,
  type Positioned,
  RefreshMeter,
  bonusHero,
  bonusStageTargets,
  counterView,
  movingObjectTargets,
  pointView,
  specialStageTargets,
} from './engine/frameInterp';
import { Player } from './engine/player';
import { MusicTrack, SoundManager } from './game/audio';
import { BonusStage } from './game/bonusStage';
import type { LevelEditor } from './game/editor';
import { bindFullscreenButtons, toggleFullscreen } from './game/fullscreen';
import { LazyLoader } from './game/lazyLoad';
import { loadRecords, runResults, saveRecord, type RunResults } from './game/runRecords';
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
  Player2Keys,
  accessibility,
  heroBindingsBeside,
  keyHintText,
  loadBindings,
  loadPlayer2Keys,
  onSystemReducedMotionChange,
  player2HintText,
  saveBindings,
  savePlayer2Keys,
  systemPrefersReducedMotion,
} from './game/accessibility';
import {
  activateControlsRow,
  activatePlayer2Row,
  captureControlsKey,
  capturePlayer2Key,
  controlsRowAt,
  controlsTabAt,
  createControlsState,
  moveControls,
  showControlsPage,
  tickControls,
} from './game/controlsScreen';
import { SpecialStage } from './game/specialStage';
import { type RunStart, runStart, StageSim } from './game/stageSim';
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
import { INTRO_END, INTRO_FLASH, LOAD_WAIT_MAX, MENU_SPRITES, SPLASH_SPRITES, nextIntroFrame, titleSprites } from './game/loadOrder';
import { heroRoll, heroTilt } from './gfx/heroRollArt';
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
  heroChoiceToChar,
  fitLevelSelectScroll,
  levelSelectRowY,
} from './gfx/renderer';

const SETTINGS_KEY = 'sonic3_settings_v2';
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
  /** Coyote time e buffer del salto (aggiunte moderne, attive di serie). */
  coyote: boolean;
  jumpBuffer: boolean;
  timeAttackGhost: boolean;
  crtScanlines: boolean;
  aspect43: boolean;
  debugMode: boolean;
  emeralds: number;
  /** «Riduci lampi e scossoni»; null = segue l'impostazione del sistema. */
  reduceFlashes: boolean | null;
}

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
        coyote: p.coyote !== undefined ? Boolean(p.coyote) : true,
        jumpBuffer: p.jumpBuffer !== undefined ? Boolean(p.jumpBuffer) : true,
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
    coyote: true,
    jumpBuffer: true,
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

const settings = loadSettings();
// Prima la schermata d'apertura, poi i menu, poi tutto il resto (vedi loadOrder.ts)
const atlas = createSpriteAtlas([titleSprites(settings.heroChoice), MENU_SPRITES]);
const renderer = new PixelRenderer(atlas);
const audio = new SoundManager();
// I suoni pesano il doppio delle immagini: la musica aspetta la schermata d'apertura e gli effetti tutte le immagini, ma
// non oltre l'attesa massima
const waitedEnough = new Promise((done) => setTimeout(done, (LOAD_WAIT_MAX / 60) * 1000));
audio.downloadsAfter = { music: Promise.race([atlas.firstSettled, waitedEnough]), sfx: Promise.race([atlas.settled, waitedEnough]) };
const input = new InputManager();
const ghostRecorder = new GhostRecorder();
let results: RunResults = { practice: true, stage: null, ghost: null };
const specialStage = new SpecialStage();
const bonusStage = new BonusStage();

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
/** Fotogrammi passati ad aspettare le immagini: nell'introduzione e a schermo nero fra due schermate. */
let loadWait = 0;
/** La barra di caricamento compare solo se l'attesa si sente (un terzo di secondo). */
const loadingShown = (names: readonly string[]): number | null => (loadWait > 20 ? atlas.progress(names) : null);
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
  coyote: settings.coyote,
  jumpBuffer: settings.jumpBuffer,
  timeAttackGhost: settings.timeAttackGhost,
  crtScanlines: settings.crtScanlines,
  aspect43: settings.aspect43,
  debugMode: settings.debugMode,
  reduceFlashes: false,
};

const fadeState: {
  phase: 'none' | 'out' | 'in';
  alpha: number;
  color: 'black' | 'white';
  onMid?: () => void;
  /** Le immagini che servono alla schermata nuova; null: tutte. */
  needs: readonly string[] | null;
} = {
  phase: 'none',
  alpha: 0,
  color: 'black',
  needs: null,
};

function transitionTo(action: () => void, color: 'black' | 'white' = 'black', needs: readonly string[] | null = null): void {
  if (fadeState.phase === 'out') return;
  fadeState.needs = needs;
  loadWait = 0;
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
/** Il livello in prova è partito dal cursore o da un segnapunti dell'editor, non dal suo inizio (vedi `runStart`). */
let playtestFromPoint = false;

function stageTrackFor(lvl: LevelData): MusicTrack {
  return musicForBiome(lvl.biome, lvl.actNumber, lvl.theme);
}

/** Un Act pronto prima di cominciare: ci sono sempre un livello e un eroe, anche nei menu. */
function idleStageSim(): StageSim {
  const level = buildStage('act1');
  const player = new Player(level.spawnX, level.spawnY, heroChoiceToChar(selectState.heroChoice));
  return new StageSim({ level, player, emeralds: effectiveEmeralds });
}

/**
 * L'Act in corso senza grafica né suono: livello, eroe, Tails, camera e punteggio stanno solo qui (`sim.level`,
 * `sim.player`…). Intorno ci sono menu, suoni e disegno. Cambiando Act `sim` è un oggetto nuovo: chi aspetta (le
 * funzioni passate a `transitionTo`) lo rilegga, senza tenersi le sue parti.
 */
let sim = idleStageSim();
const animator = new SonicAnimator();
let currentAnim: { sprite: SonicAnimName; frame: number } = { sprite: 'spr_sonic_idle', frame: 0 };

/** «Riduci lampi e scossoni»: la scelta del giocatore o, se non l'ha mai fatta, quella del sistema. */
function applyAccessibility(): void {
  accessibility.reduceFlashes = settings.reduceFlashes ?? systemPrefersReducedMotion();
  optionsState.reduceFlashes = accessibility.reduceFlashes;
  const { camera } = sim;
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

let titleCardTimer = 0;
let seamlessTitleCard = false;
let gameOverTimer = 0;
let oneUpTimer = 0;
let actClearTally: ActClearTallyState | null = null;
const pauseState: PauseMenuState = { active: false, selectedIndex: 0 };
let tick = 0;
let lastSkidSfxTick = -30;
/** Il tasto R arriva fuori dal passo fisso: lo registriamo e lo applica `stepPlaying`. */
let respawnRequested = false;

// Nemici e gimmick di esempio della Plugin API: prima dell'editor, così compaiono nella tavolozza.
registerBuiltinPlugins();
// Gioco offline (solo nella versione pubblicata).
// Dopo le immagini: la copia offline scarica tutto il gioco, e prima toglierebbe la rete alla schermata d'apertura.
void atlas.settled.then(registerOfflineSupport);

/**
 * L'editor si scarica solo la prima volta che serve (è un file a parte): il gioco parte più leggero.
 * Finché non è pronto la sua schermata mostra «CARICAMENTO EDITOR». Due aperture mentre si scarica fanno un solo
 * scaricamento, e se nel frattempo si è usciti dall'editor non si apre più (vedi LazyLoader).
 */
let editor: LevelEditor | null = null;
const editorLoader = new LazyLoader<LevelEditor>(() =>
  import('./game/editor').then(({ LevelEditor: Editor }) => {
    const created: LevelEditor = new Editor(canvas, {
      onPlaytest: (editedLevel, fromPoint) => {
        created.close();
        returnToEditorAfterTest = true;
        startCustomStage(editedLevel, fromPoint);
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

/** Come si arriva a un Act: di serie una partita nuova. */
interface StageEntry {
  /** Punteggio e vite con cui si continua. */
  progress?: { score: number; lives: number };
  /** L'Act dopo della stessa partita: l'eroe tiene scudo e potenziamenti. */
  keepPowers?: boolean;
  atBoss?: boolean;
  practice?: boolean;
}

/** L'Act dopo della partita in corso. */
const continuing = (): StageEntry => ({ progress: sim.state, keepPowers: true, practice: results.practice });

function startStage(stageId: BuiltInStageId, entry: StageEntry = {}): void {
  editor?.close();
  isCustomStage = false;
  customSourceTemplate = null;
  returnToEditorAfterTest = false;
  playtestFromPoint = false;
  currentStageId = stageId;
  const level = buildStage(stageId);
  currentStartAtBoss = Boolean(entry.atBoss) && moveSpawnToBoss(level);
  beginStageCommon(level, entry);
}

function startCustomStage(customLevel: LevelData, fromPoint = false): void {
  editor?.close();
  playtestFromPoint = fromPoint;
  superTestRun = false;
  bossRushActive = false;
  currentStartAtBoss = false;
  isCustomStage = true;
  customSourceTemplate = cloneLevelData(customLevel);
  beginStageCommon(cloneLevelData(customLevel));
}

function startBossRush(): void {
  superTestRun = false;
  bossRushActive = true;
  bossRushIndex = 0;
  bossRushFrames = 0;
  startStage(BOSS_RUSH_STAGES[0], { atBoss: true });
}

/** Anelli e protezione della partita in corso, uguali alla partenza e a ogni rinascita. */
function currentRunStart(): RunStart {
  return runStart({ superTest: superTestRun, bossRush: bossRushActive, fromPoint: playtestFromPoint });
}

/** Passa all'Act dato (`sim` diventa quello nuovo) e rimette da capo cartello del titolo, pausa e conteggi. */
function enterAct(level: LevelData, entry: StageEntry, running: boolean): void {
  const character = heroChoiceToChar(selectState.heroChoice);
  sim = sim.nextAct(level, {
    character,
    sidekick: selectState.heroChoice === 'sonic_tails',
    start: running ? undefined : currentRunStart(),
    progress: entry.progress,
    keepPowers: entry.keepPowers,
    running,
  });
  applyHeroOptions();
  animator.reset();
  actClearTally = null;
  pauseState.active = false;
  pauseState.selectedIndex = 0;
  respawnRequested = false;
  gameOverTimer = 0;
  oneUpTimer = 0;
  seamlessTitleCard = running;
  titleCardTimer = 130;
  results = runResults(isCustomStage ? level : currentStageId, {
    practice: entry.practice,
    atBoss: currentStartAtBoss,
    bossRush: bossRushActive,
    superTest: superTestRun,
    editor: returnToEditorAfterTest,
    fromPoint: playtestFromPoint,
  });
  ghostRecorder.startRun(results.ghost, character);
  screen = 'playing';
}

function beginStageCommon(level: LevelData, entry: StageEntry = {}): void {
  enterAct(level, entry, false);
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
  isCustomStage = false;
  customSourceTemplate = null;
  returnToEditorAfterTest = false;
  currentStageId = nextStageId;
  currentStartAtBoss = false;
  enterAct(buildStage(nextStageId), continuing(), true);

  const track = stageTrackFor(sim.level);
  audio.setSpeedShoesRate(false);
  audio.playMusic(track);
}

function openEditorOn(
  source?: LevelData,
  fromPlaytest = false,
  campaignStageId: BuiltInStageId | null = null
): void {
  pauseState.active = false;
  sim.bossActive = false;
  bossRushActive = false;
  screen = 'editor';
  audio.setSpeedShoesRate(false);
  editorLoader.request(
    (ed) => ed.open(source, { fromPlaytest, campaignStageId }),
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
  const stageId = !isCustomStage && !bossRushActive ? currentStageId : null;
  openEditorOn(stageId ? buildStage(stageId) : (template ?? sim.level), template !== null && returnToEditorAfterTest, stageId);
}

function respawnPlayer(fullReset = false): void {
  if (screen !== 'playing') return;
  if (fullReset) {
    if (bossRushActive) {
      startBossRush();
    } else if (isCustomStage && customSourceTemplate) {
      startCustomStage(customSourceTemplate, playtestFromPoint);
    } else {
      startStage(currentStageId, { atBoss: currentStartAtBoss, practice: results.practice });
    }
    return;
  }
  pauseState.active = false;
  applyHeroOptions();
  const start = currentRunStart();
  sim.respawn(start.rings, start.invulnFrames);
  animator.reset();
  audio.setSpeedShoesRate(false);
  audio.playMusic(stageTrackFor(sim.level));
}

function desiredInitialTrackForScreen(): MusicTrack {
  if (screen === 'playing') return stageTrackFor(sim.level);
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
    if (titleIntroTimer < INTRO_END) {
      skipIntro();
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
    }, 'black', MENU_SPRITES);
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
    const tab = controlsTabAt(cx, cy);
    if (tab && showControlsPage(controlsState, tab)) audio.play('menu_move');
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
      transitionTo(() => startStage(save.stageId, { progress: save }));
    } else {
      transitionTo(() => {
        clearCampaignSave();
        startStage('act1');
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
    transitionTo(() => startStage(target));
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

/** Salta l'introduzione; se la schermata d'apertura non è ancora arrivata, va al punto in cui la si aspetta. */
function skipIntro(): void {
  titleIntroTimer = atlas.progress(titleSprites(selectState.heroChoice)) === 1 ? INTRO_END + 2 : INTRO_FLASH - 1;
}

function stepTitle(): void {
  if (titleIntroTimer < INTRO_END) {
    const frame = titleIntroTimer;
    titleIntroTimer = nextIntroFrame(frame, atlas.progress(SPLASH_SPRITES) === 1, atlas.progress(titleSprites(selectState.heroChoice)) === 1, loadWait);
    if (titleIntroTimer === frame) loadWait++;
  } else titleIntroTimer++;
  const inp = input.poll();
  if (gamepadEl) {
    gamepadEl.textContent = input.gamepadConnected ? 'Gamepad: CONNESSO' : 'Gamepad: pronto';
  }
  if (titleIntroTimer < INTRO_END) {
    if (inp.startPressed) {
      audio.unlock('title');
      skipIntro();
    }
    return;
  }
  if (inp.levelSelectPressed) {
    audio.unlock('select');
    audio.play('menu_confirm');
    openLevelSelect('title');
    return;
  }
  if (inp.leftRepeat) cycleHero(-1);
  if (inp.rightRepeat) cycleHero(1);
  if (inp.startPressed && titleIntroTimer > 58) {
    audio.unlock('select');
    audio.play('menu_confirm');
    transitionTo(() => {
      selectState.hasCustomLevel = hasCustomLevelInStorage();
      selectState.records = loadRecords();
      selectState.emeralds = settings.emeralds;
      screen = 'select';
      audio.playMusic('select');
    }, 'black', MENU_SPRITES);
  }
}

function stepSelect(): void {
  const inp = input.poll();
  if (gamepadEl) {
    gamepadEl.textContent = input.gamepadConnected ? 'Gamepad: CONNESSO' : 'Gamepad: pronto';
  }
  if (inp.leftRepeat) {
    selectState.selectedSlot = (selectState.selectedSlot + 4) % 5;
    audio.play('menu_move');
  } else if (inp.rightRepeat) {
    selectState.selectedSlot = (selectState.selectedSlot + 1) % 5;
    audio.play('menu_move');
  }

  if (inp.upRepeat || inp.downRepeat) {
    const dir: 1 | -1 = inp.downRepeat ? 1 : -1;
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
  sim.bossActive = false;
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
    transitionTo(() => startStage(id, { atBoss }));
    return;
  }
  const charId = heroChoiceToChar(selectState.heroChoice);
  audio.play('warp_enter');
  transitionTo(() => {
    sim.player.character = charId;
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
  if (inp.upRepeat) {
    levelSelectState.index = (levelSelectState.index + n - 1) % n;
    audio.play('menu_move');
  } else if (inp.downRepeat) {
    levelSelectState.index = (levelSelectState.index + 1) % n;
    audio.play('menu_move');
  }
  levelSelectState.scroll = fitLevelSelectScroll(levelSelectState.index, levelSelectState.scroll);
  const row = LEVEL_SELECT_ROWS[levelSelectState.index];
  if (inp.leftRepeat) changeLevelSelectRow(row, -1);
  else if (inp.rightRepeat) changeLevelSelectRow(row, 1);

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
  if (inp.upRepeat) {
    optionsState.selectedIndex = (optionsState.selectedIndex + totalRows - 1) % totalRows;
    audio.play('menu_move');
  } else if (inp.downRepeat) {
    optionsState.selectedIndex = (optionsState.selectedIndex + 1) % totalRows;
    audio.play('menu_move');
  }

  const current = OPTIONS_ROWS[optionsState.selectedIndex];
  if (inp.rightRepeat) adjustOption(current, 1);
  else if (inp.leftRepeat) adjustOption(current, -1);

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

/** Le abilità e gli aiuti scelti nelle Opzioni, sull'eroe. */
function applyHeroOptions(): void {
  const { player } = sim;
  player.dropDashEnabled = settings.dropDash;
  player.peelOutEnabled = settings.peelOut;
  player.coyoteEnabled = settings.coyote;
  player.jumpBufferEnabled = settings.jumpBuffer;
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
    applyHeroOptions();
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'peelOut') {
    optionsState.peelOut = !optionsState.peelOut;
    settings.peelOut = optionsState.peelOut;
    applyHeroOptions();
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'coyote') {
    optionsState.coyote = !optionsState.coyote;
    settings.coyote = optionsState.coyote;
    applyHeroOptions();
    saveSettings(settings);
    audio.play('menu_move');
  } else if (row === 'jumpBuffer') {
    optionsState.jumpBuffer = !optionsState.jumpBuffer;
    settings.jumpBuffer = optionsState.jumpBuffer;
    applyHeroOptions();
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
let player2Keys: Player2Keys = loadPlayer2Keys(keyBindings);
input.setPlayer2Keys(player2Keys);
updateKeyHints();

/** Le scritte dei comandi sotto lo schermo seguono la mappatura dei tasti. */
function updateKeyHints(): void {
  const duo = player2Keys.enabled;
  const text = keyHintText(duo ? heroBindingsBeside(keyBindings, player2Keys) : keyBindings);
  const tails = document.getElementById('keyhint-tails');
  if (tails) {
    tails.hidden = !duo;
    tails.querySelector('b')!.textContent = player2HintText(player2Keys);
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-keyhint]')) {
    const key = el.dataset.keyhint as keyof typeof text;
    if (key in text) el.textContent = text[key];
  }
}

function setPlayer2Keys(next: Player2Keys): void {
  player2Keys = next;
  input.setPlayer2Keys(next);
  savePlayer2Keys(next);
  updateKeyHints();
}

function setKeyBindings(next: KeyBindings): void {
  keyBindings = next;
  input.setBindings(next);
  saveBindings(next);
  updateKeyHints();
}

function openControls(): void {
  audio.play('menu_confirm');
  controlsState.page = 'hero';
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
  if (controlsState.page === 'tails') {
    activatePlayer2Controls();
    return;
  }
  const res = activateControlsRow(controlsState, player2Keys);
  if (res.kind === 'back') {
    leaveControls();
  } else if (res.kind === 'reset') {
    if (res.bindings) setKeyBindings(res.bindings);
    if (res.player2) setPlayer2Keys(res.player2);
    audio.play('menu_confirm');
  } else {
    audio.play('menu_move');
    input.captureNextKey((code) => {
      const next = captureControlsKey(controlsState, keyBindings, code, player2Keys);
      if (next) {
        setKeyBindings(next);
        audio.play('menu_confirm');
      } else {
        audio.play('menu_move');
      }
    });
  }
}

/** Invio nella pagina di Tails. */
function activatePlayer2Controls(): void {
  const res = activatePlayer2Row(controlsState, player2Keys, keyBindings);
  if (res.kind === 'back') {
    leaveControls();
  } else if (res.kind === 'capture') {
    audio.play('menu_move');
    input.captureNextKey((code) => {
      const next = capturePlayer2Key(controlsState, player2Keys, keyBindings, code);
      if (next) setPlayer2Keys(next);
      audio.play(next ? 'menu_confirm' : 'menu_move');
    });
  } else {
    if (res.player2) setPlayer2Keys(res.player2);
    audio.play(res.player2 ? 'menu_confirm' : 'menu_move');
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
  if (inp.upRepeat) {
    moveControls(controlsState, -1);
    audio.play('menu_move');
  } else if (inp.downRepeat) {
    moveControls(controlsState, 1);
    audio.play('menu_move');
  } else if (inp.leftPressed || inp.rightPressed) {
    if (showControlsPage(controlsState, inp.rightPressed ? 'tails' : 'hero')) audio.play('menu_move');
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
  if (inp.upRepeat) moveSoundCheck(st, total, -1);
  else if (inp.downRepeat) moveSoundCheck(st, total, 1);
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
        if (!superTestRun && (extraStageFromLevelSelect || !results.practice)) {
          settings.emeralds = Math.min(7, settings.emeralds + 1);
          selectState.emeralds = settings.emeralds;
          saveSettings(settings);
        }
        sim.state.rings += 50;
        sim.state.score += 2000;
      }
      if (extraStageFromLevelSelect) {
        extraStageFromLevelSelect = false;
        openLevelSelect(levelSelectReturn);
        return;
      }
      screen = 'playing';
      audio.playMusic(stageTrackFor(sim.level));
    }, 'white');
  }
}

function stepBonusStage(): void {
  const inp = input.poll();
  if (inp.pausePressed && !bonusStage.clearing) {
    bonusStage.timerFrames = 0;
  }
  bonusStage.step(inp);
  for (const t of bonusStage.trail) frameInterp.bornAt(t, bonusHero(bonusStage));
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
      const { level, player, camera, state } = sim;
      state.rings += res.ringsEarned;
      state.score += res.ringsEarned * 10;
      if (res.shieldWon) {
        player.shield = res.shieldWon;
      }
      player.x = state.respawnX;
      player.y = state.respawnY;
      player.xsp = 0;
      player.ysp = 0;
      player.gsp = 0;
      player.grounded = true;
      camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight, level.objects.cameraZones);
      screen = 'playing';
      audio.playMusic(stageTrackFor(sim.level));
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
  return !sim.state.actClear && !sim.player.dead && gameOverTimer === 0 && titleCardTimer <= 95;
}

function stepPlaying(): void {
  // La tastiera si divide solo mentre si gioca: in pausa e a fine partita ogni tasto serve a scegliere
  input.playingDuo = sim.sidekick !== null && !pauseState.active && gameOverTimer === 0;
  const inp = input.poll();
  input.playingDuo = false;
  // Validi per questo passo: chi cambia Act più sotto (`startStage`, `respawnPlayer`…) esce subito dopo.
  const { level, player, sidekick, state } = sim;

  if (gamepadEl) {
    gamepadEl.textContent = !input.gamepadConnected
      ? 'Gamepad: pronto'
      : sidekick && input.secondGamepadConnected
        ? 'Gamepad: 2 CONNESSI (il secondo guida Tails)'
        : 'Gamepad: CONNESSO';
  }

  // Da morti o durante il Game Over, R non salva la vita: la morte fa il suo corso.
  const wantsRespawn = respawnRequested;
  respawnRequested = false;
  if (wantsRespawn && !pauseState.active && !player.dead && gameOverTimer === 0) {
    respawnPlayer(state.actClear);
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
    if (inp.upRepeat) {
      pauseState.selectedIndex = (pauseState.selectedIndex + n - 1) % n;
      audio.play('menu_move');
    } else if (inp.downRepeat) {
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
      sim.bossActive = false;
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
      sim.bossActive = false;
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

  // Il passo di gioco vero e proprio (eroe, Tails, oggetti, camera) sta in StageSim; qui suoni, musica e schermate.
  const locked = !seamlessTitleCard && titleCardTimer > 95;
  // Il secondo gamepad, o i tasti di Tails, guidano Tails
  input.playingDuo = sidekick !== null;
  const p2Input = sidekick ? input.pollPlayer2() : undefined;
  input.playingDuo = false;
  const result = sim.step(inp, locked, p2Input);
  if (result === 'hitstop') return;
  for (const cue of sim.cues) {
    if (cue.kind === 'sfx') {
      audio.play(cue.name, cue.rate);
    } else if (cue.kind === 'skid') {
      if (tick - lastSkidSfxTick > 18) {
        audio.play('skid');
        lastSkidSfxTick = tick;
      }
    } else if (cue.kind === 'death') {
      audio.stopMusic();
      audio.play(cue.name);
    } else if (cue.kind === 'boss_start') {
      audio.setSpeedShoesRate(false);
      audio.playMusic('boss');
    } else if (cue.kind === 'boss_defeated') {
      audio.playMusic(stageTrackFor(level));
    } else if (cue.kind === 'act_clear') {
      audio.setSpeedShoesRate(false);
      audio.playActClear();
      ghostRecorder.finishRunAndMaybeSave(state.timeFrames);
      const secs = Math.floor(state.timeFrames / 60);
      const timeBonus =
        secs < 30 ? 50000 : secs < 45 ? 10000 : secs < 60 ? 5000 : secs < 90 ? 4000 : secs < 120 ? 3000 : 1000;
      const ringBonus = state.rings * 100;
      actClearTally = {
        timer: 1,
        timeBonus,
        ringBonus,
        totalAdded: 0,
        done: false,
      };
    } else if (cue.kind === 'extra_life') {
      oneUpTimer = 140;
      audio.play('extra_life');
    } else if (cue.kind === 'warp') {
      if (cue.to === 'special') {
        transitionTo(() => {
          specialStage.start(sim.player.character, settings.emeralds);
          screen = 'special';
          audio.playMusic('special');
        }, 'white');
      } else {
        transitionTo(() => {
          bonusStage.start(sim.player.character);
          screen = 'bonus';
          audio.playMusic('bonus');
        }, 'white');
      }
      return;
    }
  }

  if (!player.dead && !state.actClear && !sim.bossActive) {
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
      state.lives--;
      if (state.lives <= 0) {
        gameOverTimer = 180;
        audio.playMusic('game_over');
      } else {
        respawnPlayer(false);
      }
    }
    return;
  }

  let recording = false;
  if (state.actClear && actClearTally) {
    actClearTally.timer++;
    // Wait for the ~1.6s celebration + overlay slide-in (95f delay + 30f slide) before ticking points!
    if (actClearTally.timer > 125 && !actClearTally.done) {
      // Pressing Jump or Enter during tally finishes the count instantaneously (without skipping the screen)!
      if (inp.startPressed || inp.jumpPressed) {
        const rem = actClearTally.timeBonus + actClearTally.ringBonus;
        actClearTally.timeBonus = 0;
        actClearTally.ringBonus = 0;
        actClearTally.totalAdded += rem;
        state.score += rem;
        actClearTally.done = true;
      } else {
        // Progressive acceleration: starts crisp (100/f), ramps smoothly up to 2500/f so huge bonuses finish fast!
        const elapsed = actClearTally.timer - 125;
        const step = elapsed < 24 ? 100 : elapsed < 48 ? 400 : elapsed < 72 ? 1000 : 2500;
        let ticked = false;
        if (actClearTally.timeBonus > 0) {
          const take = Math.min(step, actClearTally.timeBonus);
          actClearTally.timeBonus -= take;
          actClearTally.totalAdded += take;
          state.score += take;
          ticked = true;
        }
        if (actClearTally.ringBonus > 0) {
          const take = Math.min(step, actClearTally.ringBonus);
          actClearTally.ringBonus -= take;
          actClearTally.totalAdded += take;
          state.score += take;
          ticked = true;
        }
        if (ticked) {
          if (actClearTally.timer % 3 === 0) audio.play('tally_tick');
        } else {
          actClearTally.done = true;
        }
      }
      if (actClearTally.done) {
        audio.play('tally_done');
        if (results.stage !== null) {
          saveRecord(results.stage, state.score, state.timeFrames);
          selectState.records = loadRecords();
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
          transitionTo(() => startStage(nextBossStage, { ...continuing(), atBoss: true }));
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
        if (results.stage !== null) {
          if (step.kind === 'ending') clearCampaignSave();
          else saveCampaignSave({ stageId: step.stage, score: state.score, lives: state.lives });
        }
        if (step.kind === 'seamless') {
          startAct2Seamlessly(step.stage);
        } else if (step.kind === 'fade') {
          transitionTo(() => startStage(step.stage, continuing()));
        } else {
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
    state.timeFrames++;
    if (bossRushActive) bossRushFrames++;
    recording = true;
  }

  currentAnim = animator.update(player, state.actClear);

  // Dopo l'animazione: posa e inclinazione sono dello stesso fotogramma
  if (recording) {
    ghostRecorder.recordFrame(
      state.timeFrames,
      player.x,
      player.y,
      player.facing,
      currentAnim.sprite,
      currentAnim.frame,
      heroTilt(player),
      heroRoll(player)
    );
  }

  if ((player.speedShoesTimer > 0 || player.flameDashTimer > 0 || (player.isSuper && player.superTransformTimer === 0)) && tick % 2 === 0) {
    const ghost = {
      x: player.x,
      y: player.y,
      facing: player.facing,
      sprite: currentAnim.sprite,
      frame: currentAnim.frame,
      angle: heroTilt(player),
      roll: heroRoll(player),
    };
    player.afterimages.push(ghost);
    frameInterp.bornAt(ghost, player);
    if (player.afterimages.length > 5) player.afterimages.shift();
  } else if (player.speedShoesTimer === 0 && player.flameDashTimer === 0 && !player.isSuper && player.afterimages.length > 0) {
    player.afterimages.shift();
  }
}

function stepFixed(): void {
  tick++;
  // Un'attesa di tasto vale solo nella schermata TASTI (per esempio un link #level= la chiude).
  if (screen !== 'controls' && input.capturing) cancelKeyCapture();

  if (fadeState.phase === 'out') {
    fadeState.alpha += 0.08;
    if (fadeState.alpha >= 1) {
      fadeState.alpha = 1;
      // Con la rete lenta si aspetta qui, a schermo coperto, che arrivino le immagini della schermata nuova
      if ((fadeState.needs ? atlas.progress(fadeState.needs) < 1 : !atlas.ready) && ++loadWait < LOAD_WAIT_MAX) return;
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
    editor?.step(input.touchPad);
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
/** Frequenza dello schermo e posizioni del passo prima, per il disegno interpolato oltre 60 Hz. */
const refreshMeter = new RefreshMeter();
const frameInterp = new FrameInterpolator();
/** I contatori che muovono le schermate, come campi: nel disegno valgono per un momento un numero con la virgola. */
const clocks = {
  get tick() {
    return tick;
  },
  set tick(n: number) {
    tick = n;
  },
  get titleIntro() {
    return titleIntroTimer;
  },
  set titleIntro(n: number) {
    titleIntroTimer = n;
  },
  get titleCard() {
    return titleCardTimer;
  },
  set titleCard(n: number) {
    titleCardTimer = n;
  },
};

/** Tutto quello che si muove nella schermata aperta. */
function interpTargets(): Array<Positioned | null | undefined> {
  const out: Array<Positioned | null | undefined> = [pointView(fadeState, null, 'alpha', 0.1)];
  if (screen === 'playing') {
    out.push(sim.camera, sim.player, sim.sidekick?.player, ...sim.player.afterimages, ...movingObjectTargets(sim.level.objects));
    out.push(counterView(clocks, 'titleCard'), actClearTally && counterView(actClearTally, 'timer'));
  } else if (screen === 'bonus') {
    out.push(...bonusStageTargets(bonusStage));
  } else if (screen !== 'editor') {
    out.push(counterView(clocks, 'tick'));
    if (screen === 'title') out.push(counterView(clocks, 'titleIntro'));
    else if (screen === 'special') out.push(...specialStageTargets(specialStage));
  }
  return out;
}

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
  sim.bossActive = false;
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
      refreshMeter.sample(dt * 1000);
      while (accumulator >= FIXED_DT) {
        frameInterp.capture(interpTargets());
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

/** Schermi oltre 60 Hz: tutto a metà strada fra l'ultimo passo e quello prima, solo per il tempo del disegno. */
function renderScreen(): void {
  const still = screen === 'playing' && pauseState.active;
  const fadeFull = fadeState.alpha >= 1;
  const restore = refreshMeter.highRefresh && !still ? frameInterp.apply(interpTargets(), accumulator / FIXED_DT) : null;
  // A dissolvenza piena la schermata è già quella nuova: non deve intravedersi
  if (fadeFull) fadeState.alpha = 1;
  try {
    drawScreen();
  } finally {
    restore?.();
  }
}

function drawScreen(): void {
  if (screen === 'title') {
    const loading = titleIntroTimer < INTRO_END ? loadingShown(titleSprites(selectState.heroChoice)) : null;
    renderer.menus.renderTitleScreen(ctx, tick, titleIntroTimer, selectState.heroChoice, audio.isSuspended(), loading);
  } else if (screen === 'select') {
    renderer.menus.renderSelectScreen(ctx, tick, selectState);
  } else if (screen === 'levelselect') {
    renderer.menus.renderLevelSelect(ctx, tick, levelSelectState);
  } else if (screen === 'options') {
    renderer.menus.renderOptionsScreen(ctx, tick, optionsState);
  } else if (screen === 'controls') {
    renderer.menus.renderControls(ctx, tick, controlsState, keyBindings, player2Keys);
  } else if (screen === 'soundcheck') {
    const playing = audio.getTrack();
    renderer.menus.renderSoundCheck(ctx, tick, {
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
    renderer.renderEditorWorldZoomed(
      ctx,
      editor.level,
      editor.camX,
      editor.camY,
      tick,
      heroChoiceToChar(selectState.heroChoice),
      editor.zoom
    );
    editor.renderOverlay(ctx, atlas, tick);
  } else if (screen === 'special') {
    specialStage.render(ctx, atlas, tick);
  } else if (screen === 'bonus') {
    bonusStage.render(ctx, atlas);
  } else if (screen === 'ending') {
    renderer.menus.renderEndingScreen(
      ctx,
      tick,
      heroChoiceToChar(selectState.heroChoice),
      sim.state.score,
      settings.emeralds
    );
  } else {
    const { level, player, sidekick, camera, state } = sim;
    const ghostSample = settings.timeAttackGhost
      ? ghostRecorder.getPlaybackSample(state.timeFrames)
      : null;
    renderer.render(
      ctx,
      level.terrain,
      player,
      currentAnim,
      level.objects,
      camera,
      tick,
      state.score,
      state.rings,
      state.lives,
      state.timeFrames,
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
    const loading = fadeState.phase === 'out' && fadeState.alpha >= 1 ? loadingShown(fadeState.needs ?? atlas.names()) : null;
    if (loading !== null) renderer.menus.drawLoadingBar(ctx, SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, loading);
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
