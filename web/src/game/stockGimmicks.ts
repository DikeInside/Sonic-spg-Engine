import type { Player } from '../engine/player';
import {
  drawCorkscrew,
  drawCorkscrewFront,
  drawDoor,
  drawPathPlatform,
  drawPathTube,
  drawSpring8,
  drawSwitch,
  drawWaterCurrent,
} from '../gfx/stockGimmickArt';
import type { GimmickInstance, GimmickPlugin, GimmickPluginContext, MirrorAxis, PluginConfigField } from './plugins';

/**
 * Gimmick di serie del motore (Milestone 8, punto 11), scritti come plugin con la sola Plugin API pubblica: molla in
 * 8 direzioni, piattaforma su un percorso, tubo con un percorso, cavatappi, interruttore, porta, corrente d'acqua.
 * Non appartengono a un bioma: si usano in ogni Zona. Interruttori e porte (e le piattaforme che lo chiedono) si
 * parlano sui canali dei collegamenti (`signal`/`setSignal`).
 */

type Config = Record<string, unknown> | undefined;

function cfg(config: Config, field: PluginConfigField): number {
  const v = Number(config?.[field.key]);
  return Number.isFinite(v) ? Math.max(field.min, Math.min(field.max, v)) : field.default;
}

function fieldsOf(fields: PluginConfigField[]): Record<string, PluginConfigField> {
  return Object.fromEntries(fields.map((f) => [f.key, f]));
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

function inst(x: number, y: number, data: object): GimmickInstance {
  return { x, y, data: data as Record<string, unknown> };
}

/**
 * Lo stesso con la fascia che il disegno copre: un tubo, una rotaia o una corrente lunghi si vedono anche quando il
 * loro punto è fuori schermo.
 */
function longInst(x: number, y: number, data: object, xs: number[], pad: number): GimmickInstance {
  return { ...inst(x, y, data), drawSpan: { minX: Math.min(x, ...xs) - pad, maxX: Math.max(x, ...xs) + pad } };
}

/** Eroe e, se c'è, Tails (indice 0 e 1, per i dati separati di ognuno). */
function actorsOf(ctx: GimmickPluginContext): Player[] {
  return ctx.sidekick ? [ctx.player, ctx.sidekick] : [ctx.player];
}

export interface PathPoint {
  x: number;
  y: number;
}

/**
 * Punti di un percorso: l'origine e poi i tratti `dx1,dy1`, `dx2,dy2`… in tile, ognuno contato dal punto prima.
 * Il percorso finisce al primo tratto nullo (0, 0).
 */
export function pathPoints(x: number, y: number, config: Config, segments: number): PathPoint[] {
  const pts: PathPoint[] = [{ x, y }];
  for (let i = 1; i <= segments; i++) {
    const dx = clamp(Math.round(Number(config?.[`dx${i}`]) || 0), -64, 64);
    const dy = clamp(Math.round(Number(config?.[`dy${i}`]) || 0), -64, 64);
    if (dx === 0 && dy === 0) break;
    const prev = pts[pts.length - 1];
    pts.push({ x: prev.x + dx * 16, y: prev.y + dy * 16 });
  }
  return pts;
}

/** Lunghezza di un percorso (con `closed`, anche il tratto che torna all'inizio). */
export function pathLength(pts: readonly PathPoint[], closed = false): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (closed && pts.length > 2) len += Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y);
  return len;
}

/** Punto a distanza `s` lungo il percorso e direzione del tratto (versore). */
export function pointAlong(pts: readonly PathPoint[], s: number, closed = false): { x: number; y: number; ux: number; uy: number } {
  const n = pts.length;
  const segs = closed && n > 2 ? n : n - 1;
  let rest = Math.max(0, s);
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len <= 0) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    if (rest <= len || i === segs - 1) {
      const t = Math.min(rest, len);
      return { x: a.x + ux * t, y: a.y + uy * t, ux, uy };
    }
    rest -= len;
  }
  return { x: pts[0].x, y: pts[0].y, ux: 0, uy: 0 };
}

/** Un angolo in gradi (0 destra, 90 su) visto allo specchio. */
export function mirrorAngle(deg: number, axis: MirrorAxis): number {
  return (((axis === 'h' ? 180 - deg : -deg) % 360) + 360) % 360;
}

/** I tratti di un percorso (`dx1`, `dy1`, `dx2`…) visti allo specchio. */
export function mirrorSegments(config: Readonly<Record<string, number>>, axis: MirrorAxis): Record<string, number> {
  const key = axis === 'h' ? /^dx\d+$/ : /^dy\d+$/;
  return Object.fromEntries(Object.entries(config).filter(([k]) => key.test(k)).map(([k, v]) => [k, 0 - v]));
}

