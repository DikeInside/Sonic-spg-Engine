import { SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import type { TerrainLayerTarget } from '../engine/terrain';
import { LOOP_RADIUS_MAX, LOOP_RADIUS_MIN, type CurveCorner } from '../engine/terrainShapes';
import { TILE, flipTileId } from '../engine/tiles';
import { biomeStyle } from '../gfx/biomeStyle';
import { drawBumper, drawOwnBadnik, drawSceneryGhost } from '../gfx/biomeLooks';
import { drawPlank, drawPlankRopes } from '../gfx/ledgeArt';
import type { SpriteAtlas } from '../gfx/pixelAtlas';
import { springSpriteName } from '../gfx/springArt';
import { drawGravityZone, drawIceSheet, drawNeonPlatform, drawQuicksand, drawVine, drawZoneScenery } from '../gfx/zoneObjectsArt';
import { BOSS_PRESETS, BossKind, Selection, placeBoss, placeCapsule } from './editorOps';
import type { LevelData } from './levelEmeraldCoast';
import type { BadnikKind, MonitorKind, SceneryKind, ZoneSceneryKind } from './objects';
import { CAMERA_ZONE_MIN_H, CAMERA_ZONE_MIN_W, backWallRowsToGround } from './objectTypes';
import { getBadnikPlugin, getGimmickPlugin } from './plugins';
import { ZONE_BOSS_INFO, ZONE_BOSS_KINDS, ZoneBossKind } from './zoneBosses';

/**
 * Strumenti dell'editor descritti in una tabella (Milestone 8, punto 9). Per ogni strumento: etichetta e descrizione
 * del pulsante, dove si appoggia, se si dipinge trascinando, cosa posa nel livello, cosa si seleziona dopo la posa e
 * l'anteprima sotto il cursore. Prima erano tre `switch` in `editor.ts`. Nessun DOM: la posa si prova nei test.
 */

export type EditorTabId = 'terreno' | 'gimmick' | 'nemici' | 'oggetti' | 'boss';

/** Zone 4–8 boss tools: `zb_<kind>`. */
export type ZoneBossToolId = `zb_${ZoneBossKind}`;

/** Strumenti dei plugin registrati: `badnik:<kind>` (scheda NEMICI) e `gimmick:<kind>` (scheda GIMMICK). */
export type PluginToolId = `badnik:${string}` | `gimmick:${string}`;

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
  | 'camera_zone'
  | 'back_wall'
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
  | 'slope14_up'
  | 'slope14_down'
  | 'curve_concave'
  | 'curve_convex'
  | 'quarter_pipe'
  | 'half_pipe'
  | 'launch_ramp'
  | 'plane_switch'
  | 'loop360'
  | 'erase'
  | 'bridge'
  | 'collapsing'
  | 'cliff_ledge'
  | 'plank_bridge'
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

export const zoneBossTool = (k: ZoneBossKind): ZoneBossToolId => `zb_${k}`;
export const isZoneBossTool = (t: EditorToolId): t is ZoneBossToolId => t.startsWith('zb_');
export const pluginBadnikKind = (tool: EditorToolId): string | null => (tool.startsWith('badnik:') ? tool.slice(7) : null);
export const pluginGimmickKind = (tool: EditorToolId): string | null => (tool.startsWith('gimmick:') ? tool.slice(8) : null);

/**
 * Dove si appoggia: `terrain` su qualunque tile della mappa (pennelli, gomma, zone di sfondo); `ground` sul pavimento,
 * scendendo fino a 4 tile vuote; `air` in qualunque tile vuota.
 */
export type ToolAnchor = 'terrain' | 'ground' | 'air';

/**
 * Scelte del pennello per gli strumenti del terreno: lo strato su cui si dipinge (il terreno pieno, gli strati A e B dei
 * percorsi che si incrociano, lo strato davanti all'eroe) e i capovolgimenti (con il verticale una pendenza diventa un
 * soffitto in pendenza; con l'orizzontale una forma guarda a sinistra).
 */
export interface EditorBrush {
  layer: TerrainLayerTarget;
  flipH: boolean;
  flipV: boolean;
}

export const DEFAULT_BRUSH: EditorBrush = { layer: 'solid', flipH: false, flipV: false };

/** Misure di uno strumento (raggio, larghezza): si cambiano con [ e ] nell'editor. */
export interface ToolSizes {
  values: number[];
  initial: number;
  label(v: number): string;
}

/** Dati della posa: tile cliccata (già scesa sul pavimento per gli strumenti `ground`) e scelte correnti dell'editor. */
export interface ToolPlaceArgs {
  level: LevelData;
  tx: number;
  ty: number;
  /** Centro della tile, in pixel. */
  cx: number;
  cy: number;
  /** Bordo inferiore della tile: il pavimento per gli strumenti `ground`. */
  floorY: number;
  monitorKind: MonitorKind;
  zoneProp: ZoneSceneryKind;
  brush: EditorBrush;
  /** La misura scelta, per gli strumenti che ne hanno. */
  size: number;
}

export interface ToolOutcome {
  toast?: string;
  sfx?: 'menu_confirm' | 'ring';
}

/** Anteprima sotto il cursore, in coordinate dello schermo. */
export interface ToolGhostArgs {
  ctx: CanvasRenderingContext2D;
  atlas: SpriteAtlas;
  level: LevelData;
  /** Angolo in alto a sinistra della tile. */
  gx: number;
  gy: number;
  cx: number;
  cy: number;
  floorY: number;
  camX: number;
  camY: number;
  /** Centro della tile, in coordinate del mondo. */
  worldCx: number;
  tick: number;
  monitorKind: MonitorKind;
  zoneProp: ZoneSceneryKind;
  brush: EditorBrush;
  size: number;
  /** Tile già controllata (scesa sul pavimento per gli strumenti `ground`). */
  tx: number;
  ty: number;
  drawBoss(kind: BossKind, sx: number, sy: number): void;
}

export interface EditorToolSpec {
  id: EditorToolId;
  label: string;
  title: string;
  anchor: ToolAnchor;
  /** Serve una tile libera anche sopra (oggetti alti). */
  tall?: boolean;
  /** Si dipinge tenendo premuto e trascinando. */
  paint?: boolean;
  /** Usa lo strato e i capovolgimenti del pennello. */
  brush?: boolean;
  sizes?: ToolSizes;
  /** Cosa posa nel livello; `select`, `box_fill` ed `erase` non posano (li gestisce l'editor). */
  place?(a: ToolPlaceArgs): ToolOutcome | void;
  /** L'oggetto appena posato, da aprire nell'Inspector. */
  selection?(level: LevelData): Selection | null;
  ghost?(g: ToolGhostArgs): void;
}

const MONITOR_CARD_FRAME: Record<MonitorKind, number> = {
  ring: 2,
  shoes: 3,
  bubble: 5,
  flame: 6,
  lightning: 7,
  invincibility: 8,
};

const last = (arr: unknown[], type: Selection['type']): Selection | null =>
  arr.length > 0 ? { type, index: arr.length - 1 } : null;

/** Riempie di terra le tile vuote sotto una tile di superficie. */
export function fillDirtBelow(level: LevelData, tx: number, startTy: number): void {
  const t = level.terrain;
  for (let ty = startTy + 1; ty < t.height; ty++) {
    if (t.solid[ty * t.width + tx] === TILE.EMPTY) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  }
}

/** Riempie di terra le tile vuote sopra una tile di soffitto, fino al terreno che c'è sopra (se non c'è, nessuna). */
export function fillDirtAbove(level: LevelData, tx: number, startTy: number): void {
  const t = level.terrain;
  let top = startTy - 1;
  while (top >= 0 && t.solid[top * t.width + tx] === TILE.EMPTY) top--;
  if (top < 0) return;
  for (let ty = top + 1; ty < startTy; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
}

/** Tile di una cella su uno strato. */
export function layerTileAt(level: LevelData, tx: number, ty: number, layer: TerrainLayerTarget): number {
  const t = level.terrain;
  const i = ty * t.width + tx;
  return layer === 'solid' ? t.solid[i] : layer === 'planeA' ? t.planeA[i] : layer === 'planeB' ? t.planeB[i] : t.fgOverlay[i];
}

/**
 * Gomma sul terreno: toglie la tile sullo strato del pennello o, se lì la cella è vuota, quella del terreno pieno
 * (così la gomma toglie sempre ciò che si vede); poi i cambi di strato posati a mano sotto il punto (wx, wy).
 * Restituisce lo strato da cui ha tolto una tile (null se nessuna) e quanti cambi di strato.
 */
export function eraseTerrainAt(
  level: LevelData,
  tx: number,
  ty: number,
  wx: number,
  wy: number,
  layer: TerrainLayerTarget
): { tile: TerrainLayerTarget | null; switchers: number } {
  const t = level.terrain;
  let tile: TerrainLayerTarget | null = null;
  if (t.inBounds(tx, ty)) {
    const target = layer !== 'solid' && layerTileAt(level, tx, ty, layer) === TILE.EMPTY ? 'solid' : layer;
    if (layerTileAt(level, tx, ty, target) !== TILE.EMPTY) tile = target;
    t.setTile(tx, ty, TILE.EMPTY, target);
  }
  let switchers = 0;
  for (let i = t.switchers.length - 1; i >= 0; i--) {
    const sw = t.switchers[i];
    if (!sw.fromLoop && wx >= sw.x && wx <= sw.x + sw.w && wy >= sw.y && wy <= sw.y + sw.h) {
      t.switchers.splice(i, 1);
      switchers++;
    }
  }
  return { tile, switchers };
}

/** Ristampa tutti i loop del livello (le tile posate a mano negli strati restano). */
export function rebuildLevelLoops(level: LevelData): void {
  const t = level.terrain;
  t.clearLoops();
  for (const l of level.loops ?? []) t.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
}

/**
 * Una o più tile di superficie in fila, sullo strato del pennello e capovolte come chiede. Sul terreno pieno si riempie
 * di terra sotto (sopra, fino al terreno, se capovolte in verticale: è un soffitto).
 */
function surface(...ids: number[]) {
  return (a: ToolPlaceArgs) => {
    const t = a.level.terrain;
    const { layer, flipH, flipV } = a.brush;
    const seq = flipH ? [...ids].reverse() : ids;
    seq.forEach((id, i) => {
      const x = a.tx + i;
      if (!t.inBounds(x, a.ty)) return;
      t.setTile(x, a.ty, flipTileId(id, flipH, flipV), layer);
      if (layer !== 'solid') return;
      if (flipV) fillDirtAbove(a.level, x, a.ty);
      else fillDirtBelow(a.level, x, a.ty);
    });
  };
}

/** Quadrante della curva: le curve di serie stanno in basso a destra; i capovolgimenti la girano. */
export function curveCorner(convex: boolean, brush: EditorBrush): CurveCorner {
  const v = brush.flipV ? 't' : 'b';
  const h = brush.flipH ? 'l' : 'r';
  return `${convex ? 'convex' : 'concave'}_${v}${h}` as CurveCorner;
}

/** Riquadro (in tile) toccato da una forma posata in (tx, ty): per l'anteprima. */
export function shapeBox(id: EditorToolId, tx: number, ty: number, size: number, brush: EditorBrush): { tx: number; ty: number; w: number; h: number } | null {
  const span = (r: number) => Math.ceil(r / TILE_SIZE);
  switch (id) {
    case 'curve_concave':
    case 'curve_convex':
      return { tx, ty: ty - span(size) + 1, w: span(size), h: span(size) };
    case 'quarter_pipe':
      return brush.flipH ? { tx: tx - span(size), ty: ty - span(size) + 1, w: span(size) + 1, h: span(size) } : { tx, ty: ty - span(size) + 1, w: span(size) + 1, h: span(size) };
    case 'half_pipe':
      return { tx: tx - span(size) - 2, ty: ty - span(size) + 1, w: 2 * span(size) + 4, h: span(size) };
    case 'launch_ramp': {
      const h = Math.ceil(size / 2);
      return brush.flipH ? { tx: tx - size + 1, ty: ty - h + 1, w: size, h } : { tx, ty: ty - h + 1, w: size, h };
    }
    case 'loop360':
      return { tx: tx - size - 2, ty: ty - 2 * size - 2, w: 2 * size + 5, h: 2 * size + 3 };
    default:
      return null;
  }
}

/** Anteprima delle forme: il riquadro che toccano, con la misura. */
function shapeGhost(g: ToolGhostArgs, id: EditorToolId, label: string): void {
  const box = shapeBox(id, g.tx, g.ty, g.size, g.brush);
  if (!box) return;
  const { ctx } = g;
  const x = box.tx * TILE_SIZE - g.camX;
  const y = box.ty * TILE_SIZE - g.camY;
  ctx.fillStyle = 'rgba(56, 232, 255, 0.16)';
  ctx.fillRect(x, y, box.w * TILE_SIZE, box.h * TILE_SIZE);
  ctx.strokeStyle = '#38e8ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, box.w * TILE_SIZE - 1, box.h * TILE_SIZE - 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 7px "Courier New", monospace';
  ctx.fillText(label, x + 3, y + 9);
}

const RADII_PX = [32, 48, 64, 80, 96, 128, 160, 192, 256];
/** Misure dei confini della camera, in schermate (larghezza × altezza). */
export const CAMERA_ZONE_PRESETS: ReadonlyArray<{ w: number; h: number }> = [
  { w: 1, h: 1 },
  { w: 2, h: 1 },
  { w: 3, h: 1 },
  { w: 4, h: 1 },
  { w: 2, h: 2 },
  { w: 4, h: 2 },
  { w: 8, h: 1 },
];
/** Una schermata in tile intere: 27 × 15 tile (432 × 240 px). */
export const CAMERA_ZONE_STEP_W = Math.ceil(CAMERA_ZONE_MIN_W / TILE_SIZE) * TILE_SIZE;
export const CAMERA_ZONE_STEP_H = Math.ceil(CAMERA_ZONE_MIN_H / TILE_SIZE) * TILE_SIZE;
const cameraZonePresetLabel = (i: number): string => {
  const p = CAMERA_ZONE_PRESETS[i] ?? CAMERA_ZONE_PRESETS[1];
  return `${p.w}×${p.h} SCHERMI`;
};

const radiusSizes = (initial: number): ToolSizes => ({ values: RADII_PX, initial, label: (v) => `R ${v} PX` });

/** Strato davanti, A o B: le forme si posano lì come le tile. */
const shapeOpts = (a: ToolPlaceArgs) => ({ target: a.brush.layer, hasGrassTop: !a.brush.flipV });

function sprite(name: string | ((g: ToolGhostArgs) => string), at: 'center' | 'floor', dy = 0, frame: (g: ToolGhostArgs) => number = () => 0) {
  return (g: ToolGhostArgs) => {
    const n = typeof name === 'string' ? name : name(g);
    g.atlas.draw(g.ctx, n, frame(g), g.cx, (at === 'center' ? g.cy : g.floorY) + dy);
  };
}

const ringFrame = (g: ToolGhostArgs) => Math.floor(g.tick / 8) % 4;

/** Nemico classico: a terra (`dy` sopra il pavimento) o in aria (sul centro della tile). */
function enemy(kind: BadnikKind, at: 'air' | 'floor', dy: number, vx: number, patrolRange: number, extra: { vy?: number; cloakAlpha?: number } = {}) {
  return (a: ToolPlaceArgs) => {
    const x = a.cx;
    const y = at === 'air' ? a.cy : a.floorY - dy;
    a.level.objects.enemies.push({ x, y, startX: x, startY: y, vx, patrolRange, kind, alive: true, phase: 0, ...extra });
  };
}

/** Anteprima di un nemico classico nel punto in cui verrebbe posato: come lo ridisegna il plugin del bioma, o di serie. */
function enemyGhost(kind: BadnikKind, name: string, at: 'air' | 'floor', dy = 0) {
  const stock = sprite(name, at === 'air' ? 'center' : 'floor', -dy);
  return (g: ToolGhostArgs) => {
    const e = { kind, vx: 0, phase: 0 };
    if (!drawOwnBadnik(g.ctx, g.atlas, g.level.biome, e, g.cx, (at === 'air' ? g.cy : g.floorY) - dy, g.tick)) stock(g);
  };
}

const enemySelection = (level: LevelData) => last(level.objects.enemies, 'enemy');

function placeBossKind(kind: BossKind, a: ToolPlaceArgs): ToolOutcome {
  const b = placeBoss(a.level, kind, a.cx, a.floorY);
  if (a.level.spawnX >= b.triggerX - 24 && a.level.spawnX <= b.arenaMaxX) {
    return { sfx: 'menu_confirm', toast: 'ATTENZIONE: LO SPAWN È NELL\'ARENA, IL BOSS PARTE SUBITO' };
  }
  return {
    sfx: 'menu_confirm',
    toast: `BOSS ${b.name}: ARENA ${Math.round(b.arenaMinX / TILE_SIZE)}-${Math.round(b.arenaMaxX / TILE_SIZE)} TX, FINALE ${
      b.dropSignpostOnDefeat ? 'CARTELLO' : 'CAPSULE'
    }`,
  };
}

/** Arena del boss (una schermata centrata sul clic) e il boss nella sua posizione di partenza. */
function bossGhost(kind: BossKind) {
  return (g: ToolGhostArgs) => {
    const { ctx } = g;
    const maxMin = Math.max(0, g.level.terrain.pixelWidth - SCREEN_WIDTH);
    const arenaMinX = Math.max(0, Math.min(maxMin, Math.round(g.worldCx - SCREEN_WIDTH / 2)));
    const homeSx = arenaMinX + SCREEN_WIDTH / 2 - g.camX;
    const homeSy = g.floorY - BOSS_PRESETS[kind].homeOffset;
    ctx.fillStyle = 'rgba(255, 56, 72, 0.12)';
    ctx.fillRect(arenaMinX - g.camX, homeSy - 76, SCREEN_WIDTH, g.floorY - (homeSy - 76));
    ctx.strokeStyle = '#ff3848';
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(arenaMinX - g.camX + 0.5, homeSy - 76 + 0.5, SCREEN_WIDTH - 1, g.floorY - (homeSy - 76) - 1);
    ctx.setLineDash([]);
    g.drawBoss(kind, homeSx, homeSy);
  };
}

function bossTool(id: EditorToolId, label: string, title: string, kind: BossKind): EditorToolSpec {
  return {
    id,
    label,
    title,
    anchor: 'ground',
    place: (a) => placeBossKind(kind, a),
    selection: (level) => (level.objects.boss ? { type: 'boss', index: 0 } : null),
    ghost: bossGhost(kind),
  };
}

function scenery(id: EditorToolId, label: string, title: string, anchor: ToolAnchor, kind: SceneryKind, ghost: (g: ToolGhostArgs) => void): EditorToolSpec {
  return {
    id,
    label,
    title,
    anchor,
    place: (a) => {
      a.level.objects.scenery.push({ x: a.cx, y: a.floorY, kind });
    },
    ghost: (g) => {
      if (!drawSceneryGhost(g.ctx, g.atlas, g.level.biome, kind, g.cx, g.floorY, g.tick)) ghost(g);
    },
  };
}

const STATIC_TOOLS: EditorToolSpec[] = [
  { id: 'select', label: 'Selezione', title: 'Seleziona, sposta e copia', anchor: 'terrain' },
  // --- Terreno ---
  { id: 'grass', label: 'Prato', title: 'Terreno erboso + riempimento terra sotto', anchor: 'terrain', paint: true, brush: true, place: surface(TILE.GRASS_FLAT) },
  {
    id: 'dirt',
    label: 'Terra',
    title: 'Blocco terra piena',
    anchor: 'terrain',
    paint: true,
    brush: true,
    place: (a) => a.level.terrain.setTile(a.tx, a.ty, TILE.DIRT_FULL, a.brush.layer),
  },
  { id: 'box_fill', label: '▭ Box', title: 'Trascina un rettangolo per riempire (tasto destro = svuota area)', anchor: 'terrain' },
  {
    id: 'back_wall',
    label: 'Parete',
    title:
      'Parete di fondo: roccia della Zona, più scura, dietro il terreno e senza collisione (regge le piattaforme, riempie le gallerie). Si posa dall\'angolo in alto a sinistra e scende da sola fino al terreno; larghezza con [ ]. Si sposta e si cancella dalla maniglia in quell\'angolo',
    anchor: 'terrain',
    sizes: { values: [1, 2, 3, 4, 6, 8, 12, 16], initial: 4, label: (v) => `LARGA ${v} TILE` },
    place: (a) => {
      // Non esce dal bordo destro della mappa
      const w = Math.max(1, Math.min(a.size, a.level.terrain.width - a.tx));
      const rows = backWallRowsToGround(a.level.terrain, a.tx, a.ty, w);
      a.level.objects.addBackWall(a.tx * TILE_SIZE, a.ty * TILE_SIZE, w * TILE_SIZE, rows * TILE_SIZE);
      return { toast: `PARETE DI FONDO ${w}×${rows} TILE` };
    },
    ghost: ({ ctx, level, gx, gy, tx, ty, size: wanted }) => {
      const size = Math.max(1, Math.min(wanted, level.terrain.width - tx));
      const rows = backWallRowsToGround(level.terrain, tx, ty, size);
      ctx.fillStyle = 'rgba(40, 24, 12, 0.75)';
      ctx.fillRect(gx, gy, size * TILE_SIZE, rows * TILE_SIZE);
      ctx.strokeStyle = '#e8c890';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx + 0.5, gy + 0.5, size * TILE_SIZE - 1, rows * TILE_SIZE - 1);
    },
  },
  {
    id: 'platform',
    label: 'Isola',
    title: 'Piattaforma sospesa con base rocciosa',
    anchor: 'terrain',
    paint: true,
    brush: true,
    place: (a) => a.level.terrain.setTile(a.tx, a.ty, TILE.PLATFORM_GRASS, a.brush.layer),
  },
  { id: 'slope45_up', label: '↗45°', title: 'Salita 45° (J: soffitto in pendenza)', anchor: 'terrain', paint: true, brush: true, place: surface(TILE.SLOPE_45_UP) },
  { id: 'slope45_down', label: '↘45°', title: 'Discesa 45° (J: soffitto in pendenza)', anchor: 'terrain', paint: true, brush: true, place: surface(TILE.SLOPE_45_DOWN) },
  { id: 'slope26_up', label: '↗26°', title: 'Salita dolce 26° (2 tile)', anchor: 'terrain', paint: true, brush: true, place: surface(TILE.SLOPE_26_UP_A, TILE.SLOPE_26_UP_B) },
  {
    id: 'slope26_down',
    label: '↘26°',
    title: 'Discesa dolce 26° (2 tile)',
    anchor: 'terrain',
    paint: true,
    brush: true,
    place: surface(TILE.SLOPE_26_DOWN_A, TILE.SLOPE_26_DOWN_B),
  },
  { id: 'slope14_up', label: '↗14°', title: 'Salita lieve 14° (4 tile)', anchor: 'terrain', paint: true, brush: true, place: surface(TILE.SLOPE_14_UP_1, TILE.SLOPE_14_UP_2, TILE.SLOPE_14_UP_3, TILE.SLOPE_14_UP_4) },
  {
    id: 'slope14_down',
    label: '↘14°',
    title: 'Discesa lieve 14° (4 tile)',
    anchor: 'terrain',
    paint: true,
    brush: true,
    place: surface(TILE.SLOPE_14_DOWN_1, TILE.SLOPE_14_DOWN_2, TILE.SLOPE_14_DOWN_3, TILE.SLOPE_14_DOWN_4),
  },
  {
    id: 'curve_concave',
    label: '◟ Curva',
    title: 'Curva concava (conca, raccordo verso un muro): il clic è l\'angolo in basso a sinistra; misura con [ ], capovolgi con H e J',
    anchor: 'terrain',
    brush: true,
    sizes: radiusSizes(64),
    place: (a) => {
      const n = Math.ceil(a.size / TILE_SIZE);
      a.level.terrain.stampCurve({ tx: a.tx, ty: a.ty - n + 1, radiusPx: a.size, corner: curveCorner(false, a.brush), ...shapeOpts(a) });
    },
    ghost: (g) => shapeGhost(g, 'curve_concave', `CURVA R${g.size}`),
  },
  {
    id: 'curve_convex',
    label: '◜ Spigolo',
    title: 'Curva convessa (cresta, spigolo arrotondato): il clic è l\'angolo in basso a sinistra; misura con [ ], capovolgi con H e J',
    anchor: 'terrain',
    brush: true,
    sizes: radiusSizes(64),
    place: (a) => {
      const n = Math.ceil(a.size / TILE_SIZE);
      a.level.terrain.stampCurve({ tx: a.tx, ty: a.ty - n + 1, radiusPx: a.size, corner: curveCorner(true, a.brush), ...shapeOpts(a) });
    },
    ghost: (g) => shapeGhost(g, 'curve_convex', `SPIGOLO R${g.size}`),
  },
  {
    id: 'quarter_pipe',
    label: 'Quarter',
    title: 'Quarter-pipe sul pavimento: sale fino a un muro verticale (H: verso sinistra; misura con [ ])',
    anchor: 'ground',
    brush: true,
    sizes: radiusSizes(96),
    place: (a) => {
      a.level.terrain.stampQuarterPipe(a.tx, a.ty + 1, a.size, a.brush.flipH ? 'left' : 'right', { target: a.brush.layer });
      return { toast: `QUARTER-PIPE R ${a.size} PX` };
    },
    ghost: (g) => shapeGhost(g, 'quarter_pipe', `QUARTER R${g.size}`),
  },
  {
    id: 'half_pipe',
    label: 'Half-pipe',
    title: 'Conca half-pipe centrata sul clic, sul pavimento (misura con [ ])',
    anchor: 'ground',
    brush: true,
    sizes: radiusSizes(96),
    place: (a) => {
      a.level.terrain.stampHalfPipe(a.tx, a.ty + 1, a.size, 2, { target: a.brush.layer });
      return { toast: `HALF-PIPE R ${a.size} PX` };
    },
    ghost: (g) => shapeGhost(g, 'half_pipe', `HALF-PIPE R${g.size}`),
  },
  {
    id: 'launch_ramp',
    label: 'Rampa',
    title: 'Rampa di lancio sul pavimento, alta metà della larghezza (H: verso sinistra; larghezza con [ ])',
    anchor: 'ground',
    brush: true,
    sizes: { values: [3, 4, 5, 6, 8, 10, 12], initial: 6, label: (v) => `${v}×${Math.ceil(v / 2)} TILE` },
    place: (a) => {
      a.level.terrain.stampLaunchRamp(a.tx, a.ty + 1, a.size, Math.ceil(a.size / 2), a.brush.flipH ? 'left' : 'right', { target: a.brush.layer });
      return { toast: `RAMPA ${a.size}×${Math.ceil(a.size / 2)} TILE` };
    },
    ghost: (g) => shapeGhost(g, 'launch_ramp', `RAMPA ${g.size}×${Math.ceil(g.size / 2)}`),
  },
  {
    id: 'loop360',
    label: 'Loop 360°',
    title: 'Stampa un giro della morte 360° completo (raggio con [ ], da 5 a 16 tile)',
    anchor: 'terrain',
    sizes: {
      values: Array.from({ length: LOOP_RADIUS_MAX - LOOP_RADIUS_MIN + 1 }, (_, i) => LOOP_RADIUS_MIN + i),
      initial: 8,
      label: (v) => `RAGGIO ${v} TILE`,
    },
    place: (a) => {
      const t = a.level.terrain;
      const r = a.size;
      a.level.loops = a.level.loops ?? [];
      for (let lx = a.tx - r - 2; lx <= a.tx + r + 2; lx++) {
        if (!t.inBounds(lx, a.ty)) continue;
        t.setTile(lx, a.ty, TILE.GRASS_FLAT, 'solid');
        fillDirtBelow(a.level, lx, a.ty);
      }
      a.level.loops.push({ centerTx: a.tx, bottomFloorTy: a.ty, radiusTiles: r });
      rebuildLevelLoops(a.level);
      return { sfx: 'menu_confirm', toast: r === 8 ? 'LOOP 360° STAMPATO!' : `LOOP 360° STAMPATO (RAGGIO ${r} TILE)` };
    },
    ghost: ({ ctx, gx, gy, size }) => {
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gy - size * TILE_SIZE, (size - 0.5) * TILE_SIZE, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  {
    id: 'plane_switch',
    label: 'A⇄B',
    title: 'Cambio di strato: chi lo attraversa verso destra passa allo strato B, verso sinistra al A (H: al contrario)',
    anchor: 'air',
    brush: true,
    place: (a) => {
      const right: 0 | 1 = a.brush.flipH ? 0 : 1;
      a.level.terrain.addPlaneSwitcher({ x: a.tx * TILE_SIZE, y: (a.ty - 4) * TILE_SIZE, w: TILE_SIZE, h: 6 * TILE_SIZE, targetLayerRight: right, targetLayerLeft: right === 1 ? 0 : 1 });
      return { toast: right === 1 ? 'CAMBIO DI STRATO: VERSO DESTRA B, VERSO SINISTRA A' : 'CAMBIO DI STRATO: VERSO DESTRA A, VERSO SINISTRA B' };
    },
    ghost: ({ ctx, gx, gy, brush }) => {
      ctx.fillStyle = 'rgba(200, 120, 255, 0.25)';
      ctx.fillRect(gx, gy - 4 * TILE_SIZE, TILE_SIZE, 6 * TILE_SIZE);
      ctx.strokeStyle = '#c878ff';
      ctx.strokeRect(gx + 0.5, gy - 4 * TILE_SIZE + 0.5, TILE_SIZE - 1, 6 * TILE_SIZE - 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px "Courier New", monospace';
      ctx.fillText(brush.flipH ? 'B|A' : 'A|B', gx - 3, gy - 4 * TILE_SIZE - 2);
    },
  },
  {
    id: 'erase',
    label: 'Gomma',
    title: 'Cancella tile, oggetti o loop (anche tasto destro): la tile sullo strato del pennello (L), se c\'è, altrimenti quella piena',
    anchor: 'terrain',
    paint: true,
    brush: true,
  },
  // --- Gimmick ---
  {
    id: 'dash_pad',
    label: 'Dash Pad',
    title: 'Acceleratore 16-bit (si aggancia al suolo)',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.dashPads.push({ x: a.cx, y: a.floorY, dir: 1, cooldown: 0 });
    },
    selection: (l) => last(l.objects.dashPads, 'dashPad'),
    ghost: sprite('spr_dash_pad', 'floor', 0, (g) => Math.floor(g.tick / 4) % 4),
  },
  {
    id: 'spring_up',
    label: 'Molla ↑',
    title: 'Molla rossa verticale',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.springs.push({ x: a.cx, y: a.floorY, dir: 'up', color: 'red', animTimer: 0 });
    },
    selection: (l) => last(l.objects.springs, 'spring'),
    ghost: sprite((g) => springSpriteName(g.level.biome, 'v', 'red'), 'floor', -8),
  },
  {
    id: 'spring_diag',
    label: 'Molla ↗',
    title: 'Molla rossa diagonale',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.springs.push({ x: a.cx, y: a.floorY, dir: 'up_right', color: 'red', animTimer: 0 });
    },
    selection: (l) => last(l.objects.springs, 'spring'),
    ghost: sprite((g) => springSpriteName(g.level.biome, 'd', 'red'), 'floor', -14),
  },
  {
    id: 'bridge',
    label: 'Ponte',
    title: 'Ponte fisico di 12 tronchi',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addBridge(a.tx * TILE_SIZE, a.ty * TILE_SIZE, 12);
      return { toast: 'PONTE FISICO (12 TRONCHI) POSIZIONATO' };
    },
    selection: (l) => last(l.objects.bridges, 'bridge'),
    ghost: ({ ctx, gx, gy }) => {
      ctx.fillStyle = 'rgba(255, 210, 64, 0.45)';
      ctx.fillRect(gx, gy, 12 * TILE_SIZE, 12);
    },
  },
  {
    id: 'collapsing',
    label: 'Crollo',
    title: 'Piattaforma crollante',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addCollapsingLedge(a.cx, a.ty * TILE_SIZE, 64);
      return { toast: 'PIATTAFORMA CROLLANTE POSIZIONATA' };
    },
    selection: (l) => last(l.objects.collapsingLedges, 'collapsing'),
    ghost: ({ atlas, ctx, cx, gy }) => atlas.draw(ctx, 'spr_collapsing_floor', 0, cx, gy),
  },
  {
    id: 'cliff_ledge',
    label: 'Mensola',
    title:
      'Mensola di roccia che crolla tutta insieme 26 fotogrammi dopo che ci sali, e torna dopo 5 secondi. Si posa dall\'angolo in alto a sinistra; larghezza con [ ]. Sotto metti spiaggia o mare, non una fossa',
    anchor: 'terrain',
    sizes: { values: [1, 2, 3, 4, 6, 8], initial: 4, label: (v) => `LARGA ${v} TILE` },
    place: (a) => {
      const w = Math.max(1, Math.min(a.size, a.level.terrain.width - a.tx)) * TILE_SIZE;
      a.level.objects.addCollapsingLedge(a.tx * TILE_SIZE + w / 2, a.ty * TILE_SIZE, w, 'cliff');
      return { toast: `MENSOLA CHE CROLLA ${w / TILE_SIZE} TILE` };
    },
    selection: (l) => last(l.objects.collapsingLedges, 'collapsing'),
    ghost: ({ ctx, gx, gy, size }) => {
      ctx.fillStyle = 'rgba(96, 56, 24, 0.75)';
      ctx.fillRect(gx, gy, size * TILE_SIZE, 2 * TILE_SIZE);
      ctx.fillStyle = 'rgba(64, 200, 64, 0.85)';
      ctx.fillRect(gx, gy, size * TILE_SIZE, 4);
    },
  },
  {
    id: 'plank_bridge',
    label: 'Ponte assi',
    title:
      'Ponte di assi che crolla: ogni asse cede 26 fotogrammi dopo che ci passi e torna dopo 5 secondi. Di corsa si passa, fermandosi si cade. Si posa dall\'angolo in alto a sinistra; lunghezza con [ ]. Sotto metti spiaggia o mare, non una fossa',
    anchor: 'terrain',
    sizes: { values: [4, 6, 8, 10, 14, 18, 24, 32], initial: 10, label: (v) => `${v} ASSI` },
    place: (a) => {
      const w = Math.max(1, Math.min(a.size, a.level.terrain.width - a.tx)) * TILE_SIZE;
      a.level.objects.addCollapsingLedge(a.tx * TILE_SIZE + w / 2, a.ty * TILE_SIZE, w, 'planks');
      return { toast: `PONTE CHE CROLLA DI ${w / TILE_SIZE} ASSI` };
    },
    selection: (l) => last(l.objects.collapsingLedges, 'collapsing'),
    ghost: ({ ctx, gx, gy, size }) => {
      drawPlankRopes(ctx, gx, gy, size * TILE_SIZE);
      for (let i = 0; i < size; i++) drawPlank(ctx, gx + i * TILE_SIZE, gy, i);
    },
  },
  {
    id: 'swing',
    label: 'Pendolo',
    title: 'Piattaforma a pendolo con catena',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addSwingingPlatform(a.cx, a.ty * TILE_SIZE, 5, 1.0, 0.032, 0);
      return { toast: 'PIATTAFORMA A PENDOLO POSIZIONATA' };
    },
    selection: (l) => last(l.objects.swingingPlatforms, 'swing'),
    ghost: ({ atlas, ctx, cx, gy, level }) => {
      ctx.strokeStyle = '#ffd820';
      ctx.beginPath();
      ctx.moveTo(cx, gy);
      ctx.lineTo(cx, gy + 5 * 16);
      ctx.stroke();
      atlas.draw(ctx, biomeStyle(level.biome).swingDeck, 0, cx, gy + 5 * 16);
    },
  },
  {
    id: 'moving_platform',
    label: 'Mobile',
    title: 'Piattaforma mobile (ampiezza e velocità nell\'Inspector)',
    anchor: 'air',
    place: (a) => {
      a.level.objects.movingPlatforms.push({ x: a.cx, y: a.cy, baseX: a.cx, baseY: a.cy, ampX: 64, ampY: 0, speed: 0.02, phase: 0 });
      return { toast: 'PIATTAFORMA MOBILE POSIZIONATA' };
    },
    selection: (l) => last(l.objects.movingPlatforms, 'moving'),
    ghost: (g) => g.atlas.draw(g.ctx, biomeStyle(g.level.biome).movingPlatform, 0, g.cx, g.cy),
  },
  {
    id: 'speed_tube',
    label: 'Tunnel-S',
    title: 'Zona S-Tube ad alta velocità',
    anchor: 'terrain',
    place: (a) => {
      a.level.objects.speedTubes.push({ x: a.cx, y: a.cy, w: 96, h: 40, exitDir: 1, boostSpeed: 12.5 });
      return { toast: 'ZONA TUNNEL S-TUBE POSIZIONATA' };
    },
    selection: (l) => last(l.objects.speedTubes, 'speedTube'),
    ghost: ({ ctx, cx, cy }) => {
      ctx.fillStyle = 'rgba(56, 232, 255, 0.35)';
      ctx.fillRect(cx - 48, cy - 20, 96, 40);
      ctx.strokeStyle = '#38e8ff';
      ctx.strokeRect(cx - 48, cy - 20, 96, 40);
    },
  },
  {
    id: 'bumper',
    label: 'Bumper',
    title: 'Bumper Pinball radiale (rimbalza in ogni direzione)',
    anchor: 'air',
    place: (a) => a.level.objects.addBumper(a.cx, a.cy),
    ghost: (g) => drawBumper(g.ctx, g.atlas, g.level.biome, g.cx, g.cy, 0, g.tick),
  },
  {
    id: 'push_block',
    label: 'Blocco',
    title: 'Blocco spingibile (puzzle & piattaforme)',
    anchor: 'ground',
    tall: true,
    place: (a) => a.level.objects.addPushBlock(a.cx, a.floorY),
    ghost: sprite((g) => biomeStyle(g.level.biome).pushBlock, 'floor', -16),
  },
  {
    id: 'air_bubbler',
    label: 'Bolle',
    title: 'Soffiatore bolle d\'aria subacquee',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.airBubblers.push({ x: a.cx, y: a.floorY, timer: 0 });
    },
    ghost: sprite('spr_air_bubbler', 'floor', -8),
  },
  {
    id: 'conveyor',
    label: 'Nastro',
    title: 'Nastro trasportatore (verso e velocità nell\'Inspector)',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addConveyor(a.cx, a.ty * TILE_SIZE, 128, 2);
      return { toast: 'NASTRO TRASPORTATORE POSIZIONATO (VERSO E VELOCITÀ NELL\'INSPECTOR)' };
    },
    selection: (l) => last(l.objects.conveyors, 'conveyor'),
    ghost: ({ ctx, cx, gy, tick }) => {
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
    },
  },
  {
    id: 'flame_jet',
    label: 'Fiamma',
    title: 'Getto di fiamma dal pavimento (ritmo e altezza nell\'Inspector)',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.addFlameJet(a.cx, a.floorY);
      return { toast: 'GETTO DI FIAMMA POSIZIONATO (RITMO NELL\'INSPECTOR)' };
    },
    selection: (l) => last(l.objects.flameJets, 'flameJet'),
    ghost: ({ ctx, cx, floorY, tick }) => {
      ctx.fillStyle = '#4a3a3a';
      ctx.fillRect(cx - 8, floorY - 8, 16, 8);
      const flicker = Math.sin(tick / 3) * 3;
      ctx.fillStyle = 'rgba(255, 122, 20, 0.7)';
      ctx.fillRect(cx - 6, floorY - 80 + flicker, 12, 72 - flicker);
      ctx.fillStyle = 'rgba(255, 232, 120, 0.8)';
      ctx.fillRect(cx - 3, floorY - 70 + flicker, 6, 62 - flicker);
    },
  },
  {
    id: 'ice_sheet',
    label: 'Ghiaccio',
    title: 'Glacier: lastra di ghiaccio scivolosa sul pavimento (larghezza nell\'Inspector)',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.addIceSheet(a.cx, a.floorY, 160);
      return { toast: 'LASTRA DI GHIACCIO POSIZIONATA (LARGHEZZA NELL\'INSPECTOR)' };
    },
    selection: (l) => last(l.objects.iceSheets, 'iceSheet'),
    ghost: ({ ctx, cx, floorY, tick }) => drawIceSheet(ctx, cx - 80, floorY, 160, tick),
  },
  {
    id: 'vine',
    label: 'Liana',
    title: 'Jungle: liana che oscilla, si afferra al volo e si lascia col salto',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addVine(a.cx, a.ty * TILE_SIZE, 96, 0.85, 0.035, 0);
      return { toast: 'LIANA POSIZIONATA: SI AFFERRA AL VOLO' };
    },
    selection: (l) => last(l.objects.vines, 'vine'),
    ghost: ({ ctx, cx, gy, tick }) => {
      const ang = Math.sin(tick * 0.035) * 0.85;
      drawVine(ctx, cx, gy, cx + Math.sin(ang) * 96, gy + Math.cos(ang) * 96, tick);
    },
  },
  {
    id: 'quicksand',
    label: 'Sabbie',
    title: 'Desert: sabbie mobili sopra una fossa (rallentano e inghiottono: salta via!)',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addQuicksand(a.cx, a.ty * TILE_SIZE, 128);
      return { toast: 'SABBIE MOBILI: METTILE SOPRA UNA FOSSA PROFONDA 3 TILE' };
    },
    selection: (l) => last(l.objects.quicksands, 'quicksand'),
    ghost: ({ ctx, cx, gy, tick }) => drawQuicksand(ctx, cx - 64, gy, 128, 48, tick),
  },
  {
    id: 'neon_platform',
    label: 'Neon',
    title: 'Neon: piattaforma che si accende e si spegne a ritmo (solida solo se accesa)',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addNeonPlatform(a.cx, a.ty * TILE_SIZE, 64, 150, 100, 0);
      return { toast: 'PIATTAFORMA NEON POSIZIONATA (RITMO NELL\'INSPECTOR)' };
    },
    selection: (l) => last(l.objects.neonPlatforms, 'neon'),
    ghost: ({ ctx, cx, gy, tick }) => drawNeonPlatform(ctx, cx - 32, gy, 64, 'on', tick, 'pink'),
  },
  {
    id: 'camera_zone',
    label: 'Camera',
    title:
      'Confine della camera: finché l\'eroe è dentro il rettangolo, l\'inquadratura non ne esce (misura in schermate con [ ]). Si posa dall\'angolo in alto a sinistra; si sposta e si cancella dalla maniglia in quell\'angolo',
    anchor: 'air',
    sizes: { values: CAMERA_ZONE_PRESETS.map((_, i) => i), initial: 1, label: (v) => cameraZonePresetLabel(v) },
    place: (a) => {
      const p = CAMERA_ZONE_PRESETS[a.size] ?? CAMERA_ZONE_PRESETS[1];
      a.level.objects.addCameraZone(a.tx * TILE_SIZE, a.ty * TILE_SIZE, p.w * CAMERA_ZONE_STEP_W, p.h * CAMERA_ZONE_STEP_H);
      return { toast: `CONFINE DELLA CAMERA ${cameraZonePresetLabel(a.size)}` };
    },
  },
  {
    id: 'gravity_zone',
    label: 'Anti-G',
    title: 'Fortress: colonna anti-gravità per salti lunghissimi (gravità % nell\'Inspector)',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addGravityZone(a.cx, 128, 0.45);
      return { toast: 'CAMPO ANTI-GRAVITÀ POSIZIONATO' };
    },
    selection: (l) => last(l.objects.gravityZones, 'gravity'),
    ghost: ({ ctx, cx, tick }) => drawGravityZone(ctx, cx - 64, 128, tick),
  },
  {
    id: 'laser_gate',
    label: 'Laser',
    title: 'Fortress: barriera laser a ritmo (nessuno scudo protegge)',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.addLaserGate(a.cx, a.floorY);
      return { toast: 'BARRIERA LASER POSIZIONATA (RITMO NELL\'INSPECTOR)' };
    },
    selection: (l) => last(l.objects.flameJets, 'flameJet'),
    ghost: ({ ctx, cx, floorY }) => {
      ctx.fillStyle = '#2a2e3a';
      ctx.fillRect(cx - 8, floorY - 6, 16, 6);
      ctx.fillStyle = 'rgba(255, 60, 60, 0.75)';
      ctx.fillRect(cx - 2, floorY - 96, 4, 90);
    },
  },
  // --- Nemici ---
  { id: 'motobug', label: 'MotoBug', title: 'Badnik Moto Bug su ruota', anchor: 'ground', place: enemy('motobug', 'floor', 14, -1.0, 48), selection: enemySelection, ghost: enemyGhost('motobug', 'spr_moto_bug', 'floor', 14) },
  {
    id: 'crabmeat',
    label: 'Crabmeat',
    title: 'Granchio Crabmeat spara-sfere',
    anchor: 'ground',
    place: enemy('crabmeat', 'floor', 15, -0.7, 42),
    selection: enemySelection,
    ghost: enemyGhost('crabmeat', 'spr_crabmeat_idle', 'floor', 15),
  },
  {
    id: 'buzzbomber',
    label: 'Buzz',
    title: 'Vespa volante Buzz Bomber',
    anchor: 'air',
    place: enemy('buzzbomber', 'air', 0, -1.2, 56),
    selection: enemySelection,
    ghost: enemyGhost('buzzbomber', 'spr_buzz_bomber_roam', 'air'),
  },
  {
    id: 'chopper',
    label: 'Chopper',
    title: 'Pesce Chopper saltante',
    anchor: 'air',
    place: enemy('chopper', 'floor', 0, 0, 0, { vy: -7.0 }),
    selection: enemySelection,
    ghost: enemyGhost('chopper', 'spr_chopper', 'floor'),
  },
  {
    id: 'coconuts',
    label: 'Coconuts',
    title: 'Scimmia Coconuts arrampicatrice lancia-noci',
    anchor: 'air',
    place: enemy('coconuts', 'air', 0, 0, 34, { vy: 0.75 }),
    selection: enemySelection,
    ghost: enemyGhost('coconuts', 'spr_coconuts', 'air'),
  },
  {
    id: 'newtron',
    label: 'Newtron',
    title: 'Camaleonte Newtron mimetico spara-laser',
    anchor: 'ground',
    place: enemy('newtron', 'floor', 19, 0, 0, { cloakAlpha: 0.25 }),
    selection: enemySelection,
    ghost: enemyGhost('newtron', 'spr_newtron_fire_green', 'floor', 19),
  },
  { id: 'sol', label: 'Sol', title: 'Badnik Sol con 4 sfere di fuoco orbitanti', anchor: 'air', place: enemy('sol', 'air', 0, -0.9, 52), selection: enemySelection, ghost: enemyGhost('sol', 'spr_sol', 'air') },
  {
    id: 'masher',
    label: 'Masher',
    title: 'Piranha Masher saltante dall\'acqua',
    anchor: 'air',
    place: enemy('masher', 'floor', 0, 0, 0, { vy: -6.8 }),
    selection: enemySelection,
    ghost: enemyGhost('masher', 'spr_masher', 'floor'),
  },
  // --- Oggetti ---
  {
    id: 'ring',
    label: 'Ring',
    title: 'Singolo anello',
    anchor: 'air',
    paint: true,
    place: (a) => {
      if (!a.level.objects.rings.some((r) => Math.hypot(r.x - a.cx, r.y - a.cy) < 12)) a.level.objects.addRing(a.cx, a.cy);
    },
    ghost: sprite('spr_ring', 'center', 0, ringFrame),
  },
  {
    id: 'ring_row',
    label: '5 Ring',
    title: 'Fila di 5 anelli',
    anchor: 'air',
    place: (a) => {
      a.level.objects.addRingLine(a.cx, a.cy, 5, 22, 0);
      return { sfx: 'ring' };
    },
    ghost: (g) => {
      for (let i = 0; i < 5; i++) g.atlas.draw(g.ctx, 'spr_ring', ringFrame(g), g.cx + i * 22, g.cy);
    },
  },
  {
    id: 'giant_ring',
    label: 'Giant Ring',
    title: 'Anello Gigante Special Stage',
    anchor: 'air',
    place: (a) => {
      a.level.objects.giantRings = [{ x: a.cx, y: a.cy, collected: false, flashTimer: 0 }];
      return { sfx: 'menu_confirm', toast: 'GIANT RING SPOSTATO (MAX 1 PER LIVELLO)' };
    },
    ghost: sprite('spr_giant_ring', 'center', 0, ringFrame),
  },
  {
    id: 'monitor',
    label: 'TV',
    title: 'Monitor (clicca ancora per cambiare scudo/potere)',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      a.level.objects.monitors.push({ x: a.cx, y: a.floorY, kind: a.monitorKind, broken: false });
    },
    selection: (l) => last(l.objects.monitors, 'monitor'),
    ghost: (g) => {
      g.atlas.draw(g.ctx, 'spr_item_box', 0, g.cx, g.floorY - 15);
      g.atlas.draw(g.ctx, 'spr_item_card', MONITOR_CARD_FRAME[g.monitorKind], g.cx, g.floorY - 19);
    },
  },
  {
    id: 'breakable_wall',
    label: 'Muro',
    title: 'Muro rompibile (Spindash / Knuckles)',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      a.level.objects.breakableWalls.push({ x: a.cx, y: a.floorY, broken: false });
    },
    ghost: (g) => {
      const style = biomeStyle(g.level.biome);
      g.atlas.draw(g.ctx, style.breakWall, style.breakWallFrame, g.cx, g.floorY - 32);
    },
  },
  {
    id: 'rock',
    label: 'Roccia',
    title: 'Roccia solida',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.rocks.push({ x: a.cx, y: a.floorY });
    },
    ghost: sprite('spr_rock_ghz', 'floor', -16),
  },
  {
    id: 'spikes',
    label: 'Spine',
    title: 'Spine verticali (sicure di lato, letali sopra)',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      a.level.objects.spikes.push({ x: a.cx, y: a.floorY });
    },
    ghost: sprite('spr_spikes_v', 'floor', -16),
  },
  {
    id: 'checkpoint',
    label: 'Starpost',
    title: 'Checkpoint Starpost',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      a.level.objects.checkpoints.push({ x: a.cx, y: a.floorY, activated: false });
    },
    ghost: sprite('spr_star_post', 'floor', -24),
  },
  {
    id: 'signpost',
    label: 'Cartello',
    title: 'Cartello fine livello',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      const objs = a.level.objects;
      if (objs.boss?.dropSignpostOnDefeat) return { toast: 'IL CARTELLO CADE DAL BOSS: CAMBIA FINALE NELL\'INSPECTOR' };
      objs.signpost = { x: a.cx, y: a.floorY, groundY: a.floorY, triggered: false, spinTimer: 0 };
      return { toast: 'CARTELLO FINE LIVELLO SPOSTATO' };
    },
    ghost: sprite('spr_sign_post_sonic', 'floor', -24),
  },
  scenery('palm', 'Palma', 'Palma 16-bit Emerald Coast', 'ground', 'palm', sprite('spr_palm_ehz', 'floor')),
  scenery('ruins_pillar', 'Colonna', 'Totem / Colonna Antica Hydro Ruins', 'ground', 'ruins_pillar', sprite('spr_ruins_pillar', 'floor')),
  scenery('waterfall', 'Cascata', 'Cascata animata di sfondo', 'terrain', 'waterfall', sprite('spr_waterfall', 'floor', -144)),
  scenery('foundry_stack', 'Ciminiera', 'Ciminiera fumante Volcano Foundry', 'ground', 'foundry_stack', sprite('spr_foundry_stack', 'floor')),
  scenery('lavafall', 'Colata', 'Colata di lava animata di sfondo', 'terrain', 'lavafall', ({ ctx, cx, floorY }) => {
    ctx.fillStyle = '#d83a0a';
    ctx.fillRect(cx - 12, floorY + 6, 24, 96);
    ctx.fillStyle = '#ff7a14';
    ctx.fillRect(cx - 9, floorY + 6, 18, 96);
    ctx.fillStyle = '#ffd060';
    ctx.fillRect(cx - 12, floorY, 24, 6);
  }),
  {
    id: 'zone_prop',
    label: 'Decoro',
    title: 'Decoro del bioma (Zone 4–8): clicca ancora per cambiarlo',
    anchor: 'ground',
    place: (a) => {
      a.level.objects.scenery.push({ x: a.cx, y: a.floorY, kind: a.zoneProp });
    },
    ghost: ({ ctx, atlas, level, cx, floorY, tick, zoneProp }) => {
      if (!drawSceneryGhost(ctx, atlas, level.biome, zoneProp, cx, floorY, tick)) drawZoneScenery(ctx, zoneProp, cx, floorY, tick);
    },
  },
  {
    id: 'spawn',
    label: 'Spawn',
    title: 'Punto di partenza eroe',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      a.level.spawnX = a.cx;
      a.level.spawnY = a.floorY - 22;
      return { toast: 'PUNTO DI PARTENZA SPOSTATO' };
    },
    ghost: sprite('spr_sonic_idle', 'floor', -22),
  },
  // --- Boss ---
  bossTool('boss_wrecker', 'Wrecker', 'Boss Eggmobile Wrecker: arena di 1 schermata centrata sul clic', 'eggmobile'),
  bossTool('boss_giganorbi', 'Giganorbi', 'Boss Giganorbi con spine orbitanti', 'giganorbi'),
  bossTool('boss_poseidon', 'Poseidon', 'Boss Eggmobile Poseidon con laser', 'eggmobile_laser'),
  bossTool('boss_inferno', 'Inferno', 'Boss Eggmobile Inferno: bombe di magma e lanciafiamme', 'eggmobile_flame'),
  bossTool('boss_vulcan', 'Vulcan', 'Boss Eggmobile Vulcan: maglio che schiaccia il suolo e onde di fuoco', 'eggmobile_hammer'),
  ...ZONE_BOSS_KINDS.map((k) => bossTool(zoneBossTool(k), ZONE_BOSS_INFO[k].tool, ZONE_BOSS_INFO[k].title, k)),
  {
    id: 'capsule',
    label: 'Capsule',
    title: 'Animal Capsule di fine livello (con un boss diventa il suo finale)',
    anchor: 'ground',
    tall: true,
    place: (a) => {
      placeCapsule(a.level, a.cx, a.floorY);
      return { sfx: 'menu_confirm', toast: a.level.objects.boss ? 'CAPSULE: ORA È IL FINALE DEL BOSS' : 'ANIMAL CAPSULE POSIZIONATA' };
    },
    selection: (l) => (l.objects.capsule ? { type: 'capsule', index: 0 } : null),
    ghost: (g) => {
      g.atlas.draw(g.ctx, 'spr_capsule_button', 0, g.cx, g.floorY - 66);
      g.atlas.draw(g.ctx, 'spr_capsule', 0, g.cx, g.floorY - 33);
      g.atlas.draw(g.ctx, 'spr_capsule_gate', 0, g.cx, g.floorY - 38);
    },
  },
];

