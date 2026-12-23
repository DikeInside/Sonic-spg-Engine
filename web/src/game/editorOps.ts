import { SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import { ownObjectLabel } from '../gfx/biomeLooks';
import { LevelData } from './levelEmeraldCoast';
import { BossObj, LevelObjects, MonitorKind, PluginBadnikObj, PluginGimmickObj, resetBoss } from './objects';
import { LEDGE_ART_DEPTH, ledgeStyle, ledgeWidthRange, rebuildLedgePlanks } from './objectTypes';
import type { CollapsingLedgeObj } from './objectTypes';
import { PLUGIN_EDITOR_BOX_MAX, clampPluginConfigValue, getBadnikPlugin, getGimmickPlugin, pluginConfigDefaults } from './plugins';
import type { GimmickPlugin, PluginConfigField, PluginEditorBox } from './plugins';
import { SIMPLE_BOUNDS_LISTS, simpleObjectBounds } from './objectRegistry';
import { ZONE_BOSS_FLOOR_OFFSET, ZONE_BOSS_INFO, ZONE_BOSS_KINDS, ZoneBossKind } from './zoneBosses';

/**
 * Pure (DOM-free) Level Editor v3 operations: Boss & Animal Capsule placement,
 * object selection hit-testing and the property Inspector model.
 * Kept separate from editor.ts so every rule is unit-testable under Vitest.
 */

export type BossKind = 'eggmobile' | 'giganorbi' | 'eggmobile_laser' | 'eggmobile_flame' | 'eggmobile_hammer' | ZoneBossKind;
export type BossEnding = 'signpost' | 'capsule';

interface BossPreset {
  name: string;
  hp: number;
  /** Vertical distance from arena floor to the boss hover line (homeY = floorY - homeOffset). */
  homeOffset: number;
  spikeCount: number;
  chainLinks?: number;
}

export const BOSS_PRESETS: Record<BossKind, BossPreset> = {
  eggmobile: { name: 'EGGMOBILE WRECKER', hp: 6, homeOffset: 118, spikeCount: 0, chainLinks: 4 },
  giganorbi: { name: 'GIGANORBI MK.II', hp: 8, homeOffset: 108, spikeCount: 3 },
  eggmobile_laser: { name: 'EGGMOBILE POSEIDON', hp: 8, homeOffset: 112, spikeCount: 0 },
  eggmobile_flame: { name: 'EGGMOBILE INFERNO', hp: 8, homeOffset: 112, spikeCount: 0 },
  eggmobile_hammer: { name: 'EGGMOBILE VULCAN', hp: 8, homeOffset: 112, spikeCount: 0 },
  ...(Object.fromEntries(
    ZONE_BOSS_KINDS.map((k) => [k, { name: ZONE_BOSS_INFO[k].name, hp: ZONE_BOSS_INFO[k].hp, homeOffset: ZONE_BOSS_FLOOR_OFFSET, spikeCount: 0 }])
  ) as Record<ZoneBossKind, BossPreset>),
};

export const BOSS_KIND_LABELS: Record<BossKind, string> = {
  eggmobile: 'Wrecker (palla demolitrice)',
  giganorbi: 'Giganorbi (spine orbitanti)',
  eggmobile_laser: 'Poseidon (laser)',
  eggmobile_flame: 'Inferno (magma e fiamme)',
  eggmobile_hammer: 'Vulcan (maglio pressa)',
  ...(Object.fromEntries(ZONE_BOSS_KINDS.map((k) => [k, ZONE_BOSS_INFO[k].label])) as Record<ZoneBossKind, string>),
};

/** Arena is always exactly one screen wide, like the official Mega Drive boss locks. */
export const ARENA_WIDTH = SCREEN_WIDTH;

function bossKindOf(b: BossObj): BossKind {
  return b.kind ?? 'giganorbi';
}

/** Arena floor Y derived from the boss hover line. */
export function bossFloorY(b: BossObj): number {
  return b.homeY + BOSS_PRESETS[bossKindOf(b)].homeOffset;
}

export function bossEnding(level: LevelData): BossEnding | null {
  const b = level.objects.boss;
  if (!b) return null;
  return b.dropSignpostOnDefeat ? 'signpost' : 'capsule';
}

function clampArenaCenter(level: LevelData, centerX: number): number {
  const maxMin = Math.max(0, level.terrain.pixelWidth - ARENA_WIDTH);
  const arenaMinX = Math.max(0, Math.min(maxMin, Math.round(centerX - ARENA_WIDTH / 2)));
  return arenaMinX + ARENA_WIDTH / 2;
}

function writeArena(b: BossObj, homeX: number): void {
  b.homeX = homeX;
  b.arenaMinX = homeX - ARENA_WIDTH / 2;
  b.arenaMaxX = b.arenaMinX + ARENA_WIDTH;
  b.triggerX = b.arenaMinX + 56;
}

/** Hidden signpost that falls into the arena when the boss is defeated (same spot objects.ts drops it). */
function placeBossSignpost(level: LevelData, b: BossObj): void {
  const floorY = bossFloorY(b);
  level.objects.signpost = {
    x: Math.max(b.arenaMinX + 80, Math.min(b.arenaMaxX - 80, b.homeX + 40)),
    y: floorY - 200,
    groundY: floorY,
    vy: 0,
    falling: false,
    hidden: true,
    triggered: false,
    spinTimer: 0,
  };
}

/**
 * Place (or replace) the level's single boss, centred on the clicked ground point.
 * The arena is clamped inside the map; the ending follows the level: an existing
 * Animal Capsule keeps the capsule ending, otherwise the signpost drops from the sky.
 */
export function placeBoss(level: LevelData, kind: BossKind, centerX: number, floorY: number): BossObj {
  const preset = BOSS_PRESETS[kind];
  const prev = level.objects.boss;
  const b: BossObj = {
    name: prev && prev.kind === kind ? prev.name : preset.name,
    kind,
    x: 0,
    y: 0,
    homeX: 0,
    homeY: floorY - preset.homeOffset,
    arenaMinX: 0,
    arenaMaxX: 0,
    triggerX: 0,
    hp: preset.hp,
    maxHp: prev && prev.kind === kind ? prev.maxHp : preset.hp,
    spikeCount: preset.spikeCount,
    spikeOrbitAngle: 0,
    chainLinks: preset.chainLinks,
    phase: 0,
    state: 'sleeping',
    hurtTimer: 0,
    attackTimer: 0,
    diveTimer: 0,
    defeatTimer: 0,
    dropSignpostOnDefeat: !level.objects.capsule,
  };
  writeArena(b, clampArenaCenter(level, centerX));
  resetBoss(b);
  level.objects.boss = b;

  if (b.dropSignpostOnDefeat) {
    placeBossSignpost(level, b);
  } else if (level.objects.signpost?.hidden) {
    level.objects.signpost = null;
  }
  return b;
}

/** Switch how the act ends after the boss: falling signpost or Animal Capsule inside the arena. */
export function setBossEnding(level: LevelData, ending: BossEnding): void {
  const b = level.objects.boss;
  if (!b) return;
  if (ending === 'signpost') {
    b.dropSignpostOnDefeat = true;
    level.objects.capsule = null;
    placeBossSignpost(level, b);
  } else {
    b.dropSignpostOnDefeat = false;
    if (level.objects.signpost?.hidden) {
      level.objects.signpost = null;
    }
    if (!level.objects.capsule) {
      level.objects.capsule = {
        x: b.arenaMaxX - 64,
        y: bossFloorY(b),
        opened: false,
        openTimer: 0,
      };
    }
  }
}

/** Place the single Animal Capsule. With a boss present it becomes the boss ending. */
export function placeCapsule(level: LevelData, x: number, floorY: number): void {
  level.objects.capsule = { x, y: floorY, opened: false, openTimer: 0 };
  const b = level.objects.boss;
  if (b) {
    b.dropSignpostOnDefeat = false;
    if (level.objects.signpost?.hidden) level.objects.signpost = null;
  }
}

/** Remove the boss; a signpost it was hiding becomes a normal end-of-level signpost. */
export function removeBoss(level: LevelData): void {
  level.objects.boss = null;
  const sg = level.objects.signpost;
  if (sg && sg.hidden) {
    sg.hidden = false;
    sg.falling = false;
    sg.y = sg.groundY ?? sg.y;
  }
}

/** Remove the capsule; a boss that relied on it falls back to the signpost ending. */
export function removeCapsule(level: LevelData): void {
  level.objects.capsule = null;
  const b = level.objects.boss;
  if (b && !b.dropSignpostOnDefeat) setBossEnding(level, 'signpost');
}

/** Change boss type in place, keeping arena position and floor height. */
export function changeBossKind(level: LevelData, kind: BossKind): void {
  const b = level.objects.boss;
  if (!b || bossKindOf(b) === kind) return;
  const floorY = bossFloorY(b);
  const ending = bossEnding(level);
  const preset = BOSS_PRESETS[kind];
  b.kind = kind;
  b.name = preset.name;
  b.homeY = floorY - preset.homeOffset;
  b.spikeCount = preset.spikeCount;
  b.chainLinks = preset.chainLinks;
  b.maxHp = preset.hp;
  resetBoss(b);
  if (ending === 'signpost') placeBossSignpost(level, b);
}

/** Scan down from (x, fromY) for the first solid tile surface; null when none within the map. */
export function findFloorY(level: LevelData, x: number, fromY: number): number | null {
  const t = level.terrain;
  const tx = Math.floor(x / TILE_SIZE);
  if (tx < 0 || tx >= t.width) return null;
  for (let ty = Math.max(0, Math.floor(fromY / TILE_SIZE)); ty < t.height; ty++) {
    if (t.solid[ty * t.width + tx] !== TILE.EMPTY) return ty * TILE_SIZE;
  }
  return null;
}

// ===========================================================================
// Selection & Inspector model
// ===========================================================================

export type SelectionType =
  | 'boss'
  | 'capsule'
  | 'spring'
  | 'dashPad'
  | 'enemy'
  | 'bridge'
  | 'swing'
  | 'moving'
  | 'collapsing'
  | 'speedTube'
  | 'monitor'
  | 'conveyor'
  | 'flameJet'
  | 'iceSheet'
  | 'vine'
  | 'quicksand'
  | 'neon'
  | 'gravity'
  | 'pluginBadnik'
  | 'pluginGimmick';

export interface Selection {
  type: SelectionType;
  index: number;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

function hit(b: Bounds, wx: number, wy: number): boolean {
  return wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h;
}

/** World-space bounding box of a selected object (for hit-testing and the highlight frame). */
export function selectionBounds(level: LevelData, sel: Selection): Bounds | null {
  const o = level.objects;
  switch (sel.type) {
    case 'boss': {
      const b = o.boss;
      return b ? { x: b.homeX - 40, y: b.homeY - 30, w: 80, h: 60 } : null;
    }
    case 'capsule': {
      const c = o.capsule;
      return c ? { x: c.x - 32, y: c.y - 76, w: 64, h: 76 } : null;
    }
    case 'spring': {
      const s = o.springs[sel.index];
      return s ? { x: s.x - 16, y: s.y - 28, w: 32, h: 28 } : null;
    }
    case 'dashPad': {
      const d = o.dashPads[sel.index];
      return d ? { x: d.x - 20, y: d.y - 14, w: 40, h: 16 } : null;
    }
    case 'enemy': {
      const e = o.enemies[sel.index];
      return e ? { x: e.startX - 16, y: e.startY - 16, w: 32, h: 32 } : null;
    }
    case 'bridge': {
      const br = o.bridges[sel.index];
      return br ? { x: br.x, y: br.y - 8, w: br.logCount * 16, h: 20 } : null;
    }
    case 'swing': {
      const sw = o.swingingPlatforms[sel.index];
      if (!sw) return null;
      const len = sw.chainLinks * 16;
      return { x: sw.pivotX - 28, y: sw.pivotY - 6, w: 56, h: len + 18 };
    }
    case 'moving': {
      const mp = o.movingPlatforms[sel.index];
      return mp ? { x: mp.baseX - 32, y: mp.baseY - 12, w: 64, h: 24 } : null;
    }
    case 'collapsing': {
      const cl = o.collapsingLedges[sel.index];
      return cl ? { x: cl.x - cl.width / 2, y: cl.y - 4, w: cl.width, h: Math.max(20, LEDGE_ART_DEPTH[cl.style]) + 4 } : null;
    }
    case 'speedTube': {
      const tb = o.speedTubes[sel.index];
      return tb ? { x: tb.x - tb.w / 2, y: tb.y - tb.h / 2, w: tb.w, h: tb.h } : null;
    }
    case 'monitor': {
      const m = o.monitors[sel.index];
      return m ? { x: m.x - 15, y: m.y - 32, w: 30, h: 32 } : null;
    }
    case 'conveyor': {
      const cv = o.conveyors[sel.index];
      return cv ? { x: cv.x - cv.width / 2, y: cv.y - 4, w: cv.width, h: 20 } : null;
    }
    case 'flameJet': {
      const fj = o.flameJets[sel.index];
      return fj ? { x: fj.x - 14, y: fj.y - 24, w: 28, h: 26 } : null;
    }
    case 'iceSheet': {
      const ice = o.iceSheets[sel.index];
      return ice ? { x: ice.x - ice.width / 2, y: ice.y - 6, w: ice.width, h: 12 } : null;
    }
    case 'vine': {
      const v = o.vines[sel.index];
      return v ? { x: v.pivotX - 20, y: v.pivotY - 4, w: 40, h: v.length + 16 } : null;
    }
    case 'quicksand': {
      const qs = o.quicksands[sel.index];
      return qs ? { x: qs.x - qs.width / 2, y: qs.y - 6, w: qs.width, h: 24 } : null;
    }
    case 'neon': {
      const np = o.neonPlatforms[sel.index];
      return np ? { x: np.x - np.width / 2, y: np.y - 4, w: np.width, h: 16 } : null;
    }
    case 'gravity': {
      const gz = o.gravityZones[sel.index];
      return gz ? { x: gz.x - gz.width / 2, y: 0, w: gz.width, h: level.terrain.height * TILE_SIZE } : null;
    }
    case 'pluginBadnik': {
      const b = o.pluginBadniks[sel.index];
      if (!b) return null;
      const r = Math.max(10, Math.min(48, getBadnikPlugin(b.kind)?.hitboxRadius ?? 12)) + 4;
      return { x: b.startX - r, y: b.startY - r, w: r * 2, h: r * 2 };
    }
    case 'pluginGimmick': {
      const g = o.pluginGimmicks[sel.index];
      if (!g) return null;
      const plugin = getGimmickPlugin(g.kind);
      const box = plugin ? pluginEditorBox(plugin, g.config) : null;
      if (box) return { x: g.startX + box.left, y: g.startY + box.top, w: box.right - box.left, h: box.bottom - box.top };
      const r = Math.max(10, Math.min(64, plugin?.size ?? 16));
      return { x: g.startX - r, y: g.startY - r, w: r * 2, h: r * 2 };
    }
  }
}

/** Riquadro `editorBox` del plugin, ristretto a misure sensate; null se manca o non è valido. */
function pluginEditorBox(plugin: GimmickPlugin, config: Record<string, number>): PluginEditorBox | null {
  if (!plugin.editorBox) return null;
  try {
    const b = plugin.editorBox({ ...pluginConfigDefaults(plugin.config), ...config });
    const lim = (v: unknown) => Math.max(-PLUGIN_EDITOR_BOX_MAX, Math.min(PLUGIN_EDITOR_BOX_MAX, Number(v)));
    const left = lim(b?.left);
    const top = lim(b?.top);
    const right = lim(b?.right);
    const bottom = lim(b?.bottom);
    if (![left, top, right, bottom].every(Number.isFinite) || right - left < 8 || bottom - top < 8) return null;
    return { left, top, right, bottom };
  } catch {
    return null;
  }
}

/** Inspectable objects in hit-test order (small objects first, large areas last). */
function inspectorOrder(level: LevelData): Array<[SelectionType, number]> {
  const o = level.objects;
  return [
    ['monitor', o.monitors.length],
    ['spring', o.springs.length],
    ['dashPad', o.dashPads.length],
    ['enemy', o.enemies.length],
    ['pluginBadnik', o.pluginBadniks.length],
    ['pluginGimmick', o.pluginGimmicks.length],
    ['flameJet', o.flameJets.length],
    ['capsule', o.capsule ? 1 : 0],
    ['boss', o.boss ? 1 : 0],
    ['moving', o.movingPlatforms.length],
    ['collapsing', o.collapsingLedges.length],
    ['swing', o.swingingPlatforms.length],
    ['conveyor', o.conveyors.length],
    ['bridge', o.bridges.length],
    ['neon', o.neonPlatforms.length],
    ['vine', o.vines.length],
    ['quicksand', o.quicksands.length],
    ['iceSheet', o.iceSheets.length],
    ['speedTube', o.speedTubes.length],
    ['gravity', o.gravityZones.length],
  ];
}

/** Topmost inspectable object under a world point (small objects win over large areas). */
export function pickObjectAt(level: LevelData, wx: number, wy: number): Selection | null {
  for (const [type, count] of inspectorOrder(level)) {
    for (let i = count - 1; i >= 0; i--) {
      const b = selectionBounds(level, { type, index: i });
      if (b && hit(b, wx, wy)) return { type, index: i };
    }
  }
  return null;
}

/** Nome della lista JSON per ogni tipo selezionabile dall'Inspector (boss e capsula sono unici). */
export const SELECTION_LIST: Readonly<Record<string, string>> = {
  spring: 'springs',
  dashPad: 'dashPads',
  enemy: 'enemies',
  bridge: 'bridges',
  swing: 'swingingPlatforms',
  moving: 'movingPlatforms',
  collapsing: 'collapsingLedges',
  speedTube: 'speedTubes',
  monitor: 'monitors',
  conveyor: 'conveyors',
  flameJet: 'flameJets',
  iceSheet: 'iceSheets',
  vine: 'vines',
  quicksand: 'quicksands',
  neon: 'neonPlatforms',
  gravity: 'gravityZones',
  pluginBadnik: 'pluginBadniks',
  pluginGimmick: 'pluginGimmicks',
};

/** Oggetto che lo strumento Selezione può trascinare. */
export interface DragTarget {
  /**
   * Cosa spostare con `moveObject` di editorRegion: nome della lista del JSON
   * (`rings`, `springs`…) oppure `boss`, `capsule`, `spawn`, `signpost`.
   */
  key: string;
  index: number;
  /** Tipo per l'Inspector, se l'oggetto ne ha uno. */
  sel: Selection | null;
  /** Cornice nel mondo, per l'anteprima dello spostamento. */
  bounds: Bounds;
}



/** Tipo dell'Inspector per ogni lista che ne ha uno (inverso di SELECTION_LIST). */
const SELECTION_OF_LIST: Readonly<Record<string, SelectionType>> = Object.fromEntries(
  Object.entries(SELECTION_LIST).map(([type, list]) => [list, type as SelectionType]),
);

function spawnBounds(level: LevelData): Bounds {
  return { x: level.spawnX - 11, y: level.spawnY - 21, w: 22, h: 40 };
}

function signpostBounds(level: LevelData): Bounds | null {
  const sg = level.objects.signpost;
  return sg && !sg.hidden ? { x: sg.x - 16, y: sg.y - 48, w: 32, h: 48 } : null;
}

/** L'oggetto `index` della lista `key` (o un elemento unico) come bersaglio, con la sua cornice; null se non c'è. */
export function dragTargetFor(level: LevelData, key: string, index: number): DragTarget | null {
  if (key === 'spawn') return { key, index: 0, sel: null, bounds: spawnBounds(level) };
  if (key === 'signpost') {
    const b = signpostBounds(level);
    return b ? { key, index: 0, sel: null, bounds: b } : null;
  }
  const type: SelectionType | undefined = key === 'boss' || key === 'capsule' ? key : SELECTION_OF_LIST[key];
  if (type) {
    const sel: Selection = { type, index };
    const b = selectionBounds(level, sel);
    return b ? { key, index, sel, bounds: b } : null;
  }
  const b = simpleObjectBounds(level.objects, key, index);
  return b ? { key, index, sel: null, bounds: b } : null;
}

/** Mezza larghezza della maniglia al centro di una colonna antigravità. */
export const GRAVITY_HANDLE_HALF = 10;

/**
 * Oggetto da trascinare sotto il punto: vince il più piccolo fra quelli colpiti, così un
 * anello sopra una piattaforma si prende senza spostare la piattaforma. Le colonne
 * antigravità occupano tutta l'altezza: si prendono solo dalla maniglia al centro, il resto
 * della colonna lascia tracciare il riquadro.
 */
export function pickDraggableAt(level: LevelData, wx: number, wy: number): DragTarget | null {
  let best: DragTarget | null = null;
  let bestArea = Infinity;
  const consider = (t: DragTarget) => {
    const area = t.bounds.w * t.bounds.h;
    if (hit(t.bounds, wx, wy) && area <= bestArea) {
      best = t;
      bestArea = area;
    }
  };
  for (const [type, count] of inspectorOrder(level)) {
    if (type === 'gravity') continue;
    for (let i = 0; i < count; i++) {
      const sel: Selection = { type, index: i };
      const b = selectionBounds(level, sel);
      if (b) consider({ key: type === 'boss' || type === 'capsule' ? type : SELECTION_LIST[type], index: i, sel, bounds: b });
    }
  }
  // Oggetti senza Inspector: la cornice viene dal registro unico degli oggetti.
  for (const list of SIMPLE_BOUNDS_LISTS) {
    const n = (level.objects[list] as unknown[]).length;
    for (let i = 0; i < n; i++) {
      const b = simpleObjectBounds(level.objects, list, i);
      if (b) consider({ key: list, index: i, sel: null, bounds: b });
    }
  }
  consider({ key: 'spawn', index: 0, sel: null, bounds: spawnBounds(level) });
  const sb = signpostBounds(level);
  if (sb) consider({ key: 'signpost', index: 0, sel: null, bounds: sb });
  if (best) return best;

  const zones = level.objects.gravityZones;
  for (let i = zones.length - 1; i >= 0; i--) {
    if (Math.abs(zones[i].x - wx) > GRAVITY_HANDLE_HALF) continue;
    const sel: Selection = { type: 'gravity', index: i };
    const b = selectionBounds(level, sel);
    if (b) return { key: 'gravityZones', index: i, sel, bounds: b };
  }
  return null;
}

export interface InspectorOption {
  value: string;
  label: string;
}

export interface InspectorField {
  key: string;
  label: string;
  kind: 'number' | 'select' | 'text';
  value: string | number;
  min?: number;
  max?: number;
  step?: number;
  options?: InspectorOption[];
}

export interface InspectorModel {
  title: string;
  fields: InspectorField[];
  deletable: boolean;
}

const ENEMY_LABELS: Record<string, string> = {
  motobug: 'MotoBug',
  crabmeat: 'Crabmeat',
  buzzbomber: 'Buzz Bomber',
  chopper: 'Chopper',
  coconuts: 'Coconuts',
  newtron: 'Newtron',
  sol: 'Sol',
  masher: 'Masher',
};

const MONITOR_OPTIONS: InspectorOption[] = [
  { value: 'ring', label: '10 Ring' },
  { value: 'shoes', label: 'Speed Shoes' },
  { value: 'flame', label: 'Scudo Fuoco' },
  { value: 'bubble', label: 'Scudo Bolla' },
  { value: 'lightning', label: 'Scudo Fulmine' },
  { value: 'invincibility', label: 'Invincibilità' },
];

const DIR_OPTIONS: InspectorOption[] = [
  { value: '1', label: '→ Destra' },
  { value: '-1', label: '← Sinistra' },
];

const round = (v: number, digits = 3) => Number(v.toFixed(digits));

/** Inspector fields for the current selection; with no selection, the level's own properties. */
export function describeSelection(level: LevelData, sel: Selection | null): InspectorModel | null {
  const o = level.objects;
  if (!sel) {
    const fields: InspectorField[] = [
      { key: 'levelName', label: 'Nome', kind: 'text', value: level.name },
      { key: 'zoneName', label: 'Zona', kind: 'text', value: level.zoneName },
    ];
    if (o.lavaLevelY !== null) {
      fields.push({
        key: 'lavaTy',
        label: 'Lava (TY)',
        kind: 'number',
        value: Math.round(o.lavaLevelY / TILE_SIZE),
        min: 4,
        max: level.terrain.height - 1,
        step: 1,
      });
      if (o.lavaRise) {
        fields.push(
          {
            key: 'lavaRiseTopTy',
            label: 'Lava sale a (TY)',
            kind: 'number',
            value: Math.round(o.lavaRise.topY / TILE_SIZE),
            min: 2,
            max: Math.round(o.lavaRise.baseY / TILE_SIZE) - 1,
            step: 1,
          },
          { key: 'lavaRiseSpeed', label: 'Salita px/f', kind: 'number', value: o.lavaRise.speed, min: 0.2, max: 2, step: 0.05 }
        );
      }
    }
    return { title: 'LIVELLO', deletable: false, fields };
  }
  switch (sel.type) {
    case 'boss': {
      const b = o.boss;
      if (!b) return null;
      const kind = bossKindOf(b);
      const fields: InspectorField[] = [
        { key: 'bossName', label: 'Nome', kind: 'text', value: b.name },
        {
          key: 'bossKind',
          label: 'Tipo',
          kind: 'select',
          value: kind,
          options: (Object.keys(BOSS_KIND_LABELS) as BossKind[]).map((k) => ({ value: k, label: BOSS_KIND_LABELS[k] })),
        },
        { key: 'bossHp', label: 'HP', kind: 'number', value: b.maxHp, min: 1, max: 16, step: 1 },
      ];
      if (kind === 'eggmobile') {
        fields.push({ key: 'bossChain', label: 'Catena', kind: 'number', value: b.chainLinks ?? 4, min: 2, max: 7, step: 1 });
      }
      if (kind === 'giganorbi') {
        fields.push({ key: 'bossSpikes', label: 'Spine', kind: 'number', value: b.spikeCount, min: 0, max: 6, step: 1 });
      }
      fields.push({
        key: 'bossEnding',
        label: 'Finale',
        kind: 'select',
        value: bossEnding(level) ?? 'signpost',
        options: [
          { value: 'signpost', label: 'Cartello' },
          { value: 'capsule', label: 'Animal Capsule' },
        ],
      });
      return { title: 'BOSS', deletable: true, fields };
    }
    case 'capsule':
      return o.capsule ? { title: 'ANIMAL CAPSULE', deletable: true, fields: [] } : null;
    case 'spring': {
      const s = o.springs[sel.index];
      if (!s) return null;
      return {
        title: 'MOLLA',
        deletable: true,
        fields: [
          {
            key: 'springDir',
            label: 'Direzione',
            kind: 'select',
            value: s.dir,
            options: [
              { value: 'up', label: '↑ Su' },
              { value: 'up_right', label: '↗ Diagonale a destra' },
              { value: 'up_left', label: '↖ Diagonale a sinistra' },
              { value: 'right', label: '→ Destra' },
              { value: 'left', label: '← Sinistra' },
            ],
          },
          {
            key: 'springColor',
            label: 'Forza',
            kind: 'select',
            value: s.color,
            options: [
              { value: 'red', label: 'Rossa (forte)' },
              { value: 'yellow', label: 'Gialla (debole)' },
            ],
          },
        ],
      };
    }
    case 'dashPad': {
      const d = o.dashPads[sel.index];
      if (!d) return null;
      return {
        title: 'DASH PAD',
        deletable: true,
        fields: [{ key: 'dashDir', label: 'Direzione', kind: 'select', value: String(d.dir), options: DIR_OPTIONS }],
      };
    }
    case 'enemy': {
      const e = o.enemies[sel.index];
      if (!e) return null;
      const fields: InspectorField[] = [
        { key: 'enemyPatrol', label: 'Pattuglia px', kind: 'number', value: e.patrolRange, min: 0, max: 192, step: 4 },
      ];
      if (e.vx !== 0) {
        fields.push({
          key: 'enemyDir',
          label: 'Parte verso',
          kind: 'select',
          value: e.vx > 0 ? '1' : '-1',
          options: DIR_OPTIONS,
        });
      }
      return { title: `NEMICO: ${ownObjectLabel(level.biome, e.kind) ?? ENEMY_LABELS[e.kind] ?? e.kind}`, deletable: true, fields };
    }
    case 'bridge': {
      const br = o.bridges[sel.index];
      if (!br) return null;
      return {
        title: 'PONTE',
        deletable: true,
        fields: [{ key: 'bridgeLogs', label: 'Tronchi', kind: 'number', value: br.logCount, min: 4, max: 24, step: 1 }],
      };
    }
    case 'swing': {
      const sw = o.swingingPlatforms[sel.index];
      if (!sw) return null;
      return {
        title: 'PENDOLO',
        deletable: true,
        fields: [
          { key: 'swingLinks', label: 'Catena', kind: 'number', value: sw.chainLinks, min: 2, max: 9, step: 1 },
          {
            key: 'swingAngle',
            label: 'Ampiezza °',
            kind: 'number',
            value: Math.round((sw.maxAngle * 180) / Math.PI),
            min: 10,
            max: 85,
            step: 5,
          },
          { key: 'swingSpeed', label: 'Velocità', kind: 'number', value: round(sw.speed), min: 0.01, max: 0.08, step: 0.002 },
        ],
      };
    }
    case 'moving': {
      const mp = o.movingPlatforms[sel.index];
      if (!mp) return null;
      return {
        title: 'PIATTAFORMA MOBILE',
        deletable: true,
        fields: [
          { key: 'moveAmpX', label: 'Ampiezza X', kind: 'number', value: mp.ampX, min: 0, max: 192, step: 8 },
          { key: 'moveAmpY', label: 'Ampiezza Y', kind: 'number', value: mp.ampY, min: 0, max: 192, step: 8 },
          { key: 'moveSpeed', label: 'Velocità', kind: 'number', value: round(Math.abs(mp.speed)), min: 0.005, max: 0.08, step: 0.005 },
        ],
      };
    }
    case 'collapsing': {
      const cl = o.collapsingLedges[sel.index];
      if (!cl) return null;
      return {
        title: cl.style === 'planks' ? 'PONTE CHE CROLLA' : cl.style === 'cliff' ? 'MENSOLA CHE CROLLA' : 'PIATTAFORMA CROLLANTE',
        deletable: true,
        fields: [
          {
            key: 'collapseStyle',
            label: 'Aspetto',
            kind: 'select',
            value: cl.style,
            options: [
              { value: 'floor', label: 'Piastrella' },
              { value: 'cliff', label: 'Roccia (crolla tutta)' },
              { value: 'planks', label: 'Assi (una alla volta)' },
            ],
          },
          {
            key: 'collapseWidth',
            label: 'Larghezza',
            kind: 'number',
            value: cl.width,
            min: ledgeWidthRange(cl.style)[0],
            max: ledgeWidthRange(cl.style)[1],
            step: 16,
          },
        ],
      };
    }
    case 'speedTube': {
      const tb = o.speedTubes[sel.index];
      if (!tb) return null;
      return {
        title: 'S-TUBE',
        deletable: true,
        fields: [
          { key: 'tubeWidth', label: 'Larghezza', kind: 'number', value: tb.w, min: 48, max: 480, step: 16 },
          { key: 'tubeDir', label: 'Uscita', kind: 'select', value: String(tb.exitDir), options: DIR_OPTIONS },
          { key: 'tubeBoost', label: 'Spinta', kind: 'number', value: tb.boostSpeed, min: 6, max: 16, step: 0.5 },
        ],
      };
    }
    case 'monitor': {
      const m = o.monitors[sel.index];
      if (!m) return null;
      return {
        title: 'MONITOR',
        deletable: true,
        fields: [{ key: 'monitorKind', label: 'Contenuto', kind: 'select', value: m.kind, options: MONITOR_OPTIONS }],
      };
    }
    case 'conveyor': {
      const cv = o.conveyors[sel.index];
      if (!cv) return null;
      return {
        title: 'NASTRO TRASPORTATORE',
        deletable: true,
        fields: [
          { key: 'conveyorWidth', label: 'Larghezza', kind: 'number', value: cv.width, min: 32, max: 512, step: 16 },
          { key: 'conveyorDir', label: 'Verso', kind: 'select', value: cv.speed < 0 ? '-1' : '1', options: DIR_OPTIONS },
          { key: 'conveyorSpeed', label: 'Velocità', kind: 'number', value: Math.abs(cv.speed), min: 0.5, max: 6, step: 0.5 },
        ],
      };
    }
    case 'flameJet': {
      const fj = o.flameJets[sel.index];
      if (!fj) return null;
      return {
        title: fj.laser ? 'BARRIERA LASER' : 'GETTO DI FIAMMA',
        deletable: true,
        fields: [
          {
            key: 'jetKind',
            label: 'Tipo',
            kind: 'select',
            value: fj.laser ? 'laser' : 'fire',
            options: [
              { value: 'fire', label: 'Fiamma (lo Scudo Fuoco protegge)' },
              { value: 'laser', label: 'Laser (nessuno scudo protegge)' },
            ],
          },
          { key: 'jetHeight', label: 'Altezza px', kind: 'number', value: fj.height, min: 32, max: 192, step: 8 },
          { key: 'jetPeriod', label: 'Ciclo (frame)', kind: 'number', value: fj.period, min: 90, max: 360, step: 10 },
          { key: 'jetActive', label: 'Fuoco (frame)', kind: 'number', value: fj.activeFrames, min: 20, max: 120, step: 2 },
          { key: 'jetOffset', label: 'Sfasamento', kind: 'number', value: fj.timer, min: 0, max: 359, step: 10 },
        ],
      };
    }
    case 'iceSheet': {
      const ice = o.iceSheets[sel.index];
      if (!ice) return null;
      return {
        title: 'LASTRA DI GHIACCIO',
        deletable: true,
        fields: [{ key: 'iceWidth', label: 'Larghezza', kind: 'number', value: ice.width, min: 32, max: 1024, step: 16 }],
      };
    }
    case 'vine': {
      const v = o.vines[sel.index];
      if (!v) return null;
      return {
        title: 'LIANA',
        deletable: true,
        fields: [
          { key: 'vineLength', label: 'Lunghezza', kind: 'number', value: v.length, min: 48, max: 176, step: 8 },
          { key: 'vineAngle', label: 'Ampiezza °', kind: 'number', value: Math.round((v.maxAngle * 180) / Math.PI), min: 10, max: 75, step: 5 },
          { key: 'vineSpeed', label: 'Velocità', kind: 'number', value: round(v.speed), min: 0.015, max: 0.07, step: 0.005 },
        ],
      };
    }
    case 'quicksand': {
      const qs = o.quicksands[sel.index];
      if (!qs) return null;
      return {
        title: 'SABBIE MOBILI',
        deletable: true,
        fields: [{ key: 'sandWidth', label: 'Larghezza', kind: 'number', value: qs.width, min: 48, max: 320, step: 16 }],
      };
    }
    case 'neon': {
      const np = o.neonPlatforms[sel.index];
      if (!np) return null;
      return {
        title: 'PIATTAFORMA NEON',
        deletable: true,
        fields: [
          { key: 'neonWidth', label: 'Larghezza', kind: 'number', value: np.width, min: 32, max: 128, step: 16 },
          { key: 'neonPeriod', label: 'Ciclo (frame)', kind: 'number', value: np.period, min: 60, max: 300, step: 10 },
          { key: 'neonOn', label: 'Accesa (frame)', kind: 'number', value: np.onFrames, min: 40, max: np.period - 20, step: 5 },
          { key: 'neonOffset', label: 'Sfasamento', kind: 'number', value: np.timer, min: 0, max: np.period - 1, step: 10 },
        ],
      };
    }
    case 'gravity': {
      const gz = o.gravityZones[sel.index];
      if (!gz) return null;
      return {
        title: 'CAMPO ANTI-GRAVITÀ',
        deletable: true,
        fields: [
          { key: 'gravWidth', label: 'Larghezza', kind: 'number', value: gz.width, min: 48, max: 512, step: 16 },
          { key: 'gravScale', label: 'Gravità %', kind: 'number', value: Math.round(gz.scale * 100), min: 30, max: 90, step: 5 },
        ],
      };
    }
    case 'pluginBadnik': {
      const b = o.pluginBadniks[sel.index];
      if (!b) return null;
      const plugin = getBadnikPlugin(b.kind);
      return {
        title: plugin ? `NEMICO: ${plugin.label}` : `NEMICO PLUGIN MANCANTE: ${b.kind}`,
        deletable: true,
        fields: pluginConfigInspectorFields(plugin?.config, b),
      };
    }
    case 'pluginGimmick': {
      const g = o.pluginGimmicks[sel.index];
      if (!g) return null;
      const plugin = getGimmickPlugin(g.kind);
      return {
        title: plugin ? `GIMMICK: ${plugin.label}` : `GIMMICK PLUGIN MANCANTE: ${g.kind}`,
        deletable: true,
        fields: pluginConfigInspectorFields(plugin?.config, g),
      };
    }
  }
}

/** Chiave dei campi Inspector dei plugin: `cfg:<nome del parametro>`. */
const PLUGIN_FIELD_PREFIX = 'cfg:';

function pluginConfigInspectorFields(
  fields: PluginConfigField[] | undefined,
  obj: PluginBadnikObj | PluginGimmickObj
): InspectorField[] {
  return (fields ?? []).map((f) => ({
    key: PLUGIN_FIELD_PREFIX + f.key,
    label: f.label,
    kind: 'number',
    value: obj.config[f.key] ?? f.default,
    min: f.min,
    max: f.max,
    step: f.step ?? 1,
  }));
}

/** Aggiorna un parametro del plugin e ricrea l'istanza, così l'anteprima e il playtest lo usano. */
function applyPluginConfig(
  fields: PluginConfigField[] | undefined,
  obj: PluginBadnikObj | PluginGimmickObj,
  key: string,
  raw: string | number
): boolean {
  if (!key.startsWith(PLUGIN_FIELD_PREFIX)) return false;
  const field = fields?.find((f) => f.key === key.slice(PLUGIN_FIELD_PREFIX.length));
  if (!field) return false;
  const v = clampPluginConfigValue(field, typeof raw === 'string' ? raw.replace(',', '.') : raw);
  if (v === null) return false;
  obj.config[field.key] = v;
  obj.inst = null;
  return true;
}

function clampNum(raw: string | number, min: number, max: number): number | null {
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, n));
}