function segmentFields(n: number): PluginConfigField[] {
  const out: PluginConfigField[] = [];
  for (let i = 1; i <= n; i++) {
    out.push(
      { key: `dx${i}`, label: `Tratto ${i} → tile`, default: i === 1 ? 8 : 0, min: -64, max: 64, step: 1 },
      { key: `dy${i}`, label: `Tratto ${i} ↓ tile`, default: 0, min: -64, max: 64, step: 1 }
    );
  }
  return out;
}

// ===========================================================================
// 1. Molla in 8 direzioni, solida
// ===========================================================================

export interface Spring8Data {
  /** Direzione in gradi: 0 destra, 90 su, 180 sinistra, 270 giù (e le diagonali). */
  dir: number;
  power: number;
  /** Versore della spinta, con le diagonali a ±1 su entrambi gli assi (come le molle classiche). */
  fx: number;
  fy: number;
  halfW: number;
  halfH: number;
  /** Frame di animazione dopo un lancio. */
  anim: number;
  /** Pausa dopo un lancio, per l'eroe e per Tails. */
  cool: number[];
}

const SPRING_FIELDS: PluginConfigField[] = [
  { key: 'dir', label: 'Direzione °', default: 90, min: 0, max: 315, step: 45 },
  { key: 'power', label: 'Forza (13+ rossa)', default: 10, min: 6, max: 16, step: 1 },
];
const SPF = fieldsOf(SPRING_FIELDS);
export const SPRING_COOLDOWN = 8;

/** Versore di una direzione a 45°: componenti -1, 0 o 1 (y verso il basso). */
export function springFace(dir: number): { fx: number; fy: number } {
  const rad = (dir * Math.PI) / 180;
  return { fx: Math.round(Math.cos(rad)) + 0, fy: -Math.round(Math.sin(rad)) + 0 };
}

/** Mezze misure del corpo: larga se spinge in verticale, alta se in orizzontale, 24×16 in diagonale. */
export function springSize(fx: number, fy: number): { halfW: number; halfH: number } {
  if (fx === 0) return { halfW: 16, halfH: 8 };
  if (fy === 0) return { halfW: 8, halfH: 16 };
  return { halfW: 12, halfH: 8 };
}

/** true se l'attore tocca la faccia (o una delle due facce, in diagonale) che spinge. */
function touchesSpringFace(a: Player, g: GimmickInstance, d: Spring8Data): boolean {
  const left = g.x - d.halfW;
  const right = g.x + d.halfW;
  const top = g.y - d.halfH;
  const bottom = g.y + d.halfH;
  const overlapY = a.y + a.heightRadius > top - 1 && a.y - a.heightRadius < bottom + 1;
  const inX = Math.abs(a.x - g.x) <= d.halfW + a.widthRadius - 2;
  const inY = Math.abs(a.y - g.y) <= d.halfH + a.heightRadius - 2;
  if (d.fy < 0 && inX && a.ysp >= 0 && Math.abs(a.y + a.heightRadius - top) <= 2) return true;
  // Faccia in giù: la scatola rimette sotto chi ci sbatte con ysp 0, poi la gravità lo fa già scendere (meno di 1).
  if (d.fy > 0 && inX && a.ysp < 1 && Math.abs(a.y - a.heightRadius - bottom) <= 2) return true;
  if (d.fx > 0 && inY && overlapY && Math.abs(a.x - a.widthRadius - right) <= 2) return true;
  if (d.fx < 0 && inY && overlapY && Math.abs(a.x + a.widthRadius - left) <= 2) return true;
  return false;
}