const TOOL_TABLE = new Map<EditorToolId, EditorToolSpec>(STATIC_TOOLS.map((s) => [s.id, s]));

/** Strumento di un plugin: si costruisce a ogni richiesta, così valgono anche i plugin registrati dopo. */
function pluginToolSpec(id: EditorToolId): EditorToolSpec | null {
  const badnik = pluginBadnikKind(id);
  if (badnik !== null) {
    const p = getBadnikPlugin(badnik);
    if (!p) return null;
    const ground = (p.placement ?? 'ground') === 'ground';
    return {
      id,
      label: p.label,
      title: p.description ?? `Nemico plugin ${p.label}`,
      anchor: ground ? 'ground' : 'air',
      place: (a) => {
        a.level.objects.addPluginBadnik(badnik, a.cx, ground ? a.floorY - Math.max(4, p.hitboxRadius) : a.cy);
        return { toast: `NEMICO ${p.label.toUpperCase()} POSIZIONATO` };
      },
      selection: (l) => last(l.objects.pluginBadniks, 'pluginBadnik'),
    };
  }
  const gimmick = pluginGimmickKind(id);
  if (gimmick !== null) {
    const p = getGimmickPlugin(gimmick);
    if (!p) return null;
    const ground = (p.placement ?? 'ground') === 'ground';
    return {
      id,
      label: p.label,
      title: p.description ?? `Gimmick plugin ${p.label}`,
      anchor: ground ? 'ground' : 'air',
      place: (a) => {
        a.level.objects.addPluginGimmick(gimmick, a.cx, ground ? a.floorY - (p.size ?? 16) : a.cy);
        return { toast: `${p.label.toUpperCase()} POSIZIONATO` };
      },
      selection: (l) => last(l.objects.pluginGimmicks, 'pluginGimmick'),
    };
  }
  return null;
}

