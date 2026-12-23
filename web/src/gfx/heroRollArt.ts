/**
 * Gli eroi visti da ogni lato mentre girano attorno all'asse del cavatappi (Milestone 9, punto 2.6). Gli sprite del
 * gioco sono solo di profilo: qui un modello di volumi semplici (ellissoidi e catene di palline) in posa di corsa si
 * disegna in pixel, con i colori esatti degli sprite, a ogni passo del giro. Salendo si vede l'eroe da sopra, scendendo
 * da sotto con le suole. Finché è poco inclinato (fino a `ROLL_SPRITE_STEPS` passi) resta lo sprite, che si appiattisce
 * man mano: il modello arriva quando di profilo non ci sta più, e lo scambio si confonde col giro.
 *
 * Coordinate dell'eroe: x avanti (guarda a destra), y in alto, z verso chi guarda quando è dritto; l'origine è il suo
 * centro (a 19 px dai piedi, 15 per Tails). Girando di `theta` l'alto diventa (0, cos, sin): a un quarto di giro la testa punta verso
 * chi guarda. I disegni si preparano uno alla volta, la prima volta che servono.
 */
import { byteAngleToRad } from '../engine/constants';
import type { CharacterId, Player } from '../engine/player';
import type { CanvasSpriteSink } from './foundryArt';

type V3 = readonly [number, number, number];

/** Dal più scuro (anche contorno) al più chiaro. */
type Tones = readonly [string, string, string, string];

const BLUE: Tones = ['#2424b6', '#2449db', '#4949ff', '#6d6dff'];
const SKIN: Tones = ['#b66d49', '#b66d49', '#ffb692', '#ffb692'];
const WHITE: Tones = ['#494949', '#929292', '#ffffff', '#ffffff'];
const GLOVE: Tones = ['#494949', '#929292', '#b6b6b6', '#ffffff'];
const RED_SHOE: Tones = ['#000000', '#920000', '#ff0000', '#ff0000'];
const BLUR: Tones = ['#920000', '#920000', '#920000', '#920000'];
const BLUR_HOT: Tones = ['#920000', '#ff0000', '#ff0000', '#ff0000'];
const BLACK: Tones = ['#000000', '#000000', '#000000', '#000000'];
const ORANGE: Tones = ['#920000', '#b66d49', '#ff9200', '#ffb600'];
const CRIMSON: Tones = ['#6d0024', '#db0024', '#db0024', '#ff496d'];
const GOLD_TOE: Tones = ['#000000', '#b66d49', '#ff9200', '#ff9200'];
const GREEN: Tones = ['#494949', '#009200', '#009200', '#009200'];

interface Blob {
  c: V3;
  r: V3;
  tones: Tones;
  /** Pezzi con lo stesso numero si fondono, senza una linea fra l'uno e l'altro. */
  part: number;
}

class Model {
  readonly blobs: Blob[] = [];
  private part = 0;

  ball(tones: Tones, c: V3, r: number | V3, samePart = false): void {
    if (!samePart) this.part++;
    this.blobs.push({ c, r: typeof r === 'number' ? [r, r, r] : r, tones, part: this.part });
  }

  /** Sposta tutto in avanti di `dx`. */
  shift(dx: number): void {
    for (const b of this.blobs) b.c = [b.c[0] + dx, b.c[1], b.c[2]];
  }

  /** Una catena di palline da `a` a `b` che si assottiglia da `ra` a `rb`; `sag` la piega in basso a metà. */
  chain(tones: Tones, a: V3, b: V3, ra: number, rb: number, sag = 0, samePart = false): void {
    if (!samePart) this.part++;
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 1.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = ra + (rb - ra) * t;
      this.blobs.push({
        c: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t],
        r: [r, r, r],
        tones,
        part: this.part,
      });
    }
  }
}

/** Quanti disegni del giro (ogni 22,5°) e quanti della corsa. */
export const ROLL_STEPS = 16;
export const ROLL_LEGS = 4;
/** Quanti passi dal dritto, da una parte e dall'altra, si disegnano ancora con lo sprite. */
export const ROLL_SPRITE_STEPS = 1;
export const ROLL_FRAME = { w: 64, h: 48, ox: 36, oy: 24 } as const;