export const spring8Plugin: GimmickPlugin = {
  kind: 'spring-8',
  label: 'Molla 8 dir.',
  description:
    'Molla solida che spinge in una di 8 direzioni (Inspector: direzione e forza; da 13 in su è rossa). Ci si ferma contro i lati che non spingono; in diagonale spinge da tutte e due le facce. Si posa centrata sulla tile sotto il cursore.',
  placement: 'air',
  size: 16,
  editorBox: (c) => {
    const { fx, fy } = springFace(Number(c.dir) || 0);
    const { halfW, halfH } = springSize(fx, fy);
    return { left: -halfW, top: -halfH, right: halfW, bottom: halfH };
  },
  config: SPRING_FIELDS,
  create: (x, y, config) => {
    const dir = cfg(config, SPF.dir);
    const { fx, fy } = springFace(dir);
    return inst(x, y, { dir, power: cfg(config, SPF.power), fx, fy, ...springSize(fx, fy), anim: 0, cool: [0, 0] } satisfies Spring8Data);
  },
  step: (g, ctx) => {
    const d = g.data as unknown as Spring8Data;
    if (d.anim > 0) d.anim--;
    actorsOf(ctx).forEach((a, i) => {
      if (d.cool[i] > 0) d.cool[i]--;
      if (a.dead || a.objectControl || d.cool[i] > 0 || !touchesSpringFace(a, g, d)) return;
      const vx = d.fx * d.power;
      const vy = d.fy * d.power;
      if (vy === 0) {
        // Di lato: chi è a terra resta a terra, con i comandi bloccati per un momento.
        a.launchFromSpring(vx, 0, 16);
      } else {
        a.launchFromSpring(vx, vy, 0);
      }
      d.cool[i] = SPRING_COOLDOWN;
      d.anim = 10;
    });
    g.solidBox = { halfW: d.halfW, halfH: d.halfH };
  },
  mirror: (c, axis) => ({ config: { dir: mirrorAngle(c.dir, axis) } }),
  draw: drawSpring8,
};

// ===========================================================================
// 2. Piattaforma su un percorso
// ===========================================================================

export interface PathPlatformData {
  points: PathPoint[];
  closed: boolean;
  speed: number;
  halfW: number;
  /** Canale che la fa muovere (-1: si muove sempre). */
  channel: number;
  /** Distanza percorsa dall'inizio, e verso (1 avanti, -1 indietro). */
  s: number;
  way: number;
}

const PLATFORM_FIELDS: PluginConfigField[] = [
  ...segmentFields(3),
  { key: 'speed', label: 'Velocità px/f', default: 1.5, min: 0.5, max: 6, step: 0.5 },
  { key: 'loop', label: 'Giro chiuso (0 avanti e indietro)', default: 0, min: 0, max: 1, step: 1 },
  { key: 'width', label: 'Larghezza tile', default: 3, min: 2, max: 8, step: 1 },
  { key: 'channel', label: 'Canale (-1 sempre)', default: -1, min: -1, max: 255, step: 1 },
];
const PPF = fieldsOf(PLATFORM_FIELDS);

export function platformTopY(g: GimmickInstance): number {
  return g.y - 6;
}

export const pathPlatformPlugin: GimmickPlugin = {
  kind: 'path-platform',
  label: 'Piattaforma percorso',
  description:
    'Piattaforma che segue un percorso di fino a 3 tratti (in tile, ognuno dal punto prima; un tratto 0,0 chiude il percorso), avanti e indietro o in giro chiuso. Con un canale si muove solo quando il canale è acceso (per esempio da un interruttore). Si sale da sotto; chi ci sta sopra viene portato.',
  placement: 'air',
  size: 16,
  editorBox: (c) => {
    const half = clamp(Number(c.width) || 3, 2, 8) * 8;
    return { left: -half, top: -8, right: half, bottom: 8 };
  },
  config: PLATFORM_FIELDS,
  create: (x, y, config) => {
    const points = pathPoints(x, y, config, 3);
    const halfW = cfg(config, PPF.width) * 8;
    const data: PathPlatformData = {
      points,
      closed: cfg(config, PPF.loop) === 1 && points.length > 2,
      speed: cfg(config, PPF.speed),
      halfW,
      channel: Math.round(cfg(config, PPF.channel)),
      s: 0,
      way: 1,
    };
    return longInst(x, y, data, points.map((p) => p.x), halfW);
  },
  step: (g, ctx) => {
    const d = g.data as unknown as PathPlatformData;
    const x0 = g.x;
    const y0 = g.y;
    const len = pathLength(d.points, d.closed);
    const moving = len > 0 && (d.channel < 0 || ctx.signal?.(d.channel) === true);
    if (moving) {
      if (d.closed) {
        d.s = (d.s + d.speed) % len;
      } else {
        d.s += d.way * d.speed;
        if (d.s >= len) {
          d.s = len;
          d.way = -1;
        } else if (d.s <= 0) {
          d.s = 0;
          d.way = 1;
        }
      }
      const p = pointAlong(d.points, d.s, d.closed);
      g.x = p.x;
      g.y = p.y;
    }
    g.solid = { halfW: d.halfW, topY: platformTopY(g), dx: g.x - x0, dy: g.y - y0 };
  },
  onRespawn: (g) => {
    const d = g.data as unknown as PathPlatformData;
    d.s = 0;
    d.way = 1;
    g.x = d.points[0].x;
    g.y = d.points[0].y;
  },
  mirror: (c, axis) => ({ config: mirrorSegments(c, axis) }),
  draw: drawPathPlatform,
};

