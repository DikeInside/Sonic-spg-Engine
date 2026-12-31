/// <reference types="vite/client" />
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import { clientToScreen, containBox } from '../engine/screenCoords';
import { TILE } from '../engine/tiles';
import { CAMPAIGN_DEV_SAVE_ENDPOINT } from '../build/campaignDevSave';
import { ownWater } from '../gfx/biomeAtmosphere';
import { ownObjectLabel, sceneryLook } from '../gfx/biomeLooks';
import { SpriteAtlas } from '../gfx/pixelAtlas';
import { BIOME_LABELS, baseBiome, biomeHint, biomeLabel, biomeZoneName, nextBiome } from './biome';
import type { BiomeId, BiomeKey } from './biome';
import { LevelData } from './levelEmeraldCoast';
import { FOUNDRY_LAVA_TY } from './levelVolcanoFoundry';
import { BuiltInStageId, STAGES, buildStage, stageInfo, updateStageJSON } from './stages';
import { DEMO_LEVELS } from './demoLevels';
import { isZoneBossKind } from './zoneBosses';
import { drawZoneBossPreview } from '../gfx/zoneBossArt';
import {
  SonicLevelJSON,
  cloneLevelData,
  createBlankCustomLevel,
  deserializeLevel,
  loadCustomLevelFromStorage,
  saveCustomLevelToStorage,
  serializeLevel,
} from './levelSerializer';
import {
  ResizeReport,
  applyBoxFill,
  encodeLevelToShareCode,
  parseLevelSizeInput,
  resizeLevel,
} from './levelShare';
import { LEVEL_LIMITS, sanitizeLevelJSON } from './levelValidation';
import { slotMapId } from './mapLevels';
import { BADNIK_KINDS, CAMPAIGN_SCENERY, CLASSIC_SCENERY, MonitorKind, SCENERY_KINDS, TIDE_SCENERY, VULCAN_HEAD_BOTTOM, VULCAN_HEAD_TOP, VULCAN_HEAD_W, ZONE_SCENERY_KINDS, ZoneSceneryKind } from './objects';
import { getBadnikPlugin, getGimmickPlugin, listBadnikPlugins, listGimmickPlugins } from './plugins';
import { drawPluginBadnik, drawPluginGimmick } from '../gfx/pluginArt';
import { drawClipGhost, drawFlaggedMarks, drawGravityHandle, drawMarquee, drawObjectGhost, drawRegionFrame } from '../gfx/editorRegionArt';
import {
  PasteReport,
  REGION_LISTS,
  RegionClip,
  TileRect,
  clampRect,
  clampRegionDelta,
  clearRegion,
  clipHasObjects,
  clipTerrainOnly,
  deleteListObject,
  flaggedTilesInRegion,
  toggleRegionFlag,
  copyRegion,
  countRegion,
  deleteObjectsInRegion,
  isClipEmpty,
  moveObject,
  moveRegion,
  pasteAnchor,
  pasteRegion,
  placeFloating,
  rectFromCorners,
  regionSummary,
  stampAnchor,
  snapObjectDelta,
  tileInRect,
} from './editorRegion';
import {
  MAX_LEVEL_SLOTS,
  deleteLevelSlot,
  listLevelSlots,
  loadLevelSlot,
  renderLevelThumbnail,
  saveLevelSlot,
} from './levelSlots';
import { TILE_BLOCK_MAX_DIM, TileBlock } from '../engine/tileBlocks';
import {
  MAX_SAVED_BLOCKS,
  blockObjectCount,
  blockToRegionClip,
  deleteSavedBlock,
  exportBlockLibraryJSON,
  getBuiltinTileBlocks,
  importBlockLibraryJSON,
  importBlocksIntoLibrary,
  listSavedBlocks,
  makeUniqueBlockId,
  regionClipToTileBlock,
  renderBlockThumbnail,
  saveBlockToLibrary,
} from './blockLibrary';
import {
  BossKind,
  DragTarget,
  GRAVITY_HANDLE_HALF,
  Selection,
  applyInspectorField,
  bossFloorY,
  deleteSelection,
  describeSelection,
  dragTargetFor,
  pickDraggableAt,
  removeBoss,
  removeCapsule,
  selectionBounds,
} from './editorOps';
import type { TerrainLayerTarget } from '../engine/terrain';
import { eraseObjectsAt } from './objectRegistry';
import { BACK_WALL_HANDLE, CAMERA_ZONE_HANDLE } from './objectTypes';
import {
  BotPath,
  DesignKey,
  EDITOR_ZOOMS,
  EditorZoom,
  JumpArc,
  botPath,
  designKeyOf,
  pluginLinkGroups,
  jumpArcs,
  screenToWorld,
  viewSize,
  zoomAround,
  touchWords,
} from './editorPreview';
import {
  DEFAULT_BRUSH,
  EDITOR_TABS,
  EditorBrush,
  EditorTabId,
  EditorToolId,
  applyEditorTool,
  editorTool,
  pluginBadnikKind,
  pluginGimmickKind,
  eraseTerrainAt,
  rebuildLevelLoops,
} from './editorTools';

export type { EditorTabId, EditorToolId } from './editorTools';

/** Bioma del nemico o del gimmick, se il plugin lo dichiara: «[❄ GLACIER] ». */
function biomeTag(biome: string | undefined): string {
  return biome && Object.prototype.hasOwnProperty.call(BIOME_LABELS, biome)
    ? `[${BIOME_LABELS[biome as keyof typeof BIOME_LABELS]}] `
    : '';
}

/** Pulsanti dei plugin per la scheda: ricalcolati a ogni apertura, così compaiono anche plugin registrati dopo. */
function pluginToolsForTab(tab: EditorTabId): Array<{ id: EditorToolId; label: string; title: string }> {
  if (tab === 'nemici') {
    return listBadnikPlugins().map((p) => ({
      id: `badnik:${p.kind}` as EditorToolId,
      label: p.label,
      title: `${biomeTag(p.biome)}${p.description ?? `Nemico plugin ${p.label}`} (plugin: ${p.kind})`,
    }));
  }
  if (tab === 'gimmick') {
    return listGimmickPlugins().map((p) => ({
      id: `gimmick:${p.kind}` as EditorToolId,
      label: p.label,
      title: `${biomeTag(p.biome)}${p.description ?? `Gimmick plugin ${p.label}`} (plugin: ${p.kind})`,
    }));
  }
  return [];
}

function toolsOfTab(tab: (typeof EDITOR_TABS)[number]): Array<{ id: EditorToolId; label: string; title: string }> {
  const fixed = tab.tools.map((id) => {
    const spec = editorTool(id)!;
    return { id, label: spec.label, title: spec.title };
  });
  return [...fixed, ...pluginToolsForTab(tab.id)];
}

/** Dove si appoggia un oggetto plugin: di default sul pavimento. */
function pluginPlacement(tool: EditorToolId): 'ground' | 'air' | null {
  const b = pluginBadnikKind(tool);
  if (b !== null) return getBadnikPlugin(b)?.placement ?? 'ground';
  const g = pluginGimmickKind(tool);
  if (g !== null) return getGimmickPlugin(g)?.placement ?? 'ground';
  return null;
}

/** Decoro scorre le voci del bioma a ogni clic. Le prime tre zone conservano anche la scelta libera originaria. */
const ZONE_PROPS: Record<BiomeId, ZoneSceneryKind[]> = {
  emerald: [...CAMPAIGN_SCENERY.emerald, ...CLASSIC_SCENERY, ...TIDE_SCENERY],
  ruins: [...CAMPAIGN_SCENERY.ruins, ...CLASSIC_SCENERY],
  foundry: [...CAMPAIGN_SCENERY.foundry, ...CLASSIC_SCENERY],
  ice: ['ice_crystal', 'pine_snow', ...CAMPAIGN_SCENERY.ice],
  jungle: ['jungle_fern', 'jungle_totem', ...CAMPAIGN_SCENERY.jungle],
  desert: ['cactus', 'obelisk', ...CAMPAIGN_SCENERY.desert],
  neon: ['neon_sign', 'neon_lamp', ...CAMPAIGN_SCENERY.neon],
  fortress: ['fortress_pylon', 'fortress_antenna', ...CAMPAIGN_SCENERY.fortress],
};
const ALL_ZONE_PROPS: ZoneSceneryKind[] = [...ZONE_SCENERY_KINDS];

/**
 * Le immagini personalizzate di un plugin hanno la precedenza sui decori del suo bioma base.
 */
export function zonePropsFor(biome: BiomeKey | undefined): ZoneSceneryKind[] {
  const redrawn = ALL_ZONE_PROPS.filter((kind) => sceneryLook(biome, kind));
  return redrawn.length > 0 ? redrawn : ZONE_PROPS[baseBiome(biome)];
}

const ZONE_PROP_LABELS: Record<ZoneSceneryKind, string> = {
  ice_crystal: 'Cristalli',
  pine_snow: 'Pino',
  jungle_fern: 'Felce',
  jungle_totem: 'Totem',
  cactus: 'Cactus',
  obelisk: 'Obelisco',
  neon_sign: 'Insegna',
  neon_lamp: 'Lampione',
  fortress_pylon: 'Pilone',
  fortress_antenna: 'Antenna',
  harbor_sail: 'Vela del porto',
  coast_beacon: 'Faro a fasce',
  wind_sock: 'Manica a vento',
  tide_arch: 'Arco delle maree',
  tide_dial: 'Quadrante marino',
  crucible: 'Crogiolo',
  steam_gauge: 'Manometro',
  ice_spire: 'Guglia di ghiaccio',
  aurora_lamp: 'Luce polare',
  canopy_drum: 'Tamburo delle cime',
  glow_bloom: 'Fiore di luce',
  sun_gate: 'Porta del sole',
  sand_clock: 'Clessidra',
  radio_tower: 'Torre radio',
  neon_arrow: 'Freccia al neon',
  orbital_dish: 'Parabola orbitale',
  docking_lights: 'Luci di attracco',
  tide_shell: 'Conchiglia di madreperla',
  tide_coral: 'Corallo delle maree',
};

/** Strumenti che posano un oggetto che un bioma può ridisegnare: il loro id è il tipo dell'oggetto. */
const isObjectKind = (id: string): boolean => ([...BADNIK_KINDS, ...SCENERY_KINDS, 'bumper'] as string[]).includes(id);

const MONITOR_CYCLE: MonitorKind[] = ['ring', 'flame', 'bubble', 'lightning', 'shoes', 'invincibility'];

function formatSlotDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** True for form fields: typing there must not drive the camera, shortcuts or gameplay keys. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false;
  const el = target as HTMLElement;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export interface PlacementCheck {
  valid: boolean;
  tx: number;
  ty: number;
  snapped: boolean;
  reason?: string;
}

/**
 * Pure anti-burial & smart surface-snap validator!
 * Guarantees monitors/springs/spikes/rings/enemies can NEVER be buried inside solid dirt!
 */
export function validateEditorPlacement(
  level: LevelData,
  tool: EditorToolId,
  tx: number,
  ty: number
): PlacementCheck {
  const t = level.terrain;
  if (!t.inBounds(tx, ty)) {
    return { valid: false, tx, ty, snapped: false, reason: 'FUORI MAPPA' };
  }

  const spec = editorTool(tool);
  // Pennelli del terreno, gomma e zone di sfondo valgono su qualunque tile della mappa
  if (tool === 'select' || !spec || spec.anchor === 'terrain') {
    return { valid: true, tx, ty, snapped: false };
  }

  const isSolid = (x: number, y: number) => t.inBounds(x, y) && t.solid[y * t.width + x] !== TILE.EMPTY;

  // NEVER allow burying objects inside solid ground!
  if (isSolid(tx, ty)) {
    return { valid: false, tx, ty, snapped: false, reason: 'TERRENO SOLIDO! PIAZZA IN SUPERFICIE' };
  }

  // Ground-anchored items: automatically snap down up to 4 empty tiles onto the floor surface!
  if (spec.anchor === 'ground') {
    // Tall items also need headroom above
    const needsTwoTilesHigh = spec.tall === true;

    let snapTy = ty;
    let foundFloor = isSolid(tx, snapTy + 1);
    if (!foundFloor) {
      for (let d = 1; d <= 4; d++) {
        if (isSolid(tx, ty + d + 1) && !isSolid(tx, ty + d)) {
          snapTy = ty + d;
          foundFloor = true;
          break;
        }
      }
    }

    if (!foundFloor) {
      return { valid: false, tx, ty, snapped: false, reason: 'SERVE UN PAVIMENTO SOTTO!' };
    }
    if (needsTwoTilesHigh && isSolid(tx, snapTy - 1)) {
      return { valid: false, tx, ty: snapTy, snapped: false, reason: 'SPAZIO INSUFFICIENTE IN ALTEZZA' };
    }
    return { valid: true, tx, ty: snapTy, snapped: snapTy !== ty };
  }

  return { valid: true, tx, ty, snapped: false };
}

/**
 * Dove si sta in piedi sotto (tx, ty): se il punto è dentro il terreno, la superficie sopra (fino a 16 tile); se è in
 * aria, il primo pavimento sotto (si cadrebbe lì comunque).
 */
export function standingSpotNear(level: LevelData, tx: number, ty: number): PlacementCheck {
  const first = validateEditorPlacement(level, 'spawn', tx, ty);
  if (first.valid) return first;
  for (let dy = 1; dy <= 16; dy++) {
    const c = validateEditorPlacement(level, 'spawn', tx, ty - dy);
    if (c.valid) return c;
  }
  // l'appoggio a terra guarda già 4 tile sotto il punto: si scende a passi di 4
  for (let y = ty + 4; y < level.terrain.height; y += 4) {
    const c = validateEditorPlacement(level, 'spawn', tx, y);
    if (c.valid) return c;
  }
  return first;
}

/**
 * Livello da giocare per un playtest dal punto (tx, ty) o, con `fromCheckpoint`, dall'ultimo segnapunti prima di quel
 * punto: una copia con la partenza spostata (il livello dell'editor non cambia). Se non si può, il motivo.
 */
export function playtestStartLevel(
  level: LevelData,
  tx: number,
  ty: number,
  fromCheckpoint: boolean
): { level: LevelData } | { error: string } {
  if (fromCheckpoint) {
    const wx = tx * TILE_SIZE + 8;
    const cp = level.objects.checkpoints.filter((c) => c.x <= wx + 8).sort((a, b) => b.x - a.x)[0];
    if (!cp) return { error: 'NESSUN SEGNAPUNTI PRIMA DEL CURSORE' };
    const copy = cloneLevelData(level);
    copy.spawnX = cp.x;
    copy.spawnY = cp.y - 22;
    return { level: copy };
  }
  const check = standingSpotNear(level, tx, ty);
  if (!check.valid) return { error: `PLAYTEST DA QUI: ${check.reason ?? 'POSTO NON VALIDO'}` };
  const copy = cloneLevelData(level);
  copy.spawnX = check.tx * TILE_SIZE + 8;
  copy.spawnY = (check.ty + 1) * TILE_SIZE - 22;
  return { level: copy };
}

/** Una voce di Annulla/Ripeti: il livello, lo slot e l'eventuale Act della campagna a cui apparteneva. */
interface UndoEntry {
  json: SonicLevelJSON;
  slotId: string | null;
  campaignStageId: BuiltInStageId | null;
}

export interface EditorOpenOptions {
  /** Rientro dal playtest: stesso livello, stessa cronologia, stesso slot. */
  fromPlaytest?: boolean;
  /** Se si apre da un Act della campagna, abilita il salvataggio diretto su disco in sviluppo. */
  campaignStageId?: BuiltInStageId | null;
}

/** Cosa un incolla ha lasciato fuori, da aggiungere all'avviso. */
function lostText(r: PasteReport): string {
  return `${r.outside > 0 ? ` • ${r.outside} FUORI DAI BORDI` : ''}${r.dropped > 0 ? ` • ${r.dropped} OLTRE I LIMITI` : ''}`;
}

export interface EditorCallbacks {
  /** `fromPoint`: si parte dal cursore o da un segnapunti, con qualche anello e una breve protezione (`runStart`). */
  onPlaytest: (level: LevelData, fromPoint: boolean) => void;
  onExitToMenu: () => void;
  onPlaySfx: (name: 'menu_move' | 'menu_confirm' | 'ring' | 'wall_break') => void;
}

const MINIMAP_W = 172;
const MINIMAP_H = 30;
const MINIMAP_X = SCREEN_WIDTH - MINIMAP_W - 6;
const MINIMAP_Y = SCREEN_HEIGHT - MINIMAP_H - 6;

/** Trascinamento in corso con lo strumento Selezione. */
type SelectDrag =
  | { kind: 'marquee'; startTx: number; startTy: number }
  | {
      kind: 'moveRegion';
      startTx: number;
      startTy: number;
      dtx: number;
      dty: number;
      clip: RegionClip;
      /** Rettangolo di partenza: la zona o, per una copia incollata, la copia intera. */
      from: TileRect;
      floating: boolean;
    }
  | { kind: 'moveObject'; target: DragTarget; startWx: number; startWy: number; dx: number; dy: number };

/**
 * Copia appena incollata: finché non si modifica altro, trascinarla la sposta senza
 * portare via il terreno e gli oggetti che c'erano sotto (si reincolla sullo stato salvato
 * prima dell'incolla).
 */
