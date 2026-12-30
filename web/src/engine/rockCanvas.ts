import { TILE_SIZE, radToByteAngle } from './constants';
import type { TerrainMap } from './terrain';
import { TILE } from './tiles';

/**
 * Roccia disegnata a mano libera (Milestone 7, «luoghi, non corridoi»): si disegna la figura in pixel con curve
 * morbide, riempiendo e scavando, e alla fine diventa terreno. Ogni tile di bordo prende la maschera 16×16 esatta e
 * l'angolo della superficie che ci passa; quelle piene sono le tile di serie. Così un livello si disegna dalla linea
 * che percorre l'eroe, non da lastre e pendenze fisse. Tutte le misure sono in tile, anche con la virgola.
 */
export type Curve = (x: number) => number;

const S = TILE_SIZE;
/** Fino a questa pendenza (circa 50°) il pezzo in alto di uno spigolo è un pavimento. */
const WALK_SLOPE = 1.2;
/** Quanto lontano, in pixel, si guarda attorno a un punto del bordo per sapere da che parte è l'aria. */
const NORMAL_REACH = 4;
/** Sotto questo coseno due pezzi di bordo della stessa tile non sono una curva: è uno spigolo (circa 30°). */
const CORNER_COS = 0.87;

/** Una quota fissa. */
export const flat = (y: number): Curve => () => y;

/**
 * Curva morbida che passa per i punti dati (x crescenti), senza gobbe in più fra un punto e l'altro (cubica monotona).
 * Prima del primo punto e dopo l'ultimo resta alla loro quota.
 */
export function smoothCurve(points: readonly (readonly [number, number])[]): Curve {
  const n = points.length;
  if (n === 0) throw new Error('smoothCurve: serve almeno un punto');
  for (let i = 1; i < n; i++) if (!(points[i][0] > points[i - 1][0])) throw new Error(`smoothCurve: x non crescente al punto ${i}`);
  if (n === 1) return flat(points[0][1]);
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) slope.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  const m = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    const [a, b] = [slope[i - 1], slope[i]];
    m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  m.push(slope[n - 2]);
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * points[i][1] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * points[i + 1][1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

/**
 * Strada a tratti dritti con gli spigoli raccordati: `round` è mezza larghezza del raccordo. Prima del primo punto e
 * dopo l'ultimo resta alla loro quota. A differenza di `smoothCurve` i pendii hanno una pendenza sola: l'eroe sente la
 * discesa, poi il piano, poi la salita, e non un'onda continua.
 */
export function straightRoad(points: readonly (readonly [number, number])[], round = 2): Curve {
  const n = points.length;
  if (n === 0) throw new Error('straightRoad: serve almeno un punto');
  for (let i = 1; i < n; i++) if (!(points[i][0] > points[i - 1][0])) throw new Error(`straightRoad: x non crescente al punto ${i}`);
  if (n === 1) return flat(points[0][1]);
  const slope = (i: number) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  /** La parabola che raccorda i due tratti attorno al punto `k`, o null se `x` è fuori dal raccordo. */
  const joint = (k: number, x: number): number | null => {
    const [a, b] = [slope(k - 1), slope(k)];
    const half = Math.min(round, (points[k][0] - points[k - 1][0]) / 2, (points[k + 1][0] - points[k][0]) / 2);
    const d = x - points[k][0];
    return Math.abs(d) < half ? points[k][1] + a * d + ((b - a) * (d + half) ** 2) / (4 * half) : null;
  };
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    return (i > 0 ? joint(i, x) : null) ?? (i < n - 2 ? joint(i + 1, x) : null) ?? points[i][1] + slope(i) * (x - points[i][0]);
  };
}

/**
 * Profilo a gradini: da ogni punto in poi vale la sua quota, fino al punto seguente. Con colonne e righe intere i bordi
 * cadono sui bordi delle tile. È la forma di soffitti, pance delle isole e terrazze; le curve restano ai pezzi speciali.
 */
export const steps =
  (points: readonly (readonly [number, number])[]): Curve =>
  (x) => {
    let y = points[0][1];
    for (const [from, row] of points) if (x >= from) y = row;
    return y;
  };

/**
 * Curva di lancio: un quarto di cerchio che parte in piano al piede (colonna `x0`, riga `foot`) e finisce dritto in
 * alto a `r` tile di distanza, a destra (`dir` 1) o a sinistra (−1). Chi ci arriva veloce vola su. Il raggio dev'essere
 * almeno 3: su una curva più stretta, a certe velocità, l'eroe sbatte contro la parete invece di risalirla.
 */