// ===========================================================================
// 3. Tubo con un percorso
// ===========================================================================

export interface PathTubeData {
  points: PathPoint[];
  speed: number;
  /** Distanza percorsa nel tubo da eroe e Tails (-1: fuori). */
  ride: number[];
  /** Pausa dopo l'uscita, perché non si rientri subito. */
  cool: number[];
  /** true dopo il primo `step`: l'editor (che non fa muovere gli oggetti) disegna anche il percorso. */
  live: boolean;
}

const TUBE_FIELDS: PluginConfigField[] = [
  ...segmentFields(5),
  { key: 'speed', label: 'Velocità px/f', default: 8, min: 4, max: 16, step: 1 },
];
const TF = fieldsOf(TUBE_FIELDS);
export const TUBE_ENTRY_RADIUS = 14;
export const TUBE_COOLDOWN = 30;

export const pathTubePlugin: GimmickPlugin = {
  kind: 'path-tube',
  label: 'Tubo',
  description:
    'Tubo di vetro: chi entra dalla bocca viene portato in palla lungo il percorso (fino a 5 tratti, in tile, ognuno dal punto prima) e lanciato dall\'altra bocca nella direzione dell\'ultimo tratto. Passa anche dentro il terreno. Dentro nessuno si fa male: i colpi si fermano sul vetro, i nemici sul percorso si abbattono. Disegnato davanti all\'eroe.',
  placement: 'air',
  size: 16,
  layer: 'front',
  config: TUBE_FIELDS,
  create: (x, y, config) => {
    const points = pathPoints(x, y, config, 5);
    const data: PathTubeData = { points, speed: cfg(config, TF.speed), ride: [-1, -1], cool: [0, 0], live: false };
    // Il vetro ripara chi ci viaggia: nemici e colpi non lo feriscono; in palla abbatte i nemici che tocca
    return { ...longInst(x, y, data, points.map((p) => p.x), 16), shieldsHeld: true };
  },
  step: (g, ctx) => {
    const d = g.data as unknown as PathTubeData;
    d.live = true;
    const len = pathLength(d.points);
    // Tails tornato in volo dall'eroe: il viaggio è finito
    if (!ctx.sidekick) d.ride[1] = -1;
    actorsOf(ctx).forEach((a, i) => {
      if (d.cool[i] > 0) d.cool[i]--;
      if (a.dead) {
        d.ride[i] = -1;
        return;
      }
      if (d.ride[i] < 0) {
        if (len <= 0 || a.objectControl || d.cool[i] > 0) return;
        if (Math.hypot(a.x - g.x, a.y - g.y) > TUBE_ENTRY_RADIUS) return;
        d.ride[i] = 0;
        a.objectControl = true;
        // Chi entra nel tubo lascia Tails (o chi porta): il sidekick lo vede e si stacca.
        a.carriedByTails = false;
        a.grounded = false;
        a.standingOnObject = false;
        a.rolling = true;
        a.jumping = false;
        a.spindashing = false;
        ctx.playSound?.('roll');
      } else {
        // Spostato dal gioco mentre era nel tubo (ritorno da uno Special Stage, teletrasporto): il tubo lo lascia.
        const at = pointAlong(d.points, d.ride[i]);
        if (Math.hypot(a.x - at.x, a.y - at.y) > TUBE_ENTRY_RADIUS * 2) {
          d.ride[i] = -1;
          d.cool[i] = TUBE_COOLDOWN;
          a.objectControl = false;
          return;
        }
      }
      d.ride[i] = Math.min(len, d.ride[i] + d.speed);
      const p = pointAlong(d.points, d.ride[i]);
      a.x = p.x;
      a.y = p.y;
      a.xsp = p.ux * d.speed;
      a.ysp = p.uy * d.speed;
      a.gsp = a.xsp;
      if (p.ux !== 0) a.facing = p.ux > 0 ? 1 : -1;
      if (d.ride[i] >= len) {
        // Uscita: in palla, in aria, con la velocità dell'ultimo tratto.
        d.ride[i] = -1;
        d.cool[i] = TUBE_COOLDOWN;
        a.objectControl = false;
        a.rolling = true;
        a.grounded = false;
        ctx.playSound?.('dash_pad');
      }
    });
  },
  onRespawn: (g) => {
    const d = g.data as unknown as PathTubeData;
    d.ride = [-1, -1];
    d.cool = [0, 0];
  },
  mirror: (c, axis) => ({ config: mirrorSegments(c, axis) }),
  draw: drawPathTube,
};