interface FloatingPaste {
  before: SonicLevelJSON;
  clip: RegionClip;
  tx: number;
  ty: number;
  /** Valore di editSerial subito dopo l'incolla: se cambia, c'è stata un'altra modifica. */
  serial: number;
  level: LevelData;
}

/** Numero con il segno davanti, per i messaggi di spostamento. */
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

const REGION_META = new Map(REGION_LISTS.map((m) => [m.list, { xKey: m.xKey, yKey: m.yKey }]));

export class LevelEditor {
  active = false;
  level: LevelData;
  camX = 0;
  camY = 200;
  /** Ingrandimento della vista (1, ½, ¼): tasti - e +. */
  zoom: EditorZoom = 1;
  /** Strato e capovolgimenti dei pennelli del terreno (tasti L, H, J). */
  brush: EditorBrush = { ...DEFAULT_BRUSH };
  /** Misura scelta per ogni strumento che ne ha (tasti [ e ]). */
  private toolSizes = new Map<EditorToolId, number>();
  private zoomBtn: HTMLButtonElement | null = null;
  /** Traiettorie di salto sotto il cursore (tasto T): spente, verso destra, verso sinistra. */
  private jumpArcDir: 0 | 1 | -1 = 0;
  private jumpArcCache: { key: string; arcs: JumpArc[] } | null = null;
  /** Ultimo attraversamento automatico (tasto P), disegnato sopra il livello. */
  private botPathResult: BotPath | null = null;
  /** Partenza vera del livello durante un playtest dal cursore o da un segnapunti: si rimette al ritorno. */
  private playtestSpawnRestore: { x: number; y: number } | null = null;
  /** Dopo il pulsante «DA QUI» il prossimo clic sulla mappa sceglie il punto di partenza del playtest. */
  private pickingPlaytestStart = false;
  /** L'ultimo gesto è stato un dito: gli avvisi nominano i pulsanti invece dei tasti. */
  private touch = false;
  /** Pulsanti del pennello (misura, specchio, sottosopra, strato): si vedono con gli strumenti che li usano. */
  private brushButtons: Record<'smaller' | 'bigger' | 'flipH' | 'flipV' | 'layer', HTMLButtonElement> | null = null;
  /** Livello su cui è stato calcolato il percorso automatico (su un altro livello non si disegna). */
  private botPathLevel: LevelData | null = null;
  activeTab: EditorTabId = 'terreno';
  tool: EditorToolId = 'grass';
  monitorKind: MonitorKind = 'ring';
  /** "Decoro" tool: index into the biome's prop list. */
  zonePropIndex = 0;
  showGrid = true;

