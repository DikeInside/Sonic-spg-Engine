/// <reference types="vite/client" />
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import { clientToScreen, containBox } from '../engine/screenCoords';
import { TILE } from '../engine/tiles';
import { CAMPAIGN_DEV_SAVE_ENDPOINT } from '../build/campaignDevSave';
import { biomeStyle } from '../gfx/biomeStyle';
import { SpriteAtlas } from '../gfx/pixelAtlas';
import { BIOME_HINTS, BIOME_LABELS, BIOME_ZONE_NAMES, nextBiome } from './biome';
import { BiomeId } from './biome';
import { LevelData } from './levelEmeraldCoast';
import { FOUNDRY_LAVA_TY } from './levelVolcanoFoundry';
import { BuiltInStageId, STAGES, buildStage, stageInfo, updateStageJSON } from './stages';
import { DEMO_LEVELS } from './demoLevels';
import { ZONE_BOSS_INFO, ZONE_BOSS_KINDS, ZoneBossKind, isZoneBossKind } from './zoneBosses';
import { drawZoneBossPreview } from '../gfx/zoneBossArt';
import { drawGravityZone, drawIceSheet, drawNeonPlatform, drawQuicksand, drawVine, drawZoneScenery } from '../gfx/zoneObjectsArt';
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
import { MonitorKind, VULCAN_HEAD_BOTTOM, VULCAN_HEAD_TOP, VULCAN_HEAD_W, ZoneSceneryKind } from './objects';
import { getBadnikPlugin, getGimmickPlugin, listBadnikPlugins, listGimmickPlugins } from './plugins';
import { drawPluginBadnik, drawPluginGimmick } from '../gfx/pluginArt';
import { drawClipGhost, drawGravityHandle, drawMarquee, drawObjectGhost, drawRegionFrame } from '../gfx/editorRegionArt';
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
  BOSS_PRESETS,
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
  placeBoss,
  placeCapsule,
  removeBoss,
  removeCapsule,
  selectionBounds,
} from './editorOps';

export type EditorToolId =
  | 'select'
  | 'boss_wrecker'
  | 'boss_giganorbi'
  | 'boss_poseidon'
  | 'boss_inferno'
  | 'boss_vulcan'
  | 'capsule'
  | 'moving_platform'
  | 'conveyor'
  | 'flame_jet'
  | 'ice_sheet'
  | 'vine'
  | 'quicksand'
  | 'neon_platform'
  | 'gravity_zone'
  | 'laser_gate'
  | 'zone_prop'
  | ZoneBossToolId
  | 'lavafall'
  | 'foundry_stack'
  | 'grass'
  | 'dirt'
  | 'box_fill'
  | 'platform'
  | 'slope45_up'
  | 'slope45_down'
  | 'slope26_up'
  | 'slope26_down'
  | 'loop360'
  | 'erase'
  | 'bridge'
  | 'collapsing'
  | 'swing'
  | 'speed_tube'
  | 'spring_up'
  | 'spring_diag'
  | 'dash_pad'
  | 'bumper'
  | 'push_block'
  | 'air_bubbler'
  | 'motobug'
  | 'crabmeat'
  | 'buzzbomber'
  | 'chopper'
  | 'coconuts'
  | 'newtron'
  | 'sol'
  | 'masher'
  | 'ring'
  | 'ring_row'
  | 'giant_ring'
  | 'monitor'
  | 'breakable_wall'
  | 'rock'
  | 'spikes'
  | 'checkpoint'
  | 'signpost'
  | 'palm'
  | 'ruins_pillar'
  | 'waterfall'
  | 'spawn'
  | PluginToolId;

/** Strumenti dei plugin registrati: `badnik:<kind>` (scheda NEMICI) e `gimmick:<kind>` (scheda GIMMICK). */
type PluginToolId = `badnik:${string}` | `gimmick:${string}`;

const pluginBadnikKind = (tool: EditorToolId): string | null => (tool.startsWith('badnik:') ? tool.slice(7) : null);
const pluginGimmickKind = (tool: EditorToolId): string | null => (tool.startsWith('gimmick:') ? tool.slice(8) : null);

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

function toolsOfTab(tab: { id: EditorTabId; tools: Array<{ id: EditorToolId; label: string; title: string }> }) {
  return [...tab.tools, ...pluginToolsForTab(tab.id)];
}

/** Dove si appoggia un oggetto plugin: di default sul pavimento. */
function pluginPlacement(tool: EditorToolId): 'ground' | 'air' | null {
  const b = pluginBadnikKind(tool);
  if (b !== null) return getBadnikPlugin(b)?.placement ?? 'ground';
  const g = pluginGimmickKind(tool);
  if (g !== null) return getGimmickPlugin(g)?.placement ?? 'ground';
  return null;
}

export type EditorTabId = 'terreno' | 'gimmick' | 'nemici' | 'oggetti' | 'boss';

/** Zone 4–8 boss tools: `zb_<kind>`. */
type ZoneBossToolId = `zb_${ZoneBossKind}`;

const zoneBossTool = (k: ZoneBossKind): ZoneBossToolId => `zb_${k}`;

/** Scenery props offered by the "Decoro" tool for each biome (click again to cycle). */
const ZONE_PROPS: Partial<Record<BiomeId, ZoneSceneryKind[]>> = {
  ice: ['ice_crystal', 'pine_snow'],
  jungle: ['jungle_fern', 'jungle_totem'],
  desert: ['cactus', 'obelisk'],
  neon: ['neon_sign', 'neon_lamp'],
  fortress: ['fortress_pylon', 'fortress_antenna'],
};
const ALL_ZONE_PROPS: ZoneSceneryKind[] = Object.values(ZONE_PROPS).flat() as ZoneSceneryKind[];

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
};

const BOSS_TOOL_KIND: Partial<Record<EditorToolId, BossKind>> = {
  boss_wrecker: 'eggmobile',
  boss_giganorbi: 'giganorbi',
  boss_poseidon: 'eggmobile_laser',
  boss_inferno: 'eggmobile_flame',
  boss_vulcan: 'eggmobile_hammer',
  ...(Object.fromEntries(ZONE_BOSS_KINDS.map((k) => [zoneBossTool(k), k])) as Record<ZoneBossToolId, ZoneBossKind>),
};

const isZoneBossTool = (t: EditorToolId): t is ZoneBossToolId => t.startsWith('zb_');

const MONITOR_CYCLE: MonitorKind[] = ['ring', 'flame', 'bubble', 'lightning', 'shoes', 'invincibility'];

const MONITOR_CARD_FRAME: Record<MonitorKind, number> = {
  ring: 2,
  shoes: 3,
  bubble: 5,
  flame: 6,
  lightning: 7,
  invincibility: 8,
};