// ===========================================================================
// 4. Cavatappi
// ===========================================================================

export interface CorkscrewData {
  turns: number;
  /** Larghezza di un giro, in px. */
  span: number;
  depth: number;
  minSpeed: number;
  /** y del suolo alle due estremità (dove poggiano i piedi). */
  baseY: number;
  /** Chi lo sta percorrendo (eroe, Tails). */
  riding: boolean[];
}

const CORK_FIELDS: PluginConfigField[] = [
  { key: 'turns', label: 'Giri', default: 2, min: 1, max: 4, step: 1 },
  { key: 'span', label: 'Larghezza giro tile', default: 12, min: 8, max: 16, step: 1 },
  { key: 'depth', label: 'Altezza px', default: 32, min: 16, max: 56, step: 4 },
  { key: 'minSpeed', label: 'Velocità minima', default: 5, min: 3, max: 8, step: 0.5 },
];
const CF = fieldsOf(CORK_FIELDS);

/**
 * La rotaia è una doppia spirale attorno a un asse orizzontale: due rotaie opposte, di raggio `corkscrewRadius`, che
 * in basso toccano il suolo. L'eroe corre su una delle due (la rotaia A) girando attorno all'asse come in un giro della
 * morte visto di taglio: in basso sta in piedi sulla rotaia, a metà giro è capovolto sotto di essa. Nella metà di giro
 * in cui l'eroe sale (la parte lontana) la rotaia B gli passa davanti, nell'altra metà è dietro.
 */
export function corkscrewRadius(d: CorkscrewData): number {
  return d.depth / 2 + 16;
}

/** Angolo del giro alla x del mondo, in radianti: 0 in basso all'inizio di ogni giro, π in alto (null fuori). */
function corkscrewTheta(g: GimmickInstance, x: number): number | null {
  const d = g.data as unknown as CorkscrewData;
  const u = (x - g.x) / d.span;
  if (u < 0 || u > d.turns) return null;
  return 2 * Math.PI * u;
}

/** y della rotaia A (quella su cui corre l'eroe) alla x del mondo, null fuori: al suolo in basso, 2 raggi sopra in alto. */
export function corkscrewTopY(g: GimmickInstance, x: number): number | null {
  const th = corkscrewTheta(g, x);
  if (th === null) return null;
  const d = g.data as unknown as CorkscrewData;
  const r = corkscrewRadius(d);
  return d.baseY - r + r * Math.cos(th);
}

/**
 * Le due rotaie alla x del mondo: y e profondità (z > 0 davanti all'eroe, z < 0 dietro). La A sale dalla parte lontana
 * e scende da quella vicina; la B è opposta.
 */
export function corkscrewStrands(g: GimmickInstance, x: number): { a: { y: number; z: number }; b: { y: number; z: number } } | null {
  const th = corkscrewTheta(g, x);
  if (th === null) return null;
  const d = g.data as unknown as CorkscrewData;
  const r = corkscrewRadius(d);
  const axis = d.baseY - r;
  return { a: { y: axis + r * Math.cos(th), z: -Math.sin(th) }, b: { y: axis - r * Math.cos(th), z: Math.sin(th) } };
}

/** Centro dell'eroe (raggio d'altezza `hr`) sul cavatappi: a `hr` dalla rotaia A verso l'asse, con i piedi sulla rotaia. */
export function corkscrewRiderY(g: GimmickInstance, x: number, hr: number): number | null {
  const th = corkscrewTheta(g, x);
  if (th === null) return null;
  const d = g.data as unknown as CorkscrewData;
  const r = corkscrewRadius(d);
  return d.baseY - r + (r - hr) * Math.cos(th);
}