/** Le gambe che mulinano: due scarpe opposte su un ovale col centro a `cy`, ognuna con la sua scia. */
function legs(m: Model, legFrame: number, fur: Tones, toe: Tones, cuff: Tones, cy = -12, ry = 4.4): void {
  for (const side of [1, -1] as const) {
    const ph = (legFrame / ROLL_LEGS) * Math.PI * 2 + (side > 0 ? 0 : Math.PI);
    const at = (a: number): V3 => [Math.cos(a) * 10 - 2, cy + Math.sin(a) * ry, side * 3.4];
    const foot = at(ph);
    m.chain(fur, [-2, cy + 4.4, side * 2.6], [foot[0] * 0.55, (foot[1] + cy + 4.4) / 2 + 0.5, side * 3], 2, 1.4);
    m.ball(cuff, [foot[0] - 1, foot[1] + 1.8, side * 3.4], 2);
    m.ball(RED_SHOE, [foot[0] + 0.5, foot[1] - 0.6, side * 3.4], [4.6, 2.5, 2.7]);
    m.ball(toe, [foot[0] + 3, foot[1] - 0.9, side * 3.4], [2.4, 2, 2.4]);
    m.ball(WHITE, [foot[0] + 0.6, foot[1] - 0.2, side * 3.4], [1, 2.5, 2.9]);
    for (let k = 1; k <= 22; k++) {
      const p = at(ph + 0.4 + k * 0.1);
      m.ball(k < 9 ? BLUR_HOT : BLUR, [p[0], p[1] - 1, p[2]], [1.7, 1.5 - k * 0.025, 2 - k * 0.045], k > 1);
    }
  }
}

/** Super Sonic non corre: vola con le gambe tese all'indietro, che dondolano appena. */
function superLegs(m: Model, legFrame: number): void {
  for (const side of [1, -1] as const) {
    const sway = Math.sin((legFrame / ROLL_LEGS) * Math.PI * 2) * side;
    const foot: V3 = [-13 - side * 2, -11.5 + sway, side * 3.6];
    m.chain(BLUE, [-4, -8, side * 2.4], foot, 2.2, 1.6);
    m.ball(WHITE, [foot[0] - 0.5, foot[1] - 0.4, foot[2]], 2.4);
    m.ball(RED_SHOE, [foot[0] - 3.4, foot[1] - 1.6, foot[2]], [4.4, 2.9, 2.7]);
    m.ball(WHITE, [foot[0] - 3, foot[1] - 1.4, foot[2]], [1, 3, 2.9]);
  }
}

function sonic(legFrame: number, isSuper = false): Model {
  const m = new Model();
  if (isSuper) superLegs(m, legFrame);
  else legs(m, legFrame, BLUE, RED_SHOE, WHITE);
  m.ball(BLUE, [-2, -5, 0], [5, 5.5, 4.8]);
  m.ball(SKIN, [0.6, -5.4, 0], [3.6, 4.4, 3.8]);
  m.chain(BLUE, [-6, -7, 0], [-10, -5.5, 0], 1.6, 0.6);
  for (const s of [1, -1]) {
    m.chain(SKIN, [-1, -2.5, s * 4.6], [-8, -4.5, s * 7], 1.4, 1.2);
    m.ball(GLOVE, [-10, -5, s * 7.4], [3, 2.7, 2.7]);
  }
  if (isSuper) {
    // Aculei alzati: la cresta punta in alto e indietro, sotto ce ne sono di più corti
    m.chain(BLUE, [0, 11, 0], [-12, 21.5, 0], 5.4, 0.6, -1.2);
    m.chain(BLUE, [-3, 8, 0], [-17, 13, 0], 5.8, 0.6, -0.8);
    m.chain(BLUE, [-3, 3.5, 0], [-16, 4, 0], 5.4, 0.6);
    m.chain(BLUE, [-2, 0, 0], [-12, -3.5, 0], 4.4, 0.6);
    for (const s of [1, -1]) {
      m.chain(BLUE, [-1, 9.5, s * 4], [-12, 17, s * 9], 4.8, 0.6, -0.8);
      m.chain(BLUE, [-2, 4.5, s * 4.4], [-14, 7.5, s * 10], 4.6, 0.6);
    }
  } else {
    // Aculei: tre grandi in fila, due coppie ai lati, due piccoli sulla schiena
    m.chain(BLUE, [-2, 10, 0], [-15, 13, 0], 6, 0.6, -1);
    m.chain(BLUE, [-3, 6, 0], [-18, 5, 0], 6.4, 0.6);
    m.chain(BLUE, [-2, 2, 0], [-14, -3, 0], 5.6, 0.6);
    for (const s of [1, -1]) {
      m.chain(BLUE, [-2, 8, s * 4], [-14, 9, s * 9], 5, 0.6);
      m.chain(BLUE, [-2, 3.5, s * 4], [-14, 0.5, s * 8], 4.8, 0.6);
    }
  }
  m.ball(BLUE, [1.6, 6.4, 0], [8.6, 8.2, 8.2]);
  m.ball(SKIN, [7.6, 1.6, 0], [5, 2.8, 5.4]);
  m.ball(WHITE, [7.6, 6.4, 3.4], [3.6, 4.4, 4.4]);
  m.ball(WHITE, [7.6, 6.4, -3.4], [3.6, 4.4, 4.4], true);
  m.ball(BLACK, [10, 6.2, 5.2], [1.6, 2.8, 3]);
  m.ball(BLACK, [10, 6.2, -5.2], [1.6, 2.8, 3]);
  m.ball(BLACK, [13.2, 4, 0], [1.7, 1.4, 1.5]);
  for (const s of [1, -1]) {
    m.chain(BLUE, [1, 12, s * 5], [0, 16.5, s * 6.6], 2.8, 0.7);
    m.ball(SKIN, [2, 13, s * 6.8], [1.4, 2, 1.4]);
  }
  return m;
}

