/**
 * Il boss finale, l'Eggmobile Omega (Orbital Fortress Act 2): un telaio da guerra originale attorno alla navicella.
 * Dietro: la cresta a punte, le due gondole dei motori con i bracci che stringono lo scafo e, nella fase 2, le ali a
 * lame con il bordo acceso. Davanti: la mascella corazzata con l'occhio del reattore al centro (da lì parte il laser) e i
 * due cannoni dei missili. Cabina e pilota restano scoperti.
 *
 * Gli sprite si costruiscono una volta su una griglia di caratteri (forme piene, poi contorno e ombre automatici) e si
 * disegnano con `drawPixelSprite`: pixel interi, una tavolozza di 12 tinte. Il bagliore del reattore cambia tavolozza
 * (con `blinkOn`), il colpo la rende bianca (con `hitFlashOn`), la sconfitta spegne le luci.
 */
import { blinkOn, hitFlashOn } from '../game/accessibility';
import type { BossObj } from '../game/objects';
import { Palette, SpriteRows, drawPixelSprite } from './pixelSprite';

type Ctx = CanvasRenderingContext2D;

/** Griglia di caratteri per costruire uno sprite: '.' è vuoto. */
class Grid {
  readonly c: string[][];
  constructor(readonly w: number, readonly h: number) {
    this.c = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  }
  set(x: number, y: number, ch: string): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y][x] = ch;
  }
  get(x: number, y: number): string {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.c[y][x] : '.';
  }
  rect(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, ch);
    return this;
  }
  /** Poligono pieno: i pixel il cui centro cade dentro. */
  poly(pts: ReadonlyArray<readonly [number, number]>, ch: string): this {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, ch);
      }
    }
    return this;
  }
  /** Ombre: un pixel `base` con il vuoto sopra diventa `light`, con il vuoto sotto diventa `dark`. */
  shade(base: string, light: string, dark: string): this {
    const empty = (x: number, y: number) => this.get(x, y) === '.';
    const next = this.c.map((r) => [...r]);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.c[y][x] !== base) continue;
        if (empty(x, y - 1)) next[y][x] = light;
        else if (empty(x, y + 1)) next[y][x] = dark;
      }
    }
    this.c.splice(0, this.h, ...next);
    return this;
  }
  /** Contorno scuro attorno a tutto ciò che è pieno (4 vicini). */
  outline(ch = 'K'): this {
    const next = this.c.map((r) => [...r]);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.c[y][x] !== '.') continue;
        const near = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)];
        if (near.some((n) => n !== '.' && n !== ch)) next[y][x] = ch;
      }
    }
    this.c.splice(0, this.h, ...next);
    return this;
  }
  /** Copia la metà sinistra sulla destra, allo specchio. */
  mirror(): this {
    for (const row of this.c) for (let x = 0; x < this.w / 2; x++) row[this.w - 1 - x] = row[x];
    return this;
  }
  rows(): SpriteRows {
    return this.c.map((r) => r.join(''));
  }
}

/** Centro dell'arco della cresta nello sprite (in basso al centro). */
const CREST_W = 124;
const CREST_H = 60;
const CREST_CX = 62;
const CREST_CY = 56;

/**
 * La cresta: un arco corazzato dietro la navicella, da una gondola all'altra, con cinque punte a raggiera e il filo
 * d'oro sul bordo interno (124×60).
 */