/**
 * Nuova larghezza di una piattaforma che crolla, con il bordo sinistro fermo: un ponte posato sulle tile resta
 * sulla griglia anche quando si aggiunge o si toglie un'asse.
 */
function resizeLedgeKeepingLeft(cl: CollapsingLedgeObj, width: number): void {
  const left = cl.x - cl.width / 2;
  cl.width = width;
  rebuildLedgePlanks(cl);
  cl.x = left + cl.width / 2;
}

function cleanName(raw: string | number, fallback: string): string {
  const s = String(raw).toUpperCase().replace(/\s+/g, ' ').trim().slice(0, 28);
  return s || fallback;
}

/** Apply one Inspector edit. Returns false when the value is invalid or nothing changed. */
export function applyInspectorField(level: LevelData, sel: Selection | null, key: string, raw: string | number): boolean {
  const o = level.objects;
  if (!sel) {
    if (key === 'levelName') {
      level.name = cleanName(raw, level.name);
      return true;
    }
    if (key === 'zoneName') {
      level.zoneName = cleanName(raw, level.zoneName);
      return true;
    }
    if (key === 'lavaTy') {
      if (o.lavaLevelY === null) return false;
      const ty = clampNum(raw, 4, level.terrain.height - 1);
      if (ty === null) return false;
      o.lavaLevelY = Math.round(ty) * TILE_SIZE;
      if (o.lavaRise) {
        o.lavaRise.baseY = o.lavaLevelY;
        o.lavaRise.topY = Math.min(o.lavaRise.topY, o.lavaLevelY - TILE_SIZE);
      }
      return true;
    }
    if (key === 'lavaRiseTopTy' && o.lavaRise) {
      const ty = clampNum(raw, 2, Math.round(o.lavaRise.baseY / TILE_SIZE) - 1);
      if (ty === null) return false;
      o.lavaRise.topY = Math.round(ty) * TILE_SIZE;
      return true;
    }
    if (key === 'lavaRiseSpeed' && o.lavaRise) {
      const v = clampNum(raw, 0.2, 2);
      if (v === null) return false;
      o.lavaRise.speed = round(v, 2);
      return true;
    }
    return false;
  }

  switch (sel.type) {
    case 'boss': {
      const b = o.boss;
      if (!b) return false;
      if (key === 'bossName') {
        b.name = cleanName(raw, b.name);
        return true;
      }
      if (key === 'bossKind') {
        if (!(raw in BOSS_PRESETS)) return false;
        changeBossKind(level, raw as BossKind);
        return true;
      }
      if (key === 'bossHp') {
        const v = clampNum(raw, 1, 16);
        if (v === null) return false;
        b.maxHp = Math.round(v);
        b.hp = b.maxHp;
        return true;
      }
      if (key === 'bossChain') {
        const v = clampNum(raw, 2, 7);
        if (v === null) return false;
        b.chainLinks = Math.round(v);
        resetBoss(b);
        return true;
      }
      if (key === 'bossSpikes') {
        const v = clampNum(raw, 0, 6);
        if (v === null) return false;
        b.spikeCount = Math.round(v);
        return true;
      }
      if (key === 'bossEnding') {
        if (raw !== 'signpost' && raw !== 'capsule') return false;
        setBossEnding(level, raw);
        return true;
      }
      return false;
    }
    case 'spring': {
      const s = o.springs[sel.index];
      if (!s) return false;
      if (key === 'springDir' && (raw === 'up' || raw === 'up_right' || raw === 'right' || raw === 'up_left' || raw === 'left')) {
        s.dir = raw;
        return true;
      }
      if (key === 'springColor' && (raw === 'red' || raw === 'yellow')) {
        s.color = raw;
        return true;
      }
      return false;
    }
    case 'dashPad': {
      const d = o.dashPads[sel.index];
      if (!d || key !== 'dashDir') return false;
      d.dir = String(raw) === '-1' ? -1 : 1;
      return true;
    }
    case 'enemy': {
      const e = o.enemies[sel.index];
      if (!e) return false;
      if (key === 'enemyPatrol') {
        const v = clampNum(raw, 0, 192);
        if (v === null) return false;
        e.patrolRange = Math.round(v);
        return true;
      }
      if (key === 'enemyDir' && e.vx !== 0) {
        const dir = String(raw) === '1' ? 1 : -1;
        e.vx = Math.abs(e.vx) * dir;
        return true;
      }
      return false;
    }
    case 'bridge': {
      const br = o.bridges[sel.index];
      if (!br || key !== 'bridgeLogs') return false;
      const v = clampNum(raw, 4, 24);
      if (v === null) return false;
      br.logCount = Math.round(v);
      br.logOffsets = new Array(br.logCount).fill(0);
      return true;
    }
    case 'swing': {
      const sw = o.swingingPlatforms[sel.index];
      if (!sw) return false;
      let v: number | null = null;
      if (key === 'swingLinks') {
        v = clampNum(raw, 2, 9);
        if (v === null) return false;
        sw.chainLinks = Math.round(v);
      } else if (key === 'swingAngle') {
        v = clampNum(raw, 10, 85);
        if (v === null) return false;
        sw.maxAngle = round((v * Math.PI) / 180, 4);
      } else if (key === 'swingSpeed') {
        v = clampNum(raw, 0.01, 0.08);
        if (v === null) return false;
        sw.speed = round(v, 4);
      } else {
        return false;
      }
      const len = sw.chainLinks * 16;
      const ang = Math.sin(sw.phase) * sw.maxAngle;
      sw.x = sw.pivotX + Math.sin(ang) * len;
      sw.y = sw.pivotY + Math.cos(ang) * len;
      return true;
    }
    case 'moving': {
      const mp = o.movingPlatforms[sel.index];
      if (!mp) return false;
      if (key === 'moveAmpX' || key === 'moveAmpY') {
        const v = clampNum(raw, 0, 192);
        if (v === null) return false;
        if (key === 'moveAmpX') mp.ampX = Math.round(v);
        else mp.ampY = Math.round(v);
        return true;
      }
      if (key === 'moveSpeed') {
        const v = clampNum(raw, 0.005, 0.08);
        if (v === null) return false;
        // Chi gira in tondo al contrario (un blocco specchiato) ha velocità negativa: il senso resta
        mp.speed = round(mp.speed < 0 ? -v : v, 4);
        return true;
      }
      return false;
    }
    case 'collapsing': {
      const cl = o.collapsingLedges[sel.index];
      if (!cl) return false;
      if (key === 'collapseStyle') {
        cl.style = ledgeStyle(raw);
        const [min, max] = ledgeWidthRange(cl.style);
        resizeLedgeKeepingLeft(cl, Math.min(max, Math.max(min, cl.width)));
        return true;
      }
      if (key !== 'collapseWidth') return false;
      const [min, max] = ledgeWidthRange(cl.style);
      const v = clampNum(raw, min, max);
      if (v === null) return false;
      resizeLedgeKeepingLeft(cl, Math.round(v / 16) * 16);
      return true;
    }
    case 'speedTube': {
      const tb = o.speedTubes[sel.index];
      if (!tb) return false;
      if (key === 'tubeWidth') {
        const v = clampNum(raw, 48, 480);
        if (v === null) return false;
        tb.w = Math.round(v / 16) * 16;
        return true;
      }
      if (key === 'tubeDir') {
        tb.exitDir = String(raw) === '-1' ? -1 : 1;
        return true;
      }
      if (key === 'tubeBoost') {
        const v = clampNum(raw, 6, 16);
        if (v === null) return false;
        tb.boostSpeed = v;
        return true;
      }
      return false;
    }
    case 'monitor': {
      const m = o.monitors[sel.index];
      if (!m || key !== 'monitorKind') return false;
      if (!MONITOR_OPTIONS.some((opt) => opt.value === raw)) return false;
      m.kind = raw as MonitorKind;
      return true;
    }
    case 'conveyor': {
      const cv = o.conveyors[sel.index];
      if (!cv) return false;
      if (key === 'conveyorWidth') {
        const v = clampNum(raw, 32, 512);
        if (v === null) return false;
        cv.width = Math.round(v / 16) * 16;
        return true;
      }
      if (key === 'conveyorDir') {
        const dir = String(raw) === '-1' ? -1 : 1;
        cv.speed = Math.abs(cv.speed) * dir;
        return true;
      }
      if (key === 'conveyorSpeed') {
        const v = clampNum(raw, 0.5, 6);
        if (v === null) return false;
        cv.speed = (cv.speed < 0 ? -1 : 1) * round(v, 2);
        return true;
      }
      return false;
    }
    case 'flameJet': {
      const fj = o.flameJets[sel.index];
      if (!fj) return false;
      if (key === 'jetKind') {
        if (raw !== 'fire' && raw !== 'laser') return false;
        if (raw === 'laser') fj.laser = true;
        else delete fj.laser;
        return true;
      }
      if (key === 'jetHeight') {
        const v = clampNum(raw, 32, 192);
        if (v === null) return false;
        fj.height = Math.round(v);
      } else if (key === 'jetPeriod') {
        const v = clampNum(raw, 90, 360);
        if (v === null) return false;
        fj.period = Math.round(v);
        fj.activeFrames = Math.min(fj.activeFrames, fj.period - 50);
      } else if (key === 'jetActive') {
        const v = clampNum(raw, 20, Math.min(120, fj.period - 50));
        if (v === null) return false;
        fj.activeFrames = Math.round(v);
      } else if (key === 'jetOffset') {
        const v = clampNum(raw, 0, 359);
        if (v === null) return false;
        fj.timer = Math.round(v);
      } else {
        return false;
      }
      fj.timer %= fj.period;
      return true;
    }
    case 'iceSheet': {
      const ice = o.iceSheets[sel.index];
      if (!ice || key !== 'iceWidth') return false;
      const v = clampNum(raw, 32, 1024);
      if (v === null) return false;
      ice.width = Math.round(v / 16) * 16;
      return true;
    }
    case 'vine': {
      const vn = o.vines[sel.index];
      if (!vn) return false;
      if (key === 'vineLength') {
        const v = clampNum(raw, 48, 176);
        if (v === null) return false;
        vn.length = Math.round(v);
      } else if (key === 'vineAngle') {
        const v = clampNum(raw, 10, 75);
        if (v === null) return false;
        vn.maxAngle = round((v * Math.PI) / 180, 4);
      } else if (key === 'vineSpeed') {
        const v = clampNum(raw, 0.015, 0.07);
        if (v === null) return false;
        vn.speed = round(v, 4);
      } else {
        return false;
      }
      LevelObjects.placeVine(vn);
      return true;
    }
    case 'quicksand': {
      const qs = o.quicksands[sel.index];
      if (!qs || key !== 'sandWidth') return false;
      const v = clampNum(raw, 48, 320);
      if (v === null) return false;
      qs.width = Math.round(v / 16) * 16;
      return true;
    }
    case 'neon': {
      const np = o.neonPlatforms[sel.index];
      if (!np) return false;
      if (key === 'neonWidth') {
        const v = clampNum(raw, 32, 128);
        if (v === null) return false;
        np.width = Math.round(v / 16) * 16;
      } else if (key === 'neonPeriod') {
        const v = clampNum(raw, 60, 300);
        if (v === null) return false;
        np.period = Math.round(v);
        np.onFrames = Math.min(np.onFrames, np.period - 20);
      } else if (key === 'neonOn') {
        const v = clampNum(raw, 40, np.period - 20);
        if (v === null) return false;
        np.onFrames = Math.round(v);
      } else if (key === 'neonOffset') {
        const v = clampNum(raw, 0, np.period - 1);
        if (v === null) return false;
        np.timer = Math.round(v);
      } else {
        return false;
      }
      np.timer %= np.period;
      return true;
    }
    case 'gravity': {
      const gz = o.gravityZones[sel.index];
      if (!gz) return false;
      if (key === 'gravWidth') {
        const v = clampNum(raw, 48, 512);
        if (v === null) return false;
        gz.width = Math.round(v / 16) * 16;
        return true;
      }
      if (key === 'gravScale') {
        const v = clampNum(raw, 30, 90);
        if (v === null) return false;
        gz.scale = round(v / 100, 2);
        return true;
      }
      return false;
    }
    case 'pluginBadnik': {
      const b = o.pluginBadniks[sel.index];
      return b ? applyPluginConfig(getBadnikPlugin(b.kind)?.config, b, key, raw) : false;
    }
    case 'pluginGimmick': {
      const g = o.pluginGimmicks[sel.index];
      return g ? applyPluginConfig(getGimmickPlugin(g.kind)?.config, g, key, raw) : false;
    }
    case 'capsule':
      return false;
  }
}