function tails(legFrame: number): Model {
  const m = new Model();
  legs(m, legFrame, ORANGE, RED_SHOE, WHITE, -8.8, 3.6);
  m.ball(ORANGE, [-2, -3, 0], [4.8, 4.6, 4.6]);
  m.ball(WHITE, [0.8, -3, 0], [3.6, 4, 3.6]);
  for (const s of [1, -1]) {
    m.chain(ORANGE, [-1, -1, s * 4.4], [-4, -4, s * 6.4], 1.4, 1.3);
    m.ball(GLOVE, [-3, -5, s * 6.8], [2.6, 2.4, 2.4]);
    // Le due code: grosse a metà, con la punta bianca, che oscillano con la corsa
    const wag = Math.sin((legFrame / ROLL_LEGS) * Math.PI * 2) * 2 * s;
    const mid: V3 = [-15, -3 + wag, s * 4.5];
    const tip: V3 = [-24, wag * 1.6, s * 7];
    m.chain(ORANGE, [-5, -5, s * 1], mid, 1.6, 4.2);
    m.chain(ORANGE, mid, [-19, -1.8 + wag * 1.2, s * 5.6], 4.2, 3.4, 0, true);
    m.chain(WHITE, [-20, -1.4 + wag * 1.3, s * 5.9], tip, 3, 0.7);
  }
  m.ball(ORANGE, [1.5, 5, 0], [8, 7.6, 8]);
  for (const s of [1, -1]) {
    m.ball(WHITE, [6, 2, s * 4.6], [4, 3, 3.4]);
    m.ball(WHITE, [6.6, 5.6, s * 3.2], [3.2, 3.8, 4]);
    m.ball(BLACK, [8.6, 5.4, s * 5], [1.5, 2.5, 2.7]);
    m.chain(ORANGE, [0, 9.5, s * 5], [-2, 16, s * 7], 3.6, 0.8);
    m.ball(WHITE, [1.2, 11.5, s * 7], [1.3, 2.2, 1.4]);
  }
  m.ball(WHITE, [8.4, 1.6, 0], [4.2, 2.4, 3.4]);
  m.ball(BLACK, [12.6, 3, 0], [1.5, 1.2, 1.3]);
  for (const s of [1, 0, -1]) m.chain(ORANGE, [3, 12, s * 1.4], [7, 15.5, s * 3], 1.4, 0.5);
  return m;
}