function crest(): SpriteRows {
  const g = new Grid(CREST_W, CREST_H);
  const ell = (x: number, y: number, a: number, b: number) => ((x - CREST_CX) / a) ** 2 + ((y - CREST_CY) / b) ** 2;
  for (let y = 0; y < CREST_H; y++) {
    for (let x = 0; x < CREST_W; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      if (py > CREST_CY - 2 || ell(px, py, 58, 46) > 1) continue;
      const inner = ell(px, py, 47, 35);
      if (inner < 1) continue;
      g.set(x, y, inner < 1.12 ? 'G' : 'R');
    }
  }
  // Le punte: base sull'arco esterno, punta 13 px più in fuori (90° in alto, poi 58° e 28° per lato)
  for (const deg of [90, 58, 122, 28, 152]) {
    const t = (deg * Math.PI) / 180;
    const at = (r: number, d: number) => {
      const u = t + (d * Math.PI) / 180;
      return [CREST_CX + Math.cos(u) * 58 * r, CREST_CY - Math.sin(u) * 46 * r] as const;
    };
    const len = deg === 90 ? 1.2 : 1.17;
    g.poly([at(0.96, -7), at(len, 0), at(0.96, 7)], deg === 90 ? 'r' : 'R');
  }
  // Rivetti a metà dell'arco, la presa d'aria accesa in cima; poi la metà sinistra si specchia (pixel identici)
  for (const deg of [16, 40, 74, 106, 140, 164]) {
    const t = (deg * Math.PI) / 180;
    g.set(Math.round(CREST_CX + Math.cos(t) * 53), Math.round(CREST_CY - Math.sin(t) * 41), 'w');
  }
  g.rect(56, 14, 12, 2, 'E');
  g.mirror();
  g.shade('R', 'r', 'D').shade('r', 'H', 'R');
  return g.outline().rows();
}

/** Una gondola del motore, quella di sinistra (24×36); il braccio a destra stringe lo scafo. */
function nacelle(): SpriteRows {
  const g = new Grid(24, 36);
  g.poly([[4, 4], [8, 1], [16, 1], [20, 4], [20, 31], [16, 34], [8, 34], [4, 31]], 's');
  g.rect(4, 7, 17, 2, 'S');
  g.rect(4, 27, 17, 2, 'S');
  g.rect(4, 10, 7, 15, 'R');
  g.rect(4, 9, 17, 1, 'G');
  g.rect(4, 25, 17, 1, 'G');
  g.rect(14, 13, 3, 8, 'E');
  g.rect(15, 15, 1, 4, 'e');
  g.rect(8, 32, 8, 2, 'E');
  g.rect(20, 14, 4, 7, 'S');
  g.shade('s', 'w', 'S').shade('R', 'r', 'D');
  return g.outline().rows();
}

/** La mascella sotto lo scafo: piastra a trapezio, occhio del reattore al centro, due cannoni (80×24). */
function jaw(): SpriteRows {
  const g = new Grid(80, 24);
  g.poly([[4, 1], [40, 1], [40, 15], [14, 15]], 'R');
  g.poly([[14, 15], [40, 15], [40, 19], [21, 19]], 'S');
  g.rect(5, 2, 35, 1, 'G');
  g.rect(17, 15, 7, 8, 's');
  g.rect(18, 21, 5, 2, 'E');
  for (const x of [10, 20, 30]) g.set(x, 5, 'w');
  g.mirror();
  g.shade('R', 'r', 'D').shade('s', 'w', 'S');
  // L'occhio del reattore, dopo le ombre: un anello d'acciaio e il nucleo acceso
  g.rect(34, 5, 12, 9, 'K').rect(35, 6, 10, 7, 'S').rect(36, 7, 8, 5, 'E').rect(38, 8, 4, 3, 'e');
  return g.outline().rows();
}

/** Un'ala a lame della fase 2, quella di sinistra (56×44): tre lame a ventaglio con il bordo acceso. */
function wing(): SpriteRows {
  const g = new Grid(56, 44);
  g.poly([[55, 12], [30, 3], [3, 0], [24, 11], [55, 21]], 'R');
  g.poly([[55, 17], [28, 15], [1, 22], [28, 28], [55, 27]], 'R');
  g.poly([[55, 23], [24, 33], [3, 43], [30, 41], [55, 32]], 'R');
  g.shade('R', 'E', 'D');
  // La nervatura di ogni lama
  for (const [x0, y0, x1, y1] of [[50, 16, 12, 4], [50, 22, 8, 22], [50, 28, 12, 40]] as const) {
    for (let i = 0; i <= 40; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / 40);
      const y = Math.round(y0 + ((y1 - y0) * i) / 40);
      if (g.get(x, y) === 'R') g.set(x, y, 'r');
    }
  }
  g.rect(46, 13, 10, 18, 's').rect(48, 16, 6, 12, 'S').rect(50, 20, 2, 4, 'e');
  g.shade('s', 'w', 'S');
  return g.outline().rows();
}