export const corkscrewPlugin: GimmickPlugin = {
  kind: 'corkscrew',
  label: 'Cavatappi',
  description:
    'Doppia rotaia a spirale che parte dal punto posato verso destra: chi corre abbastanza veloce (Inspector: velocità minima) la percorre girando attorno all\'asse, capovolto a metà giro, e resta sulla rotaia a ogni velocità; chi è lento ne cade. La rotaia è alta l\'altezza più 32 px. Mettere il suolo alle due estremità, alla stessa altezza.',
  placement: 'ground',
  size: 8,
  editorBox: (c) => ({
    left: 0,
    top: -clamp(Number(c.depth) || 32, 16, 56) - 32 - 8,
    right: Math.min(256, (Number(c.turns) || 2) * (Number(c.span) || 12) * 16),
    bottom: 8,
  }),
  config: CORK_FIELDS,
  create: (x, y, config) => {
    const data: CorkscrewData = {
      turns: cfg(config, CF.turns),
      span: cfg(config, CF.span) * 16,
      depth: cfg(config, CF.depth),
      minSpeed: cfg(config, CF.minSpeed),
      baseY: y + 8,
      riding: [false, false],
    };
    return longInst(x, y, data, [x + data.turns * data.span], 4);
  },
  step: (g, ctx) => {
    const d = g.data as unknown as CorkscrewData;
    actorsOf(ctx).forEach((a, i) => {
      const th = corkscrewTheta(g, a.x);
      const fast = Math.abs(a.grounded ? a.gsp : a.xsp) >= d.minSpeed;
      let onIt = false;
      if (th !== null && fast && !a.dead && !a.objectControl && a.ysp >= 0) {
        if (d.riding[i]) {
          // Chi la percorre resta sulla rotaia a ogni velocità: la tiene finché va veloce, salta o arriva in fondo
          onIt = true;
        } else {
          // Si sale nella metà bassa del giro, dove si sta in piedi sulla rotaia, arrivandoci con i piedi. La rotaia
          // sale in fretta: chi arriva veloce dal suolo la trova già più in alto di un passo, e la prende lo stesso.
          const feet = a.y + a.heightRadius;
          const rail = corkscrewTopY(g, a.x)!;
          const slope = Math.abs((corkscrewRadius(d) * 2 * Math.PI * Math.sin(th)) / d.span);
          const reach = 12 + Math.min(32, Math.abs(a.grounded ? a.gsp : a.xsp) * slope);
          onIt = Math.cos(th) > 0 && feet >= rail - 4 && feet <= rail + reach && (a.grounded || a.ysp > 0);
        }
      }
      if (!onIt) {
        d.riding[i] = false;
        return;
      }
      d.riding[i] = true;
      a.landOnSolidObject(corkscrewRiderY(g, a.x, a.heightRadius)! + a.heightRadius);
      // Il giro attorno all'asse della spirale: capovolto a metà giro, senza girare nel piano come in un loop
      a.visualAngle = 0;
      a.rollAngle = th!;
    });
  },
  onRespawn: (g) => {
    (g.data as unknown as CorkscrewData).riding = [false, false];
  },
  // Parte dal punto posato verso destra: allo specchio il punto è l'altra estremità
  mirror: (c, axis) => (axis === 'h' ? { dx: -c.turns * c.span * 16 } : null),
  draw: drawCorkscrew,
  drawFront: drawCorkscrewFront,
};

// ===========================================================================
// 5. Interruttore e 6. Porta
// ===========================================================================

export const SWITCH_MODES = ['resta acceso', 'acceso mentre premuto', 'alterna', 'a tempo'] as const;

export interface SwitchData {
  channel: number;
  /** 0 resta acceso, 1 acceso mentre è premuto, 2 alterna a ogni pressione, 3 acceso per `seconds`. */
  mode: number;
  seconds: number;
  on: boolean;
  pressed: boolean;
  timer: number;
}

const SWITCH_FIELDS: PluginConfigField[] = [
  { key: 'channel', label: 'Canale', default: 1, min: 0, max: 255, step: 1 },
  { key: 'mode', label: 'Modo (0 resta,1 premuto,2 alterna,3 tempo)', default: 0, min: 0, max: 3, step: 1 },
  { key: 'seconds', label: 'Secondi (modo 3)', default: 5, min: 1, max: 30, step: 1 },
];
const SWF = fieldsOf(SWITCH_FIELDS);
export const SWITCH_HALF_W = 14;

export function switchTopY(g: GimmickInstance): number {
  return g.y + 8 - ((g.data as unknown as SwitchData).pressed ? 3 : 7);
}