const TABS: Array<{
  id: EditorTabId;
  label: string;
  tools: Array<{ id: EditorToolId; label: string; title: string }>;
}> = [
  {
    id: 'terreno',
    label: 'TERRENO',
    tools: [
      { id: 'grass', label: 'Prato', title: 'Terreno erboso + riempimento terra sotto' },
      { id: 'dirt', label: 'Terra', title: 'Blocco terra piena' },
      { id: 'box_fill', label: '▭ Box', title: 'Trascina un rettangolo per riempire (tasto destro = svuota area)' },
      { id: 'platform', label: 'Isola', title: 'Piattaforma sospesa con base rocciosa' },
      { id: 'slope45_up', label: '↗45°', title: 'Salita 45°' },
      { id: 'slope45_down', label: '↘45°', title: 'Discesa 45°' },
      { id: 'slope26_up', label: '↗26°', title: 'Salita dolce 26° (2 tile)' },
      { id: 'slope26_down', label: '↘26°', title: 'Discesa dolce 26° (2 tile)' },
      { id: 'loop360', label: 'Loop 360°', title: 'Stampa un giro della morte 360° completo' },
      { id: 'erase', label: 'Gomma', title: 'Cancella tile, oggetti o loop (anche tasto destro)' },
    ],
  },
  {
    id: 'gimmick',
    label: 'GIMMICK',
    tools: [
      { id: 'dash_pad', label: 'Dash Pad', title: 'Acceleratore 16-bit (si aggancia al suolo)' },
      { id: 'spring_up', label: 'Molla ↑', title: 'Molla rossa verticale' },
      { id: 'spring_diag', label: 'Molla ↗', title: 'Molla rossa diagonale' },
      { id: 'bridge', label: 'Ponte', title: 'Ponte fisico di 12 tronchi' },
      { id: 'collapsing', label: 'Crollo', title: 'Piattaforma crollante' },
      { id: 'swing', label: 'Pendolo', title: 'Piattaforma a pendolo con catena' },
      { id: 'moving_platform', label: 'Mobile', title: 'Piattaforma mobile (ampiezza e velocità nell\'Inspector)' },
      { id: 'speed_tube', label: 'Tunnel-S', title: 'Zona S-Tube ad alta velocità' },
      { id: 'bumper', label: 'Bumper', title: 'Bumper Pinball radiale (rimbalza in ogni direzione)' },
      { id: 'push_block', label: 'Blocco', title: 'Blocco spingibile (puzzle & piattaforme)' },
      { id: 'air_bubbler', label: 'Bolle', title: 'Soffiatore bolle d\'aria subacquee' },
      { id: 'conveyor', label: 'Nastro', title: 'Nastro trasportatore (verso e velocità nell\'Inspector)' },
      { id: 'flame_jet', label: 'Fiamma', title: 'Getto di fiamma dal pavimento (ritmo e altezza nell\'Inspector)' },
      { id: 'ice_sheet', label: 'Ghiaccio', title: 'Glacier: lastra di ghiaccio scivolosa sul pavimento (larghezza nell\'Inspector)' },
      { id: 'vine', label: 'Liana', title: 'Jungle: liana che oscilla, si afferra al volo e si lascia col salto' },
      { id: 'quicksand', label: 'Sabbie', title: 'Desert: sabbie mobili sopra una fossa (rallentano e inghiottono: salta via!)' },
      { id: 'neon_platform', label: 'Neon', title: 'Neon: piattaforma che si accende e si spegne a ritmo (solida solo se accesa)' },
      { id: 'gravity_zone', label: 'Anti-G', title: 'Fortress: colonna anti-gravità per salti lunghissimi (gravità % nell\'Inspector)' },
      { id: 'laser_gate', label: 'Laser', title: 'Fortress: barriera laser a ritmo (nessuno scudo protegge)' },
    ],
  },
  {
    id: 'nemici',
    label: 'NEMICI',
    tools: [
      { id: 'motobug', label: 'MotoBug', title: 'Badnik Moto Bug su ruota' },
      { id: 'crabmeat', label: 'Crabmeat', title: 'Granchio Crabmeat spara-sfere' },
      { id: 'buzzbomber', label: 'Buzz', title: 'Vespa volante Buzz Bomber' },
      { id: 'chopper', label: 'Chopper', title: 'Pesce Chopper saltante' },
      { id: 'coconuts', label: 'Coconuts', title: 'Scimmia Coconuts arrampicatrice lancia-noci' },
      { id: 'newtron', label: 'Newtron', title: 'Camaleonte Newtron mimetico spara-laser' },
      { id: 'sol', label: 'Sol', title: 'Badnik Sol con 4 sfere di fuoco orbitanti' },
      { id: 'masher', label: 'Masher', title: 'Piranha Masher saltante dall\'acqua' },
    ],
  },
  {
    id: 'oggetti',
    label: 'OGGETTI',
    tools: [
      { id: 'ring', label: 'Ring', title: 'Singolo anello' },
      { id: 'ring_row', label: '5 Ring', title: 'Fila di 5 anelli' },
      { id: 'giant_ring', label: 'Giant Ring', title: 'Anello Gigante Special Stage' },
      { id: 'monitor', label: 'TV', title: 'Monitor (clicca ancora per cambiare scudo/potere)' },
      { id: 'breakable_wall', label: 'Muro', title: 'Muro rompibile (Spindash / Knuckles)' },
      { id: 'rock', label: 'Roccia', title: 'Roccia solida' },
      { id: 'spikes', label: 'Spine', title: 'Spine verticali (sicure di lato, letali sopra)' },
      { id: 'checkpoint', label: 'Starpost', title: 'Checkpoint Starpost' },
      { id: 'signpost', label: 'Cartello', title: 'Cartello fine livello' },
      { id: 'palm', label: 'Palma', title: 'Palma 16-bit Emerald Coast' },
      { id: 'ruins_pillar', label: 'Colonna', title: 'Totem / Colonna Antica Hydro Ruins' },
      { id: 'waterfall', label: 'Cascata', title: 'Cascata animata di sfondo' },
      { id: 'foundry_stack', label: 'Ciminiera', title: 'Ciminiera fumante Volcano Foundry' },
      { id: 'lavafall', label: 'Colata', title: 'Colata di lava animata di sfondo' },
      { id: 'zone_prop', label: 'Decoro', title: 'Decoro del bioma (Zone 4–8): clicca ancora per cambiarlo' },
      { id: 'spawn', label: 'Spawn', title: 'Punto di partenza eroe' },
    ],
  },
  {
    id: 'boss',
    label: 'BOSS',
    tools: [
      { id: 'boss_wrecker', label: 'Wrecker', title: 'Boss Eggmobile Wrecker: arena di 1 schermata centrata sul clic' },
      { id: 'boss_giganorbi', label: 'Giganorbi', title: 'Boss Giganorbi con spine orbitanti' },
      { id: 'boss_poseidon', label: 'Poseidon', title: 'Boss Eggmobile Poseidon con laser' },
      { id: 'boss_inferno', label: 'Inferno', title: 'Boss Eggmobile Inferno: bombe di magma e lanciafiamme' },
      { id: 'boss_vulcan', label: 'Vulcan', title: 'Boss Eggmobile Vulcan: maglio che schiaccia il suolo e onde di fuoco' },
      ...ZONE_BOSS_KINDS.map((k) => ({ id: zoneBossTool(k) as EditorToolId, label: ZONE_BOSS_INFO[k].tool, title: ZONE_BOSS_INFO[k].title })),
      { id: 'capsule', label: 'Capsule', title: 'Animal Capsule di fine livello (con un boss diventa il suo finale)' },
      { id: 'signpost', label: 'Cartello', title: 'Cartello fine livello' },
    ],
  },
];

const GROUND_ANCHORED_TOOLS = new Set<EditorToolId>([
  'monitor',
  'spring_up',
  'spring_diag',
  'dash_pad',
  'push_block',
  'rock',
  'spikes',
  'breakable_wall',
  'checkpoint',
  'signpost',
  'motobug',
  'crabmeat',
  'newtron',
  'palm',
  'ruins_pillar',
  'air_bubbler',
  'spawn',
  'boss_wrecker',
  'boss_giganorbi',
  'boss_poseidon',
  'boss_inferno',
  'boss_vulcan',
  'capsule',
  'flame_jet',
  'foundry_stack',
  'ice_sheet',
  'laser_gate',
  'zone_prop',
  ...ZONE_BOSS_KINDS.map(zoneBossTool),
]);