const BASE: Palette = {
  K: '#0a0810',
  D: '#4a0e16',
  R: '#8c1c28',
  r: '#c8343c',
  H: '#f06060',
  S: '#343c50',
  s: '#6c7488',
  w: '#c0c8dc',
  G: '#f8c020',
  E: '#ff3020',
  e: '#ffd860',
};

/** Tavolozze: luci normali, luci al massimo (alternate con blinkOn), reattore che carica il laser, colpo, luci spente. */
export const OMEGA_PALETTES: Readonly<Record<'base' | 'pulse' | 'charge' | 'flash' | 'dead', Palette>> = {
  base: BASE,
  pulse: { ...BASE, E: '#ff7a28', e: '#ffffff' },
  charge: { ...BASE, E: '#ffffff', e: '#ff3020' },
  flash: Object.fromEntries(Object.keys(BASE).map((k) => [k, k === 'K' ? BASE.K : '#ffffff'])),
  dead: { ...BASE, E: '#3a1418', e: '#5a2428', G: '#a87818' },
};

/** Gli sprite del boss finale, per il disegno e per i test. */
export const OMEGA_SPRITES: ReadonlyArray<{ name: string; rows: SpriteRows }> = [
  { name: 'cresta', rows: crest() },
  { name: 'gondola', rows: nacelle() },
  { name: 'mascella', rows: jaw() },
  { name: 'ala', rows: wing() },
];
const [CREST, NACELLE, JAW, WING] = OMEGA_SPRITES.map((s) => s.rows);

function paletteFor(b: BossObj, tick: number, charging: boolean): keyof typeof OMEGA_PALETTES {
  if (b.state === 'dying' || b.state === 'defeated') return 'dead';
  if (hitFlashOn(b.hurtTimer, tick)) return 'flash';
  if (charging) return blinkOn(tick, 4, 2) ? 'charge' : 'pulse';
  return blinkOn(tick, b.enraged ? 12 : 24, b.enraged ? 6 : 12) ? 'pulse' : 'base';
}

/** Dietro la navicella: ali (fase 2), cresta, gondole. */
export function drawOmegaBack(ctx: Ctx, b: BossObj, bx: number, by: number, tick: number): void {
  const pal = paletteFor(b, tick, false);
  const P = OMEGA_PALETTES[pal];
  if (b.enraged && b.state !== 'dying' && b.state !== 'defeated') {
    drawPixelSprite(ctx, `omega_wing_${pal}`, WING, P, bx - 70, by - 8);
    drawPixelSprite(ctx, `omega_wing_${pal}`, WING, P, bx + 70, by - 8, true);
  }
  // Il centro dell'arco sta 4 px sopra il centro della navicella
  drawPixelSprite(ctx, `omega_crest_${pal}`, CREST, P, bx, by - 4 - (CREST_CY - CREST_H / 2));
  drawPixelSprite(ctx, `omega_nacelle_${pal}`, NACELLE, P, bx - 53, by - 2);
  drawPixelSprite(ctx, `omega_nacelle_${pal}`, NACELLE, P, bx + 53, by - 2, true);
}

/** Davanti alla navicella: la mascella; l'occhio carica prima del laser, i cannoni prima dei missili. */
export function drawOmegaFront(ctx: Ctx, b: BossObj, bx: number, by: number, tick: number): void {
  const st = b.state === 'active' ? b.zState ?? '' : '';
  const pal = paletteFor(b, tick, st === 'laser_aim' || st === 'laser' || st === 'missiles');
  drawPixelSprite(ctx, `omega_jaw_${pal}`, JAW, OMEGA_PALETTES[pal], bx, by + 21);
}