  hoverTx = -1;
  hoverTy = -1;
  private painting = false;
  private erasing = false;
  private panning = false;
  private scrubbingMinimap = false;
  private panStartX = 0;
  private panStartY = 0;
  private panCamStartX = 0;
  private panCamStartY = 0;
  private lastPaintedKey = '';
  private strokeSavedUndo = false;
  private boxDragging = false;
  /** Un dito sta scegliendo dove posare il blocco: l'anteprima lo segue, il blocco si posa quando si alza. */
  private stampDragging = false;
  /** Dove sta quel dito, in pixel della pagina. */
  private finger = { x: 0, y: 0 };
  private boxEraseMode = false;
  private boxStartTx = -1;
  private boxStartTy = -1;

  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];

  private toastText = '';
  private toastTimer = 0;

  private keys = new Set<string>();
  private toolbarEl: HTMLElement | null;
  private tabButtons = new Map<EditorTabId, HTMLButtonElement>();
  private toolButtons = new Map<EditorToolId, HTMLButtonElement>();
  private paletteRowEl: HTMLElement | null = null;
  private biomeBtn: HTMLButtonElement | null = null;
  private themeBtn: HTMLButtonElement | null = null;
  private waterBtn: HTMLButtonElement | null = null;
  private lavaBtn: HTMLButtonElement | null = null;
  private widthBtn: HTMLButtonElement | null = null;
  private undoBtn: HTMLButtonElement | null = null;
  private redoBtn: HTMLButtonElement | null = null;
  private statsSpan: HTMLSpanElement | null = null;
  private fileInput: HTMLInputElement | null = null;
  private selectBtn: HTMLButtonElement | null = null;
  private inspectorRowEl: HTMLElement | null = null;
  private slotsBtn: HTMLButtonElement | null = null;
  private slotsRowEl: HTMLElement | null = null;
  private slotsOpen = false;
  private blocksBtn: HTMLButtonElement | null = null;
  private blocksRowEl: HTMLElement | null = null;
  private blockFileInput: HTMLInputElement | null = null;
  private blocksOpen = false;
  private blockFlipH = false;
  private blockFlipV = false;
  /** Posa i blocchi della libreria senza i loro oggetti e loop. */
  private blockTerrainOnly = false;
  /** Blocco della libreria pronto da posare: ogni clic sulla mappa ne mette una copia, finché non si cambia strumento. */
  private stamp: { block: TileBlock; clip: RegionClip } | null = null;
  private saveCampaignBtn: HTMLButtonElement | null = null;
  /** Slot the current level was loaded from / last saved to (💾 SALVA overwrites it). */
  activeSlotId: string | null = null;
  /** Act della campagna caricato in editor (in sviluppo, 💾 SALVA ACT lo riscrive in `levels/<id>.json`). */
  activeCampaignStageId: BuiltInStageId | null = null;

  /** Object currently edited in the Inspector (null = level properties). */
  selection: Selection | null = null;
  /** Level the selection index refers to: any level swap (template, import, undo) drops the selection. */
  private selectionOwner: LevelData | null = null;
  private inspectorKey = '';

  /** Zona scelta col riquadro (strumento Selezione) e livello a cui si riferisce. */
  private region: TileRect | null = null;
  private regionOwner: LevelData | null = null;
  /** Ultima zona copiata o tagliata (resta anche cambiando livello). */
  private clipboard: RegionClip | null = null;
  private drag: SelectDrag | null = null;
  private floating: FloatingPaste | null = null;
  /** Oggetto scelto con lo strumento Selezione (anche anelli, spine, partenza…, che non hanno Inspector). */
  private picked: { key: string; index: number } | null = null;
  private pickedOwner: LevelData | null = null;
  /** Cresce a ogni voce di Annulla registrata. */
  private editSerial = 0;
  /** Puntatore (mouse o dito) del gesto in corso: gli altri non lo interrompono. */
  private activePointer: number | null = null;
  private pointerOverCanvas = false;
  private regionRowEl: HTMLElement | null = null;
  private regionInfoEl: HTMLSpanElement | null = null;
  private regionButtons: { copy: HTMLButtonElement; cut: HTMLButtonElement; paste: HTMLButtonElement; saveBlock: HTMLButtonElement; clear: HTMLButtonElement; objects: HTMLButtonElement; angle: HTMLButtonElement; none: HTMLButtonElement } | null = null;

  private setRegion(r: TileRect | null): void {
    this.region = r;
    this.regionOwner = r ? this.level : null;
    this.floating = null;
    if (r) this.picked = null;
    this.syncRegionUI();
  }

  private setPicked(key: string, index: number): void {
    this.picked = { key, index };
    this.pickedOwner = this.level;
  }

  /** Oggetto scelto, se esiste ancora nel livello aperto, con la cornice aggiornata. */
  private livePicked(): DragTarget | null {
    if (!this.picked) return null;
    const t = this.pickedOwner === this.level ? dragTargetFor(this.level, this.picked.key, this.picked.index) : null;
    if (!t) {
      this.picked = null;
      this.pickedOwner = null;
    }
    return t;
  }

  /** Copia incollata ancora «sollevata»: stesso livello e nessuna modifica dopo l'incolla. */
  private liveFloating(): FloatingPaste | null {
    const f = this.floating;
    if (f && (f.level !== this.level || f.serial !== this.editSerial || !this.liveRegion())) this.floating = null;
    return this.floating;
  }

  /** Zona scelta se si riferisce ancora al livello aperto (template, import, annulla la tolgono). */
  private liveRegion(): TileRect | null {
    if (this.region && this.regionOwner !== this.level) {
      this.region = null;
      this.regionOwner = null;
    }
    return this.region;
  }

  private select(sel: Selection | null): void {
    this.selection = sel;
    this.selectionOwner = sel ? this.level : null;
    this.renderInspector();
  }

  /** Current selection if it still points at a live object of the current level. */
  private liveSelection(): Selection | null {
    if (!this.selection) return null;
    if (this.selectionOwner !== this.level || !selectionBounds(this.level, this.selection)) {
      this.selection = null;
      this.selectionOwner = null;
    }
    return this.selection;
  }

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: EditorCallbacks
  ) {
    this.level = loadCustomLevelFromStorage() ?? createBlankCustomLevel();
    this.toolbarEl = document.getElementById('editor-bar');
    this.buildToolbar();
    this.bindEvents();
  }

  open(sourceLevel?: LevelData, opts: EditorOpenOptions = {}): void {
    const replaced = Boolean(sourceLevel) && !opts.fromPlaytest;
    if (replaced) {
      // Un livello arrivato da fuori (stage del gioco, link) prende il posto di quello in editor:
      // il precedente resta recuperabile con Ctrl+Z e SALVA non sovrascrive il suo slot.
      this.pushUndo();
      this.activeSlotId = null;
      this.activeCampaignStageId = opts.campaignStageId ?? null;
    }
    if (sourceLevel) {
      this.level = cloneLevelData(sourceLevel);
    }
    const restore = this.playtestSpawnRestore;
    this.playtestSpawnRestore = null;
    if (restore && opts.fromPlaytest && sourceLevel) {
      this.level.spawnX = restore.x;
      this.level.spawnY = restore.y;
    }
    this.selection = null;
    this.region = null;
    this.drag = null;
    this.active = true;
    // Sul touch il trascinamento serve all'Editor, non allo scorrimento della pagina.
    this.canvas.style.touchAction = 'none';
    this.frameSpawn();
    if (this.toolbarEl) this.toolbarEl.hidden = false;
    this.syncToolbarUI();
    this.renderSlotsPanel();
    this.renderBlocksPanel();
    this.showToast(
      replaced
        ? `EDITOR: ${this.level.name} • CTRL+Z TORNA AL LIVELLO DI PRIMA`
        : `EDITOR: ${this.level.name} — F5 GIOCA • CTRL+Z ANNULLA`
    );
  }

  close(): void {
    this.active = false;
    this.painting = false;
    this.erasing = false;
    this.panning = false;
    this.scrubbingMinimap = false;
    this.stampDragging = false;
    this.boxDragging = false;
    this.drag = null;
    this.disarmStamp();
    this.keys.clear();
    this.canvas.style.touchAction = '';
    if (this.toolbarEl) this.toolbarEl.hidden = true;
  }

  showToast(msg: string): void {
    this.toastText = this.touch ? touchWords(msg) : msg;
    this.toastTimer = 150;
  }

  private snapshot(): UndoEntry {
    return {
      json: serializeLevel(this.level),
      slotId: this.activeSlotId,
      campaignStageId: this.activeCampaignStageId,
    };
  }

  pushUndo(): void {
    this.recordUndo(this.snapshot());
  }

  private recordUndo(entry: UndoEntry): void {
    this.editSerial++;
    this.undoStack.push(entry);
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
    this.syncToolbarUI();
  }

  private restore(entry: UndoEntry): void {
    this.level = deserializeLevel(entry.json);
    // Lo slot torna attivo solo se esiste ancora: SALVA non deve scrivere in uno slot sbagliato.
    this.activeSlotId =
      entry.slotId !== null && listLevelSlots().some((s) => s.id === entry.slotId) ? entry.slotId : null;
    this.activeCampaignStageId = entry.campaignStageId;
    this.selection = null;
    this.region = null;
    this.drag = null;
    this.clampCamera();
    this.syncToolbarUI();
    this.renderSlotsPanel();
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(this.snapshot());
    this.restore(prev);
    this.showToast('ANNULLATO (UNDO)');
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(this.snapshot());
    this.restore(next);
    this.showToast('RIPRISTINATO (REDO)');
    return true;
  }

  /** `pad`: la croce sullo schermo dei telefoni, che sposta la vista come le frecce. */
  step(pad?: Readonly<{ left: boolean; right: boolean; up: boolean; down: boolean }>): void {
    if (!this.active) return;
    if (this.toastTimer > 0) this.toastTimer--;

    const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 10 : 5) / this.zoom;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA') || pad?.left) this.camX -= speed;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD') || pad?.right) this.camX += speed;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW') || pad?.up) this.camY -= speed;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS') || pad?.down) this.camY += speed;

    this.clampCamera();
    // La vista si sposta sotto un dito fermo: il blocco pronto resta sotto il dito
    if (this.stampDragging) this.followFinger(this.finger.x, this.finger.y);
  }

  /** Menu TEMPLATE: sostituisce il livello (si può annullare) e porta la vista sul punto di partenza. */
  private loadTemplate(level: LevelData, toast: string, campaignStageId: BuiltInStageId | null = null): void {
    this.pushUndo();
    this.level = level;
    this.frameSpawn();
    this.activeSlotId = null;
    this.activeCampaignStageId = campaignStageId;
    this.syncToolbarUI();
    this.showToast(toast);
  }

  /** Inquadra il punto di partenza (stessa vista all'apertura dell'editor e al caricamento di un template). */
  private frameSpawn(): void {
    this.camX = Math.floor(this.level.spawnX - 120);
    this.camY = Math.floor(this.level.spawnY - 140);
    this.clampCamera();
  }

  private clampCamera(): void {
    const view = viewSize(this.zoom);
    const maxCamX = Math.max(0, this.level.terrain.pixelWidth - view.w);
    const maxCamY = Math.max(0, this.level.terrain.pixelHeight - view.h);
    this.camX = Math.max(0, Math.min(maxCamX, this.camX));
    this.camY = Math.max(0, Math.min(maxCamY, this.camY));
  }

  private buildToolbar(): void {
    if (!this.toolbarEl) return;
    this.toolbarEl.innerHTML = '';

    const makeBtn = (label: string, cls: string, onClick: () => void, title = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ed-btn ${cls}`;
      b.textContent = label;
      if (title) b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };

    // Row 1: Primary Actions + Undo/Redo + Templates + Theme/Water
    const rowTop = document.createElement('div');
    rowTop.className = 'ed-row';

    rowTop.appendChild(
      makeBtn(
        '▶ PLAYTEST (F5)',
        'ed-play',
        () => {
          this.callbacks.onPlaySfx('menu_confirm');
          this.callbacks.onPlaytest(cloneLevelData(this.level), false);
        },
        'Prova subito questo livello!'
      )
    );
    rowTop.appendChild(
      makeBtn(
        '▶ DA QUI (F6)',
        'ed-play',
        () => {
          this.pickingPlaytestStart = !this.pickingPlaytestStart;
          this.showToast(this.pickingPlaytestStart ? 'CLICCA DOVE PARTIRE (ESC ANNULLA)' : 'PLAYTEST DA QUI ANNULLATO');
        },
        'Playtest da un punto: clicca il pulsante e poi il punto; un altro clic sul pulsante annulla (o premi F6 col cursore lì; F7: dall\'ultimo segnapunti prima del cursore). Si parte con 10 anelli e 2 secondi di protezione'
      )
    );
    this.zoomBtn = makeBtn('🔍 100%', 'ed-tpl', () => this.cycleZoom(), 'Zoom della vista: 100%, 50%, 25% (tasti - e +)');
    rowTop.appendChild(this.zoomBtn);
    rowTop.appendChild(
      makeBtn('⤴ SALTI (T)', 'ed-tpl', () => this.handleDesignKey('KeyT'), 'Traiettorie di salto sotto il cursore a 0, 4, 8 e 12 px/fotogramma, con molle, piattaforme e nemici (✕: colpito): verso destra, verso sinistra, spente')
    );
    rowTop.appendChild(
      makeBtn('🤖 PERCORSO (P)', 'ed-tpl', () => this.handleDesignKey('KeyP'), 'Attraversamento automatico: la strada del giocatore dei test, blocchi e morti')
    );

    this.undoBtn = makeBtn('↶', 'ed-tpl', () => {
      if (this.undo()) this.callbacks.onPlaySfx('menu_move');
    }, 'Annulla (Ctrl+Z)');
    this.redoBtn = makeBtn('↷', 'ed-tpl', () => {
      if (this.redo()) this.callbacks.onPlaySfx('menu_move');
    }, 'Ripristina (Ctrl+Y)');
    rowTop.appendChild(this.undoBtn);
    rowTop.appendChild(this.redoBtn);

    rowTop.appendChild(
      makeBtn('💾 SALVA', 'ed-act', () => this.saveToSlot(this.activeSlotId), 'Salva nello slot attivo (o in un nuovo slot) — Ctrl+S')
    );
    this.slotsBtn = makeBtn('📂 SLOT', 'ed-act', () => {
      this.slotsOpen = !this.slotsOpen;
      if (this.slotsOpen) this.blocksOpen = false;
      this.renderSlotsPanel();
      this.renderBlocksPanel();
      this.callbacks.onPlaySfx('menu_move');
    }, `Slot di salvataggio (max ${MAX_LEVEL_SLOTS}) con anteprima`);
    rowTop.appendChild(this.slotsBtn);

    this.blocksBtn = makeBtn('🧱 BLOCCHI', 'ed-act', () => {
      this.blocksOpen = !this.blocksOpen;
      if (this.blocksOpen) this.slotsOpen = false;
      this.renderSlotsPanel();
      this.renderBlocksPanel();
      this.callbacks.onPlaySfx('menu_move');
    }, `Libreria di blocchi di tile riusabili (max ${MAX_SAVED_BLOCKS} salvati + blocchi base)`);
    rowTop.appendChild(this.blocksBtn);

    rowTop.appendChild(
      makeBtn('⬇ JSON', 'ed-act', () => {
        const data = JSON.stringify(serializeLevel(this.level), null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.level.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.sonic.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast('LIVELLO ESPORTATO (.JSON)!');
      })
    );

    const fileIn = document.createElement('input');
    fileIn.type = 'file';
    fileIn.accept = '.json,application/json';
    fileIn.hidden = true;
    fileIn.addEventListener('change', () => {
      const f = fileIn.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = sanitizeLevelJSON(JSON.parse(String(reader.result)));
          if (!parsed) throw new Error('invalid level');
          this.pushUndo();
          this.level = deserializeLevel(parsed);
          this.activeSlotId = null;
          this.activeCampaignStageId = null;
          this.camX = Math.max(0, Math.floor(this.level.spawnX - 100));
          this.clampCamera();
          this.syncToolbarUI();
          this.callbacks.onPlaySfx('menu_confirm');
          this.showToast(`IMPORTATO: ${this.level.name}`);
        } catch {
          this.showToast('JSON NON VALIDO!');
        }
      };
      reader.readAsText(f);
      fileIn.value = '';
    });
    this.fileInput = fileIn;
    this.toolbarEl.appendChild(fileIn);

    const blockFileIn = document.createElement('input');
    blockFileIn.type = 'file';
    blockFileIn.accept = '.json,application/json';
    blockFileIn.hidden = true;
    blockFileIn.addEventListener('change', () => {
      const f = blockFileIn.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = importBlockLibraryJSON(String(reader.result));
        if (!imported) {
          this.callbacks.onPlaySfx('wall_break');
          this.showToast('FILE BLOCCHI NON VALIDO!');
          return;
        }
        const rep = importBlocksIntoLibrary(imported);
        this.renderBlocksPanel();
        if (rep.saved > 0) {
          this.callbacks.onPlaySfx('ring');
          const notes: string[] = [];
          if (rep.renamed > 0) notes.push(`${rep.renamed} RINOMINATI`);
          if (rep.skippedFull > 0) notes.push(`${rep.skippedFull} SCARTATI: LIMITE ${MAX_SAVED_BLOCKS}`);
          if (rep.storageError) notes.push('MEMORIA BROWSER PIENA');
          const extra = notes.length > 0 ? ` (${notes.join(' • ')})` : '';
          this.showToast(`IMPORTATI ${rep.saved} ${rep.saved === 1 ? 'BLOCCO' : 'BLOCCHI'}${extra}`);
        } else if (rep.storageError) {
          this.callbacks.onPlaySfx('wall_break');
          this.showToast('ERRORE SALVATAGGIO BLOCCHI (MEMORIA DEL BROWSER)');
        } else {
          this.callbacks.onPlaySfx('wall_break');
          this.showToast(`LIBRERIA PIENA (MAX ${MAX_SAVED_BLOCKS} BLOCCHI)`);
        }
      };
      reader.readAsText(f);
      blockFileIn.value = '';
    });
    this.blockFileInput = blockFileIn;
    this.toolbarEl.appendChild(blockFileIn);

    rowTop.appendChild(makeBtn('⬆ JSON', 'ed-act', () => this.fileInput?.click(), 'Importa .sonic.json'));
    rowTop.appendChild(
      makeBtn(
        '🔗 LINK',
        'ed-act',
        () => {
          void encodeLevelToShareCode(serializeLevel(this.level)).then((code) => {
            try {
              window.location.hash = `level=${code}`;
            } catch {
              // ignore hash restriction
            }
            const shareUrl = window.location.href;
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(shareUrl).catch(() => {});
            }
            this.callbacks.onPlaySfx('ring');
            this.showToast(`LINK LIVELLO COPIATO! (${code.length} CAR.)`);
          });
        },
        'Genera e copia un link condivisibile (#level=...) del tuo livello!'
      )
    );
    const tplSelect = document.createElement('select');
    tplSelect.className = 'ed-btn ed-tpl';
    tplSelect.title = import.meta.env.DEV
      ? 'Carica un Act della campagna (modificabile e salvabile con 💾 SALVA ACT) o un livello di prova'
      : 'Carica un Act della campagna o un livello di prova come template (la campagna non cambia)';
    tplSelect.appendChild(new Option('TEMPLATE ▾', ''));
    const campaignGroup = document.createElement('optgroup');
    campaignGroup.label = 'CAMPAGNA';
    for (const st of STAGES) {
      campaignGroup.appendChild(new Option(`Z${st.zoneNumber} ${st.zone} ACT ${st.act}`, st.id));
    }
    tplSelect.appendChild(campaignGroup);
    const demoGroup = document.createElement('optgroup');
    demoGroup.label = 'LIVELLI DI PROVA';
    for (const demo of DEMO_LEVELS) demoGroup.appendChild(new Option(demo.label, demo.id));
    tplSelect.appendChild(demoGroup);
    tplSelect.addEventListener('change', () => {
      const value = tplSelect.value;
      tplSelect.value = '';
      if (!value) return;
      // Restituisce F5 e Annulla all'editor appena si chiude il selettore.
      tplSelect.blur();
      const demo = DEMO_LEVELS.find((d) => d.id === value);
      if (demo) {
        this.loadTemplate(demo.build(), `CARICATO ${demo.label} - PREMI PLAYTEST`, null);
        return;
      }
      const id = value as BuiltInStageId;
      const info = stageInfo(id);
      this.loadTemplate(buildStage(id), `CARICATO ${info.zone} ACT ${info.act} (BOSS ${info.boss})`, id);
    });
    rowTop.appendChild(tplSelect);

    if (import.meta.env.DEV) {
      this.saveCampaignBtn = makeBtn(
        '💾 SALVA ACT',
        'ed-play',
        () => {
          void this.saveCampaignAct();
        },
        'Salva l\'Act della campagna corrente in web/src/game/levels/<id>.json (solo sviluppo)'
      );
      rowTop.appendChild(this.saveCampaignBtn);
    }

    rowTop.appendChild(
      makeBtn('NUOVO', 'ed-tpl', () => {
        this.pushUndo();
        this.level = createBlankCustomLevel();
        this.camX = 0;
        this.activeSlotId = null;
        this.activeCampaignStageId = null;
        this.clampCamera();
        this.syncToolbarUI();
        this.showToast('NUOVO LIVELLO VUOTO PRONTO');
      })
    );

    this.biomeBtn = makeBtn('🌴 EMERALD', 'ed-tpl', () => {
      this.pushUndo();
      const biome = nextBiome(this.level.biome);
      this.level.biome = biome;
      this.level.zoneName = biomeZoneName(biome);
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(biomeHint(biome));
    }, 'Cambia bioma grafico (gli 8 biomi delle Zone, poi quelli dei plugin di bioma)');
    rowTop.appendChild(this.biomeBtn);

    this.themeBtn = makeBtn('☀ MATTINA', 'ed-tpl', () => {
      this.pushUndo();
      this.level.theme = this.level.theme === 'sunset' ? 'morning' : 'sunset';
      this.level.actNumber = this.level.theme === 'sunset' ? 2 : 1;
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
    });
    rowTop.appendChild(this.themeBtn);

    this.waterBtn = makeBtn('💧 ACQUA: OFF', 'ed-tpl', () => {
      this.pushUndo();
      this.level.waterLevelY = this.level.waterLevelY ? undefined : 33 * TILE_SIZE;
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(this.level.waterLevelY ? 'ACQUA ATTIVA A TY=33' : 'ACQUA DISATTIVATA');
    });
    rowTop.appendChild(this.waterBtn);

    this.lavaBtn = makeBtn('🔥 LAVA: OFF', 'ed-tpl', () => {
      this.pushUndo();
      const o = this.level.objects;
      const defaultTy = Math.min(FOUNDRY_LAVA_TY, this.level.terrain.height - 4);
      o.lavaLevelY = o.lavaLevelY === null ? defaultTy * TILE_SIZE : null;
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(
        o.lavaLevelY !== null
          ? `LAVA ATTIVA A TY=${defaultTy} (ALTEZZA NELL'INSPECTOR: LIVELLO)`
          : 'LAVA DISATTIVATA'
      );
    }, 'Lava solida che brucia nei pozzi (lo Scudo Fuoco ci cammina sopra)');
    rowTop.appendChild(this.lavaBtn);

    this.widthBtn = makeBtn(
      '📏 200×44',
      'ed-tpl',
      () => {
        const curW = this.level.terrain.width;
        const curH = this.level.terrain.height;
        const raw = window.prompt(
          `Dimensioni mappa in tile (LARGHEZZA×ALTEZZA; W ${LEVEL_LIMITS.levelWidth[0]}..${LEVEL_LIMITS.levelWidth[1]}, H ${LEVEL_LIMITS.levelHeight[0]}..${LEVEL_LIMITS.levelHeight[1]}):`,
          `${curW}x${curH}`
        );
        if (raw === null) return;
        const next = parseLevelSizeInput(raw, curW, curH);
        if (!next) {
          this.callbacks.onPlaySfx('wall_break');
          this.showToast('FORMATO NON VALIDO (ES. 600x60 O 886)');
          return;
        }
        if (next.width === curW && next.height === curH) return;
        this.pushUndo();
        const report: ResizeReport = { removed: 0, bossRemoved: false };
        this.level = resizeLevel(this.level, next.width, next.height, report);
        this.clampCamera();
        this.syncToolbarUI();
        this.callbacks.onPlaySfx('menu_move');
        this.showToast(
          report.removed === 0
            ? `MAPPA: ${next.width}×${next.height} TILE (${next.width * TILE_SIZE}×${next.height * TILE_SIZE}px)`
            : `MAPPA ${next.width}×${next.height} • ${report.removed} OGGETTI OLTRE IL BORDO TOLTI${report.bossRemoved ? ' (BOSS INCLUSO)' : ''} • CTRL+Z ANNULLA`
        );
      },
      `Ridimensiona larghezza (${LEVEL_LIMITS.levelWidth[0]}..${LEVEL_LIMITS.levelWidth[1]}) e altezza (${LEVEL_LIMITS.levelHeight[0]}..${LEVEL_LIMITS.levelHeight[1]}) in tile`
    );
    rowTop.appendChild(this.widthBtn);

    rowTop.appendChild(
      makeBtn('GRIGLIA', 'ed-tpl', () => {
        this.showGrid = !this.showGrid;
      })
    );
    rowTop.appendChild(
      makeBtn('✕ MENU', 'ed-exit', () => {
        this.callbacks.onPlaySfx('menu_move');
        this.callbacks.onExitToMenu();
      })
    );
    this.toolbarEl.appendChild(rowTop);

    // Row 2: Category Tabs + Active Tab Tools + Live Object Counter
    const rowTabs = document.createElement('div');
    rowTabs.className = 'ed-row';

    this.selectBtn = makeBtn('↖ SELEZIONA', 'ed-tool', () => {
      this.setTool('select');
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
    }, 'Seleziona un oggetto e modificane le proprietà nell\'Inspector (tasto V)');
    rowTabs.appendChild(this.selectBtn);

    for (const tab of EDITOR_TABS) {
      const tb = makeBtn(tab.label, 'ed-tab', () => {
        this.activeTab = tab.id;
        // Select first tool in tab if current tool isn't in this tab
        const tools = toolsOfTab(tab);
        this.setTool(tools.some((x) => x.id === this.tool) ? this.tool : tools[0].id);
        this.renderPaletteTools();
        this.syncToolbarUI();
        this.callbacks.onPlaySfx('menu_move');
      });
      this.tabButtons.set(tab.id, tb);
      rowTabs.appendChild(tb);
    }

    const sep = document.createElement('span');
    sep.className = 'ed-sep';
    sep.textContent = '|';
    rowTabs.appendChild(sep);

    const palWrap = document.createElement('div');
    palWrap.className = 'ed-row';
    palWrap.style.flex = '1 1 auto';
    this.paletteRowEl = palWrap;
    rowTabs.appendChild(palWrap);

    // Il pennello anche senza tastiera: con gli strumenti che hanno una misura, uno strato o un verso
    const size = (step: 'BracketLeft' | 'BracketRight') => () => this.handleDesignKey(step);
    this.brushButtons = {
      smaller: makeBtn('MISURA −', 'ed-tpl', size('BracketLeft'), 'Misura più piccola (tasto [)'),
      bigger: makeBtn('MISURA +', 'ed-tpl', size('BracketRight'), 'Misura più grande (tasto ])'),
      flipH: makeBtn('⇋ SPECCHIO', 'ed-tab', () => this.handleDesignKey('KeyH'), 'Specchia da destra a sinistra (tasto H)'),
      flipV: makeBtn('⇅ SOTTOSOPRA', 'ed-tab', () => this.handleDesignKey('KeyJ'), 'Capovolgi: le pendenze diventano soffitti (tasto J)'),
      layer: makeBtn('STRATO: PIENO', 'ed-tpl', () => this.handleDesignKey('KeyL'), 'Strato del pennello: pieno, A, B, davanti (tasto L)'),
    };
    for (const b of Object.values(this.brushButtons)) rowTabs.appendChild(b);

    const stats = document.createElement('span');
    stats.className = 'ed-stats';
    this.statsSpan = stats;
    rowTabs.appendChild(stats);

    this.toolbarEl.appendChild(rowTabs);

    // Row 2b: azioni sulla zona (visibile con lo strumento Selezione)
    const rowRegion = document.createElement('div');
    rowRegion.className = 'ed-row ed-region';
    const info = document.createElement('span');
    info.className = 'ed-hint';
    this.regionInfoEl = info;
    rowRegion.appendChild(info);
    this.regionButtons = {
      copy: makeBtn('📋 COPIA', 'ed-act', () => this.copyRegionToClipboard(false), 'Copia terreno e oggetti della zona (Ctrl+C)'),
      cut: makeBtn('✂ TAGLIA', 'ed-act', () => this.copyRegionToClipboard(true), 'Copia la zona e poi svuotala (Ctrl+X)'),
      paste: makeBtn('📌 INCOLLA', 'ed-act', () => this.pasteClipboard(false), 'Incolla la copia al centro della vista; con Ctrl+V sotto il puntatore'),
      saveBlock: makeBtn('🧱 SALVA BLOCCO', 'ed-act', () => this.saveSelectedRegionAsBlock(), 'Salva terreno, oggetti e loop della zona come blocco riusabile nella libreria'),
      clear: makeBtn(
        '🧹 SVUOTA',
        'ed-exit',
        () => {
          if (this.liveRegion()) this.clearSelectedRegion(false);
          else if (this.liveSelection()) this.deleteSelected();
          else this.deletePicked();
        },
        'Togli terreno e oggetti dalla zona, o l\'oggetto scelto (Canc)',
      ),
      objects: makeBtn('🗑 SOLO OGGETTI', 'ed-exit', () => this.clearSelectedRegion(true), 'Togli solo gli oggetti, il terreno resta (Maiusc+Canc)'),
      angle: makeBtn(
        '∟ ANGOLO DRITTO',
        'ed-act',
        () => this.toggleSelectedRegionFlag(),
        'Segna le pendenze e le curve della zona come bordi di rampa: chi le tocca le sente piane o verticali, non inclinate. Premi di nuovo per togliere il segno (squadretta rosa)',
      ),
      none: makeBtn('✕ DESELEZIONA', 'ed-tpl', () => this.deselectAll(), 'Togli la selezione (Esc)'),
    };
    for (const b of Object.values(this.regionButtons)) rowRegion.appendChild(b);
    this.regionRowEl = rowRegion;
    this.toolbarEl.appendChild(rowRegion);

    // Row 3: Object Inspector (selected object properties, or level name when nothing is selected)
    const rowInspector = document.createElement('div');
    rowInspector.className = 'ed-row ed-inspector';
    this.inspectorRowEl = rowInspector;
    this.toolbarEl.appendChild(rowInspector);

    // Row 4: Save slots panel (toggled by 📂 SLOT)
    const rowSlots = document.createElement('div');
    rowSlots.className = 'ed-row ed-slots';
    rowSlots.hidden = true;
    this.slotsRowEl = rowSlots;
    this.toolbarEl.appendChild(rowSlots);

    // Row 5: Reusable tile block library panel (toggled by 🧱 BLOCCHI)
    const rowBlocks = document.createElement('div');
    rowBlocks.className = 'ed-row ed-blocks';
    rowBlocks.hidden = true;
    this.blocksRowEl = rowBlocks;
    this.toolbarEl.appendChild(rowBlocks);

    this.renderPaletteTools();
    this.renderInspector();
  }

  /** Save into an existing slot (overwrite) or a new one; also feeds the Data Select EDITOR slot. */
  private saveToSlot(slotId: string | null): void {
    const result = saveLevelSlot(this.level, renderLevelThumbnail(this.level), slotId);
    if (!result.ok) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast(
        result.reason === 'full'
          ? `SLOT PIENI (${MAX_LEVEL_SLOTS}): SOVRASCRIVINE O ELIMINANE UNO`
          : 'ERRORE SALVATAGGIO (MEMORIA DEL BROWSER)'
      );
      this.slotsOpen = true;
      this.renderSlotsPanel();
      return;
    }
    saveCustomLevelToStorage(this.level);
    this.activeSlotId = result.slot.id;
    this.callbacks.onPlaySfx('ring');
    this.showToast(result.created ? `SALVATO IN UN NUOVO SLOT: ${this.level.name}` : `SLOT AGGIORNATO: ${this.level.name}`);
    this.renderSlotsPanel();
  }

  /** Solo in sviluppo (`npm run dev`): salva l'Act della campagna su `web/src/game/levels/<id>.json`. */
  private async saveCampaignAct(): Promise<void> {
    if (!import.meta.env.DEV) return;
    const id = this.activeCampaignStageId;
    if (!id) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast('CARICA PRIMA UN ACT DA TEMPLATE ▾ PER SALVARLO');
      return;
    }
    const info = stageInfo(id);
    if (!window.confirm(`Salvare le modifiche su web/src/game/levels/${id}.json (${info.zone} ACT ${info.act})?`)) {
      return;
    }
    const clean = sanitizeLevelJSON(serializeLevel(this.level));
    if (!clean) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast('LIVELLO NON VALIDO: IMPOSSIBILE SALVARE');
      return;
    }
    try {
      const res = await fetch(CAMPAIGN_DEV_SAVE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, level: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; file?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      updateStageJSON(id, clean);
      this.callbacks.onPlaySfx('ring');
      this.showToast(`SALVATO SU DISCO: ${data.file ?? `levels/${id}.json`}`);
    } catch (err) {
      this.callbacks.onPlaySfx('wall_break');
      const msg = err instanceof Error ? err.message : 'ERRORE DI RETE';
      this.showToast(`ERRORE SALVATAGGIO ACT: ${msg.toUpperCase()}`);
    }
  }

  private renderSlotsPanel(): void {
    const row = this.slotsRowEl;
    if (!row) return;
    row.hidden = !this.slotsOpen;
    this.slotsBtn?.classList.toggle('active', this.slotsOpen);
    if (!this.slotsOpen) return;
    row.innerHTML = '';

    const slots = listLevelSlots();
    const head = document.createElement('span');
    head.className = 'ed-lbl';
    head.textContent = `📂 SLOT ${slots.length}/${MAX_LEVEL_SLOTS}`;
    row.appendChild(head);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'ed-btn ed-act';
    addBtn.textContent = '+ NUOVO SLOT';
    addBtn.title = 'Salva il livello attuale in un nuovo slot';
    addBtn.disabled = slots.length >= MAX_LEVEL_SLOTS;
    addBtn.addEventListener('click', () => this.saveToSlot(null));
    row.appendChild(addBtn);

    if (slots.length === 0) {
      const hint = document.createElement('span');
      hint.className = 'ed-hint';
      hint.textContent = 'Nessuno slot salvato: premi 💾 SALVA o + NUOVO SLOT';
      row.appendChild(hint);
      return;
    }

    for (const slot of slots) {
      const card = document.createElement('div');
      card.className = 'ed-slot';
      card.classList.toggle('active', slot.id === this.activeSlotId);

      if (slot.thumb) {
        const img = document.createElement('img');
        img.src = slot.thumb;
        img.alt = '';
        img.width = 120;
        img.height = 30;
        card.appendChild(img);
      }
      const info = document.createElement('div');
      info.className = 'ed-slot-info';
      const nm = document.createElement('b');
      nm.textContent = slot.name;
      const dt = document.createElement('span');
      dt.textContent = formatSlotDate(slot.savedAt);
      info.appendChild(nm);
      info.appendChild(dt);
      card.appendChild(info);

      const mk = (label: string, title: string, onClick: () => void, cls = 'ed-tpl') => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `ed-btn ${cls}`;
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', onClick);
        return b;
      };
      card.appendChild(
        mk('CARICA', 'Apri questo slot nell\'editor', () => {
          const lvl = loadLevelSlot(slot.id);
          if (!lvl) {
            this.showToast('SLOT ILLEGGIBILE');
            return;
          }
          this.pushUndo();
          this.level = lvl;
          this.activeSlotId = slot.id;
          this.activeCampaignStageId = null;
          this.camX = Math.max(0, Math.floor(lvl.spawnX - 120));
          this.clampCamera();
          this.syncToolbarUI();
          this.renderSlotsPanel();
          this.callbacks.onPlaySfx('menu_confirm');
          this.showToast(`CARICATO: ${lvl.name}`);
        })
      );
      card.appendChild(
        mk('🗺 MAPPA', 'Apri in un\'altra scheda la mappa intera del livello salvato in questo slot, con le sue misure', () => {
          window.open(`./map.html?act=${encodeURIComponent(slotMapId(slot.id))}`, '_blank', 'noopener');
        })
      );
      card.appendChild(mk('SOVRASCRIVI', 'Salva il livello attuale al posto di questo slot', () => this.saveToSlot(slot.id)));
      card.appendChild(
        mk(
          '✕',
          'Elimina questo slot',
          () => {
            if (!window.confirm(`Eliminare lo slot "${slot.name}"? L'operazione non si può annullare.`)) return;
            deleteLevelSlot(slot.id);
            if (this.activeSlotId === slot.id) this.activeSlotId = null;
            this.callbacks.onPlaySfx('wall_break');
            this.showToast('SLOT ELIMINATO');
            this.renderSlotsPanel();
          },
          'ed-exit'
        )
      );
      row.appendChild(card);
    }
  }

  private renderBlocksPanel(): void {
    const row = this.blocksRowEl;
    if (!row) return;
    row.hidden = !this.blocksOpen;
    this.blocksBtn?.classList.toggle('active', this.blocksOpen);
    if (!this.blocksOpen) return;
    row.innerHTML = '';

    const saved = listSavedBlocks();
    const builtins = getBuiltinTileBlocks();

    const head = document.createElement('span');
    head.className = 'ed-lbl';
    head.textContent = `🧱 BLOCCHI ${saved.length}/${MAX_SAVED_BLOCKS}`;
    row.appendChild(head);

    const mk = (label: string, title: string, onClick: () => void, cls = 'ed-tpl', active = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ed-btn ${cls}`;
      if (active) b.classList.add('active');
      b.textContent = label;
      b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };

    row.appendChild(
      mk(
        '⇄ SPECCHIA H',
        'Posa il blocco specchiato in orizzontale (tasto H mentre lo posi)',
        () => {
          this.flipBlocks('h');
          this.callbacks.onPlaySfx('menu_move');
        },
        'ed-tpl',
        this.blockFlipH
      )
    );
    row.appendChild(
      mk(
        '⇅ SPECCHIA V',
        'Posa il blocco specchiato in verticale (tasto J mentre lo posi)',
        () => {
          this.flipBlocks('v');
          this.callbacks.onPlaySfx('menu_move');
        },
        'ed-tpl',
        this.blockFlipV
      )
    );
    row.appendChild(
      mk(
        this.blockTerrainOnly ? '◌ SOLO TERRENO' : '● CON OGGETTI',
        'Posa i blocchi con i loro oggetti e loop, o solo il terreno. Specchiati si girano anche gli oggetti; sottosopra restano solo quelli sospesi',
        () => {
          this.blockTerrainOnly = !this.blockTerrainOnly;
          if (this.stamp) this.armStamp(this.stamp.block);
          else this.renderBlocksPanel();
          this.callbacks.onPlaySfx('menu_move');
        },
        'ed-tpl',
        this.blockTerrainOnly
      )
    );
    const expBtn = mk(
      '⬇ ESPORTA',
      'Esporta i blocchi salvati in un file JSON',
      () => {
        if (saved.length === 0) {
          this.showToast('NESSUN BLOCCO UTENTE DA ESPORTARE');
          return;
        }
        const data = exportBlockLibraryJSON(saved.map((e) => e.block));
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'sonic_tile_blocks.json';
        a.click();
        URL.revokeObjectURL(url);
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast(`ESPORTATI ${saved.length} BLOCCHI (.JSON)`);
      },
      'ed-act'
    );
    expBtn.disabled = saved.length === 0;
    row.appendChild(expBtn);

    row.appendChild(
      mk('⬆ IMPORTA', 'Importa blocchi riusabili da JSON', () => this.blockFileInput?.click(), 'ed-act')
    );

    const addCard = (block: TileBlock, isBuiltin: boolean) => {
      const card = document.createElement('div');
      card.className = 'ed-slot ed-block';
      const armed = this.stamp?.block.id === block.id;
      card.classList.toggle('active', armed);
      const thumb = renderBlockThumbnail(block);
      if (thumb) {
        const img = document.createElement('img');
        img.src = thumb;
        img.alt = '';
        img.width = 64;
        img.height = 36;
        card.appendChild(img);
      }
      const info = document.createElement('div');
      info.className = 'ed-slot-info';
      const nm = document.createElement('b');
      nm.textContent = block.name;
      const meta = document.createElement('span');
      const layers: string[] = [];
      if (block.planeA || block.planeB) layers.push('A/B');
      if (block.customTiles && block.customTiles.length > 0) layers.push('CURVE');
      const objects = blockObjectCount(block);
      if (objects > 0) layers.push(`${objects} OGG.`);
      const suffix = layers.length > 0 ? ` • ${layers.join('+')}` : '';
      meta.textContent = `${block.width}×${block.height}${suffix}`;
      info.appendChild(nm);
      info.appendChild(meta);
      if (isBuiltin) {
        const tag = document.createElement('span');
        tag.className = 'ed-block-tag';
        tag.textContent = 'BASE';
        info.appendChild(tag);
      }
      card.appendChild(info);

      card.appendChild(
        mk(
          'POSA',
          `Scegli "${block.name}": ogni clic sulla mappa ne posa una copia (Esc, tasto destro o di nuovo POSA per smettere)`,
          () => {
            if (armed) this.disarmStamp();
            else this.armStamp(block);
            this.callbacks.onPlaySfx('menu_move');
          },
          'ed-act',
          armed
        )
      );

      if (!isBuiltin) {
        card.appendChild(
          mk(
            '✕',
            'Elimina questo blocco dalla libreria',
            () => {
              if (!window.confirm(`Eliminare il blocco "${block.name}" dalla libreria?`)) return;
              deleteSavedBlock(block.id);
              if (this.stamp?.block.id === block.id) this.disarmStamp();
              this.callbacks.onPlaySfx('wall_break');
              this.showToast('BLOCCO ELIMINATO');
              this.renderBlocksPanel();
            },
            'ed-exit'
          )
        );
      }
      row.appendChild(card);
    };

    for (const entry of saved) addCard(entry.block, false);
    for (const block of builtins) addCard(block, true);
  }

  /** Prepara un blocco della libreria: da qui ogni clic sulla mappa ne posa una copia. */
  private armStamp(block: TileBlock): void {
    this.stamp = { block, clip: blockToRegionClip(block, { flipH: this.blockFlipH, flipV: this.blockFlipV, terrainOnly: this.blockTerrainOnly }) };
    this.drag = null;
    this.setRegion(null);
    this.picked = null;
    this.select(null);
    this.syncToolbarUI();
    this.renderBlocksPanel();
    const how = this.touch
      ? 'TIENI IL DITO SULLA MAPPA, SPOSTALO E ALZALO PER POSARE'
      : 'CLICCA SULLA MAPPA PER POSARLO • ESC PER SMETTERE';
    this.showToast(`${this.stampText()}: ${how}`);
  }

  private disarmStamp(): void {
    if (!this.stamp) return;
    this.stamp = null;
    this.syncToolbarUI();
    this.renderBlocksPanel();
  }

  /** Cambia strumento; un blocco pronto da posare si lascia. */
  private setTool(tool: EditorToolId): void {
    this.tool = tool;
    this.disarmStamp();
  }

  /** Specchia i blocchi della libreria (pulsanti del pannello, o H e J con un blocco pronto da posare). */
  private flipBlocks(axis: 'h' | 'v'): void {
    if (axis === 'h') this.blockFlipH = !this.blockFlipH;
    else this.blockFlipV = !this.blockFlipV;
    if (this.stamp) this.armStamp(this.stamp.block);
    else this.renderBlocksPanel();
  }

  private stampText(): string {
    if (!this.stamp) return '';
    const flips = `${this.blockFlipH ? 'H' : ''}${this.blockFlipV ? 'V' : ''}`;
    const all = blockObjectCount(this.stamp.block);
    const left = all - blockObjectCount(this.stamp.clip);
    // Senza oggetti per scelta, o perché capovolti non funzionano: si dice quanti restano fuori
    const bare = left === 0 ? '' : left === all ? ' SOLO TERRENO' : ` SENZA ${left} ${left === 1 ? 'OGGETTO' : 'OGGETTI'}`;
    return `BLOCCO "${this.stamp.block.name}" ${this.stamp.clip.w}×${this.stamp.clip.h}${flips ? ` [${flips}]` : ''}${bare}`;
  }

  /** L'anteprima sotto il dito. Via dalla mappa, o sulla minimappa che la copre, non c'è: lì non si posa. */
  private followFinger(x: number, y: number): void {
    this.finger = { x, y };
    const pos = this.canvasToWorld(x, y);
    const off = !this.isOnScreen(pos.sx, pos.sy) || this.isInsideMinimap(pos.sx, pos.sy);
    this.hoverTx = off ? -1 : pos.tx;
    this.hoverTy = off ? -1 : pos.ty;
  }

  /** Posa il blocco pronto con il centro sulla tile indicata; una voce di Annulla per ogni posa. */
  private placeStamp(tx: number, ty: number): void {
    const t = this.level.terrain;
    if (!this.stamp || !t.inBounds(tx, ty)) return;
    const at = stampAnchor(this.stamp.clip, tx, ty, t.width, t.height);
    const report: PasteReport = { dropped: 0, outside: 0 };
    const { json, placed } = placeFloating(serializeLevel(this.level), this.stamp.clip, at.tx, at.ty, report);
    if (!placed) return;
    this.pushUndo();
    this.applyLevelJSON(json, null, null);
    this.callbacks.onPlaySfx('menu_confirm');
    this.showToast(`${this.stampText()} POSATO${lostText(report)} • CTRL+Z ANNULLA`);
  }

  private saveSelectedRegionAsBlock(): void {
    const f = this.liveFloating();
    const r = this.liveRegion();
    if (!f && !r) {
      this.showToast('PRIMA SCEGLI UNA ZONA CON SELEZIONA (V)');
      return;
    }
    const clip = f ? f.clip : copyRegion(serializeLevel(this.level), r!);
    if (clip.w > TILE_BLOCK_MAX_DIM || clip.h > TILE_BLOCK_MAX_DIM) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast(`ZONA TROPPO GRANDE PER UN BLOCCO (MAX ${TILE_BLOCK_MAX_DIM}×${TILE_BLOCK_MAX_DIM})`);
      return;
    }
    const defaultName = `BLOCCO ${clip.w}x${clip.h}`;
    const chosen = window.prompt('Nome del blocco riusabile:', defaultName);
    if (chosen === null) return;
    const name = chosen.trim() || defaultName;
    const existingIds = new Set(listSavedBlocks().map((e) => e.block.id));
    const id = makeUniqueBlockId(name, existingIds);
    const block = regionClipToTileBlock(clip, id, name);
    if (!block) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast('LA ZONA È VUOTA: NIENTE DA SALVARE');
      return;
    }
    const res = saveBlockToLibrary(block);
    if (!res.ok) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast(
        res.reason === 'full'
          ? `LIBRERIA PIENA (MAX ${MAX_SAVED_BLOCKS}): ELIMINA UN BLOCCO`
          : 'ERRORE SALVATAGGIO BLOCCO'
      );
      return;
    }
    this.blocksOpen = true;
    this.slotsOpen = false;
    this.renderSlotsPanel();
    this.renderBlocksPanel();
    this.callbacks.onPlaySfx('ring');
    this.showToast(`BLOCCO SALVATO: ${res.entry.block.name} (${block.width}×${block.height})`);
  }

  private renderInspector(): void {
    const row = this.inspectorRowEl;
    if (!row) return;
    const sel = this.liveSelection();
    const model = describeSelection(this.level, sel);
    const key = JSON.stringify({ sel, model, lvl: this.level.name });
    if (key === this.inspectorKey) return;
    this.inspectorKey = key;
    row.innerHTML = '';
    if (!model) return;

    const title = document.createElement('span');
    title.className = 'ed-lbl';
    title.textContent = `🔎 ${model.title}`;
    row.appendChild(title);

    for (const f of model.fields) {
      const wrap = document.createElement('label');
      wrap.className = 'ed-field';
      const cap = document.createElement('span');
      cap.textContent = f.label;
      wrap.appendChild(cap);

      let input: HTMLInputElement | HTMLSelectElement;
      if (f.kind === 'select') {
        const s = document.createElement('select');
        for (const opt of f.options ?? []) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          s.appendChild(o);
        }
        s.value = String(f.value);
        input = s;
      } else {
        const i = document.createElement('input');
        i.type = f.kind === 'number' ? 'number' : 'text';
        if (f.kind === 'number') {
          if (f.min !== undefined) i.min = String(f.min);
          if (f.max !== undefined) i.max = String(f.max);
          if (f.step !== undefined) i.step = String(f.step);
          i.style.inlineSize = '62px';
        } else {
          i.maxLength = 28;
          i.style.inlineSize = '170px';
        }
        i.value = String(f.value);
        input = i;
      }
      input.className = 'ed-input';
      input.addEventListener('change', () => {
        // La voce di Annulla si registra solo se il valore è valido: così il Ripeti non va perso.
        const before = this.snapshot();
        const ok = applyInspectorField(this.level, this.liveSelection(), f.key, input.value);
        if (ok) this.recordUndo(before);
        else this.showToast('VALORE NON VALIDO');
        this.inspectorKey = '';
        this.syncToolbarUI();
        if (ok) this.callbacks.onPlaySfx('menu_move');
      });
      wrap.appendChild(input);
      row.appendChild(wrap);
    }

    if (model.deletable) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'ed-btn ed-exit';
      del.textContent = '🗑 ELIMINA';
      del.title = 'Elimina l\'oggetto selezionato (Canc)';
      del.addEventListener('click', () => this.deleteSelected());
      row.appendChild(del);
    } else {
      const hint = document.createElement('span');
      hint.className = 'ed-hint';
      hint.textContent = 'Usa ↖ SELEZIONA e scegli un oggetto per modificarne le proprietà';
      row.appendChild(hint);
    }
  }

  private deleteSelected(): void {
    const sel = this.liveSelection();
    if (!sel) return;
    this.pushUndo();
    this.picked = null;
    if (deleteSelection(this.level, sel)) {
      this.callbacks.onPlaySfx('wall_break');
      this.showToast('OGGETTO ELIMINATO');
    }
    this.select(null);
    this.syncToolbarUI();
  }

  private renderPaletteTools(): void {
    if (!this.paletteRowEl) return;
    this.paletteRowEl.innerHTML = '';
    this.toolButtons.clear();

    const tab = EDITOR_TABS.find((t) => t.id === this.activeTab) ?? EDITOR_TABS[0];
    for (const t of toolsOfTab(tab)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-btn ed-tool';
      btn.textContent = t.label;
      btn.title = t.title;
      btn.addEventListener('click', () => {
        if (t.id === 'zone_prop' && this.tool === 'zone_prop') this.zonePropIndex++;
        if (t.id === 'monitor' && this.tool === 'monitor') {
          const nextIdx = (MONITOR_CYCLE.indexOf(this.monitorKind) + 1) % MONITOR_CYCLE.length;
          this.monitorKind = MONITOR_CYCLE[nextIdx];
        }
        this.setTool(t.id);
        this.syncToolbarUI();
        this.callbacks.onPlaySfx('menu_move');
      });
      this.toolButtons.set(t.id, btn);
      this.paletteRowEl.appendChild(btn);
    }
  }

  private syncToolbarUI(): void {
    for (const [id, btn] of this.tabButtons.entries()) {
      btn.classList.toggle('active', id === this.activeTab);
    }
    this.selectBtn?.classList.toggle('active', this.tool === 'select' && !this.stamp);
    if (this.zoomBtn) this.zoomBtn.textContent = `🔍 ${Math.round(this.zoom * 100)}%`;
    for (const [id, btn] of this.toolButtons.entries()) {
      btn.classList.toggle('active', id === this.tool && !this.stamp);
      if (id === 'monitor') {
        btn.textContent = `TV:${this.monitorKind.slice(0, 4).toUpperCase()}`;
      }
      if (id === 'zone_prop') {
        const kind = this.currentZoneProp();
        btn.textContent = `Decoro: ${ownObjectLabel(this.level.biome, kind) ?? ZONE_PROP_LABELS[kind]}`;
      }
      // Palme, cascate e nemici col nome che dà loro il plugin del bioma
      if (isObjectKind(id)) btn.textContent = ownObjectLabel(this.level.biome, id) ?? editorTool(id)?.label ?? id;
    }
    if (this.brushButtons) {
      const spec = this.stamp ? undefined : editorTool(this.tool);
      const { smaller, bigger, flipH, flipV, layer } = this.brushButtons;
      smaller.hidden = bigger.hidden = !spec?.sizes;
      flipH.hidden = flipV.hidden = layer.hidden = !spec?.brush;
      flipH.classList.toggle('active', this.brush.flipH);
      flipV.classList.toggle('active', this.brush.flipV);
      layer.textContent = `STRATO: ${LevelEditor.LAYER_LABEL[this.brush.layer]}`;
    }
    if (this.biomeBtn) {
      this.biomeBtn.textContent = biomeLabel(this.level.biome);
    }
    if (this.lavaBtn) {
      this.lavaBtn.textContent = this.level.objects.lavaLevelY !== null ? '🔥 LAVA: ON' : '🔥 LAVA: OFF';
    }
    if (this.themeBtn) {
      this.themeBtn.textContent = this.level.theme === 'sunset' ? '🌅 TRAMONTO' : '☀ MATTINA';
    }
    if (this.waterBtn) {
      this.waterBtn.textContent = this.level.waterLevelY ? '💧 ACQUA: ON' : '💧 ACQUA: OFF';
    }
    if (this.widthBtn) {
      this.widthBtn.textContent = `📏 ${this.level.terrain.width}×${this.level.terrain.height}`;
    }
    if (import.meta.env.DEV && this.saveCampaignBtn) {
      const id = this.activeCampaignStageId;
      this.saveCampaignBtn.disabled = !id;
      if (id) {
        const info = stageInfo(id);
        this.saveCampaignBtn.textContent = `💾 SALVA ${id.toUpperCase()}`;
        this.saveCampaignBtn.title = `Salva ${info.zone} ACT ${info.act} in web/src/game/levels/${id}.json (solo sviluppo)`;
      } else {
        this.saveCampaignBtn.textContent = '💾 SALVA ACT';
        this.saveCampaignBtn.title = 'Carica prima un Act della campagna da TEMPLATE ▾ per salvarlo su disco (solo sviluppo)';
      }
    }
    if (this.undoBtn) this.undoBtn.disabled = this.undoStack.length === 0;
    if (this.redoBtn) this.redoBtn.disabled = this.redoStack.length === 0;
    if (this.statsSpan) {
      const o = this.level.objects;
      const totalObjs =
        o.rings.length +
        o.monitors.length +
        o.springs.length +
        o.enemies.length +
        o.pluginBadniks.length +
        o.pluginGimmicks.length +
        o.collapsingLedges.length +
        o.swingingPlatforms.length;
      const bossTag = o.boss ? ` BOSS:${o.boss.dropSignpostOnDefeat ? 'CARTELLO' : 'CAPSULE'}` : '';
      const enemies = o.enemies.length + o.pluginBadniks.length;
      this.statsSpan.textContent = `R:${o.rings.length} TV:${o.monitors.length} NEM:${enemies} TOT:${totalObjs}${bossTag}`;
    }
    this.renderInspector();
    this.syncRegionUI();
  }

  private syncRegionUI(): void {
    const row = this.regionRowEl;
    const btn = this.regionButtons;
    if (!row || !btn) return;
    if (this.tool !== 'select' && (this.region || this.drag)) {
      // Cambiando strumento la zona si lascia: Canc e Ctrl+X non la toccano più per sbaglio.
      this.region = null;
      this.regionOwner = null;
      this.floating = null;
      this.drag = null;
    }
    if (this.tool !== 'select') this.picked = null;
    row.hidden = this.tool !== 'select';
    const r = this.liveRegion();
    btn.copy.disabled = !r;
    btn.cut.disabled = !r;
    btn.saveBlock.disabled = !r;
    btn.clear.disabled = !r && !this.livePicked();
    btn.objects.disabled = !r;
    btn.angle.disabled = !r;
    btn.paste.disabled = !this.clipboard;
    btn.none.disabled = !r && !this.liveSelection() && !this.livePicked();
    if (this.regionInfoEl) {
      this.regionInfoEl.textContent = r
        ? this.liveFloating()
          ? `⬚ COPIA INCOLLATA ${r.w}×${r.h}: trascinala, sotto non cambia niente`
          : `⬚ ZONA ${r.w}×${r.h}: trascinala per spostarla`
        : this.livePicked()
          ? '⬚ OGGETTO SCELTO: trascinalo per spostarlo, SVUOTA lo elimina'
        : this.clipboard
          ? `⬚ Trascina sul vuoto per una zona • copia pronta ${this.clipboard.w}×${this.clipboard.h}`
          : '⬚ Trascina sul vuoto per una zona, su un oggetto per spostarlo';
      this.regionInfoEl.title =
        'Oggetti: passi di 8 px, con Maiusc di 1 px. Colonne anti-G: dalla maniglia al centro. Zone: passi di una tile, dentro il livello. Ctrl+C/X/V, Canc, Maiusc+Canc, Esc.';
    }
  }

  // --- Strumento Selezione: zona, copia/incolla, spostamento ---

  /** Sostituisce il livello con quello ricostruito da `json`, tenendo zona e oggetto scelti. */
  private applyLevelJSON(json: SonicLevelJSON, region: TileRect | null, sel: Selection | null): void {
    this.level = deserializeLevel(json);
    this.region = region;
    this.regionOwner = region ? this.level : null;
    this.selection = sel;
    this.selectionOwner = sel ? this.level : null;
    this.inspectorKey = '';
    this.clampCamera();
    this.syncToolbarUI();
  }

  private copyRegionToClipboard(cut: boolean): void {
    const f = this.liveFloating();
    if (f) {
      // Copia incollata: si copia lei, non ciò che c'era sotto; tagliarla la toglie e basta.
      this.clipboard = f.clip;
      if (cut) {
        this.pushUndo();
        this.applyLevelJSON(structuredClone(f.before), null, null);
        this.callbacks.onPlaySfx('wall_break');
        this.showToast('COPIA TOLTA E PRONTA DA INCOLLARE • CTRL+Z ANNULLA');
      } else {
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast(`COPIATO ${f.clip.w}×${f.clip.h} • CTRL+V INCOLLA`);
        this.syncRegionUI();
      }
      return;
    }
    const r = this.liveRegion();
    if (!r) {
      this.showToast('PRIMA SCEGLI UNA ZONA: TRASCINA SUL VUOTO CON SELEZIONA (V)');
      return;
    }
    const json = serializeLevel(this.level);
    const clip = copyRegion(json, r);
    if (isClipEmpty(clip)) {
      this.showToast('LA ZONA È VUOTA: NIENTE DA COPIARE');
      return;
    }
    this.clipboard = clip;
    const summary = regionSummary(r, countRegion(json, r));
    if (cut) {
      this.pushUndo();
      clearRegion(json, r);
      this.applyLevelJSON(json, r, null);
      this.callbacks.onPlaySfx('wall_break');
      this.showToast(`TAGLIATO • ${summary} • CTRL+V INCOLLA`);
    } else {
      this.callbacks.onPlaySfx('menu_confirm');
      this.showToast(`COPIATO • ${summary} • CTRL+V INCOLLA`);
      this.syncRegionUI();
    }
  }

  private pasteClipboard(atPointer: boolean): void {
    const clip = this.clipboard;
    if (!clip) {
      this.showToast('NIENTE DA INCOLLARE: COPIA PRIMA UNA ZONA (CTRL+C)');
      return;
    }
    this.pasteClip(clip, atPointer);
  }

  private pasteClip(clip: RegionClip, atPointer: boolean): void {
    const t = this.level.terrain;
    const pointer = atPointer && this.pointerOverCanvas && t.inBounds(this.hoverTx, this.hoverTy) ? { tx: this.hoverTx, ty: this.hoverTy } : null;
    const view = {
      tx: Math.floor(this.camX / TILE_SIZE),
      ty: Math.floor(this.camY / TILE_SIZE),
      w: Math.ceil(viewSize(this.zoom).w / TILE_SIZE),
      h: Math.ceil(viewSize(this.zoom).h / TILE_SIZE),
    };
    const at = pasteAnchor(clip, pointer, view);
    const before = serializeLevel(this.level);
    const report: PasteReport = { dropped: 0, outside: 0 };
    const { json, placed } = placeFloating(before, clip, at.tx, at.ty, report);
    if (!placed) {
      this.showToast('FUORI DAL LIVELLO: SPOSTA LA VISTA E RIPROVA');
      return;
    }
    this.pushUndo();
    this.setTool('select');
    this.applyLevelJSON(json, placed, null);
    this.floating = { before, clip, tx: at.tx, ty: at.ty, serial: this.editSerial, level: this.level };
    this.syncRegionUI();
    this.callbacks.onPlaySfx('menu_confirm');
    const cut = placed.w < clip.w || placed.h < clip.h ? ' TAGLIATA AL BORDO' : '';
    this.showToast(`INCOLLATO ${clip.w}×${clip.h}${cut}${lostText(report)} • TRASCINALO`);
  }

  /** Segna (o toglie) l'angolo dritto sulle tile sagomate della zona. */
  private toggleSelectedRegionFlag(): void {
    const r = this.liveRegion();
    if (!r) return;
    const before = this.snapshot();
    const done = toggleRegionFlag(this.level.terrain, r);
    if (done.full) {
      this.showToast('TROPPE TILE SU MISURA NEL LIVELLO: SCEGLI UNA ZONA PIÙ PICCOLA');
      return;
    }
    if (done.tiles === 0) {
      this.showToast('LA ZONA NON HA PENDENZE O CURVE: I BLOCCHI PIENI SONO GIÀ DRITTI');
      return;
    }
    this.recordUndo(before);
    this.syncRegionUI();
    this.callbacks.onPlaySfx('menu_confirm');
    this.showToast(`ANGOLO DRITTO ${done.flagged ? 'SU' : 'TOLTO DA'} ${done.tiles} TILE • CTRL+Z ANNULLA`);
  }

  private clearSelectedRegion(objectsOnly: boolean): void {
    const f = this.liveFloating();
    if (f) {
      // Copia incollata: si toglie lei (o solo i suoi oggetti), ciò che c'era sotto resta.
      if (objectsOnly && !clipHasObjects(f.clip)) {
        this.showToast('LA COPIA NON HA OGGETTI');
        return;
      }
      const clip = objectsOnly ? clipTerrainOnly(f.clip) : null;
      this.pushUndo();
      if (clip && !isClipEmpty(clip)) {
        const { json, placed } = placeFloating(f.before, clip, f.tx, f.ty);
        this.applyLevelJSON(json, placed, null);
        if (placed) this.floating = { ...f, clip, serial: this.editSerial, level: this.level };
        this.syncRegionUI();
        this.showToast('OGGETTI DELLA COPIA TOLTI • CTRL+Z ANNULLA');
      } else {
        this.applyLevelJSON(structuredClone(f.before), null, null);
        this.showToast('COPIA TOLTA, SOTTO È TUTTO COME PRIMA • CTRL+Z ANNULLA');
      }
      this.callbacks.onPlaySfx('wall_break');
      return;
    }
    const r = this.liveRegion();
    if (!r) return;
    const json = serializeLevel(this.level);
    const counts = countRegion(json, r);
    if (objectsOnly ? counts.objects === 0 : isClipEmpty(copyRegion(json, r))) {
      this.showToast(objectsOnly ? 'NESSUN OGGETTO NELLA ZONA' : 'LA ZONA È GIÀ VUOTA');
      return;
    }
    this.pushUndo();
    if (objectsOnly) deleteObjectsInRegion(json, r);
    else clearRegion(json, r);
    this.applyLevelJSON(json, r, null);
    this.callbacks.onPlaySfx('wall_break');
    this.showToast(objectsOnly ? `${counts.objects} OGGETTI TOLTI • CTRL+Z ANNULLA` : `ZONA SVUOTATA • CTRL+Z ANNULLA`);
  }

  /** Elimina l'oggetto scelto che non ha Inspector (anello, spina, roccia…). */
  private deletePicked(): void {
    const t = this.livePicked();
    if (!t) return;
    if (t.key === 'spawn' || t.key === 'signpost') {
      this.showToast('PARTENZA E CARTELLO SI SPOSTANO, NON SI ELIMINANO');
      return;
    }
    const json = serializeLevel(this.level);
    if (!deleteListObject(json, t.key, t.index)) return;
    this.pushUndo();
    this.applyLevelJSON(json, null, null);
    this.picked = null;
    this.syncRegionUI();
    this.callbacks.onPlaySfx('wall_break');
    this.showToast('OGGETTO ELIMINATO • CTRL+Z ANNULLA');
  }

  private deselectAll(): void {
    this.drag = null;
    this.picked = null;
    this.setRegion(null);
    this.select(null);
    this.syncRegionUI();
  }

  /** Inizio di un trascinamento con lo strumento Selezione. */
  private selectPointerDown(tx: number, ty: number, wx: number, wy: number): void {
    const r = this.liveRegion();
    if (r && tileInRect(r, tx, ty)) {
      const f = this.liveFloating();
      this.drag = {
        kind: 'moveRegion',
        startTx: tx,
        startTy: ty,
        dtx: 0,
        dty: 0,
        clip: f ? f.clip : copyRegion(serializeLevel(this.level), r),
        from: f ? { tx: f.tx, ty: f.ty, w: f.clip.w, h: f.clip.h } : r,
        floating: f !== null,
      };
      return;
    }
    const target = pickDraggableAt(this.level, wx, wy);
    if (target) {
      this.setRegion(null);
      this.setPicked(target.key, target.index);
      this.select(target.sel);
      this.syncRegionUI();
      this.callbacks.onPlaySfx('menu_move');
      this.drag = { kind: 'moveObject', target, startWx: wx, startWy: wy, dx: 0, dy: 0 };
      return;
    }
    this.select(null);
    this.picked = null;
    this.setRegion(null);
    this.drag = { kind: 'marquee', startTx: tx, startTy: ty };
  }

  private selectPointerMove(tx: number, ty: number, wx: number, wy: number, fine: boolean): void {
    const d = this.drag;
    if (!d) return;
    if (d.kind === 'moveRegion') {
      // La zona si ferma ai bordi del livello: niente va perso uscendo dal canvas.
      const t = this.level.terrain;
      const c = clampRegionDelta(d.from, tx - d.startTx, ty - d.startTy, t.width, t.height);
      d.dtx = c.dtx;
      d.dty = c.dty;
    } else if (d.kind === 'moveObject') {
      // Le pareti di fondo, le mensole di roccia e i ponti di assi stanno sulle tile: si spostano di tile intere.
      const onTiles =
        d.target.key === 'backWalls' ||
        (d.target.key === 'collapsingLedges' && this.level.objects.collapsingLedges[d.target.index]?.style !== 'floor');
      const grid = onTiles ? TILE_SIZE : undefined;
      d.dx = snapObjectDelta(wx - d.startWx, fine, grid);
      // Le colonne anti-G occupano tutta l'altezza: si spostano solo di lato.
      d.dy = d.target.key === 'gravityZones' ? 0 : snapObjectDelta(wy - d.startWy, fine, grid);
    }
  }

  private selectPointerUp(): void {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === 'marquee') {
      const t = this.level.terrain;
      const rect = clampRect(rectFromCorners(d.startTx, d.startTy, this.hoverTx, this.hoverTy), t.width, t.height);
      // Un clic senza trascinare sul vuoto toglie solo la selezione.
      if (!rect || (d.startTx === this.hoverTx && d.startTy === this.hoverTy)) {
        this.syncRegionUI();
        return;
      }
      this.setRegion(rect);
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(`${regionSummary(rect, countRegion(serializeLevel(this.level), rect))} • CTRL+C COPIA`);
    } else if (d.kind === 'moveRegion') {
      const r = this.liveRegion();
      if (!r || (d.dtx === 0 && d.dty === 0)) return;
      const f = d.floating ? this.liveFloating() : null;
      if (f) {
        // Copia sollevata: si reincolla sullo stato di prima, ciò che c'era sotto resta al suo posto.
        const ntx = f.tx + d.dtx;
        const nty = f.ty + d.dty;
        const { json, placed } = placeFloating(f.before, f.clip, ntx, nty);
        if (!placed) return;
        this.pushUndo();
        this.applyLevelJSON(json, placed, null);
        this.floating = { ...f, tx: ntx, ty: nty, serial: this.editSerial, level: this.level };
        this.syncRegionUI();
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast(`COPIA SPOSTATA DI ${signed(d.dtx)}, ${signed(d.dty)} TILE • CTRL+Z ANNULLA`);
        return;
      }
      const json = serializeLevel(this.level);
      this.pushUndo();
      const moved = moveRegion(json, r, d.dtx, d.dty);
      this.applyLevelJSON(json, moved, null);
      this.callbacks.onPlaySfx('menu_confirm');
      this.showToast(moved ? `ZONA SPOSTATA DI ${signed(d.dtx)}, ${signed(d.dty)} TILE • CTRL+Z ANNULLA` : 'ZONA FINITA FUORI DAL LIVELLO • CTRL+Z ANNULLA');
    } else {
      if (d.dx === 0 && d.dy === 0) return;
      const json = serializeLevel(this.level);
      if (!moveObject(json, d.target.key, d.target.index, d.dx, d.dy)) return;
      this.pushUndo();
      this.applyLevelJSON(json, null, d.target.sel);
      this.setPicked(d.target.key, d.target.index);
      this.syncRegionUI();
      this.callbacks.onPlaySfx('menu_confirm');
      this.showToast(`OGGETTO SPOSTATO DI ${signed(d.dx)}, ${signed(d.dy)} PX • CTRL+Z ANNULLA`);
    }
  }

  private renderSelectTool(ctx: CanvasRenderingContext2D, camX: number, camY: number, tick: number): void {
    if (this.tool !== 'select') return;
    const d = this.drag;
    const r = this.liveRegion();
    // Maniglie delle colonne anti-G: l'unico punto da cui si prendono.
    for (const gz of this.level.objects.gravityZones) {
      const sx = gz.x - camX;
      const view = viewSize(this.zoom);
      if (sx > -GRAVITY_HANDLE_HALF && sx < view.w + GRAVITY_HANDLE_HALF) drawGravityHandle(ctx, sx, GRAVITY_HANDLE_HALF, view.h, tick);
    }
    if (d?.kind === 'marquee') {
      const t = this.level.terrain;
      const rect = clampRect(rectFromCorners(d.startTx, d.startTy, this.hoverTx, this.hoverTy), t.width, t.height);
      if (rect) drawMarquee(ctx, rect, camX, camY);
      return;
    }
    // Le tile con l'angolo segnalato, in tutta la vista
    const shown = viewSize(this.zoom);
    const inView: TileRect = {
      tx: Math.floor(camX / TILE_SIZE),
      ty: Math.floor(camY / TILE_SIZE),
      w: Math.ceil(shown.w / TILE_SIZE) + 1,
      h: Math.ceil(shown.h / TILE_SIZE) + 1,
    };
    drawFlaggedMarks(ctx, flaggedTilesInRegion(this.level.terrain, inView), camX, camY);
    if (r) drawRegionFrame(ctx, r, camX, camY, tick, d?.kind === 'moveRegion' ? '' : this.touch ? 'COPIA' : 'CTRL+C');
    if (d?.kind === 'moveRegion' && r && (d.dtx !== 0 || d.dty !== 0)) {
      drawClipGhost(ctx, d.clip, d.from.tx + d.dtx, d.from.ty + d.dty, camX, camY, REGION_META, this.level.terrain.pixelHeight);
    } else if (d?.kind === 'moveObject' && (d.dx !== 0 || d.dy !== 0)) {
      drawObjectGhost(ctx, d.target.bounds, d.dx, d.dy, camX, camY);
    }
  }

  private canvasToScreen(clientX: number, clientY: number): { sx: number; sy: number } {
    const p = clientToScreen(clientX, clientY, this.canvas.getBoundingClientRect(), SCREEN_WIDTH, SCREEN_HEIGHT);
    return { sx: p.x, sy: p.y };
  }

  private canvasToWorld(clientX: number, clientY: number): { sx: number; sy: number; wx: number; wy: number; tx: number; ty: number } {
    const { sx, sy } = this.canvasToScreen(clientX, clientY);
    const { wx, wy } = screenToWorld(sx, sy, this.camX, this.camY, this.zoom);
    return {
      sx,
      sy,
      wx,
      wy,
      tx: Math.floor(wx / TILE_SIZE),
      ty: Math.floor(wy / TILE_SIZE),
    };
  }

  /** false sulle bande del 4:3: lì non c'è livello da modificare. */
  private isOnScreen(sx: number, sy: number): boolean {
    return sx >= 0 && sy >= 0 && sx < SCREEN_WIDTH && sy < SCREEN_HEIGHT;
  }

  private isInsideMinimap(sx: number, sy: number): boolean {
    return sx >= MINIMAP_X && sx <= MINIMAP_X + MINIMAP_W && sy >= MINIMAP_Y && sy <= MINIMAP_Y + MINIMAP_H;
  }

  private scrubMinimapTo(sx: number, sy: number): void {
    const txRatio = Math.max(0, Math.min(1, (sx - MINIMAP_X) / MINIMAP_W));
    const tyRatio = Math.max(0, Math.min(1, (sy - MINIMAP_Y) / MINIMAP_H));
    const view = viewSize(this.zoom);
    this.camX = txRatio * this.level.terrain.pixelWidth - view.w / 2;
    this.camY = tyRatio * this.level.terrain.pixelHeight - view.h / 2;
    this.clampCamera();
  }

  private bindEvents(): void {
    // Dito o tastiera: decide l'ultimo gesto (all'inizio, il tipo di schermo). Anche sui pulsanti, non solo sulla mappa.
    this.touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    window.addEventListener('pointerdown', (e) => (this.touch = e.pointerType !== 'mouse'), true);

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (isEditableTarget(e.target)) return;
      this.touch = false;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.code === 'KeyC' || e.code === 'KeyX')) {
        if (this.tool === 'select' && this.liveRegion()) {
          e.preventDefault();
          this.copyRegionToClipboard(e.code === 'KeyX');
        } else if (this.tool === 'select' && !window.getSelection()?.toString()) {
          // Senza zona la scorciatoia resta del browser (copia del testo scelto nella pagina).
          this.showToast('PRIMA SCEGLI UNA ZONA: TRASCINA SUL VUOTO');
        }
        return;
      }
      if (mod && e.code === 'KeyV') {
        if (this.clipboard) {
          e.preventDefault();
          this.pasteClipboard(true);
        }
        return;
      }
      if (e.code === 'Escape' && this.stamp) {
        e.preventDefault();
        this.disarmStamp();
        this.showToast('POSA DEL BLOCCO FINITA');
        return;
      }
      if (e.code === 'Escape' && (this.liveRegion() || this.liveSelection() || this.livePicked() || this.drag)) {
        e.preventDefault();
        this.deselectAll();
        return;
      }
      if ((e.code === 'Delete' || e.code === 'Backspace') && this.tool === 'select' && this.liveRegion()) {
        e.preventDefault();
        this.clearSelectedRegion(e.shiftKey);
        return;
      }
      if (e.code === 'KeyV') {
        this.setTool('select');
        this.syncToolbarUI();
        return;
      }
      if ((e.code === 'Delete' || e.code === 'Backspace') && this.liveSelection()) {
        e.preventDefault();
        this.deleteSelected();
        return;
      }
      if ((e.code === 'Delete' || e.code === 'Backspace') && this.tool === 'select' && this.livePicked()) {
        e.preventDefault();
        this.deletePicked();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
        e.preventDefault();
        this.saveToSlot(this.activeSlotId);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
        e.preventDefault();
        this.redo();
        return;
      }
      if (e.code === 'F5') {
        e.preventDefault();
        this.callbacks.onPlaySfx('menu_confirm');
        this.callbacks.onPlaytest(cloneLevelData(this.level), false);
        return;
      }
      if (e.code === 'KeyG') {
        this.showGrid = !this.showGrid;
        return;
      }
      if (e.code === 'Escape' && this.pickingPlaytestStart) {
        e.preventDefault();
        this.pickingPlaytestStart = false;
        this.showToast('PLAYTEST DA QUI ANNULLATO');
        return;
      }
      if (e.code === 'F6' || e.code === 'F7') {
        e.preventDefault();
        if (!e.repeat) this.playtestFromHere(e.code === 'F7');
        return;
      }
      // AltGr (Ctrl+Alt su Windows) serve per [ e ] sulle tastiere italiane: non è una scorciatoia con Ctrl.
      const altGr = e.ctrlKey && e.altKey;
      const design = designKeyOf(e.code, e.key);
      if (design && (!mod || altGr)) {
        e.preventDefault();
        // Tenendo premuto si ripetono solo misure e zoom; gli interruttori (T, P, H, J, L) scattano una volta.
        if (!e.repeat || design === 'BracketLeft' || design === 'BracketRight') this.handleDesignKey(design);
        return;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        this.camX += (e.deltaY !== 0 ? e.deltaY : e.deltaX) * 0.5;
        this.clampCamera();
      },
      { passive: false }
    );

    this.canvas.addEventListener('pointerenter', () => {
      this.pointerOverCanvas = true;
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.pointerOverCanvas = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      // Un secondo dito (o il d-pad sullo schermo) non ruba il gesto in corso.
      if (this.isBusy() && this.activePointer !== null && e.pointerId !== this.activePointer) return;
      this.pointerOverCanvas = true;
      if (e.pointerType !== 'mouse') {
        // Col dito il puntatore resta catturato dal canvas finché non si alza.
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      const pos = this.canvasToWorld(e.clientX, e.clientY);
      if (!this.isOnScreen(pos.sx, pos.sy)) return;
      this.activePointer = e.pointerId;
      this.hoverTx = pos.tx;
      this.hoverTy = pos.ty;
      this.lastPaintedKey = '';
      this.strokeSavedUndo = false;

      // Interactive Minimap click/scrub!
      if (this.pickingPlaytestStart) {
        this.activePointer = null;
        if (e.button === 0) this.playtestFromHere(false, pos.tx, pos.ty);
        else this.pickingPlaytestStart = false;
        return;
      }

      if (e.button === 0 && this.isInsideMinimap(pos.sx, pos.sy)) {
        this.scrubbingMinimap = true;
        this.scrubMinimapTo(pos.sx, pos.sy);
        return;
      }

      if (e.button === 1) {
        this.panning = true;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.panCamStartX = this.camX;
        this.panCamStartY = this.camY;
        return;
      }

      if (this.stamp) {
        if (e.pointerType !== 'mouse' && e.button === 0) {
          // Col dito non c'è un cursore da seguire: l'anteprima si vede tenendolo giù, si posa alzandolo.
          this.stampDragging = true;
          this.followFinger(e.clientX, e.clientY);
          return;
        }
        // Un clic, una copia: niente gesto da seguire. Il tasto destro lascia il blocco invece di cancellare.
        this.activePointer = null;
        if (e.button === 0) this.placeStamp(pos.tx, pos.ty);
        else this.disarmStamp();
        return;
      }

      if (this.tool === 'select' && e.button === 0) {
        this.selectPointerDown(pos.tx, pos.ty, pos.wx, pos.wy);
        return;
      }

      if (this.tool === 'box_fill' && (e.button === 0 || e.button === 2)) {
        this.boxDragging = true;
        this.boxEraseMode = e.button === 2;
        this.boxStartTx = pos.tx;
        this.boxStartTy = pos.ty;
        return;
      }

      if (e.button === 2 || this.tool === 'erase') {
        this.erasing = true;
        this.ensureStrokeUndo();
        this.eraseAt(pos.tx, pos.ty, pos.wx, pos.wy);
      } else if (e.button === 0) {
        this.painting = true;
        this.applyToolAt(pos.tx, pos.ty, true);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      if (this.isBusy() && this.activePointer !== null && e.pointerId !== this.activePointer) return;
      if (this.scrubbingMinimap) {
        const { sx, sy } = this.canvasToScreen(e.clientX, e.clientY);
        this.scrubMinimapTo(sx, sy);
        return;
      }
      if (this.panning) {
        const k = 1 / containBox(this.canvas.getBoundingClientRect(), SCREEN_WIDTH, SCREEN_HEIGHT).scale / this.zoom;
        this.camX = this.panCamStartX - (e.clientX - this.panStartX) * k;
        this.camY = this.panCamStartY - (e.clientY - this.panStartY) * k;
        this.clampCamera();
        return;
      }

      const pos = this.canvasToWorld(e.clientX, e.clientY);
      this.hoverTx = pos.tx;
      this.hoverTy = pos.ty;

      if (this.stampDragging) this.followFinger(e.clientX, e.clientY);
      if (this.boxDragging || this.stampDragging) return;
      if (this.drag) {
        this.selectPointerMove(pos.tx, pos.ty, pos.wx, pos.wy, e.shiftKey);
        return;
      }
      if (!this.isOnScreen(pos.sx, pos.sy)) return;

      if (this.erasing) {
        this.eraseAt(pos.tx, pos.ty, pos.wx, pos.wy);
      } else if (this.painting) {
        this.applyToolAt(pos.tx, pos.ty, false);
      }
    });

    const pointerEnd = (cancelled: boolean) => {
      if (this.drag) {
        if (cancelled) this.drag = null;
        else this.selectPointerUp();
      }
      if (cancelled && (this.painting || this.erasing) && this.strokeSavedUndo) {
        // Gesto interrotto dal sistema: il tratto appena disegnato si toglie.
        const prev = this.undoStack.pop();
        if (prev) this.restore(prev);
      }
      if (this.stampDragging) {
        this.stampDragging = false;
        // Alzato fuori dalla mappa non si posa niente; in ogni caso l'anteprima sparisce col dito.
        if (!cancelled) this.placeStamp(this.hoverTx, this.hoverTy);
        this.hoverTx = this.hoverTy = -1;
      }
      if (this.boxDragging && cancelled) this.boxDragging = false;
      if (this.boxDragging) {
        this.boxDragging = false;
        this.pushUndo();
        const count = applyBoxFill(
          this.level,
          this.boxStartTx,
          this.boxStartTy,
          this.hoverTx,
          this.hoverTy,
          this.boxEraseMode
        );
        this.syncToolbarUI();
        if (count > 0) {
          this.callbacks.onPlaySfx(this.boxEraseMode ? 'wall_break' : 'menu_confirm');
          this.showToast(
            this.boxEraseMode ? `AREA SVUOTATA (${count} TILE)` : `BOX RIEMPITO (${count} TILE)`
          );
        }
      }
      this.painting = false;
      this.erasing = false;
      this.panning = false;
      this.scrubbingMinimap = false;
      this.lastPaintedKey = '';
      this.strokeSavedUndo = false;
    };
    const onPointerEnd = (e: PointerEvent, cancelled: boolean) => {
      if (this.activePointer !== null && e.pointerId !== this.activePointer) return;
      this.activePointer = null;
      pointerEnd(cancelled);
    };
    window.addEventListener('pointerup', (e) => onPointerEnd(e, false));
    window.addEventListener('pointercancel', (e) => onPointerEnd(e, true));
  }

  /** true durante un gesto col puntatore (pennello, gomma, box, trascinamento, scorrimento). */
  private isBusy(): boolean {
    return this.painting || this.erasing || this.panning || this.scrubbingMinimap || this.boxDragging || this.stampDragging || this.drag !== null;
  }

  private ensureStrokeUndo(): void {
    if (!this.strokeSavedUndo) {
      this.pushUndo();
      this.strokeSavedUndo = true;
    }
  }

  /** La misura scelta per uno strumento (0 se non ne ha). */
  private sizeOf(tool: EditorToolId): number {
    const s = editorTool(tool)?.sizes;
    if (!s) return 0;
    return this.toolSizes.get(tool) ?? s.initial;
  }

  private changeSize(step: 1 | -1): void {
    const s = editorTool(this.tool)?.sizes;
    if (!s) {
      this.showToast('QUESTO STRUMENTO NON HA MISURE ([ E ] PER CURVE, PIPE, RAMPE E LOOP)');
      return;
    }
    const i = s.values.indexOf(this.sizeOf(this.tool));
    const next = s.values[Math.max(0, Math.min(s.values.length - 1, (i < 0 ? s.values.indexOf(s.initial) : i) + step))];
    this.toolSizes.set(this.tool, next);
    this.showToast(`MISURA: ${s.label(next)}`);
  }

  private static readonly LAYER_CYCLE: TerrainLayerTarget[] = ['solid', 'planeA', 'planeB', 'fg'];
  private static readonly LAYER_LABEL: Record<TerrainLayerTarget, string> = { solid: 'PIENO', planeA: 'A', planeB: 'B', fg: 'DAVANTI' };

  private brushText(): string {
    const b = this.brush;
    return `STRATO ${LevelEditor.LAYER_LABEL[b.layer]}${b.flipH ? ' · SPECCHIO' : ''}${b.flipV ? ' · SOTTOSOPRA' : ''}`;
  }

  /** Tasti del progetto: pennello (L, H, J), misure ([ ]), zoom (- +), salti (T), percorso (P). true se usato. */
  private handleDesignKey(code: DesignKey): boolean {
    switch (code) {
      case 'KeyH':
        if (this.stamp) {
          this.flipBlocks('h');
          return true;
        }
        this.brush.flipH = !this.brush.flipH;
        this.syncToolbarUI();
        this.showToast(`PENNELLO: ${this.brushText()}`);
        return true;
      case 'KeyJ':
        if (this.stamp) {
          this.flipBlocks('v');
          return true;
        }
        this.brush.flipV = !this.brush.flipV;
        this.syncToolbarUI();
        this.showToast(`PENNELLO: ${this.brushText()}${this.brush.flipV ? ' (PENDENZE → SOFFITTI)' : ''}`);
        return true;
      case 'KeyL': {
        const cycle = LevelEditor.LAYER_CYCLE;
        this.brush.layer = cycle[(cycle.indexOf(this.brush.layer) + 1) % cycle.length];
        this.syncToolbarUI();
        this.showToast(`PENNELLO: ${this.brushText()}`);
        return true;
      }
      case 'BracketLeft':
      case 'BracketRight':
        this.changeSize(code === 'BracketRight' ? 1 : -1);
        return true;
      case 'Minus':
        this.setZoom(1);
        return true;
      case 'Equal':
        this.setZoom(-1);
        return true;
      case 'KeyT':
        this.jumpArcDir = this.jumpArcDir === 0 ? 1 : this.jumpArcDir === 1 ? -1 : 0;
        this.jumpArcCache = null;
        this.showToast(
          this.jumpArcDir === 0 ? 'TRAIETTORIE DI SALTO SPENTE' : `TRAIETTORIE DI SALTO VERSO ${this.jumpArcDir > 0 ? 'DESTRA' : 'SINISTRA'}: 0, 4, 8, 12 PX/FOTOGRAMMA`
        );
        return true;
      case 'KeyP':
        this.toggleBotPath();
        return true;
      default:
        return false;
    }
  }

  /** Pulsante dello zoom: 100% → 50% → 25% → 100%. */
  private cycleZoom(): void {
    const i = EDITOR_ZOOMS.indexOf(this.zoom);
    this.applyZoom(EDITOR_ZOOMS[(i + 1) % EDITOR_ZOOMS.length]);
  }

  /** Un passo di ingrandimento: +1 allontana (100% → 50% → 25%), -1 avvicina. Il centro della vista resta. */
  private setZoom(step: 1 | -1): void {
    const i = EDITOR_ZOOMS.indexOf(this.zoom);
    this.applyZoom(EDITOR_ZOOMS[Math.max(0, Math.min(EDITOR_ZOOMS.length - 1, i + step))]);
  }

  private applyZoom(next: EditorZoom): void {
    if (next === this.zoom) return;
    const c = zoomAround(this.camX, this.camY, this.zoom, next);
    this.zoom = next;
    this.camX = c.camX;
    this.camY = c.camY;
    this.clampCamera();
    this.showToast(`ZOOM ${Math.round(next * 100)}%`);
    this.syncToolbarUI();
  }

  /**
   * Playtest dal cursore (F6) o dall'ultimo segnapunti prima del cursore (F7). Si gioca una copia con la partenza
   * spostata; al ritorno l'editor rimette la partenza vera.
   */
  private playtestFromHere(fromCheckpoint: boolean, tx = this.hoverTx, ty = this.hoverTy): void {
    this.pickingPlaytestStart = false;
    const out = playtestStartLevel(this.level, tx, ty, fromCheckpoint);
    if ('error' in out) {
      this.showToast(out.error);
      return;
    }
    this.playtestSpawnRestore = { x: this.level.spawnX, y: this.level.spawnY };
    this.callbacks.onPlaySfx('menu_confirm');
    this.callbacks.onPlaytest(out.level, true);
  }

  /** Attraversamento automatico con il giocatore dei test, disegnato sopra il livello; P di nuovo lo nasconde. */
  private toggleBotPath(): void {
    if (this.botPathResult && this.botPathLevel === this.level) {
      this.botPathResult = null;
      this.showToast('PERCORSO AUTOMATICO NASCOSTO');
      return;
    }
    const r = botPath(this.level, 'sonic');
    this.botPathResult = r;
    this.botPathLevel = this.level;
    const secs = (r.frames / 60).toFixed(1).replace('.', ',');
    this.showToast(
      `PERCORSO: ${r.reached ? `ARRIVA IN ${secs} S` : `NON ARRIVA (${secs} S)`} · ${r.stalls.length} BLOCCHI · ${r.deaths.length} MORTI · ${r.warps} SALTI AVANTI`
    );
    this.callbacks.onPlaySfx(r.reached ? 'menu_confirm' : 'menu_move');
  }

  private hudPillText(): string {
    if (this.stamp) {
      const at = this.level.terrain.inBounds(this.hoverTx, this.hoverTy) ? ` TX:${this.hoverTx} TY:${this.hoverTy}` : '';
      return `EDITOR · ${this.stampText()}${at}`;
    }
    const spec = editorTool(this.tool);
    const size = spec?.sizes ? ` ${spec.sizes.label(this.sizeOf(this.tool))}` : '';
    const brush = spec?.brush ? ` · ${this.brushText()}` : '';
    const zoom = this.zoom !== 1 ? ` · ${Math.round(this.zoom * 100)}%` : '';
    return `EDITOR [${this.tool.toUpperCase()}]${size}${brush} TX:${this.hoverTx} TY:${this.hoverTy}${zoom}`;
  }

  /** Cambi di strato posati a mano, traiettorie di salto e percorso automatico (in coordinate del mondo). */
  private renderDesignOverlay(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    // un pixel dello schermo in unità del mondo: linee e scritte restano leggibili anche a 25%
    const px = 1 / this.zoom;
    ctx.save();
    ctx.font = `bold ${7 * px}px "Courier New", monospace`;
    for (const sw of this.level.terrain.getManualSwitchers()) {
      ctx.fillStyle = 'rgba(200, 120, 255, 0.18)';
      ctx.fillRect(sw.x - camX, sw.y - camY, sw.w, sw.h);
      ctx.strokeStyle = '#c878ff';
      ctx.lineWidth = px;
      ctx.strokeRect(sw.x - camX + 0.5, sw.y - camY + 0.5, sw.w - 1, sw.h - 1);
      ctx.fillStyle = '#ffffff';
      const label = sw.mode === 'set' ? `=${sw.targetLayerRight ? 'B' : 'A'}` : `${sw.targetLayerLeft ? 'B' : 'A'}|${sw.targetLayerRight ? 'B' : 'A'}`;
      ctx.fillText(label, sw.x - camX - 3, sw.y - camY - 2);
    }

    // Confini della camera: rettangolo tratteggiato azzurro e la maniglia in alto a sinistra (lì si prende e si cancella).
    if (this.level.objects.cameraZones.length > 0) {
      ctx.lineWidth = px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeStyle = '#5ad8ff';
      ctx.fillStyle = '#5ad8ff';
      for (const z of this.level.objects.cameraZones) {
        ctx.strokeRect(z.x - camX + px / 2, z.y - camY + px / 2, z.w - px, z.h - px);
        ctx.fillRect(z.x - camX, z.y - camY, CAMERA_ZONE_HANDLE, CAMERA_ZONE_HANDLE);
      }
      ctx.setLineDash([]);
      ctx.fillStyle = '#04202c';
      for (const z of this.level.objects.cameraZones) ctx.fillText('CAM', z.x - camX + 2 * px, z.y - camY + 14);
    }

    // Pareti di fondo: contorno tratteggiato color sabbia (si vede anche dietro il terreno) e la maniglia in alto a
    // sinistra, da cui si prendono e si cancellano.
    if (this.level.objects.backWalls.length > 0) {
      ctx.lineWidth = px;
      ctx.setLineDash([3 * px, 3 * px]);
      ctx.strokeStyle = 'rgba(232, 200, 144, 0.7)';
      for (const w of this.level.objects.backWalls) ctx.strokeRect(w.x - camX + px / 2, w.y - camY + px / 2, w.w - px, w.h - px);
      ctx.setLineDash([]);
      for (const w of this.level.objects.backWalls) {
        ctx.fillStyle = '#e8c890';
        ctx.fillRect(w.x - camX, w.y - camY, BACK_WALL_HANDLE, BACK_WALL_HANDLE);
        ctx.fillStyle = '#2a1808';
        ctx.fillText('P', w.x - camX + 5, w.y - camY + 12);
      }
    }

    // Collegamenti fra oggetti dei plugin: stesso canale (parametro «channel»), linea tratteggiata e numero.
    const links = pluginLinkGroups(this.level.objects);
    if (links.size > 0) {
      ctx.lineWidth = px;
      ctx.setLineDash([4 * px, 3 * px]);
      for (const [channel, pts] of links) {
        ctx.strokeStyle = '#ffd820';
        ctx.beginPath();
        pts.forEach((pt, k) => (k === 0 ? ctx.moveTo(pt.x - camX, pt.y - camY) : ctx.lineTo(pt.x - camX, pt.y - camY)));
        ctx.stroke();
        ctx.fillStyle = '#ffd820';
        for (const pt of pts) ctx.fillText(`C${channel}`, pt.x - camX + 6 * px, pt.y - camY - 6 * px);
      }
      ctx.setLineDash([]);
    }

    if (this.jumpArcDir !== 0 && this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const key = `${this.hoverTx},${this.hoverTy},${this.jumpArcDir},${this.editSerial}`;
      if (this.jumpArcCache?.key !== key) {
        // si parte come dal punto di partenza: in piedi sul pavimento sotto il cursore
        const at = standingSpotNear(this.level, this.hoverTx, this.hoverTy);
        const arcs = at.valid
          ? jumpArcs(this.level, at.tx * TILE_SIZE + 8, (at.ty + 1) * TILE_SIZE - 22, 'sonic', this.jumpArcDir)
          : [];
        this.jumpArcCache = { key, arcs };
      }
      const colors = ['#ffffff', '#40ff80', '#ffd820', '#ff7a14'];
      this.jumpArcCache.arcs.forEach((arc, i) => {
        ctx.strokeStyle = colors[i % colors.length];
        ctx.lineWidth = px;
        ctx.setLineDash(arc.end === 'land' ? [] : [3 * px, 3 * px]);
        ctx.beginPath();
        arc.points.forEach((pt, k) => (k === 0 ? ctx.moveTo(pt.x - camX, pt.y - camY) : ctx.lineTo(pt.x - camX, pt.y - camY)));
        ctx.stroke();
        const end = arc.points[arc.points.length - 1];
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillText(arc.end === 'hit' ? `${arc.speed} ✕` : String(arc.speed), end.x - camX + 3, end.y - camY);
      });
      ctx.setLineDash([]);
    }

    const path = this.botPathLevel === this.level ? this.botPathResult : null;
    if (path) {
      ctx.strokeStyle = path.reached ? 'rgba(64, 255, 128, 0.9)' : 'rgba(255, 122, 20, 0.9)';
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      // un salto avanti (o una rinascita) interrompe la linea invece di attraversare il terreno
      path.points.forEach((pt, k) => {
        const prev = path.points[k - 1];
        if (!prev || Math.abs(pt.x - prev.x) + Math.abs(pt.y - prev.y) > 96) ctx.moveTo(pt.x - camX, pt.y - camY);
        else ctx.lineTo(pt.x - camX, pt.y - camY);
      });
      ctx.stroke();
      ctx.fillStyle = '#ff3848';
      for (const sx of path.stalls) {
        const near = path.points.reduce((a, b) => (Math.abs(b.x - sx) < Math.abs(a.x - sx) ? b : a));
        ctx.fillRect(sx - camX - 3 * px, near.y - camY - 3 * px, 6 * px, 6 * px);
      }
      for (const d of path.deaths) {
        ctx.fillText('✕', d.x - camX - 3, d.y - camY + 3);
      }
    }
    ctx.restore();
  }

  private isDragPaintTool(t: EditorToolId): boolean {
    return editorTool(t)?.paint === true;
  }

  private rebuildLoops(): void {
    rebuildLevelLoops(this.level);
  }

  private applyToolAt(rawTx: number, rawTy: number, isClick: boolean): void {
    if (this.tool === 'select') return;
    if (!isClick && !this.isDragPaintTool(this.tool)) return;

    const check = validateEditorPlacement(this.level, this.tool, rawTx, rawTy);
    if (!check.valid) {
      if (isClick && check.reason) {
        this.showToast(check.reason);
      }
      return;
    }

    const tx = check.tx;
    const ty = check.ty;
    const key = `${this.tool}:${tx}:${ty}`;
    if (key === this.lastPaintedKey) return;
    this.lastPaintedKey = key;

    this.ensureStrokeUndo();

    const out = applyEditorTool(this.tool, this.level, tx, ty, {
      monitorKind: this.monitorKind,
      zoneProp: this.currentZoneProp(),
      brush: this.brush,
      size: this.sizeOf(this.tool),
    });
    if (out.sfx) this.callbacks.onPlaySfx(out.sfx);
    if (out.toast) this.showToast(out.toast);
    // Freshly placed configurable objects open straight in the Inspector.
    if (out.selection) this.select(out.selection);
    this.syncToolbarUI();
  }

  /** Decoro selezionato nel bioma attivo. */
  private currentZoneProp(): ZoneSceneryKind {
    const list = zonePropsFor(this.level.biome);
    return list[this.zonePropIndex % list.length];
  }

  private eraseAt(tx: number, ty: number, wx: number, wy: number): void {
    const erased = eraseTerrainAt(this.level, tx, ty, wx, wy, this.brush.layer);

    const objs = this.level.objects;
    eraseObjectsAt(objs, wx, wy, erased.tile !== null);

    const inBox = (b: { x: number; y: number; w: number; h: number } | null) =>
      b !== null && wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h;
    if (objs.boss && inBox(selectionBounds(this.level, { type: 'boss', index: 0 }))) {
      removeBoss(this.level);
      this.callbacks.onPlaySfx('wall_break');
      this.showToast('BOSS RIMOSSO');
    }
    if (objs.capsule && inBox(selectionBounds(this.level, { type: 'capsule', index: 0 }))) {
      removeCapsule(this.level);
      this.callbacks.onPlaySfx('wall_break');
      this.showToast(objs.boss ? 'CAPSULE RIMOSSA: IL BOSS TORNA AL CARTELLO' : 'CAPSULE RIMOSSA');
    }
    // Erasing may shift array indices under the Inspector: drop the selection.
    if (this.selection) this.select(null);

    if (this.level.loops && this.level.loops.length > 0) {
      const prevLen = this.level.loops.length;
      this.level.loops = this.level.loops.filter((l) => {
        const lcx = l.centerTx * TILE_SIZE;
        const lcy = (l.bottomFloorTy - l.radiusTiles) * TILE_SIZE;
        return Math.hypot(lcx - wx, lcy - wy) > 44 && Math.hypot(lcx - wx, l.bottomFloorTy * TILE_SIZE - wy) > 26;
      });
      if (this.level.loops.length !== prevLen) {
        this.rebuildLoops();
        this.callbacks.onPlaySfx('wall_break');
        this.showToast('LOOP 360° RIMOSSO');
      }
    }
    this.syncToolbarUI();
  }

  private renderGhostSprite(
    ctx: CanvasRenderingContext2D,
    atlas: SpriteAtlas,
    check: PlacementCheck,
    camX: number,
    camY: number,
    tick: number
  ): void {
    const gx = check.tx * TILE_SIZE - camX;
    const gy = check.ty * TILE_SIZE - camY;
    const cx = gx + 8;
    const cy = gy + 8;
    const floorY = gy + TILE_SIZE;

    ctx.save();
    ctx.globalAlpha = check.valid ? 0.68 : 0.35;

    // Anteprima dei plugin: un'istanza di prova nel punto in cui verrebbe posizionata.
    const badnikKind = pluginBadnikKind(this.tool);
    const gimmickKind = pluginGimmickKind(this.tool);
    if (badnikKind !== null || gimmickKind !== null) {
      const ground = pluginPlacement(this.tool) === 'ground';
      if (badnikKind !== null) {
        const r = Math.max(4, getBadnikPlugin(badnikKind)?.hitboxRadius ?? 12);
        const wy = ground ? floorY + camY - r : cy + camY;
        drawPluginBadnik(ctx, { kind: badnikKind, startX: cx + camX, startY: wy, config: {}, inst: null }, camX, camY, tick, this.level.biome ?? 'emerald');
      } else if (gimmickKind !== null) {
        const r = getGimmickPlugin(gimmickKind)?.size ?? 16;
        const wy = ground ? floorY + camY - r : cy + camY;
        drawPluginGimmick(ctx, { kind: gimmickKind, startX: cx + camX, startY: wy, config: {}, inst: null }, camX, camY, tick, false, this.level.biome ?? 'emerald');
      }
    } else {
      editorTool(this.tool)?.ghost?.({
        ctx,
        atlas,
        level: this.level,
        gx,
        gy,
        cx,
        cy,
        floorY,
        camX,
        camY,
        worldCx: check.tx * TILE_SIZE + 8,
        tick,
        monitorKind: this.monitorKind,
        zoneProp: this.currentZoneProp(),
        brush: this.brush,
        size: this.sizeOf(this.tool),
        tx: check.tx,
        ty: check.ty,
        drawBoss: (kind, sx, sy) => this.drawBossSprite(ctx, atlas, kind, sx, sy),
      });
    }

    // Crisp validity border (gold = OK, cyan = auto-snapped to floor, red X = forbidden inside solid!)
    ctx.globalAlpha = 1;
    ctx.strokeStyle = !check.valid ? '#ff3848' : check.snapped ? '#38e8ff' : '#ffd820';
    ctx.lineWidth = 1;
    ctx.strokeRect(gx + 0.5, gy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    if (!check.valid) {
      ctx.beginPath();
      ctx.moveTo(gx + 2, gy + 2);
      ctx.lineTo(gx + TILE_SIZE - 2, gy + TILE_SIZE - 2);
      ctx.moveTo(gx + TILE_SIZE - 2, gy + 2);
      ctx.lineTo(gx + 2, gy + TILE_SIZE - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBossSprite(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, kind: BossKind, sx: number, sy: number): void {
    if (isZoneBossKind(kind)) {
      drawZoneBossPreview(ctx, atlas, kind, sx, sy, 0);
    } else if (kind === 'giganorbi') {
      atlas.draw(ctx, 'spr_giganorbi', 0, sx, sy);
    } else if (kind === 'eggmobile_flame') {
      // Same heat-tinted hull the game uses for EGGMOBILE INFERNO
      ctx.save();
      ctx.filter = 'sepia(0.45) saturate(1.6) hue-rotate(-18deg)';
      atlas.draw(ctx, 'spr_eggmobile', 0, sx, sy);
      ctx.restore();
      ctx.fillStyle = '#ff7a14';
      ctx.fillRect(sx - 5, sy + 10, 10, 6);
    } else if (kind === 'eggmobile_hammer') {
      // EGGMOBILE VULCAN: steel hull + piston + forge hammer head
      ctx.fillStyle = '#5c6274';
      ctx.fillRect(sx - 10, sy + 16, 4, VULCAN_HEAD_TOP - 16);
      ctx.fillRect(sx + 6, sy + 16, 4, VULCAN_HEAD_TOP - 16);
      ctx.fillStyle = '#3c404c';
      ctx.fillRect(sx - VULCAN_HEAD_W / 2, sy + VULCAN_HEAD_TOP, VULCAN_HEAD_W, VULCAN_HEAD_BOTTOM - VULCAN_HEAD_TOP);
      ctx.fillStyle = '#f0b818';
      ctx.fillRect(sx - VULCAN_HEAD_W / 2, sy + VULCAN_HEAD_BOTTOM - 5, VULCAN_HEAD_W, 3);
      ctx.save();
      ctx.filter = 'grayscale(0.5) brightness(0.9)';
      atlas.draw(ctx, 'spr_eggmobile', 0, sx, sy);
      ctx.restore();
    } else {
      atlas.draw(ctx, 'spr_eggmobile', 0, sx, sy);
    }
  }

  /**
   * Bosses sleep (and stay invisible) until the player reaches the trigger line,
   * so the editor draws them explicitly with their locked 1-screen arena,
   * trigger line and, for the signpost ending, the drop point of the hidden signpost.
   */
  private renderBossOverlay(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, camX: number, camY: number, tick: number): void {
    const b = this.level.objects.boss;
    if (!b) return;
    const kind = b.kind ?? 'giganorbi';
    const floorY = bossFloorY(b);
    const top = b.homeY - 76;
    const ax = Math.floor(b.arenaMinX - camX);
    const ay = Math.floor(top - camY);
    const ah = floorY - top;
    const viewW = viewSize(this.zoom).w;
    if (ax > viewW || ax + viewW < 0) return;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 56, 72, 0.08)';
    ctx.fillRect(ax, ay, SCREEN_WIDTH, ah);
    ctx.strokeStyle = '#ff3848';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(ax + 0.5, ay + 0.5, SCREEN_WIDTH - 1, ah - 1);
    // Trigger line: crossing it wakes the boss and locks the camera
    const trx = Math.floor(b.triggerX - camX) + 0.5;
    ctx.strokeStyle = '#ffd820';
    ctx.beginPath();
    ctx.moveTo(trx, ay);
    ctx.lineTo(trx, ay + ah);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = 0.9;
    this.drawBossSprite(ctx, atlas, kind, Math.floor(b.homeX - camX), Math.floor(b.homeY - camY));
    ctx.globalAlpha = 1;

    ctx.font = 'bold 7px "Courier New", monospace';
    ctx.fillStyle = '#081820';
    ctx.fillRect(ax + 3, ay + 3, 150, 9);
    ctx.fillStyle = '#ff8090';
    ctx.fillText(`${b.name} • HP ${b.maxHp}`, ax + 6, ay + 10);
    ctx.fillStyle = '#ffd820';
    ctx.fillText('TRIGGER', trx + 3, ay + ah - 4);

    const sg = this.level.objects.signpost;
    if (b.dropSignpostOnDefeat && sg?.hidden) {
      ctx.globalAlpha = 0.45 + 0.2 * Math.sin(tick / 10);
      atlas.draw(ctx, 'spr_sign_post_sonic', 0, Math.floor(sg.x - camX), Math.floor((sg.groundY ?? floorY) - 24 - camY));
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffd820';
      ctx.fillText('CARTELLO', Math.floor(sg.x - camX) - 16, Math.floor((sg.groundY ?? floorY) - 52 - camY));
    }
    ctx.restore();
  }

  private renderSelectionFrame(ctx: CanvasRenderingContext2D, camX: number, camY: number, tick: number): void {
    const sel = this.liveSelection();
    const b = sel ? selectionBounds(this.level, sel) : this.tool === 'select' ? (this.livePicked()?.bounds ?? null) : null;
    if (!b) return;
    ctx.save();
    ctx.strokeStyle = tick % 20 < 10 ? '#ffd820' : '#ffffff';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(Math.floor(b.x - camX) + 0.5, Math.floor(b.y - camY) + 0.5, Math.round(b.w), Math.round(b.h));
    ctx.restore();
  }

  private renderMinimap(ctx: CanvasRenderingContext2D): void {
    const t = this.level.terrain;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 26, 0.86)';
    ctx.fillRect(MINIMAP_X, MINIMAP_Y, MINIMAP_W, MINIMAP_H);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(MINIMAP_X - 0.5, MINIMAP_Y - 0.5, MINIMAP_W + 1, MINIMAP_H + 1);

    const sx = MINIMAP_W / t.width;
    const sy = MINIMAP_H / t.height;

    // Water band on minimap
    if (this.level.waterLevelY !== undefined) {
      const wy = MINIMAP_Y + (this.level.waterLevelY / t.pixelHeight) * MINIMAP_H;
      const night = (this.level.theme ?? (this.level.actNumber === 2 ? 'sunset' : 'morning')) === 'sunset';
      ctx.fillStyle = ownWater(this.level.biome, night)?.color ?? 'rgba(32, 168, 255, 0.35)';
      ctx.fillRect(MINIMAP_X, wy, MINIMAP_W, MINIMAP_Y + MINIMAP_H - wy);
    }
    // Lava band on minimap
    const lavaY = this.level.objects.lavaLevelY;
    if (lavaY !== null) {
      const ly = MINIMAP_Y + (lavaY / t.pixelHeight) * MINIMAP_H;
      ctx.fillStyle = 'rgba(255, 96, 16, 0.5)';
      ctx.fillRect(MINIMAP_X, ly, MINIMAP_W, Math.max(0, MINIMAP_Y + MINIMAP_H - ly));
    }

    // Sampled terrain silhouette
    ctx.fillStyle = '#c87828';
    const stepX = Math.max(1, Math.floor(t.width / MINIMAP_W));
    for (let tx = 0; tx < t.width; tx += stepX) {
      for (let ty = 0; ty < t.height; ty += 2) {
        const id = t.solid[ty * t.width + tx];
        if (id !== TILE.EMPTY) {
          ctx.fillStyle = id === TILE.GRASS_FLAT || id === TILE.PLATFORM_GRASS ? '#38d840' : '#a85818';
          ctx.fillRect(MINIMAP_X + tx * sx, MINIMAP_Y + ty * sy, Math.max(1, stepX * sx), Math.max(1, 2 * sy));
        }
      }
    }

    // Loops as mini golden rings
    ctx.strokeStyle = '#ffd820';
    for (const l of this.level.loops ?? []) {
      ctx.beginPath();
      ctx.arc(MINIMAP_X + l.centerTx * sx, MINIMAP_Y + (l.bottomFloorTy - l.radiusTiles) * sy, 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Spawn (green) & Boss/Signpost (red/gold)
    ctx.fillStyle = '#40ff80';
    ctx.fillRect(MINIMAP_X + (this.level.spawnX / t.pixelWidth) * MINIMAP_W - 1, MINIMAP_Y + (this.level.spawnY / t.pixelHeight) * MINIMAP_H - 1, 3, 3);
    if (this.level.objects.boss) {
      const bx = (this.level.objects.boss.homeX / t.pixelWidth) * MINIMAP_W;
      ctx.fillStyle = '#ff3848';
      ctx.fillRect(MINIMAP_X + bx - 2, MINIMAP_Y + 6, 4, 4);
    }

    // Live camera viewport frame!
    const vx = MINIMAP_X + (this.camX / t.pixelWidth) * MINIMAP_W;
    const vy = MINIMAP_Y + (this.camY / t.pixelHeight) * MINIMAP_H;
    const view = viewSize(this.zoom);
    const vw = Math.max(8, Math.min(MINIMAP_W, (view.w / t.pixelWidth) * MINIMAP_W));
    const vh = Math.max(6, Math.min(MINIMAP_H, (view.h / t.pixelHeight) * MINIMAP_H));
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.restore();
  }

  renderOverlay(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number): void {
    const camX = Math.floor(this.camX);
    const camY = Math.floor(this.camY);
    const view = viewSize(this.zoom);
    // Tutto ciò che sta nel mondo si disegna ingrandito come il livello; la barra, la minimappa e i messaggi no.
    ctx.save();
    ctx.scale(this.zoom, this.zoom);

    // 1. Subtle 16x16 snap grid (da ½ in giù sarebbe troppo fitta)
    if (this.showGrid && this.zoom >= 0.5) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      const offX = -(camX % TILE_SIZE);
      const offY = -(camY % TILE_SIZE);
      ctx.beginPath();
      for (let x = offX; x < view.w; x += TILE_SIZE) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, view.h);
      }
      for (let y = offY; y < view.h; y += TILE_SIZE) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(view.w, y + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Speed Tube zone indicators (visible only in editor)
    for (const tb of this.level.objects.speedTubes) {
      const tx = Math.floor(tb.x - tb.w / 2 - camX);
      const ty = Math.floor(tb.y - tb.h / 2 - camY);
      ctx.fillStyle = 'rgba(56, 232, 255, 0.22)';
      ctx.fillRect(tx, ty, tb.w, tb.h);
      ctx.strokeStyle = '#38e8ff';
      ctx.strokeRect(tx, ty, tb.w, tb.h);
      ctx.fillStyle = '#38e8ff';
      ctx.font = 'bold 7px "Courier New", monospace';
      ctx.fillText('S-TUBE >>', tx + 4, ty + 10);
    }

    // 2b. Boss arena, trigger line and hidden signpost drop point + selection frame
    this.renderBossOverlay(ctx, atlas, camX, camY, tick);
    this.renderSelectionFrame(ctx, camX, camY, tick);
    this.renderSelectTool(ctx, camX, camY, tick);

    // 3. Spawn point marker
    const spX = Math.floor(this.level.spawnX - camX);
    const spY = Math.floor(this.level.spawnY - camY);
    if (spX > -32 && spX < view.w + 32) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      atlas.draw(ctx, 'spr_sonic_idle', 0, spX, spY - 1);
      ctx.strokeStyle = '#40ff80';
      ctx.lineWidth = 1;
      ctx.strokeRect(spX - 11, spY - 21, 22, 40);
      ctx.fillStyle = '#081820';
      ctx.fillRect(spX - 18, spY - 31, 36, 9);
      ctx.fillStyle = '#40ff80';
      ctx.font = 'bold 7px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SPAWN', spX, spY - 24);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // 4. Smart-snapped ghost sprite preview (or live Box Fill rectangle!)
    if (this.boxDragging && this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const minX = Math.min(this.boxStartTx, this.hoverTx);
      const maxX = Math.max(this.boxStartTx, this.hoverTx);
      const minY = Math.min(this.boxStartTy, this.hoverTy);
      const maxY = Math.max(this.boxStartTy, this.hoverTy);
      const rx = minX * TILE_SIZE - camX;
      const ry = minY * TILE_SIZE - camY;
      const rw = (maxX - minX + 1) * TILE_SIZE;
      const rh = (maxY - minY + 1) * TILE_SIZE;
      ctx.save();
      ctx.fillStyle = this.boxEraseMode ? 'rgba(255, 56, 72, 0.25)' : 'rgba(255, 216, 32, 0.28)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = this.boxEraseMode ? '#ff3848' : '#ffd820';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.fillText(`${maxX - minX + 1}x${maxY - minY + 1}`, rx + 3, ry + 10);
      ctx.restore();
    } else if (this.stamp && this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const { clip } = this.stamp;
      const t = this.level.terrain;
      const at = stampAnchor(clip, this.hoverTx, this.hoverTy, t.width, t.height);
      drawClipGhost(ctx, clip, at.tx, at.ty, camX, camY, REGION_META, t.pixelHeight);
    } else if (!this.stamp && this.tool !== 'select' && this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const check = validateEditorPlacement(this.level, this.tool, this.hoverTx, this.hoverTy);
      this.renderGhostSprite(ctx, atlas, check, camX, camY, tick);
    }

    this.renderDesignOverlay(ctx, camX, camY);
    ctx.restore();

    // 5. Compact top-left HUD pill
    const pill = this.hudPillText();
    ctx.font = 'bold 8px "Courier New", monospace';
    const pillW = Math.min(SCREEN_WIDTH - 12, Math.max(226, Math.ceil(ctx.measureText(pill).width) + 10));
    ctx.fillStyle = 'rgba(6, 12, 28, 0.84)';
    ctx.fillRect(6, 6, pillW, 16);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(6, 6, pillW, 16);
    ctx.fillStyle = '#ffd820';
    ctx.fillText(pill, 11, 17, pillW - 10);

    // 6. Interactive Minimap Scrubber (bottom-right)
    this.renderMinimap(ctx);

    // 7. Bottom-left status toast
    if (this.toastTimer > 0) {
      const alpha = Math.min(1, this.toastTimer / 25);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 8px "Courier New", monospace';
      // Il riquadro segue la lunghezza del messaggio, senza uscire dallo schermo.
      const boxW = Math.min(SCREEN_WIDTH - 12, Math.max(234, Math.ceil(ctx.measureText(this.toastText).width) + 12));
      // Un messaggio lungo sale sopra la minimappa invece di coprirla. Col dito sta in alto: in basso c'è la croce.
      const boxY = this.touch ? 26 : 6 + boxW > MINIMAP_X - 4 ? MINIMAP_Y - 22 : SCREEN_HEIGHT - 24;
      ctx.fillStyle = 'rgba(8, 18, 44, 0.92)';
      ctx.fillRect(6, boxY, boxW, 16);
      ctx.strokeStyle = '#ffd820';
      ctx.strokeRect(6, boxY, boxW, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.toastText, 12, boxY + 11, boxW - 12);
      ctx.restore();
    }
  }
}
