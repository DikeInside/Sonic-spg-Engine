/**
 * Le misure di un Act per il level design (Milestone 7, mappa intera dell'Act). Dicono quante strade ci sono una sopra
 * l'altra e quanta altezza usa il livello. Contano anelli, nemici, monitor e gimmick per schermata, e come sono
 * raggruppati gli anelli. Seguono il percorso del giocatore automatico.
 *
 * Sono numeri che si possono prendere anche a occhio, schermata per schermata, dalla mappa di un livello di riferimento:
 * servono per confrontare i nostri Act con i giochi originali (principi e misure, mai i disegni).
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import { runBot } from './autoRunner';
import type { LevelData } from './levelEmeraldCoast';

/** Sopra un pavimento servono almeno 2 tile libere: l'eroe in piedi è alto 40 px. */
export const FLOOR_HEADROOM_TILES = 2;
/** Due anelli a meno di 40 px l'uno dall'altro stanno nello stesso gruppo (in fila sono a 24 px). */
export const RING_GROUP_GAP = 40;
/** Sopra questa velocità (px/fotogramma) l'eroe è «lanciato»; sotto la lenta è «quasi fermo». */
export const ROUTE_FAST_SPEED = 8;
export const ROUTE_SLOW_SPEED = 2;
/** Il percorso tiene un punto ogni tanti fotogrammi. */
export const ROUTE_SAMPLE_EVERY = 4;

/** Una fascia larga una schermata. */
export interface ScreenMetrics {
  /** Bordo sinistro, in pixel. */
  x: number;
  /** Il massimo di pavimenti uno sopra l'altro in una colonna della fascia. */
  maxFloors: number;
  /** Dal pavimento più alto al più basso della fascia, in tile (0 se ce n'è uno solo, o nessuno). */
  spanTiles: number;
  rings: number;
  enemies: number;
  monitors: number;
  springs: number;
  gimmicks: number;
}

export interface ObjectCounts {
  rings: number;
  enemies: number;
  monitors: number;
  springs: number;
  checkpoints: number;
  spikes: number;
  gimmicks: number;
}

export interface ActMetrics {
  widthTiles: number;
  heightTiles: number;
  /** Larghezza dell'Act in schermate (424 px). */
  screensWide: number;
  /** Righe (tile) del pavimento più alto e del più basso, e quante schermate di altezza (240 px) ci stanno in mezzo. */
  floorTop: number;
  floorBottom: number;
  heightScreens: number;
  /** Quota della lunghezza dell'Act (colonne di tile) con nessun pavimento, uno, due, tre o più uno sopra l'altro. */
  layerShare: [number, number, number, number];
  /** Altezza usata in una schermata (dal pavimento più alto al più basso), in tile: media e massimo. */
  screenSpanMean: number;
  screenSpanMax: number;
  counts: ObjectCounts;
  /** Gli stessi conti divisi per la larghezza in schermate. */
  perScreen: ObjectCounts;
  ringGroups: { count: number; meanSize: number; singles: number; largest: number };
  screens: ScreenMetrics[];
  /** Pavimenti di ogni colonna (righe di tile, dall'alto). */
  floors: number[][];
}

/** Gli oggetti che si attraversano ma non sono anelli, nemici, monitor, molle, segnapunti o punte. */
function gimmickXs(level: LevelData): number[] {
  const o = level.objects;
  return [
    ...o.dashPads.map((d) => d.x),
    ...o.bumpers.map((b) => b.x),
    ...o.pushBlocks.map((b) => b.x),
    ...o.breakableWalls.map((w) => w.x),
    ...o.bridges.map((b) => b.x + b.logCount * 8),
    ...o.movingPlatforms.map((m) => m.baseX),
    ...o.collapsingLedges.map((c) => c.x),
    ...o.swingingPlatforms.map((s) => s.pivotX),
    ...o.speedTubes.map((s) => s.x),
    ...o.giantRings.map((g) => g.x),
    ...o.conveyors.map((c) => c.x),
    ...o.flameJets.map((f) => f.x),
    ...o.iceSheets.map((i) => i.x),
    ...o.vines.map((v) => v.x),
    ...o.quicksands.map((q) => q.x),
    ...o.neonPlatforms.map((n) => n.x),
    ...o.pluginGimmicks.map((g) => g.startX),
  ];
}

function enemyXs(level: LevelData): number[] {
  return [...level.objects.enemies.map((e) => e.startX), ...level.objects.pluginBadniks.map((b) => b.startX)];
}