export const launchCurve =
  (x0: number, foot: number, r: number, dir: 1 | -1 = 1): Curve =>
  (x) =>
    foot - r + Math.sqrt(Math.max(0, r * r - Math.max(0, (x - x0) * dir) ** 2));

export class RockCanvas {
  private readonly pw: number;
  private readonly ph: number;
  private readonly solid: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number
  ) {
    this.pw = width * S;
    this.ph = height * S;
    this.solid = new Uint8Array(this.pw * this.ph);
  }

  private paint(x0: number, x1: number, top: Curve, bottom: Curve, value: 0 | 1): void {
    const from = Math.max(0, Math.round(x0 * S));
    const to = Math.min(this.pw, Math.round(x1 * S));
    const tops: number[] = [];
    const bottoms: number[] = [];
    for (let px = from; px < to; px++) {
      const x = (px + 0.5) / S;
      tops.push(Math.max(0, Math.round(top(x) * S)));
      bottoms.push(Math.min(this.ph, Math.round(bottom(x) * S)));
    }
    const last = bottoms.reduce((a, b) => Math.max(a, b), 0);
    for (let py = tops.reduce((a, b) => Math.min(a, b), this.ph); py < last; py++) {
      const row = py * this.pw + from;
      for (let i = 0; i < tops.length; i++) if (py >= tops[i] && py < bottoms[i]) this.solid[row + i] = value;
    }
  }

  /** Riempie di roccia fra le due curve, dalla colonna x0 alla x1. */
  fill(x0: number, x1: number, top: Curve, bottom: Curve = flat(this.height)): this {
    this.paint(x0, x1, top, bottom, 1);
    return this;
  }

  /** Scava fra le due curve, dalla colonna x0 alla x1. */
  carve(x0: number, x1: number, top: Curve, bottom: Curve): this {
    this.paint(x0, x1, top, bottom, 0);
    return this;
  }

  /** C'è roccia nel pixel? Oltre i bordi: sopra il cielo, sotto la roccia, ai lati continua come l'ultima colonna. */
  isSolid(px: number, py: number): boolean {
    if (py < 0) return false;
    if (py >= this.ph) return true;
    return this.solid[py * this.pw + Math.max(0, Math.min(this.pw - 1, px))] === 1;
  }

  /** Il primo pavimento sotto la quota `from` (tile) alla colonna `x`, in pixel; il fondo del livello se non c'è. */
  floorPx(x: number, from = 0): number {
    const px = Math.floor(x * S);
    let py = Math.round(from * S);
    while (py < this.ph && this.isSolid(px, py)) py++;
    while (py < this.ph && !this.isSolid(px, py)) py++;
    return py;
  }

  /** La direzione dell'aria vista da un pixel di bordo (vettore unitario), o null se non è un bordo. */
  private airFrom(px: number, py: number): [number, number] | null {
    if (this.isSolid(px - 1, py) && this.isSolid(px + 1, py) && this.isSolid(px, py - 1) && this.isSolid(px, py + 1)) return null;
    let nx = 0;
    let ny = 0;
    for (let j = -NORMAL_REACH; j <= NORMAL_REACH; j++) {
      for (let i = -NORMAL_REACH; i <= NORMAL_REACH; i++) {
        if (i * i + j * j > NORMAL_REACH * NORMAL_REACH || this.isSolid(px + i, py + j)) continue;
        nx += i;
        ny += j;
      }
    }
    const len = Math.hypot(nx, ny);
    return len < 0.001 ? null : [nx / len, ny / len];
  }

  /**
   * Pendenza del pavimento che arriva allo spigolo di una tile: retta dei minimi quadrati sulla linea del terreno, anche
   * un poco oltre la tile finché è continua. Le normali prese a cavallo dello spigolo sarebbero storte. `cliff` dice se
   * la linea finisce prima, cioè se lo spigolo è davvero lì.
   */
  private topSlope(tx: number, ty: number): { slope: number; cliff: boolean } | null {
    const top = (px: number, near: number): number | null => {
      for (const d of [0, -1, 1, -2, 2, -3, 3]) if (this.isSolid(px, near + d) && !this.isSolid(px, near + d - 1)) return near + d;
      return null;
    };
    const line: [number, number][] = [];
    for (let x = 0; x < S && line.length === 0; x++) {
      for (let y = 0; y < S; y++) {
        const [px, py] = [tx * S + x, ty * S + y];
        if (!this.isSolid(px, py) || this.isSolid(px, py - 1)) continue;
        line.push([px, py]);
        break;
      }
    }
    if (line.length === 0) return null;
    let cliff = false;
    for (const dir of [-1, 1]) {
      let [px, y] = line[0];
      while (Math.abs(px + dir - (tx * S + S / 2)) <= S) {
        const next = top(px + dir, y);
        if (next === null) {
          cliff = true;
          break;
        }
        px += dir;
        y = next;
        line.push([px, y]);
      }
    }
    if (line.length < 4) return null;
    const mx = line.reduce((a, [x]) => a + x, 0) / line.length;
    const my = line.reduce((a, [, y]) => a + y, 0) / line.length;
    const den = line.reduce((a, [x]) => a + (x - mx) ** 2, 0);
    return { slope: line.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / den, cliff };
  }

  /**
   * La normale della superficie che passa nella tile. A uno spigolo (il ciglio di uno strapiombo) vale il pezzo che
   * guarda in su, se no quello più lungo: chi corre sul ciglio non deve trovarsi un pavimento a 45°.
   */
  private tileNormal(tx: number, ty: number): [number, number] | null {
    const edge: [number, number][] = [];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        if (!this.isSolid(tx * S + x, ty * S + y)) continue;
        const n = this.airFrom(tx * S + x, ty * S + y);
        if (n) edge.push(n);
      }
    }
    if (edge.length === 0) return null;
    const mean = (list: [number, number][]): [number, number] => {
      const [x, y] = list.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      const len = Math.hypot(x, y) || 1;
      return [x / len, y / len];
    };
    const all = mean(edge);
    const walk = this.topSlope(tx, ty);
    // Una punta di pochi pixel in cima a uno strapiombo ha solo normali girate verso il vuoto, tutte uguali fra loro
    const tip = walk !== null && walk.cliff && edge.length < S / 2;
    if (!tip && edge.every(([x, y]) => x * all[0] + y * all[1] > CORNER_COS)) return all;
    const groups = [
      edge.filter(([, y]) => y < -0.75),
      edge.filter(([, y]) => y > 0.75),
      edge.filter(([x, y]) => x < 0 && Math.abs(y) <= 0.75),
      edge.filter(([x, y]) => x > 0 && Math.abs(y) <= 0.75),
    ];
    if (walk !== null && Math.abs(walk.slope) < WALK_SLOPE) return [walk.slope / Math.hypot(walk.slope, 1), -1 / Math.hypot(walk.slope, 1)];
    const side = groups.reduce((a, b) => (b.length > a.length ? b : a));
    // Vicino allo spigolo le normali girano già verso l'altro lato: quella di mezzo è del pezzo dritto
    const turned = side.map((n) => ({ n, turn: n[0] * all[1] - n[1] * all[0] })).sort((a, b) => a.turn - b.turn);
    return turned[Math.floor(turned.length / 2)].n;
  }

  /** Scrive la figura nel terreno, sullo strato di tutti; le tile vuote non toccano quello che c'è. */
  stampTo(terrain: TerrainMap): void {
    for (let ty = 0; ty < Math.min(this.height, terrain.height); ty++) {
      for (let tx = 0; tx < Math.min(this.width, terrain.width); tx++) {
        const at = (ty * this.pw + tx) * S;
        let count = 0;
        for (let y = 0; y < S; y++) for (let i = at + y * this.pw, end = i + S; i < end; i++) count += this.solid[i];
        if (count === 0) continue;
        if (count === S * S) {
          let open = 0;
          for (let x = 0; x < S; x++) if (!this.isSolid(tx * S + x, ty * S - 1)) open++;
          if (open === 0 || open === S) {
            terrain.setTile(tx, ty, open ? TILE.GRASS_FLAT : TILE.DIRT_FULL, 'solid');
            continue;
          }
          // Piena, ma il terreno le passa proprio in cima per qualche colonna: l'erba e la pendenza sono anche sue
        }
        const mask = new Uint8Array(S * S);
        for (let y = 0; y < S; y++) mask.set(this.solid.subarray(at + y * this.pw, at + y * this.pw + S), y * S);
        const n = this.tileNormal(tx, ty) ?? [0, -1];
        const angle = radToByteAngle(Math.atan2(-n[0], -n[1]));
        terrain.setTile(tx, ty, terrain.registry.registerCustomTile(mask, angle, 'grass_slope', n[1] < -0.35, false, 'solid'), 'solid');
      }
    }
  }
}