const AIR_ONLY_TOOLS = new Set<EditorToolId>([
  'conveyor',
  'ring',
  'ring_row',
  'giant_ring',
  'bumper',
  'buzzbomber',
  'chopper',
  'coconuts',
  'sol',
  'masher',
  'collapsing',
  'swing',
  'bridge',
  'moving_platform',
  'vine',
  'neon_platform',
]);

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

  // Terrain brushes & eraser can always operate on any in-bounds tile
  if (
    tool === 'grass' ||
    tool === 'dirt' ||
    tool === 'box_fill' ||
    tool === 'platform' ||
    tool === 'slope45_up' ||
    tool === 'slope45_down' ||
    tool === 'slope26_up' ||
    tool === 'slope26_down' ||
    tool === 'loop360' ||
    tool === 'erase' ||
    tool === 'speed_tube' ||
    tool === 'waterfall' ||
    tool === 'lavafall' ||
    tool === 'select'
  ) {
    return { valid: true, tx, ty, snapped: false };
  }

  const isSolid = (x: number, y: number) => t.inBounds(x, y) && t.solid[y * t.width + x] !== TILE.EMPTY;

  // NEVER allow burying objects inside solid ground!
  if (isSolid(tx, ty)) {
    return { valid: false, tx, ty, snapped: false, reason: 'TERRENO SOLIDO! PIAZZA IN SUPERFICIE' };
  }

  // Ground-anchored items: automatically snap down up to 4 empty tiles onto the floor surface!
  if (GROUND_ANCHORED_TOOLS.has(tool) || pluginPlacement(tool) === 'ground') {
    // Tall items also need headroom above
    const needsTwoTilesHigh =
      tool === 'monitor' ||
      tool === 'push_block' ||
      tool === 'spikes' ||
      tool === 'breakable_wall' ||
      tool === 'checkpoint' ||
      tool === 'signpost' ||
      tool === 'spawn' ||
      tool === 'capsule';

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

  if (AIR_ONLY_TOOLS.has(tool)) {
    return { valid: true, tx, ty, snapped: false };
  }

  return { valid: true, tx, ty, snapped: false };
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

export interface EditorCallbacks {
  onPlaytest: (level: LevelData) => void;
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
  private regionButtons: { copy: HTMLButtonElement; cut: HTMLButtonElement; paste: HTMLButtonElement; saveBlock: HTMLButtonElement; clear: HTMLButtonElement; objects: HTMLButtonElement; none: HTMLButtonElement } | null = null;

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
    this.boxDragging = false;
    this.drag = null;
    this.keys.clear();
    this.canvas.style.touchAction = '';
    if (this.toolbarEl) this.toolbarEl.hidden = true;
  }

  showToast(msg: string): void {
    this.toastText = msg;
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

  step(): void {
    if (!this.active) return;
    if (this.toastTimer > 0) this.toastTimer--;

    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 10 : 5;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) this.camX -= speed;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) this.camX += speed;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) this.camY -= speed;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) this.camY += speed;

    this.clampCamera();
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
    const maxCamX = Math.max(0, this.level.terrain.pixelWidth - SCREEN_WIDTH);
    const maxCamY = Math.max(0, this.level.terrain.pixelHeight - SCREEN_HEIGHT);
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
          this.callbacks.onPlaytest(cloneLevelData(this.level));
        },
        'Prova subito questo livello!'
      )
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
      this.level.zoneName = BIOME_ZONE_NAMES[biome];
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(BIOME_HINTS[biome]);
    }, 'Cambia bioma grafico (8 biomi: dalla Zona 1 Emerald Coast alla Zona 8 Orbital Fortress)');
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
      this.tool = 'select';
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
    }, 'Seleziona un oggetto e modificane le proprietà nell\'Inspector (tasto V)');
    rowTabs.appendChild(this.selectBtn);

    for (const tab of TABS) {
      const tb = makeBtn(tab.label, 'ed-tab', () => {
        this.activeTab = tab.id;
        // Select first tool in tab if current tool isn't in this tab
        const tools = toolsOfTab(tab);
        if (!tools.some((x) => x.id === this.tool)) {
          this.tool = tools[0].id;
        }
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
      saveBlock: makeBtn('🧱 SALVA BLOCCO', 'ed-act', () => this.saveSelectedRegionAsBlock(), 'Salva il terreno della zona come blocco riusabile nella libreria'),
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
        'Posa il blocco specchiato in orizzontale',
        () => {
          this.blockFlipH = !this.blockFlipH;
          this.renderBlocksPanel();
          this.callbacks.onPlaySfx('menu_move');
        },
        'ed-tpl',
        this.blockFlipH
      )
    );
    row.appendChild(
      mk(
        '⇅ SPECCHIA V',
        'Posa il blocco specchiato in verticale',
        () => {
          this.blockFlipV = !this.blockFlipV;
          this.renderBlocksPanel();
          this.callbacks.onPlaySfx('menu_move');
        },
        'ed-tpl',
        this.blockFlipV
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
          `Posa "${block.name}" al centro della vista (poi trascinalo o usa Ctrl+V)`,
          () => this.stampLibraryBlock(block),
          'ed-act'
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

  private stampLibraryBlock(block: TileBlock): void {
    const clip = blockToRegionClip(block, { flipH: this.blockFlipH, flipV: this.blockFlipV });
    this.clipboard = clip;
    const flipTag =
      this.blockFlipH && this.blockFlipV
        ? ' [H+V]'
        : this.blockFlipH
          ? ' [H]'
          : this.blockFlipV
            ? ' [V]'
            : '';
    this.pasteClip(clip, false, `BLOCCO "${block.name}"${flipTag}`);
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
      this.showToast('LA ZONA NON CONTIENE TILE DA SALVARE');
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
      hint.textContent = 'Usa ↖ SELEZIONA (V) e clicca un oggetto per modificarne le proprietà';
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

    const tab = TABS.find((t) => t.id === this.activeTab) ?? TABS[0];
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
        this.tool = t.id;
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
    this.selectBtn?.classList.toggle('active', this.tool === 'select');
    for (const [id, btn] of this.toolButtons.entries()) {
      btn.classList.toggle('active', id === this.tool);
      if (id === 'monitor') {
        btn.textContent = `TV:${this.monitorKind.slice(0, 4).toUpperCase()}`;
      }
      if (id === 'zone_prop') {
        btn.textContent = `Decoro: ${ZONE_PROP_LABELS[this.currentZoneProp()]}`;
      }
    }
    if (this.biomeBtn) {
      this.biomeBtn.textContent = BIOME_LABELS[this.level.biome ?? 'emerald'];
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
    btn.paste.disabled = !this.clipboard;
    btn.none.disabled = !r && !this.liveSelection() && !this.livePicked();
    if (this.regionInfoEl) {
      this.regionInfoEl.textContent = r
        ? this.liveFloating()
          ? `⬚ COPIA INCOLLATA ${r.w}×${r.h}: trascinala, sotto non cambia niente`
          : `⬚ ZONA ${r.w}×${r.h}: trascinala per spostarla`
        : this.livePicked()
          ? '⬚ OGGETTO SCELTO: trascinalo per spostarlo, SVUOTA o Canc lo elimina'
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

  private pasteClip(clip: RegionClip, atPointer: boolean, label?: string): void {
    const t = this.level.terrain;
    const pointer = atPointer && this.pointerOverCanvas && t.inBounds(this.hoverTx, this.hoverTy) ? { tx: this.hoverTx, ty: this.hoverTy } : null;
    const view = {
      tx: Math.floor(this.camX / TILE_SIZE),
      ty: Math.floor(this.camY / TILE_SIZE),
      w: Math.ceil(SCREEN_WIDTH / TILE_SIZE),
      h: Math.ceil(SCREEN_HEIGHT / TILE_SIZE),
    };
    const at = pasteAnchor(clip, pointer, view);
    const before = serializeLevel(this.level);
    const report: PasteReport = { dropped: 0 };
    const { json, placed } = placeFloating(before, clip, at.tx, at.ty, report);
    if (!placed) {
      this.showToast('FUORI DAL LIVELLO: SPOSTA LA VISTA E RIPROVA');
      return;
    }
    this.pushUndo();
    this.tool = 'select';
    this.applyLevelJSON(json, placed, null);
    this.floating = { before, clip, tx: at.tx, ty: at.ty, serial: this.editSerial, level: this.level };
    this.syncRegionUI();
    this.callbacks.onPlaySfx('menu_confirm');
    const cut = placed.w < clip.w || placed.h < clip.h ? ' TAGLIATA AL BORDO' : '';
    const full = report.dropped > 0 ? ` • ${report.dropped} OLTRE I LIMITI` : '';
    const prefix = label ? `${label} POSATO` : 'INCOLLATO';
    this.showToast(`${prefix} ${clip.w}×${clip.h}${cut}${full} • TRASCINALO`);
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
      d.dx = snapObjectDelta(wx - d.startWx, fine);
      // Le colonne anti-G occupano tutta l'altezza: si spostano solo di lato.
      d.dy = d.target.key === 'gravityZones' ? 0 : snapObjectDelta(wy - d.startWy, fine);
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
      if (sx > -GRAVITY_HANDLE_HALF && sx < SCREEN_WIDTH + GRAVITY_HANDLE_HALF) drawGravityHandle(ctx, sx, GRAVITY_HANDLE_HALF, SCREEN_HEIGHT, tick);
    }
    if (d?.kind === 'marquee') {
      const t = this.level.terrain;
      const rect = clampRect(rectFromCorners(d.startTx, d.startTy, this.hoverTx, this.hoverTy), t.width, t.height);
      if (rect) drawMarquee(ctx, rect, camX, camY);
      return;
    }
    if (r) drawRegionFrame(ctx, r, camX, camY, tick, d?.kind === 'moveRegion' ? '' : 'CTRL+C');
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
    const wx = sx + this.camX;
    const wy = sy + this.camY;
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
    this.camX = txRatio * this.level.terrain.pixelWidth - SCREEN_WIDTH / 2;
    this.camY = tyRatio * this.level.terrain.pixelHeight - SCREEN_HEIGHT / 2;
    this.clampCamera();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (isEditableTarget(e.target)) return;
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
        this.tool = 'select';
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
        this.callbacks.onPlaytest(cloneLevelData(this.level));
        return;
      }
      if (e.code === 'KeyG') {
        this.showGrid = !this.showGrid;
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
        const k = 1 / containBox(this.canvas.getBoundingClientRect(), SCREEN_WIDTH, SCREEN_HEIGHT).scale;
        this.camX = this.panCamStartX - (e.clientX - this.panStartX) * k;
        this.camY = this.panCamStartY - (e.clientY - this.panStartY) * k;
        this.clampCamera();
        return;
      }

      const pos = this.canvasToWorld(e.clientX, e.clientY);
      this.hoverTx = pos.tx;
      this.hoverTy = pos.ty;

      if (this.boxDragging) return;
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
    return this.painting || this.erasing || this.panning || this.scrubbingMinimap || this.boxDragging || this.drag !== null;
  }

  private ensureStrokeUndo(): void {
    if (!this.strokeSavedUndo) {
      this.pushUndo();
      this.strokeSavedUndo = true;
    }
  }

  private isDragPaintTool(t: EditorToolId): boolean {
    return (
      t === 'grass' ||
      t === 'dirt' ||
      t === 'platform' ||
      t === 'slope45_up' ||
      t === 'slope45_down' ||
      t === 'slope26_up' ||
      t === 'slope26_down' ||
      t === 'ring' ||
      t === 'erase'
    );
  }

  private rebuildLoops(): void {
    const t = this.level.terrain;
    t.clearLoops();
    for (const l of this.level.loops ?? []) {
      t.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
    }
  }

  private fillDirtBelow(tx: number, startTy: number): void {
    const t = this.level.terrain;
    for (let ty = startTy + 1; ty < t.height; ty++) {
      if (t.solid[ty * t.width + tx] === TILE.EMPTY) {
        t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
      }
    }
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

    const t = this.level.terrain;
    const cx = tx * TILE_SIZE + 8;
    const cy = ty * TILE_SIZE + 8;
    const floorY = (ty + 1) * TILE_SIZE;
    const objs = this.level.objects;

    switch (this.tool) {
      case 'grass':
        t.setTile(tx, ty, TILE.GRASS_FLAT, 'solid');
        this.fillDirtBelow(tx, ty);
        break;
      case 'dirt':
        t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
        break;
      case 'platform':
        t.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
        break;
      case 'slope45_up':
        t.setTile(tx, ty, TILE.SLOPE_45_UP, 'solid');
        this.fillDirtBelow(tx, ty);
        break;
      case 'slope45_down':
        t.setTile(tx, ty, TILE.SLOPE_45_DOWN, 'solid');
        this.fillDirtBelow(tx, ty);
        break;
      case 'slope26_up':
        t.setTile(tx, ty, TILE.SLOPE_26_UP_A, 'solid');
        this.fillDirtBelow(tx, ty);
        if (t.inBounds(tx + 1, ty)) {
          t.setTile(tx + 1, ty, TILE.SLOPE_26_UP_B, 'solid');
          this.fillDirtBelow(tx + 1, ty);
        }
        break;
      case 'slope26_down':
        t.setTile(tx, ty, TILE.SLOPE_26_DOWN_A, 'solid');
        this.fillDirtBelow(tx, ty);
        if (t.inBounds(tx + 1, ty)) {
          t.setTile(tx + 1, ty, TILE.SLOPE_26_DOWN_B, 'solid');
          this.fillDirtBelow(tx + 1, ty);
        }
        break;
      case 'loop360': {
        this.level.loops = this.level.loops ?? [];
        for (let lx = tx - 10; lx <= tx + 10; lx++) {
          if (t.inBounds(lx, ty)) {
            t.setTile(lx, ty, TILE.GRASS_FLAT, 'solid');
            this.fillDirtBelow(lx, ty);
          }
        }
        this.level.loops.push({ centerTx: tx, bottomFloorTy: ty, radiusTiles: 8 });
        this.rebuildLoops();
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast('LOOP 360° STAMPATO!');
        break;
      }
      case 'ring':
        if (!objs.rings.some((r) => Math.hypot(r.x - cx, r.y - cy) < 12)) {
          objs.addRing(cx, cy);
        }
        break;
      case 'ring_row':
        objs.addRingLine(cx, cy, 5, 22, 0);
        this.callbacks.onPlaySfx('ring');
        break;
      case 'giant_ring':
        objs.giantRings = [{ x: cx, y: cy, collected: false, flashTimer: 0 }];
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast('GIANT RING SPOSTATO (MAX 1 PER LIVELLO)');
        break;
      case 'spring_up':
        objs.springs.push({ x: cx, y: floorY, dir: 'up', color: 'red', animTimer: 0 });
        break;
      case 'spring_diag':
        objs.springs.push({ x: cx, y: floorY, dir: 'up_right', color: 'red', animTimer: 0 });
        break;
      case 'dash_pad':
        objs.dashPads.push({ x: cx, y: floorY, dir: 1, cooldown: 0 });
        break;
      case 'bumper':
        objs.addBumper(cx, cy);
        break;
      case 'push_block':
        objs.addPushBlock(cx, floorY);
        break;
      case 'monitor':
        objs.monitors.push({ x: cx, y: floorY, kind: this.monitorKind, broken: false });
        break;
      case 'bridge':
        objs.addBridge(tx * TILE_SIZE, ty * TILE_SIZE, 12);
        this.showToast('PONTE FISICO (12 TRONCHI) POSIZIONATO');
        break;
      case 'collapsing':
        objs.addCollapsingLedge(cx, ty * TILE_SIZE, 64);
        this.showToast('PIATTAFORMA CROLLANTE POSIZIONATA');
        break;
      case 'swing':
        objs.addSwingingPlatform(cx, ty * TILE_SIZE, 5, 1.0, 0.032, 0);
        this.showToast('PIATTAFORMA A PENDOLO POSIZIONATA');
        break;
      case 'speed_tube':
        objs.speedTubes.push({ x: cx, y: cy, w: 96, h: 40, exitDir: 1, boostSpeed: 12.5 });
        this.showToast('ZONA TUNNEL S-TUBE POSIZIONATA');
        break;
      case 'conveyor':
        objs.addConveyor(cx, ty * TILE_SIZE, 128, 2);
        this.showToast('NASTRO TRASPORTATORE POSIZIONATO (VERSO E VELOCITÀ NELL\'INSPECTOR)');
        break;
      case 'flame_jet':
        objs.addFlameJet(cx, floorY);
        this.showToast('GETTO DI FIAMMA POSIZIONATO (RITMO NELL\'INSPECTOR)');
        break;
      case 'air_bubbler':
        objs.airBubblers.push({ x: cx, y: floorY, timer: 0 });
        break;
      case 'breakable_wall':
        objs.breakableWalls.push({ x: cx, y: floorY, broken: false });
        break;
      case 'rock':
        objs.rocks.push({ x: cx, y: floorY });
        break;
      case 'spikes':
        objs.spikes.push({ x: cx, y: floorY });
        break;
      case 'motobug':
        objs.enemies.push({
          x: cx,
          y: floorY - 14,
          startX: cx,
          startY: floorY - 14,
          vx: -1.0,
          patrolRange: 48,
          kind: 'motobug',
          alive: true,
          phase: 0,
        });
        break;
      case 'crabmeat':
        objs.enemies.push({
          x: cx,
          y: floorY - 15,
          startX: cx,
          startY: floorY - 15,
          vx: -0.7,
          patrolRange: 42,
          kind: 'crabmeat',
          alive: true,
          phase: 0,
        });
        break;
      case 'buzzbomber':
        objs.enemies.push({
          x: cx,
          y: cy,
          startX: cx,
          startY: cy,
          vx: -1.2,
          patrolRange: 56,
          kind: 'buzzbomber',
          alive: true,
          phase: 0,
        });
        break;
      case 'chopper':
        objs.enemies.push({
          x: cx,
          y: floorY,
          startX: cx,
          startY: floorY,
          vx: 0,
          vy: -7.0,
          patrolRange: 0,
          kind: 'chopper',
          alive: true,
          phase: 0,
        });
        break;
      case 'coconuts':
        objs.enemies.push({
          x: cx,
          y: cy,
          startX: cx,
          startY: cy,
          vx: 0,
          vy: 0.75,
          patrolRange: 34,
          kind: 'coconuts',
          alive: true,
          phase: 0,
        });
        break;
      case 'newtron':
        objs.enemies.push({
          x: cx,
          y: floorY - 19,
          startX: cx,
          startY: floorY - 19,
          vx: 0,
          patrolRange: 0,
          kind: 'newtron',
          alive: true,
          phase: 0,
          cloakAlpha: 0.25,
        });
        break;
      case 'sol':
        objs.enemies.push({
          x: cx,
          y: cy,
          startX: cx,
          startY: cy,
          vx: -0.9,
          patrolRange: 52,
          kind: 'sol',
          alive: true,
          phase: 0,
        });
        break;
      case 'masher':
        objs.enemies.push({
          x: cx,
          y: floorY,
          startX: cx,
          startY: floorY,
          vx: 0,
          vy: -6.8,
          patrolRange: 0,
          kind: 'masher',
          alive: true,
          phase: 0,
        });
        break;
      case 'checkpoint':
        objs.checkpoints.push({ x: cx, y: floorY, activated: false });
        break;
      case 'signpost':
        if (objs.boss?.dropSignpostOnDefeat) {
          this.showToast('IL CARTELLO CADE DAL BOSS: CAMBIA FINALE NELL\'INSPECTOR');
          break;
        }
        objs.signpost = { x: cx, y: floorY, groundY: floorY, triggered: false, spinTimer: 0 };
        this.showToast('CARTELLO FINE LIVELLO SPOSTATO');
        break;
      case 'boss_wrecker':
      case 'boss_giganorbi':
      case 'boss_poseidon':
      case 'boss_inferno':
      case 'boss_vulcan':
        this.placeBossFromTool(this.tool, cx, floorY);
        break;
      case 'capsule':
        placeCapsule(this.level, cx, floorY);
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast(objs.boss ? 'CAPSULE: ORA È IL FINALE DEL BOSS' : 'ANIMAL CAPSULE POSIZIONATA');
        break;
      case 'moving_platform':
        objs.movingPlatforms.push({ x: cx, y: cy, baseX: cx, baseY: cy, ampX: 64, ampY: 0, speed: 0.02, phase: 0 });
        this.showToast('PIATTAFORMA MOBILE POSIZIONATA');
        break;
      case 'palm':
        objs.scenery.push({ x: cx, y: floorY, kind: 'palm' });
        break;
      case 'ruins_pillar':
        objs.scenery.push({ x: cx, y: floorY, kind: 'ruins_pillar' });
        break;
      case 'waterfall':
        objs.scenery.push({ x: cx, y: floorY, kind: 'waterfall' });
        break;
      case 'lavafall':
        objs.scenery.push({ x: cx, y: floorY, kind: 'lavafall' });
        break;
      case 'foundry_stack':
        objs.scenery.push({ x: cx, y: floorY, kind: 'foundry_stack' });
        break;
      case 'zone_prop':
        objs.scenery.push({ x: cx, y: floorY, kind: this.currentZoneProp() });
        break;
      case 'ice_sheet':
        objs.addIceSheet(cx, floorY, 160);
        this.showToast('LASTRA DI GHIACCIO POSIZIONATA (LARGHEZZA NELL\'INSPECTOR)');
        break;
      case 'vine':
        objs.addVine(cx, ty * TILE_SIZE, 96, 0.85, 0.035, 0);
        this.showToast('LIANA POSIZIONATA: SI AFFERRA AL VOLO');
        break;
      case 'quicksand':
        objs.addQuicksand(cx, ty * TILE_SIZE, 128);
        this.showToast('SABBIE MOBILI: METTILE SOPRA UNA FOSSA PROFONDA 3 TILE');
        break;
      case 'neon_platform':
        objs.addNeonPlatform(cx, ty * TILE_SIZE, 64, 150, 100, 0);
        this.showToast('PIATTAFORMA NEON POSIZIONATA (RITMO NELL\'INSPECTOR)');
        break;
      case 'gravity_zone':
        objs.addGravityZone(cx, 128, 0.45);
        this.showToast('CAMPO ANTI-GRAVITÀ POSIZIONATO');
        break;
      case 'laser_gate':
        objs.addLaserGate(cx, floorY);
        this.showToast('BARRIERA LASER POSIZIONATA (RITMO NELL\'INSPECTOR)');
        break;
      case 'spawn':
        this.level.spawnX = cx;
        this.level.spawnY = floorY - 22;
        this.showToast('PUNTO DI PARTENZA SPOSTATO');
        break;
      default:
        if (isZoneBossTool(this.tool)) this.placeBossFromTool(this.tool, cx, floorY);
        else this.placePluginObject(this.tool, cx, cy, floorY);
        break;
    }

    // Freshly placed configurable objects open straight in the Inspector.
    const placed = this.placedSelection(this.tool);
    if (placed) {
      this.select(placed);
    }
    this.syncToolbarUI();
  }

  /** Badnik o gimmick di un plugin: a terra il centro sta sopra il pavimento, in aria sulla tile cliccata. */
  private placePluginObject(tool: EditorToolId, cx: number, cy: number, floorY: number): void {
    const objs = this.level.objects;
    const badnik = pluginBadnikKind(tool);
    if (badnik !== null) {
      const plugin = getBadnikPlugin(badnik);
      if (!plugin) return;
      const y = (plugin.placement ?? 'ground') === 'ground' ? floorY - Math.max(4, plugin.hitboxRadius) : cy;
      objs.addPluginBadnik(badnik, cx, y);
      this.showToast(`NEMICO ${plugin.label.toUpperCase()} POSIZIONATO`);
      return;
    }
    const gimmick = pluginGimmickKind(tool);
    if (gimmick !== null) {
      const plugin = getGimmickPlugin(gimmick);
      if (!plugin) return;
      const y = (plugin.placement ?? 'ground') === 'ground' ? floorY - (plugin.size ?? 16) : cy;
      objs.addPluginGimmick(gimmick, cx, y);
      this.showToast(`${plugin.label.toUpperCase()} POSIZIONATO`);
    }
  }

  private placeBossFromTool(tool: EditorToolId, cx: number, floorY: number): void {
    const kind = BOSS_TOOL_KIND[tool];
    if (!kind) return;
    const b = placeBoss(this.level, kind, cx, floorY);
    this.callbacks.onPlaySfx('menu_confirm');
    if (this.level.spawnX >= b.triggerX - 24 && this.level.spawnX <= b.arenaMaxX) {
      this.showToast('ATTENZIONE: LO SPAWN È NELL\'ARENA, IL BOSS PARTE SUBITO');
    } else {
      this.showToast(
        `BOSS ${b.name}: ARENA ${Math.round(b.arenaMinX / TILE_SIZE)}-${Math.round(b.arenaMaxX / TILE_SIZE)} TX, FINALE ${
          b.dropSignpostOnDefeat ? 'CARTELLO' : 'CAPSULE'
        }`
      );
    }
  }

  /** Prop placed by the "Decoro" tool: the level biome's props (all of them elsewhere). */
  private currentZoneProp(): ZoneSceneryKind {
    const list = ZONE_PROPS[this.level.biome ?? 'emerald'] ?? ALL_ZONE_PROPS;
    return list[this.zonePropIndex % list.length];
  }

  private placedSelection(tool: EditorToolId): Selection | null {
    const o = this.level.objects;
    const last = (arr: unknown[], type: Selection['type']): Selection | null =>
      arr.length > 0 ? { type, index: arr.length - 1 } : null;
    switch (tool) {
      case 'boss_wrecker':
      case 'boss_giganorbi':
      case 'boss_poseidon':
      case 'boss_inferno':
      case 'boss_vulcan':
        return o.boss ? { type: 'boss', index: 0 } : null;
      case 'conveyor':
        return last(o.conveyors, 'conveyor');
      case 'flame_jet':
      case 'laser_gate':
        return last(o.flameJets, 'flameJet');
      case 'ice_sheet':
        return last(o.iceSheets, 'iceSheet');
      case 'vine':
        return last(o.vines, 'vine');
      case 'quicksand':
        return last(o.quicksands, 'quicksand');
      case 'neon_platform':
        return last(o.neonPlatforms, 'neon');
      case 'gravity_zone':
        return last(o.gravityZones, 'gravity');
      case 'capsule':
        return o.capsule ? { type: 'capsule', index: 0 } : null;
      case 'spring_up':
      case 'spring_diag':
        return last(o.springs, 'spring');
      case 'dash_pad':
        return last(o.dashPads, 'dashPad');
      case 'monitor':
        return last(o.monitors, 'monitor');
      case 'bridge':
        return last(o.bridges, 'bridge');
      case 'collapsing':
        return last(o.collapsingLedges, 'collapsing');
      case 'swing':
        return last(o.swingingPlatforms, 'swing');
      case 'moving_platform':
        return last(o.movingPlatforms, 'moving');
      case 'speed_tube':
        return last(o.speedTubes, 'speedTube');
      case 'motobug':
      case 'crabmeat':
      case 'buzzbomber':
      case 'chopper':
      case 'coconuts':
      case 'newtron':
      case 'sol':
      case 'masher':
        return last(o.enemies, 'enemy');
      default:
        if (pluginBadnikKind(tool) !== null) return last(o.pluginBadniks, 'pluginBadnik');
        if (pluginGimmickKind(tool) !== null) return last(o.pluginGimmicks, 'pluginGimmick');
        return isZoneBossTool(tool) && o.boss ? { type: 'boss', index: 0 } : null;
    }
  }

  private eraseAt(tx: number, ty: number, wx: number, wy: number): void {
    const t = this.level.terrain;
    if (t.inBounds(tx, ty)) {
      t.setTile(tx, ty, TILE.EMPTY, 'solid');
    }

    const objs = this.level.objects;
    const rad = 20;
    objs.rings = objs.rings.filter((r) => Math.hypot(r.x - wx, r.y - wy) > rad);
    objs.giantRings = objs.giantRings.filter((g) => Math.hypot(g.x - wx, g.y - wy) > 32);
    objs.springs = objs.springs.filter((s) => Math.hypot(s.x - wx, s.y - 12 - wy) > rad);
    objs.dashPads = objs.dashPads.filter((d) => Math.hypot(d.x - wx, d.y - 6 - wy) > rad + 4);
    objs.bumpers = objs.bumpers.filter((b) => Math.hypot(b.x - wx, b.y - wy) > rad + 2);
    objs.pushBlocks = objs.pushBlocks.filter((p) => Math.hypot(p.x - wx, p.y - 16 - wy) > rad + 4);
    objs.monitors = objs.monitors.filter((m) => Math.hypot(m.x - wx, m.y - 15 - wy) > rad);
    objs.rocks = objs.rocks.filter((r) => Math.hypot(r.x - wx, r.y - 14 - wy) > rad + 4);
    objs.breakableWalls = objs.breakableWalls.filter((w) => Math.hypot(w.x - wx, w.y - 32 - wy) > rad + 12);
    objs.spikes = objs.spikes.filter((s) => Math.hypot(s.x - wx, s.y - 16 - wy) > rad);
    objs.checkpoints = objs.checkpoints.filter((c) => Math.hypot(c.x - wx, c.y - 24 - wy) > rad + 6);
    objs.enemies = objs.enemies.filter((e) => Math.hypot(e.x - wx, e.y - wy) > rad + 4);
    objs.pluginBadniks = objs.pluginBadniks.filter((b) => Math.hypot(b.startX - wx, b.startY - wy) > rad + 4);
    objs.pluginGimmicks = objs.pluginGimmicks.filter((g) => Math.hypot(g.startX - wx, g.startY - wy) > rad + 4);
    objs.scenery = objs.scenery.filter((sc) => Math.hypot(sc.x - wx, sc.y - 24 - wy) > rad + 8);
    objs.collapsingLedges = objs.collapsingLedges.filter((cl) => !(Math.abs(cl.x - wx) < cl.width / 2 + 4 && Math.abs(cl.y - wy) < 20));
    objs.swingingPlatforms = objs.swingingPlatforms.filter(
      (sw) => Math.hypot(sw.pivotX - wx, sw.pivotY - wy) > 22 && Math.hypot(sw.x - wx, sw.y - wy) > 26
    );
    objs.speedTubes = objs.speedTubes.filter((tb) => !(Math.abs(tb.x - wx) < tb.w / 2 && Math.abs(tb.y - wy) < tb.h / 2));
    objs.airBubblers = objs.airBubblers.filter((ab) => Math.hypot(ab.x - wx, ab.y - wy) > rad);
    objs.bridges = objs.bridges.filter((b) => !(wx >= b.x - 4 && wx <= b.x + b.logCount * 16 + 4 && Math.abs(wy - b.y) < 18));
    objs.movingPlatforms = objs.movingPlatforms.filter((mp) => !(Math.abs(mp.baseX - wx) < 34 && Math.abs(mp.baseY - wy) < 14));
    objs.conveyors = objs.conveyors.filter((cv) => !(Math.abs(cv.x - wx) < cv.width / 2 + 4 && wy >= cv.y - 12 && wy <= cv.y + 20));
    objs.flameJets = objs.flameJets.filter((fj) => !(Math.abs(fj.x - wx) < 14 && wy >= fj.y - fj.height && wy <= fj.y + 8));
    objs.iceSheets = objs.iceSheets.filter((ice) => !(Math.abs(ice.x - wx) < ice.width / 2 && Math.abs(ice.y - wy) < 10));
    objs.vines = objs.vines.filter((v) => Math.hypot(v.pivotX - wx, v.pivotY - wy) > 18 && Math.hypot(v.x - wx, v.y - wy) > 18);
    objs.quicksands = objs.quicksands.filter((qs) => !(Math.abs(qs.x - wx) < qs.width / 2 && wy >= qs.y - 8 && wy <= qs.y + 48));
    objs.neonPlatforms = objs.neonPlatforms.filter((np) => !(Math.abs(np.x - wx) < np.width / 2 + 4 && Math.abs(np.y + 4 - wy) < 12));
    objs.gravityZones = objs.gravityZones.filter((gz) => Math.abs(gz.x - wx) > 12);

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
        drawPluginBadnik(ctx, { kind: badnikKind, startX: cx + camX, startY: wy, config: {}, inst: null }, camX, camY, tick);
      } else if (gimmickKind !== null) {
        const r = getGimmickPlugin(gimmickKind)?.size ?? 16;
        const wy = ground ? floorY + camY - r : cy + camY;
        drawPluginGimmick(ctx, { kind: gimmickKind, startX: cx + camX, startY: wy, config: {}, inst: null }, camX, camY, tick);
      }
    } else switch (this.tool) {
      case 'loop360':
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gx, gy - 8 * TILE_SIZE, 7.5 * TILE_SIZE, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'bridge':
        ctx.fillStyle = 'rgba(255, 210, 64, 0.45)';
        ctx.fillRect(gx, gy, 12 * TILE_SIZE, 12);
        break;
      case 'collapsing':
        atlas.draw(ctx, 'spr_collapsing_floor', 0, cx, gy);
        break;
      case 'swing':
        ctx.strokeStyle = '#ffd820';
        ctx.beginPath();
        ctx.moveTo(cx, gy);
        ctx.lineTo(cx, gy + 5 * 16);
        ctx.stroke();
        atlas.draw(ctx, biomeStyle(this.level.biome).swingDeck, 0, cx, gy + 5 * 16);
        break;
      case 'conveyor': {
        // 128px belt centred on the cursor, top edge on the tile top
        ctx.fillStyle = '#3a2a2a';
        ctx.fillRect(cx - 64, gy, 128, 14);
        ctx.fillStyle = '#ffb020';
        for (let i = 0; i < 8; i++) {
          const ox = (i * 16 + Math.floor(tick / 2)) % 128;
          ctx.fillRect(cx - 64 + ox, gy + 2, 6, 3);
        }
        ctx.strokeStyle = '#ff7a14';
        ctx.strokeRect(cx - 64 + 0.5, gy + 0.5, 127, 13);
        break;
      }
      case 'flame_jet': {
        ctx.fillStyle = '#4a3a3a';
        ctx.fillRect(cx - 8, floorY - 8, 16, 8);
        const flicker = Math.sin(tick / 3) * 3;
        ctx.fillStyle = 'rgba(255, 122, 20, 0.7)';
        ctx.fillRect(cx - 6, floorY - 80 + flicker, 12, 72 - flicker);
        ctx.fillStyle = 'rgba(255, 232, 120, 0.8)';
        ctx.fillRect(cx - 3, floorY - 70 + flicker, 6, 62 - flicker);
        break;
      }
      case 'lavafall':
        ctx.fillStyle = '#d83a0a';
        ctx.fillRect(cx - 12, floorY + 6, 24, 96);
        ctx.fillStyle = '#ff7a14';
        ctx.fillRect(cx - 9, floorY + 6, 18, 96);
        ctx.fillStyle = '#ffd060';
        ctx.fillRect(cx - 12, floorY, 24, 6);
        break;
      case 'foundry_stack':
        atlas.draw(ctx, 'spr_foundry_stack', 0, cx, floorY);
        break;
      case 'zone_prop':
        drawZoneScenery(ctx, this.currentZoneProp(), cx, floorY, tick);
        break;
      case 'ice_sheet':
        drawIceSheet(ctx, cx - 80, floorY, 160, tick);
        break;
      case 'vine': {
        const ang = Math.sin(tick * 0.035) * 0.85;
        drawVine(ctx, cx, gy, cx + Math.sin(ang) * 96, gy + Math.cos(ang) * 96, tick);
        break;
      }
      case 'quicksand':
        drawQuicksand(ctx, cx - 64, gy, 128, 48, tick);
        break;
      case 'neon_platform':
        drawNeonPlatform(ctx, cx - 32, gy, 64, 'on', tick, 'pink');
        break;
      case 'gravity_zone':
        drawGravityZone(ctx, cx - 64, 128, tick);
        break;
      case 'laser_gate':
        ctx.fillStyle = '#2a2e3a';
        ctx.fillRect(cx - 8, floorY - 6, 16, 6);
        ctx.fillStyle = 'rgba(255, 60, 60, 0.75)';
        ctx.fillRect(cx - 2, floorY - 96, 4, 90);
        break;
      case 'speed_tube':
        ctx.fillStyle = 'rgba(56, 232, 255, 0.35)';
        ctx.fillRect(cx - 48, cy - 20, 96, 40);
        ctx.strokeStyle = '#38e8ff';
        ctx.strokeRect(cx - 48, cy - 20, 96, 40);
        break;
      case 'ring':
        atlas.draw(ctx, 'spr_ring', Math.floor(tick / 8) % 4, cx, cy);
        break;
      case 'ring_row':
        for (let i = 0; i < 5; i++) atlas.draw(ctx, 'spr_ring', Math.floor(tick / 8) % 4, cx + i * 22, cy);
        break;
      case 'giant_ring':
        atlas.draw(ctx, 'spr_giant_ring', Math.floor(tick / 8) % 4, cx, cy);
        break;
      case 'monitor':
        atlas.draw(ctx, 'spr_item_box', 0, cx, floorY - 15);
        atlas.draw(ctx, 'spr_item_card', MONITOR_CARD_FRAME[this.monitorKind], cx, floorY - 19);
        break;
      case 'dash_pad':
        atlas.draw(ctx, 'spr_dash_pad', Math.floor(tick / 4) % 4, cx, floorY);
        break;
      case 'bumper':
        atlas.draw(ctx, 'spr_bumper', 0, cx, cy);
        break;
      case 'push_block':
        atlas.draw(ctx, biomeStyle(this.level.biome).pushBlock, 0, cx, floorY - 16);
        break;
      case 'spring_up':
        atlas.draw(ctx, 'spr_spring_v_red', 0, cx, floorY - 8);
        break;
      case 'spring_diag':
        atlas.draw(ctx, 'spr_spring_d_red', 0, cx, floorY - 14);
        break;
      case 'rock':
        atlas.draw(ctx, 'spr_rock_ghz', 0, cx, floorY - 16);
        break;
      case 'spikes':
        atlas.draw(ctx, 'spr_spikes_v', 0, cx, floorY - 16);
        break;
      case 'breakable_wall':
        atlas.draw(
          ctx,
          biomeStyle(this.level.biome).breakWall,
          biomeStyle(this.level.biome).breakWallFrame,
          cx,
          floorY - 32
        );
        break;
      case 'checkpoint':
        atlas.draw(ctx, 'spr_star_post', 0, cx, floorY - 24);
        break;
      case 'signpost':
        atlas.draw(ctx, 'spr_sign_post_sonic', 0, cx, floorY - 24);
        break;
      case 'motobug':
        atlas.draw(ctx, 'spr_moto_bug', 0, cx, floorY - 14);
        break;
      case 'crabmeat':
        atlas.draw(ctx, 'spr_crabmeat_idle', 0, cx, floorY - 15);
        break;
      case 'buzzbomber':
        atlas.draw(ctx, 'spr_buzz_bomber_roam', 0, cx, cy);
        break;
      case 'chopper':
        atlas.draw(ctx, 'spr_chopper', 0, cx, floorY);
        break;
      case 'coconuts':
        atlas.draw(ctx, 'spr_coconuts', 0, cx, cy);
        break;
      case 'newtron':
        atlas.draw(ctx, 'spr_newtron_fire_green', 0, cx, floorY - 19);
        break;
      case 'sol':
        atlas.draw(ctx, 'spr_sol', 0, cx, cy);
        break;
      case 'masher':
        atlas.draw(ctx, 'spr_masher', 0, cx, floorY);
        break;
      case 'palm':
        atlas.draw(ctx, 'spr_palm_ehz', 0, cx, floorY);
        break;
      case 'ruins_pillar':
        atlas.draw(ctx, 'spr_ruins_pillar', 0, cx, floorY);
        break;
      case 'waterfall':
        atlas.draw(ctx, 'spr_waterfall', 0, cx, floorY - 144);
        break;
      case 'air_bubbler':
        atlas.draw(ctx, 'spr_air_bubbler', 0, cx, floorY - 8);
        break;
      case 'spawn':
        atlas.draw(ctx, 'spr_sonic_idle', 0, cx, floorY - 22);
        break;
      case 'moving_platform':
        atlas.draw(ctx, biomeStyle(this.level.biome).movingPlatform, 0, cx, cy);
        break;
      case 'capsule':
        atlas.draw(ctx, 'spr_capsule_button', 0, cx, floorY - 66);
        atlas.draw(ctx, 'spr_capsule', 0, cx, floorY - 33);
        atlas.draw(ctx, 'spr_capsule_gate', 0, cx, floorY - 38);
        break;
      case 'boss_wrecker':
      case 'boss_giganorbi':
      case 'boss_poseidon':
      case 'boss_inferno':
      case 'boss_vulcan':
      default: {
        const kind = BOSS_TOOL_KIND[this.tool];
        if (!kind) break;
        const worldCx = check.tx * TILE_SIZE + 8;
        const maxMin = Math.max(0, this.level.terrain.pixelWidth - SCREEN_WIDTH);
        const arenaMinX = Math.max(0, Math.min(maxMin, Math.round(worldCx - SCREEN_WIDTH / 2)));
        const homeSx = arenaMinX + SCREEN_WIDTH / 2 - camX;
        const homeSy = floorY - BOSS_PRESETS[kind].homeOffset;
        ctx.fillStyle = 'rgba(255, 56, 72, 0.12)';
        ctx.fillRect(arenaMinX - camX, homeSy - 76, SCREEN_WIDTH, floorY - (homeSy - 76));
        ctx.strokeStyle = '#ff3848';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(arenaMinX - camX + 0.5, homeSy - 76 + 0.5, SCREEN_WIDTH - 1, floorY - (homeSy - 76) - 1);
        ctx.setLineDash([]);
        this.drawBossSprite(ctx, atlas, kind, homeSx, homeSy);
        break;
      }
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
    if (ax > SCREEN_WIDTH || ax + SCREEN_WIDTH < 0) return;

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
      ctx.fillStyle = 'rgba(32, 168, 255, 0.35)';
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
    const vw = Math.max(8, (SCREEN_WIDTH / t.pixelWidth) * MINIMAP_W);
    const vh = Math.max(6, (SCREEN_HEIGHT / t.pixelHeight) * MINIMAP_H);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.restore();
  }

  renderOverlay(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number): void {
    const camX = Math.floor(this.camX);
    const camY = Math.floor(this.camY);

    // 1. Subtle 16x16 snap grid
    if (this.showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      const offX = -(camX % TILE_SIZE);
      const offY = -(camY % TILE_SIZE);
      ctx.beginPath();
      for (let x = offX; x < SCREEN_WIDTH; x += TILE_SIZE) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, SCREEN_HEIGHT);
      }
      for (let y = offY; y < SCREEN_HEIGHT; y += TILE_SIZE) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(SCREEN_WIDTH, y + 0.5);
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
    if (spX > -32 && spX < SCREEN_WIDTH + 32) {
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
    } else if (this.tool !== 'select' && this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const check = validateEditorPlacement(this.level, this.tool, this.hoverTx, this.hoverTy);
      this.renderGhostSprite(ctx, atlas, check, camX, camY, tick);
    }

    // 5. Compact top-left HUD pill
    ctx.fillStyle = 'rgba(6, 12, 28, 0.84)';
    ctx.fillRect(6, 6, 226, 16);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(6, 6, 226, 16);
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.fillStyle = '#ffd820';
    ctx.fillText(`EDITOR [${this.tool.toUpperCase()}] TX:${this.hoverTx} TY:${this.hoverTy}`, 11, 17);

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
      // Un messaggio lungo sale sopra la minimappa invece di coprirla.
      const boxY = 6 + boxW > MINIMAP_X - 4 ? MINIMAP_Y - 22 : SCREEN_HEIGHT - 24;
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