/**
 * Pavimenti della colonna `tx`, dall'alto: una tile su cui si sta (piena o attraversabile da sotto) con almeno
 * `FLOOR_HEADROOM_TILES` tile libere sopra. Le tile dei loop non contano (la curva non è una strada a sé); ponti e
 * mensole che crollano sì, se non stanno a ridosso di un pavimento del terreno.
 */
export function columnFloors(level: LevelData, tx: number): number[] {
  const t = level.terrain;
  const open = (ty: number): boolean => {
    if (ty < 0) return true;
    if (t.isLoopOwned(tx, ty, 'planeA')) return true;
    const kind = t.getTileDefAt(tx, ty, 0).kind;
    return kind === 'empty' || kind === 'top_only';
  };
  const standable = (ty: number): boolean => {
    if (t.isLoopOwned(tx, ty, 'planeA')) return false;
    const kind = t.getTileDefAt(tx, ty, 0).kind;
    return kind === 'solid' || kind === 'top_only';
  };
  const rows: number[] = [];
  for (let ty = 0; ty < t.height; ty++) {
    if (!standable(ty)) continue;
    let free = true;
    for (let k = 1; k <= FLOOR_HEADROOM_TILES; k++) if (!open(ty - k)) free = false;
    if (free) rows.push(ty);
  }
  const x = tx * TILE_SIZE + TILE_SIZE / 2;
  const extra: number[] = [];
  for (const b of level.objects.bridges) {
    if (x >= b.x && x < b.x + b.logCount * 16) extra.push(Math.floor(b.y / TILE_SIZE));
  }
  for (const c of level.objects.collapsingLedges) {
    if (Math.abs(x - c.x) < c.width / 2) extra.push(Math.floor(c.y / TILE_SIZE));
  }
  for (const ty of extra) {
    if (rows.every((r) => Math.abs(r - ty) > FLOOR_HEADROOM_TILES)) rows.push(ty);
  }
  return rows.sort((a, b) => a - b);
}

/** Gruppi di anelli: due anelli a meno di `RING_GROUP_GAP` px stanno nello stesso gruppo. Dà le dimensioni dei gruppi. */
export function ringGroupSizes(rings: readonly { x: number; y: number }[]): number[] {
  const parent = rings.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const order = rings.map((_, i) => i).sort((a, b) => rings[a].x - rings[b].x);
  for (let a = 0; a < order.length; a++) {
    const ra = rings[order[a]];
    for (let b = a + 1; b < order.length; b++) {
      const rb = rings[order[b]];
      if (rb.x - ra.x >= RING_GROUP_GAP) break;
      if (Math.hypot(rb.x - ra.x, rb.y - ra.y) < RING_GROUP_GAP) parent[find(order[a])] = find(order[b]);
    }
  }
  const sizes = new Map<number, number>();
  for (let i = 0; i < rings.length; i++) sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1);
  return [...sizes.values()].sort((a, b) => b - a);
}