/** Delete the selected object, keeping boss/capsule/signpost endings consistent. */
export function deleteSelection(level: LevelData, sel: Selection): boolean {
  const o = level.objects;
  const drop = <T>(arr: T[]): boolean => {
    if (sel.index < 0 || sel.index >= arr.length) return false;
    arr.splice(sel.index, 1);
    return true;
  };
  switch (sel.type) {
    case 'boss':
      if (!o.boss) return false;
      removeBoss(level);
      return true;
    case 'capsule':
      if (!o.capsule) return false;
      removeCapsule(level);
      return true;
    case 'spring':
      return drop(o.springs);
    case 'dashPad':
      return drop(o.dashPads);
    case 'enemy':
      return drop(o.enemies);
    case 'bridge':
      return drop(o.bridges);
    case 'swing':
      return drop(o.swingingPlatforms);
    case 'moving':
      return drop(o.movingPlatforms);
    case 'collapsing':
      return drop(o.collapsingLedges);
    case 'speedTube':
      return drop(o.speedTubes);
    case 'monitor':
      return drop(o.monitors);
    case 'conveyor':
      return drop(o.conveyors);
    case 'flameJet':
      return drop(o.flameJets);
    case 'iceSheet':
      return drop(o.iceSheets);
    case 'vine':
      return drop(o.vines);
    case 'quicksand':
      return drop(o.quicksands);
    case 'neon':
      return drop(o.neonPlatforms);
    case 'gravity':
      return drop(o.gravityZones);
    case 'pluginBadnik':
      return drop(o.pluginBadniks);
    case 'pluginGimmick':
      return drop(o.pluginGimmicks);
  }
}