/** La voce della tabella per uno strumento (anche dei plugin); `null` se lo strumento non esiste. */
export function editorTool(id: EditorToolId): EditorToolSpec | null {
  return TOOL_TABLE.get(id) ?? pluginToolSpec(id);
}

/** Tutti gli strumenti fissi, nell'ordine della tabella. */
export function editorToolIds(): EditorToolId[] {
  return STATIC_TOOLS.map((s) => s.id);
}

/** Pulsanti di ogni scheda, in ordine (gli strumenti dei plugin si aggiungono a NEMICI e GIMMICK). */
export const EDITOR_TABS: Array<{ id: EditorTabId; label: string; tools: EditorToolId[] }> = [
  {
    id: 'terreno',
    label: 'TERRENO',
    tools: [
      'grass',
      'dirt',
      'box_fill',
      'back_wall',
      'platform',
      'slope45_up',
      'slope45_down',
      'slope26_up',
      'slope26_down',
      'slope14_up',
      'slope14_down',
      'curve_concave',
      'curve_convex',
      'quarter_pipe',
      'half_pipe',
      'launch_ramp',
      'loop360',
      'plane_switch',
      'erase',
    ],
  },
  {
    id: 'gimmick',
    label: 'GIMMICK',
    tools: [
      'dash_pad',
      'spring_up',
      'spring_diag',
      'bridge',
      'collapsing',
      'cliff_ledge',
      'plank_bridge',
      'swing',
      'moving_platform',
      'speed_tube',
      'bumper',
      'push_block',
      'air_bubbler',
      'conveyor',
      'flame_jet',
      'ice_sheet',
      'vine',
      'quicksand',
      'neon_platform',
      'gravity_zone',
      'laser_gate',
    ],
  },
  { id: 'nemici', label: 'NEMICI', tools: ['motobug', 'crabmeat', 'buzzbomber', 'chopper', 'coconuts', 'newtron', 'sol', 'masher'] },
  {
    id: 'oggetti',
    label: 'OGGETTI',
    tools: [
      'ring',
      'ring_row',
      'giant_ring',
      'monitor',
      'breakable_wall',
      'rock',
      'spikes',
      'checkpoint',
      'signpost',
      'palm',
      'ruins_pillar',
      'waterfall',
      'foundry_stack',
      'lavafall',
      'zone_prop',
      'camera_zone',
      'spawn',
    ],
  },
  {
    id: 'boss',
    label: 'BOSS',
    tools: ['boss_wrecker', 'boss_giganorbi', 'boss_poseidon', 'boss_inferno', 'boss_vulcan', ...ZONE_BOSS_KINDS.map(zoneBossTool), 'capsule', 'signpost'],
  },
];

/**
 * Posa lo strumento sulla tile già controllata da `validateEditorPlacement` e dice cosa annunciare. Restituisce anche
 * l'oggetto da selezionare, se lo strumento ne ha uno.
 */
export function applyEditorTool(
  id: EditorToolId,
  level: LevelData,
  tx: number,
  ty: number,
  opts: { monitorKind: MonitorKind; zoneProp: ZoneSceneryKind; brush?: EditorBrush; size?: number }
): ToolOutcome & { selection: Selection | null } {
  const spec = editorTool(id);
  if (!spec?.place) return { selection: null };
  const cx = tx * TILE_SIZE + 8;
  const cy = ty * TILE_SIZE + 8;
  const floorY = (ty + 1) * TILE_SIZE;
  const brush = spec.brush ? (opts.brush ?? DEFAULT_BRUSH) : DEFAULT_BRUSH;
  const size = opts.size ?? spec.sizes?.initial ?? 0;
  const out = spec.place({ level, tx, ty, cx, cy, floorY, monitorKind: opts.monitorKind, zoneProp: opts.zoneProp, brush, size }) ?? {};
  return { ...out, selection: spec.selection?.(level) ?? null };
}