function knuckles(legFrame: number): Model {
  const m = new Model();
  legs(m, legFrame, CRIMSON, GOLD_TOE, GREEN);
  m.ball(CRIMSON, [-2, -5, 0], [5.2, 5.6, 5.2]);
  m.ball(WHITE, [1.6, -2.8, 0], [3, 1.8, 4]);
  m.chain(CRIMSON, [-6, -8, 0], [-12, -7, 0], 1.8, 0.6);
  for (const s of [1, -1]) {
    m.chain(CRIMSON, [0, -2.5, s * 5], [5, -5, s * 7], 1.8, 1.6);
    m.ball(GLOVE, [7, -5.4, s * 7.4], [3.8, 3.4, 3.2]);
    m.ball(GLOVE, [10.6, -5, s * 6.4], 1.1);
    m.ball(GLOVE, [10.4, -5, s * 8.8], 1.1);
  }
  // Ciocche: partono dalla fronte, passano sopra la testa e cadono all'indietro
  for (const [z, len, y1] of [
    [0, 13, 3],
    [3.8, 14, 0],
    [-3.8, 14, 0],
    [7, 12, -4],
    [-7, 12, -4],
  ] as const) {
    const top: V3 = [-1, 10.4 - Math.abs(z) * 0.55, z * 1.05];
    m.chain(CRIMSON, [6.5, 10 - Math.abs(z) * 0.55, z * 0.8], top, 1.6, 3.3, -0.6);
    m.chain(CRIMSON, top, [-1 - len, y1, z * 1.5], 3.3, 0.9, -1.6, true);
  }
  m.ball(CRIMSON, [1.6, 5.4, 0], [8.2, 7.4, 7.8]);
  m.ball(SKIN, [8.4, 1.8, 0], [5, 2.8, 4.8]);
  for (const s of [1, -1]) {
    m.ball(WHITE, [7.4, 5.6, s * 3.4], [3.2, 3.2, 4]);
    m.ball(BLACK, [9.6, 5.4, s * 5], [1.5, 2, 2.7]);
  }
  m.ball(BLACK, [13.6, 3.4, 0], [1.6, 1.2, 1.4]);
  return m;
}

/** Chi gira: gli eroi, e Super Sonic con gli aculei alzati (i suoi ori li mette chi disegna). */
export type RollHero = CharacterId | 'sonic_super';

const BUILDERS: Record<RollHero, (legFrame: number) => Model> = {
  sonic: (leg) => sonic(leg),
  sonic_super: (leg) => {
    const m = sonic(leg, true);
    // In volo sta proteso in avanti, come nel suo sprite
    m.shift(4);
    return m;
  },
  tails,
  knuckles,
};

/**
 * Un disegno del giro come righe di colori (null = vuoto). La luce sta un po' sopra la testa dell'eroe, come negli
 * sprite che girano nei loop, e un po' dalla parte di chi guarda.
 */
export function rollFramePixels(character: RollHero, step: number, legFrame: number): (string | null)[][] {
  const { w: W, h: H, ox, oy } = ROLL_FRAME;
  const th = (step / ROLL_STEPS) * Math.PI * 2;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const depth = new Float64Array(W * H).fill(-Infinity);
  const tone = new Int8Array(W * H).fill(-1);
  const owner: (Blob | null)[] = new Array<Blob | null>(W * H).fill(null);
  // Luce in coordinate dell'eroe: dall'alto e, di più, dalla parte di chi guarda (0, sin, cos)
  const lx = 0.12;
  const ly = 0.36 + 0.72 * s;
  const lz = 0.72 * c;
  for (const b of BUILDERS[character](legFrame).blobs) {
    const [bx, by, bz] = b.c;
    const [ra, rb, rc] = b.r;
    // Centro sullo schermo (y in su) e profondità
    const cy = by * c - bz * s;
    const cz = by * s + bz * c;
    const ry = Math.hypot(rb * c, rc * s);
    for (let py = Math.max(0, Math.floor(oy - cy - ry)); py <= Math.min(H - 1, Math.ceil(oy - cy + ry)); py++) {
      for (let px = Math.max(0, Math.floor(ox + bx - ra)); px <= Math.min(W - 1, Math.ceil(ox + bx + ra)); px++) {
        const X = (px + 0.5 - ox - bx) / ra;
        const Y = oy - py - 0.5 - cy;
        // Punto (y, z) dell'eroe = Y·(c, −s) + t·(s, c), dentro l'ellissoide: un'equazione di secondo grado in t
        const A = (s / rb) ** 2 + (c / rc) ** 2;
        const B = Y * c * s * (1 / rb ** 2 - 1 / rc ** 2);
        const C = X * X + (Y * c / rb) ** 2 + (Y * s / rc) ** 2 - 1;
        const disc = B * B - A * C;
        if (disc < 0) continue;
        const t = (-B + Math.sqrt(disc)) / A;
        const z = cz + t;
        const i = py * W + px;
        if (z <= depth[i]) continue;
        depth[i] = z;
        owner[i] = b;
        const nx = X / ra;
        const ny = (Y * c + t * s) / rb ** 2;
        const nz = (-Y * s + t * c) / rc ** 2;
        const lit = (nx * lx + ny * ly + nz * lz) / Math.sqrt(nx * nx + ny * ny + nz * nz);
        tone[i] = lit > 0.9 ? 3 : lit > 0.3 ? 2 : lit > 0.02 ? 1 : 0;
      }
    }
  }
  /** Il pixel `i` confina col vuoto o con un altro pezzo che gli sta davanti. */
  const behind = (i: number, j: number): boolean => {
    const o = owner[j];
    return !o || (o.part !== owner[i]!.part && depth[j] > depth[i] + 1.2);
  };
  const rows: (string | null)[][] = [];
  for (let y = 0; y < H; y++) {
    const row: (string | null)[] = [];
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const b = owner[i];
      if (!b) {
        row.push(null);
        continue;
      }
      // Contorno: il bordo della figura, e dove un altro pezzo passa davanti con uno stacco
      const edge =
        x === 0 || x === W - 1 || y === 0 || y === H - 1 || behind(i, i - 1) || behind(i, i + 1) || behind(i, i - W) || behind(i, i + W);
      row.push(b.tones[edge ? 0 : tone[i]]);
    }
    rows.push(row);
  }
  return rows;
}