export const switchPlugin: GimmickPlugin = {
  kind: 'switch',
  label: 'Interruttore',
  description:
    'Pulsante nel pavimento: salendoci sopra accende il suo canale (Inspector), che apre le porte e muove le piattaforme con lo stesso canale. Modi: resta acceso, acceso mentre è premuto, alterna, a tempo. Nell\'editor una linea gialla unisce gli oggetti dello stesso canale.',
  placement: 'ground',
  size: 8,
  editorBox: () => ({ left: -16, top: -8, right: 16, bottom: 8 }),
  config: SWITCH_FIELDS,
  create: (x, y, config) =>
    inst(x, y, {
      channel: Math.round(cfg(config, SWF.channel)),
      mode: Math.round(cfg(config, SWF.mode)),
      seconds: cfg(config, SWF.seconds),
      on: false,
      pressed: false,
      timer: 0,
    } satisfies SwitchData),
  step: (g, ctx) => {
    const d = g.data as unknown as SwitchData;
    const before = switchTopY(g);
    const pressed = (g.carrying ?? 0) > 0;
    const edge = pressed && !d.pressed;
    d.pressed = pressed;
    const wasOn = d.on;
    if (d.mode === 0) d.on = d.on || pressed;
    else if (d.mode === 1) d.on = pressed;
    else if (d.mode === 2) d.on = edge ? !d.on : d.on;
    else {
      if (pressed) d.timer = Math.round(d.seconds * 60);
      else if (d.timer > 0) d.timer--;
      d.on = d.timer > 0;
    }
    if (edge) ctx.playSound?.('menu_confirm');
    if (d.on !== wasOn || edge) ctx.setSignal?.(d.channel, d.on);
    const top = switchTopY(g);
    g.solid = { halfW: SWITCH_HALF_W, topY: top, dy: top - before };
  },
  onRespawn: (g, ctx) => {
    const d = g.data as unknown as SwitchData;
    // Chi resta acceso resta acceso anche dopo la rinascita; gli altri ripartono spenti.
    d.pressed = false;
    d.timer = 0;
    if (d.mode !== 0) {
      d.on = false;
      ctx.setSignal(d.channel, false);
    }
  },
  draw: drawSwitch,
};

export interface DoorData {
  channel: number;
  /** Altezza della porta chiusa, in px. */
  height: number;
  invert: boolean;
  speed: number;
  /** Quanto è aperta, in px (0 chiusa, `height` aperta). */
  open: number;
}

const DOOR_FIELDS: PluginConfigField[] = [
  { key: 'channel', label: 'Canale', default: 1, min: 0, max: 255, step: 1 },
  { key: 'height', label: 'Altezza tile', default: 4, min: 2, max: 12, step: 1 },
  { key: 'invert', label: 'Aperta a canale spento', default: 0, min: 0, max: 1, step: 1 },
  { key: 'speed', label: 'Velocità px/f', default: 2, min: 1, max: 8, step: 1 },
];
const DF = fieldsOf(DOOR_FIELDS);
export const DOOR_HALF_W = 8;

/** y della cima della porta (fissa: la porta si apre arrotolandosi verso l'alto). */
export function doorTopY(g: GimmickInstance): number {
  return g.y + 16 - (g.data as unknown as DoorData).height;
}

export const doorPlugin: GimmickPlugin = {
  kind: 'door',
  label: 'Porta',
  description:
    'Saracinesca piena che si apre verso l\'alto quando il suo canale (Inspector) è acceso, per esempio da un interruttore; con «Aperta a canale spento» al contrario. Non si richiude su chi ci sta sotto.',
  placement: 'ground',
  size: 16,
  editorBox: (c) => ({ left: -DOOR_HALF_W - 2, top: 16 - clamp(Number(c.height) || 4, 2, 12) * 16, right: DOOR_HALF_W + 2, bottom: 16 }),
  config: DOOR_FIELDS,
  create: (x, y, config) =>
    inst(x, y, {
      channel: Math.round(cfg(config, DF.channel)),
      height: cfg(config, DF.height) * 16,
      invert: cfg(config, DF.invert) === 1,
      speed: cfg(config, DF.speed),
      // «Aperta a canale spento» parte già aperta.
      open: cfg(config, DF.invert) === 1 ? cfg(config, DF.height) * 16 : 0,
    } satisfies DoorData),
  step: (g, ctx) => {
    const d = g.data as unknown as DoorData;
    const lit = ctx.signal?.(d.channel) === true;
    const wantOpen = lit !== d.invert;
    const top = doorTopY(g);
    if (wantOpen) {
      if (d.open < d.height) d.open = Math.min(d.height, d.open + d.speed);
    } else if (d.open > 0) {
      // Non si richiude su chi ci sta sotto: aspetta che passi.
      const bottomNext = top + d.height - Math.max(0, d.open - d.speed);
      const under = actorsOf(ctx).some(
        (a) => !a.dead && Math.abs(a.x - g.x) < DOOR_HALF_W + a.widthRadius && a.y + a.heightRadius > top && a.y - a.heightRadius < bottomNext
      );
      if (!under) d.open = Math.max(0, d.open - d.speed);
    }
    const rest = d.height - d.open;
    g.solidBox = rest > 0 ? { halfW: DOOR_HALF_W, halfH: rest / 2, cx: g.x, cy: top + rest / 2 } : null;
  },
  // Capovolta chiude lo stesso passaggio e si apre ancora verso l'alto
  mirror: (c, axis) => (axis === 'h' ? {} : { dy: c.height * 16 - 32 }),
  draw: drawDoor,
};