/** Le misure dell'Act com'è costruito (prima di giocarlo). */
export function measureAct(level: LevelData): ActMetrics {
  const t = level.terrain;
  const o = level.objects;
  const floors: number[][] = [];
  for (let tx = 0; tx < t.width; tx++) floors.push(columnFloors(level, tx));

  const layerCount = [0, 0, 0, 0];
  let floorTop = Infinity;
  let floorBottom = -Infinity;
  for (const col of floors) {
    layerCount[Math.min(3, col.length)]++;
    if (col.length > 0) {
      floorTop = Math.min(floorTop, col[0]);
      floorBottom = Math.max(floorBottom, col[col.length - 1]);
    }
  }
  if (!Number.isFinite(floorTop)) floorTop = floorBottom = 0;

  const ringXs = o.rings.map((r) => r.x);
  const enemies = enemyXs(level);
  const gimmicks = gimmickXs(level);
  const screenCount = Math.ceil(t.pixelWidth / SCREEN_WIDTH);
  const screens: ScreenMetrics[] = [];
  const inBand = (xs: number[], x0: number) => xs.filter((x) => x >= x0 && x < x0 + SCREEN_WIDTH).length;
  for (let s = 0; s < screenCount; s++) {
    const x0 = s * SCREEN_WIDTH;
    let maxFloors = 0;
    let top = Infinity;
    let bottom = -Infinity;
    for (let tx = Math.floor(x0 / TILE_SIZE); tx < Math.min(t.width, Math.ceil((x0 + SCREEN_WIDTH) / TILE_SIZE)); tx++) {
      const col = floors[tx];
      maxFloors = Math.max(maxFloors, col.length);
      if (col.length > 0) {
        top = Math.min(top, col[0]);
        bottom = Math.max(bottom, col[col.length - 1]);
      }
    }
    screens.push({
      x: x0,
      maxFloors,
      spanTiles: Number.isFinite(top) ? bottom - top : 0,
      rings: inBand(ringXs, x0),
      enemies: inBand(enemies, x0),
      monitors: inBand(o.monitors.map((m) => m.x), x0),
      springs: inBand(o.springs.map((p) => p.x), x0),
      gimmicks: inBand(gimmicks, x0),
    });
  }

  const counts: ObjectCounts = {
    rings: o.rings.length,
    enemies: enemies.length,
    monitors: o.monitors.length,
    springs: o.springs.length,
    checkpoints: o.checkpoints.length,
    spikes: o.spikes.length,
    gimmicks: gimmicks.length,
  };
  const screensWide = t.pixelWidth / SCREEN_WIDTH;
  const perScreen = Object.fromEntries(
    Object.entries(counts).map(([k, v]) => [k, v / screensWide])
  ) as unknown as ObjectCounts;
  const groups = ringGroupSizes(o.rings);
  const spans = screens.map((s) => s.spanTiles);
  return {
    widthTiles: t.width,
    heightTiles: t.height,
    screensWide,
    floorTop,
    floorBottom,
    heightScreens: ((floorBottom - floorTop) * TILE_SIZE) / SCREEN_HEIGHT,
    layerShare: layerCount.map((n) => n / t.width) as [number, number, number, number],
    screenSpanMean: spans.reduce((a, b) => a + b, 0) / Math.max(1, spans.length),
    screenSpanMax: Math.max(0, ...spans),
    counts,
    perScreen,
    ringGroups: {
      count: groups.length,
      meanSize: groups.length ? o.rings.length / groups.length : 0,
      singles: groups.filter((g) => g === 1).length,
      largest: groups[0] ?? 0,
    },
    screens,
    floors,
  };
}

export interface RouteSample {
  x: number;
  y: number;
  speed: number;
}

export interface RouteMetrics {
  reached: boolean;
  frames: number;
  seconds: number;
  deaths: number;
  warps: number;
  /** Velocità media (px/fotogramma) e quota dei fotogrammi lanciati (≥ 8) e quasi fermi (< 2). */
  meanSpeed: number;
  fastShare: number;
  slowShare: number;
  /** Il punto più alto e il più basso toccati (pixel). */
  topY: number;
  bottomY: number;
  /** Un punto ogni `ROUTE_SAMPLE_EVERY` fotogrammi. */
  samples: RouteSample[];
  /** Dove è morto o ha dovuto saltare avanti. */
  deathsAt: { x: number; y: number }[];
}

/**
 * Il percorso del giocatore automatico dei test (tiene destra, salta i monitor e dove si blocca), da Sonic, fino
 * all'arena del boss, al fine Act o al bordo di una mappa senza obiettivi. Passare una copia appena costruita:
 * il giro consuma anelli e monitor.
 */
export function measureRoute(level: LevelData): RouteMetrics {
  const samples: RouteSample[] = [];
  const deathsAt: { x: number; y: number }[] = [];
  let speedSum = 0;
  let fast = 0;
  let slow = 0;
  let steps = 0;
  let topY = Infinity;
  let bottomY = -Infinity;
  const run = runBot(level, {
    afterStep: (sim, f) => {
      const p = sim.player;
      if (p.dead) {
        deathsAt.push({ x: Math.round(p.x), y: Math.round(p.y) });
        return;
      }
      const speed = Math.hypot(p.xsp, p.ysp);
      speedSum += speed;
      steps++;
      if (speed >= ROUTE_FAST_SPEED) fast++;
      if (speed < ROUTE_SLOW_SPEED) slow++;
      topY = Math.min(topY, p.y);
      bottomY = Math.max(bottomY, p.y);
      if (f % ROUTE_SAMPLE_EVERY === 0) samples.push({ x: Math.round(p.x), y: Math.round(p.y), speed: Math.round(speed * 10) / 10 });
    },
  });
  return {
    reached: run.reached,
    frames: run.frames,
    seconds: run.frames / 60,
    deaths: run.deaths,
    warps: run.warps,
    meanSpeed: steps ? speedSum / steps : 0,
    fastShare: steps ? fast / steps : 0,
    slowShare: steps ? slow / steps : 0,
    topY: Number.isFinite(topY) ? topY : 0,
    bottomY: Number.isFinite(bottomY) ? bottomY : 0,
    samples,
    deathsAt,
  };
}