/** Come si disegna chi gira: il passo del giro (`ROLL_STEPS / 2` capovolto) e il disegno della corsa. */
export interface RollView {
  step: number;
  leg: number;
}

type Posed = Pick<Player, 'dead' | 'hurt' | 'rolling' | 'jumping' | 'spindashing' | 'flying' | 'superFlying' | 'gliding' | 'climbing' | 'visualAngle' | 'rollAngle' | 'ysp' | 'facing'>;

const inBall = (p: Posed): boolean => p.rolling || p.jumping || p.spindashing;

/** Di quanto si disegna inclinato l'eroe, in radianti: pendenze e loop, o il volo di Super Sonic. La palla no. */
export function heroTilt(p: Posed): number {
  if (p.dead) return 0;
  if (p.superFlying) return Math.max(-0.34, Math.min(0.34, p.ysp * 0.055)) * p.facing;
  if (inBall(p) || p.hurt || p.flying || p.gliding || p.climbing) return 0;
  return p.visualAngle > 8 && p.visualAngle < 248 ? -byteAngleToRad(p.visualAngle) : 0;
}

/** Quanto è girato attorno all'asse del cavatappi, in radianti: la palla da ogni lato è la stessa. */
export function heroRoll(p: Posed): number {
  return p.dead || inBall(p) ? 0 : p.rollAngle;
}

/** Il passo del giro più vicino a `rollAngle`: 0 è dritto. */
export function rollStep(rollAngle: number): number {
  const turn = rollAngle / (Math.PI * 2);
  return Math.round((turn - Math.floor(turn)) * ROLL_STEPS) % ROLL_STEPS;
}

/**
 * Il disegno per un giro di `rollAngle`, o null quando serve lo sprite: l'eroe non gira, è poco inclinato, o non sta
 * correndo (una frenata, per esempio).
 */
export function rollView(rollAngle: number, sprite: string, frame: number, frameCount: number): RollView | null {
  const step = rollStep(rollAngle);
  if (Math.min(step, ROLL_STEPS - step) <= ROLL_SPRITE_STEPS || !/_(walk|run|dash)(_super)?$/.test(sprite)) return null;
  const count = Math.max(1, frameCount);
  return { step, leg: Math.floor((((Math.floor(frame) % count) + count) % count) * (ROLL_LEGS / count)) };
}

/** Per gli sprite, che non si disegnano girati: quanto schiacciarli in verticale (negativo: capovolti). Quasi dritto, niente. */
export function rollScale(rollAngle: number): number {
  return rollStep(rollAngle) === 0 ? 1 : Math.cos(rollAngle);
}

/** Lo sprite di un passo del giro (`ROLL_LEGS` fotogrammi), preparato la prima volta che serve. */
export function rollSprite(atlas: CanvasSpriteSink & { get(name: string): unknown }, character: RollHero, step: number): string {
  const name = `spr_${character}_roll_${step}`;
  if (atlas.get(name) || typeof document === 'undefined') return name;
  const F = ROLL_FRAME;
  const canvas = document.createElement('canvas');
  canvas.width = F.w * ROLL_LEGS;
  canvas.height = F.h;
  const ctx = canvas.getContext('2d')!;
  for (let leg = 0; leg < ROLL_LEGS; leg++) {
    rollFramePixels(character, step, leg).forEach((row, y) => {
      for (let x = 0; x < F.w; x++) {
        const col = row[x];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(leg * F.w + x, y, 1, 1);
      }
    });
  }
  atlas.registerCanvas(name, canvas, F.ox, F.oy, ROLL_LEGS);
  return name;
}