// ===========================================================================
// 7. Corrente d'acqua
// ===========================================================================

export interface WaterCurrentData {
  halfW: number;
  halfH: number;
  dir: number;
  speed: number;
  /** Versore della corrente (y verso il basso). */
  ux: number;
  uy: number;
  /** true dopo il primo `step`: l'editor (che non fa muovere gli oggetti) disegna anche il rettangolo. */
  live: boolean;
}

const CURRENT_FIELDS: PluginConfigField[] = [
  { key: 'width', label: 'Larghezza tile', default: 8, min: 2, max: 32, step: 1 },
  { key: 'height', label: 'Altezza tile', default: 3, min: 1, max: 32, step: 1 },
  { key: 'dir', label: 'Direzione °', default: 0, min: 0, max: 270, step: 90 },
  { key: 'speed', label: 'Forza px/f', default: 6, min: 2, max: 12, step: 1 },
];
const WF = fieldsOf(CURRENT_FIELDS);
/** Di quanto la corrente cambia la velocità a ogni frame: forte, ma i comandi contano ancora un po'. */
export const CURRENT_PULL = 0.5;

export const waterCurrentPlugin: GimmickPlugin = {
  kind: 'water-current',
  label: 'Corrente',
  description:
    'Rettangolo di corrente (Inspector: misure in tile, direzione, forza) che trascina chi ci entra: in orizzontale porta anche chi corre a terra, in su solleva. Pensata sott\'acqua, funziona ovunque. Le strisce si disegnano davanti all\'eroe.',
  placement: 'air',
  size: 16,
  layer: 'front',
  editorBox: (c) => {
    const hw = clamp(Number(c.width) || 8, 2, 32) * 8;
    const hh = clamp(Number(c.height) || 3, 1, 32) * 8;
    return { left: -hw, top: -hh, right: hw, bottom: hh };
  },
  config: CURRENT_FIELDS,
  create: (x, y, config) => {
    const dir = cfg(config, WF.dir);
    const { fx, fy } = springFace(dir);
    const halfW = cfg(config, WF.width) * 8;
    const data: WaterCurrentData = { halfW, halfH: cfg(config, WF.height) * 8, dir, speed: cfg(config, WF.speed), ux: fx, uy: fy, live: false };
    return longInst(x, y, data, [x - halfW, x + halfW], 4);
  },
  step: (g, ctx) => {
    const d = g.data as unknown as WaterCurrentData;
    d.live = true;
    for (const a of actorsOf(ctx)) {
      if (a.dead || a.objectControl) continue;
      if (Math.abs(a.x - g.x) > d.halfW || Math.abs(a.y - g.y) > d.halfH) continue;
      if (d.ux !== 0) {
        const target = d.ux * d.speed;
        a.xsp = approach(a.xsp, target, CURRENT_PULL);
        if (a.grounded) a.gsp = approach(a.gsp, target, CURRENT_PULL);
        if (a.xsp !== 0) a.facing = a.xsp > 0 ? 1 : -1;
      } else {
        const target = d.uy * d.speed;
        if (d.uy < 0 && a.grounded) {
          a.grounded = false;
          a.standingOnObject = false;
          a.ysp = Math.min(a.ysp, -1);
        }
        if (!a.grounded) a.ysp = approach(a.ysp, target, CURRENT_PULL + (d.uy < 0 ? 0.25 : 0));
        if (d.uy < 0 && !a.grounded && a.ysp < 0) a.liftByCurrent();
      }
    }
  },
  mirror: (c, axis) => ({ config: { dir: mirrorAngle(c.dir, axis) } }),
  draw: drawWaterCurrent,
};

/** I gimmick di serie, nell'ordine della scheda GIMMICK dell'editor. */
export const STOCK_GIMMICK_PLUGINS: readonly GimmickPlugin[] = [
  spring8Plugin,
  pathPlatformPlugin,
  pathTubePlugin,
  corkscrewPlugin,
  switchPlugin,
  doorPlugin,
  waterCurrentPlugin,
];
