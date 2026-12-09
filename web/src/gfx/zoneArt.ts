/**
 * Authentic 16-bit Mega Drive / Sonic Mania procedural pixel art for Zones 4-8
 * (Frost Glacier, Verdant Jungle, Mirage Desert, Neon Metropolis, Orbital Fortress).
 *
 * Craft principles:
 * - True hue-shifted 16-bit palettes (cool deep shadows, warm vibrant highlights)
 * - Asymmetric Mega Drive tile patterns with 2-3px bevels & ordered Bayer dithering (no random speckle)
 * - Sculpted walkable surface strips with 1px dark outlines & opaque pixel drop-shadows
 * - 3 seamless parallax bands per biome (far, mid, near) + true Act 2 variants (no muddy CSS filters)
 */
import type { CanvasSpriteSink } from './foundryArt';

export type ZoneBiome = 'ice' | 'jungle' | 'desert' | 'neon' | 'fortress';
export const ZONE_BIOMES: readonly ZoneBiome[] = ['ice', 'jungle', 'desert', 'neon', 'fortress'];

type Ctx = CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function wrapPx(ctx: Ctx, w: number, x: number, y: number, ww: number, hh: number, color: string): void {
  for (const o of [0, -w, w]) px(ctx, x + o, y, ww, hh, color);
}

/** Deterministic PRNG (mulberry32) so generated pixel art is identical on every load. */
function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ordered 2x2 Mega Drive Bayer dither fill between colorA and colorB. */
function ditherRect(ctx: Ctx, x: number, y: number, w: number, h: number, colorA: string, colorB: string): void {
  px(ctx, x, y, w, h, colorA);
  ctx.fillStyle = colorB;
  for (let yy = 0; yy < h; yy++) {
    for (let xx = (yy & 1); xx < w; xx += 2) {
      ctx.fillRect(Math.floor(x + xx), Math.floor(y + yy), 1, 1);
    }
  }
}

/** Hue-shifted 16-bit palette of one biome. */
export interface ZonePalette {
  mortar: string;
  block: string;
  blockHi: string;
  blockMid: string;
  blockLo: string;
  blockDeep: string;
  accent: string;
  accentHi: string;
  accentLo: string;
  /** Surface strip rows from the top edge down. */
  surface: string[];
  surfaceShade: string;
  /** Thumbnail / fallback colours. */
  sky: [string, string];
  skyNight: [string, string];
  ground: string;
}

export const ZONE_PALETTES: Record<ZoneBiome, ZonePalette> = {
  // Frost Glacier: crisp cyan-white -> glacier aqua -> cobalt -> deep indigo shadow
  ice: {
    mortar: '#0c1038',
    block: '#3070c8',
    blockHi: '#b8f4ff',
    blockMid: '#58a8e8',
    blockLo: '#204098',
    blockDeep: '#142060',
    accent: '#48f0ff',
    accentHi: '#ffffff',
    accentLo: '#2448a8',
    surface: ['#182868', '#ffffff', '#e4fbff', '#b8ecff', '#78ccf8', '#4498e0', '#245cb0'],
    surfaceShade: '#142060',
    sky: ['#1848c8', '#b8f0ff'],
    skyNight: ['#040620', '#182468'],
    ground: '#285cb0',
  },
  // Verdant Jungle: golden lime -> lush emerald -> deep teal moss; warm umber -> plum-brown soil
  jungle: {
    mortar: '#140814',
    block: '#6c3c1c',
    blockHi: '#b47438',
    blockMid: '#8a5026',
    blockLo: '#401e18',
    blockDeep: '#241016',
    accent: '#28b030',
    accentHi: '#9cf438',
    accentLo: '#105c38',
    surface: ['#0c2818', '#a0f438', '#58dc2c', '#28b030', '#148034', '#0e5434', '#3a1c14'],
    surfaceShade: '#180c14',
    sky: ['#1478d8', '#b0f4d0'],
    skyNight: ['#020814', '#0c2c34'],
    ground: '#145830',
  },
  // Mirage Desert: sunlit cream -> golden ochre -> burnt terracotta -> deep plum shadow + turquoise lapis
  desert: {
    mortar: '#381424',
    block: '#d88c30',
    blockHi: '#ffe898',
    blockMid: '#f0b44c',
    blockLo: '#9c481c',
    blockDeep: '#5c2024',
    accent: '#20b8b8',
    accentHi: '#80fff0',
    accentLo: '#106078',
    surface: ['#542024', '#fff8c4', '#ffe484', '#f4be4c', '#dc8c2c', '#b45c1c', '#742c20'],
    surfaceShade: '#401624',
    sky: ['#1c60d8', '#ffe498'],
    skyNight: ['#140834', '#d85040'],
    ground: '#c87c28',
  },
  // Neon Metropolis: midnight indigo -> royal slate -> chrome violet + sizzling magenta & electric cyan
  neon: {
    mortar: '#060410',
    block: '#201844',
    blockHi: '#6858a8',
    blockMid: '#362a6c',
    blockLo: '#120c2c',
    blockDeep: '#0a061c',
    accent: '#ff24a4',
    accentHi: '#24f4ff',
    accentLo: '#ffe030',
    surface: ['#080418', '#b0a8e0', '#5c5098', '#24f4ff', '#d8ffff', '#ff24a4', '#181038'],
    surfaceShade: '#060410',
    sky: ['#0c0424', '#6c146c'],
    skyNight: ['#02010c', '#180c44'],
    ground: '#161038',
  },
  // Orbital Fortress: gleaming titanium -> blue gunmetal -> dark steel + crimson core & cyan energy
  fortress: {
    mortar: '#080c18',
    block: '#44546c',
    blockHi: '#b4c8e0',
    blockMid: '#6c809c',
    blockLo: '#243044',
    blockDeep: '#121828',
    accent: '#ff2838',
    accentHi: '#38ecff',
    accentLo: '#f8c020',
    surface: ['#0a101c', '#d8e8f8', '#98aec8', '#5c708c', '#38ecff', '#1c78a8', '#1e2838'],
    surfaceShade: '#080c18',
    sky: ['#00020c', '#0c1c4c'],
    skyNight: ['#080008', '#480814'],
    ground: '#283448',
  },
};

function bevelBlock(ctx: Ctx, P: ZonePalette, x: number, y: number, w: number, h: number, thick = 2): void {
  px(ctx, x + 1, y + 1, w - 1, h - 1, P.block);
  // Subtle ordered dither gradient in lower third
  ditherRect(ctx, x + 2, y + h - 5, w - 3, 3, P.block, P.blockLo);
  // Crisp directional Mega Drive bevels (light top-left, deep hue-shifted bottom-right)
  px(ctx, x + 1, y + 1, w - 1, 1, P.blockHi);
  px(ctx, x + 1, y + 1, 1, h - 1, P.blockHi);
  if (thick >= 2 && w >= 12 && h >= 12) {
    px(ctx, x + 2, y + 2, w - 3, 1, P.blockMid);
    px(ctx, x + 2, y + 2, 1, h - 3, P.blockMid);
    px(ctx, x + 2, y + h - 2, w - 3, 1, P.blockLo);
    px(ctx, x + w - 2, y + 2, 1, h - 3, P.blockLo);
  }
  px(ctx, x + 1, y + h - 1, w - 1, 1, P.blockDeep);
  px(ctx, x + w - 1, y + 1, 1, h - 1, P.blockDeep);
}

function rivet(ctx: Ctx, x: number, y: number, hi: string, lo: string): void {
  px(ctx, x, y, 2, 2, hi);
  px(ctx, x + 1, y + 1, 1, 1, lo);
}

// ---------------------------------------------------------------------------
// Ground texture (128x128, seamless 16-bit Mega Drive tile patterns)
// ---------------------------------------------------------------------------
// Il terreno si fa in due tempi: prima il piano (dove va ogni blocco, di che tipo), poi il disegno.
// Regole del piano, perché la texture ripetuta non si legga come carta da parati:
// - murature (ghiaccio, giungla, deserto): file sfalsate con larghezze miste, mai tutte uguali;
//   i giunti verticali di file vicine non si allineano (almeno 8 px, quando si può 16); un blocco non è dello
//   stesso tipo del vicino di sinistra né di quelli sopra e sotto; le file a due di distanza hanno lo stesso tipo
//   al massimo sulla metà delle colonne, anche spostandole di 8 px (altrimenti si vedrebbe un motivo ogni 64 px);
//   tutto vale anche oltre il bordo della ripetizione;
// - pannelli (neon, fortezza): un quadrato latino 4x4, quindi ogni fila e ogni colonna ha un modulo
//   di ogni tipo (niente bande), due moduli vicini non sono mai uguali e nessun modulo sta tutto su una
//   diagonale della ripetizione (si leggerebbero strisce oblique).
// Ogni blocco ha il suo seme: la copia di un blocco a cavallo del bordo destro, che rientra a sinistra,
// è identica all'originale. Ogni blocco disegna solo dentro il suo rettangolo e non tocca la cornice scura.

/** Disegna `draw(x)` e, se il blocco esce dai 128 px a destra, anche la sua copia che rientra a sinistra. */
function wrapped(x: number, w: number, draw: (x: number) => void): void {
  draw(x);
  if (x + w > 128) draw(x - 128);
}

/** Distanza fra due posizioni sulla texture che si ripete ogni 128 px. */
function wrapDist(a: number, b: number): number {
  const d = (((a - b) % 128) + 128) % 128;
  return Math.min(d, 128 - d);
}

/** Quanti px orizzontali hanno in comune due blocchi, sulla texture che si ripete. */
function wrapOverlap(x0: number, w0: number, x1: number, w1: number): number {
  let best = 0;
  for (const o of [-128, 0, 128]) best = Math.max(best, Math.min(x0 + w0, x1 + o + w1) - Math.max(x0, x1 + o));
  return best;
}

/** Mescola un array con il generatore dato (Fisher-Yates). */
function shuffled<T>(items: readonly T[], r: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Larghezze dei blocchi di una fila: pezzi presi da `choices` che sommano esattamente a 128. */
function rowWidths(r: () => number, choices: readonly number[]): number[] {
  const min = Math.min(...choices);
  const out: number[] = [];
  let left = 128;
  while (left > 0) {
    const fit = choices.filter((c) => c <= left && (c === left || left - c >= min));
    const w = fit.length > 0 ? fit[Math.floor(r() * fit.length)] : left;
    out.push(w);
    left -= w;
  }
  return out;
}

/** Spigolo scheggiato nell'angolo `corner` (0 alto-sx, 1 alto-dx, 2 basso-sx, 3 basso-dx). */
function chip(ctx: Ctx, P: ZonePalette, x: number, y: number, w: number, h: number, corner: number, size: number): void {
  const right = corner === 1 || corner === 3;
  const bottom = corner >= 2;
  // La faccia scheggiata guarda verso l'angolo: in alto a sinistra prende la luce, in basso a destra è in ombra.
  const edge = [P.blockHi, P.blockMid, P.blockLo, P.blockDeep][corner];
  for (let k = 0; k < size; k++) {
    const len = size - k;
    const yy = bottom ? y + h - 1 - k : y + 1 + k;
    const x0 = right ? x + w - len : x + 1;
    px(ctx, x0, yy, len, 1, P.mortar);
    px(ctx, right ? x0 - 1 : x0 + len, yy, 1, 1, edge);
  }
}

/**
 * Crepa sottile fra minX e maxX: scende in diagonale con qualche scatto, sempre dalla stessa parte e senza
 * rametti (le S e i rametti la facevano sembrare una lettera). Il labbro di destra prende la luce.
 */
function crack(ctx: Ctx, r: () => number, x: number, y: number, len: number, minX: number, maxX: number, dark: string, lit: string): void {
  const dir = r() < 0.5 ? -1 : 1;
  let cx = x;
  for (let i = 0; i < len; i++) {
    px(ctx, cx + 1, y + i, 1, 1, lit);
    px(ctx, cx, y + i, 1, 1, dark);
    if (r() < 0.45) cx = Math.max(minX, Math.min(maxX, cx + dir));
  }
}

/** Solchi incisi: prima tutti i bordi chiari (sotto e a destra), poi il fondo scuro, così non si coprono a vicenda. */
function carve(ctx: Ctx, P: ZonePalette, x: number, y: number, segs: readonly (readonly [number, number, number, number])[]): void {
  for (const [sx, sy, w, h] of segs) px(ctx, x + sx + 1, y + sy + 1, w, h, P.blockHi);
  for (const [sx, sy, w, h] of segs) px(ctx, x + sx, y + sy, w, h, P.blockDeep);
}

/** Sassolini incastonati: 2x2, luce sopra e ombra sotto. */
function pebbles(ctx: Ctx, P: ZonePalette, r: () => number, x: number, y: number, w: number, h: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const sx = x + 3 + Math.floor(r() * Math.max(1, w - 7));
    const sy = y + 4 + Math.floor(r() * Math.max(1, h - 9));
    px(ctx, sx, sy, 2, 1, P.blockHi);
    px(ctx, sx, sy + 1, 2, 1, P.blockLo);
  }
}

/**
 * Usura di un blocco: a volte uno spigolo scheggiato; sui blocchi lisci (`plainFace`) anche una crepa,
 * che sui blocchi con un motivo finirebbe sopra il disegno.
 */
function wear(ctx: Ctx, P: ZonePalette, r: () => number, x: number, y: number, w: number, h: number, dark: string, lit: string, plainFace: boolean): void {
  if (r() < 0.4) chip(ctx, P, x, y, w, h, Math.floor(r() * 4), 3 + Math.floor(r() * 2));
  if (plainFace && r() < 0.4 && h >= 16 && w >= 12) {
    const len = Math.min(h - 6, 5 + Math.floor(r() * 7));
    crack(ctx, r, x + 4 + Math.floor(r() * (w - 9)), y + 3, len, x + 3, x + w - 4, dark, lit);
  }
}

/** Un blocco del piano di una muratura: posizione (0-127), misura, tipo e seme del disegno. */
export interface MasonryBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: number;
  seed: number;
  /** Variante del disegno scelta dal piano (il geroglifico di un cartiglio), 0 se il tipo non ne ha. */
  variant: number;
}

/** Come si costruisce la muratura di un bioma. */
export interface MasonryStyle {
  /** Larghezze possibili dei blocchi (le ripetute pesano di più). */
  widths: readonly number[];
  /** Quanti tipi di blocco ci sono (0..kinds-1). */
  kinds: number;
  /** Il tipo `kind` sta in un blocco largo `w` che parte da `x`? */
  fits: (kind: number, x: number, w: number) => boolean;
  /** Tipi con un motivo al centro (medaglioni): due file più in là non devono averne uno nello stesso punto. */
  medallions: readonly number[];
  /** Quante varianti ha il tipo (il piano le assegna a turno, così compaiono tutte prima di ripetersi). */
  variants: (kind: number) => number;
  /** Disegna un blocco: solo dentro il rettangolo, senza toccare la colonna x e la riga y (malta). */
  draw: (ctx: Ctx, P: ZonePalette, x: number, y: number, w: number, h: number, kind: number, br: () => number, variant: number) => void;
}

const ROW_H = 32;

/**
 * Una fila di prova e i suoi difetti, dal più grave: tipi uguali a contatto, giunti allineati a quelli di una fila
 * vicina, colonne con lo stesso tipo della fila a due di distanza (contate anche spostando di 8 px), giunti a 8 px
 * invece di 16.
 */
interface RowAttempt {
  row: MasonryBlock[];
  clashes: number;
  gap: number;
  repeats: number;
}

/** true se la fila `a` è migliore di `b`. */
function betterRow(a: RowAttempt, b: RowAttempt | null): boolean {
  if (!b) return true;
  if (a.clashes !== b.clashes) return a.clashes < b.clashes;
  if (Math.min(a.gap, 8) !== Math.min(b.gap, 8)) return a.gap > b.gap;
  if (a.repeats !== b.repeats) return a.repeats < b.repeats;
  return Math.min(a.gap, 16) > Math.min(b.gap, 16);
}

/** Spostamenti con cui si confrontano due file: una copia spostata di 8 px si legge ancora come una copia. */
const NEAR_SHIFTS = [-8, 0, 8] as const;

/** Una fila di prova: sfasamento e larghezze a caso, poi i tipi, cercati fra le combinazioni. */
function masonryRowAttempt(
  r: () => number,
  style: MasonryStyle,
  y: number,
  neighbourRows: readonly MasonryBlock[][],
  farRow: readonly MasonryBlock[],
  usedBefore: readonly number[],
): RowAttempt | null {
  const shift = Math.floor(r() * 16) * 8;
  const widths = rowWidths(r, style.widths);
  if (widths.every((w) => w === widths[0])) return null;
  const xs: number[] = [];
  let x = shift;
  for (const w of widths) {
    xs.push(x % 128);
    x += w;
  }
  let gap = 128;
  for (const bx of xs) for (const n of neighbourRows) for (const o of n) gap = Math.min(gap, wrapDist(bx, o.x));
  const n = xs.length;
  const K = style.kinds;
  // Per ogni blocco: i tipi che ci stanno, quelli dei blocchi sopra e sotto (a contatto per almeno 8 px)
  // e, per ogni tipo, quante colonne avrebbe in comune con blocchi dello stesso tipo due file più in là.
  const fit = xs.map((bx, i) => {
    const ok = Array.from({ length: K }, (_, k) => k).filter((k) => style.fits(k, bx, widths[i]));
    return ok.length > 0 ? ok : [0];
  });
  const vertical = xs.map((bx, i) => {
    const s = new Set<number>();
    for (const nr of neighbourRows) for (const o of nr) if (wrapOverlap(bx, widths[i], o.x, o.w) >= 8) s.add(o.kind);
    return s;
  });
  const far = xs.map((bx, i) => {
    const cols = new Array<number>(K).fill(0);
    for (const o of farRow) for (const s of NEAR_SHIFTS) cols[o.kind] += Math.max(0, wrapOverlap(bx, widths[i], o.x + s, o.w));
    return cols;
  });
  // Ricerca fra le combinazioni di tipi (al massimo 8 blocchi): un tipo uguale a contatto costa 1000, ogni
  // colonna ripetuta due file più in là costa 1. I tipi si provano dal meno usato, così compaiono tutti.
  const start = Math.floor(r() * K);
  const used = [...usedBefore];
  const kinds = new Array<number>(n).fill(0);
  let best: number[] = fit.map((f) => f[0]);
  let bestCost = Infinity;
  let budget = 6000;
  const search = (i: number, cost: number): void => {
    if (cost >= bestCost || budget-- <= 0) return;
    if (i === n) {
      best = [...kinds];
      bestCost = cost;
      return;
    }
    const stepCost = (k: number) => {
      const touches = vertical[i].has(k) || (i > 0 && kinds[i - 1] === k) || (i === n - 1 && n > 1 && kinds[0] === k);
      return (touches ? 1000 : 0) + far[i][k];
    };
    const order = [...fit[i]].sort(
      (a, b) => stepCost(a) - stepCost(b) || used[a] - used[b] || ((a - start + K) % K) - ((b - start + K) % K),
    );
    for (const k of order) {
      const c = stepCost(k);
      kinds[i] = k;
      used[k]++;
      search(i + 1, cost + c);
      used[k]--;
      if (bestCost === 0) return;
    }
  };
  search(0, 0);
  const row = xs.map((bx, i) => ({ x: bx, y, w: widths[i], h: ROW_H, kind: best[i], seed: Math.floor(r() * 1e9), variant: 0 }));
  return { row, clashes: Math.floor(bestCost / 1000), gap, repeats: bestCost % 1000 };
}

/** File di prova per ogni fila: poche bastano, perché il piano intero si rifà (e così costa meno). */
const ROW_ATTEMPTS = 30;

/** Le 4 file di un piano di prova, ciascuna la migliore fra molte file di prova. */
function masonryRows(r: () => number, style: MasonryStyle): { rows: MasonryBlock[][]; clashes: number } {
  const rows: MasonryBlock[][] = [];
  const used = new Array<number>(style.kinds).fill(0);
  let clashes = 0;
  for (let y = 0; y < 128; y += ROW_H) {
    const last = y + ROW_H >= 128;
    const neighbourRows = [rows[rows.length - 1], last ? rows[0] : undefined].filter((n): n is MasonryBlock[] => !!n);
    let best: RowAttempt | null = null;
    for (let attempt = 0; attempt < ROW_ATTEMPTS; attempt++) {
      const a = masonryRowAttempt(r, style, y, neighbourRows, rows[rows.length - 2] ?? [], used);
      if (a && betterRow(a, best)) best = a;
      if (best && best.clashes + best.repeats === 0 && best.gap >= 16) break;
    }
    if (!best) break;
    for (const blk of best.row) used[blk.kind]++;
    clashes += best.clashes;
    rows.push(best.row);
  }
  return { rows, clashes };
}

/** Il tipo del blocco che copre la colonna x di una fila (la texture si ripete ogni 128 px). */
function kindAt(row: readonly MasonryBlock[], x: number): number {
  const xx = ((x % 128) + 128) % 128;
  for (const k of row) if ((xx - k.x + 128) % 128 < k.w) return k.kind;
  return -1;
}

/**
 * Somiglianza fra due file: la quota più alta di colonne con lo stesso tipo di blocco, confrontandole così come
 * sono e spostate di 8 px a destra e a sinistra.
 */
export function rowSimilarity(a: readonly MasonryBlock[], b: readonly MasonryBlock[]): number {
  let best = 0;
  for (const s of NEAR_SHIFTS) {
    let same = 0;
    for (let x = 0; x < 128; x++) if (kindAt(a, x) === kindAt(b, x + s)) same++;
    best = Math.max(best, same / 128);
  }
  return best;
}

/** Oltre questa somiglianza fra le file a due di distanza la texture ripete un motivo ogni 64 px. */
export const MAX_ROW_SIMILARITY = 0.5;
/** Somiglianza a cui si punta: sotto questa il piano si accetta subito. */
const TARGET_ROW_SIMILARITY = 0.4;
/** Due medaglioni a due file di distanza con i centri più vicini di così si leggono come una colonna di motivi. */
export const MEDALLION_SPACING = 12;

/**
 * Medaglioni incolonnati (centri entro MEDALLION_SPACING px, anche oltre il bordo): fra le file a due di distanza
 * quanti dello stesso tipo e quanti in tutto, poi quanti fra file vicine.
 */
function medallionsStacked(rows: readonly MasonryBlock[][], style: MasonryStyle): [number, number, number] {
  let same = 0;
  let any = 0;
  let adjacent = 0;
  const near = (a: MasonryBlock, b: MasonryBlock) =>
    style.medallions.includes(a.kind) &&
    style.medallions.includes(b.kind) &&
    wrapDist(a.x + a.w / 2, b.x + b.w / 2) <= MEDALLION_SPACING;
  for (let i = 0; i < 4; i++) {
    for (const a of rows[i]) {
      for (const b of rows[(i + 1) % 4]) if (near(a, b)) adjacent++;
      if (i >= 2) continue;
      for (const b of rows[i + 2]) {
        if (!near(a, b)) continue;
        any++;
        if (a.kind === b.kind) same++;
      }
    }
  }
  return [same, any, adjacent];
}

/** Distanza minima fra i giunti verticali di due file (anche oltre il bordo). */
function rowGap(a: readonly MasonryBlock[], b: readonly MasonryBlock[]): number {
  let gap = 128;
  for (const x of a) for (const y of b) gap = Math.min(gap, wrapDist(x.x, y.x));
  return gap;
}

/**
 * Il piano di una muratura: 4 file alte 32 px. Si rifà il piano intero e si tiene il migliore,
 * giudicato dal difetto più grave: tipi uguali a contatto, giunti allineati (meno di 8 px), file a due di distanza
 * troppo simili, tipi mancanti, medaglioni incolonnati, varianti che non fanno in tempo a comparire tutte, file
 * più simili di quanto si punta; poi, solo per scegliere fra piani imperfetti, medaglioni in file vicine e giunti
 * a meno di 16 px. Le regole che costerebbero troppi rifacimenti le garantisce il seme (MASONRY_SEEDS). Poi le varianti (i geroglifici) si assegnano a turno.
 */
function masonryLayout(r: () => number, style: MasonryStyle): MasonryBlock[] {
  let best: { rows: MasonryBlock[][]; score: number[] } | null = null;
  for (let plan = 0; plan < 200; plan++) {
    const { rows, clashes } = masonryRows(r, style);
    if (rows.length < 4) continue;
    const gaps = rows.map((row, i) => rowGap(row, rows[(i + 1) % 4]));
    const sim = Math.max(rowSimilarity(rows[0], rows[2]), rowSimilarity(rows[1], rows[3]));
    const blocks = rows.flat();
    const unused = style.kinds - new Set(blocks.map((k) => k.kind)).size;
    const [sameMedallion, anyMedallion, adjacentMedallion] = medallionsStacked(rows, style);
    let fewVariants = 0;
    for (let k = 0; k < style.kinds; k++) fewVariants += Math.max(0, style.variants(k) - blocks.filter((b) => b.kind === k).length);
    const score = [
      clashes,
      gaps.filter((g) => g < 8).length,
      Math.max(0, sim - MAX_ROW_SIMILARITY),
      unused,
      sameMedallion,
      anyMedallion,
      fewVariants,
      Math.max(0, sim - TARGET_ROW_SIMILARITY),
      adjacentMedallion,
      gaps.filter((g) => g < 16).length,
      sim,
    ];
    // Confronto voce per voce, dalla più grave: vince il primo valore più basso
    const diff = best ? score.findIndex((v, i) => v !== best!.score[i]) : -1;
    if (!best || (diff >= 0 && score[diff] < best.score[diff])) best = { rows, score };
    // Il primo piano senza difetti va bene: i giunti a 16 px decidono solo fra piani imperfetti
    if (score.slice(0, 8).every((v) => v === 0)) break;
  }
  const blocks = best ? best.rows.flat() : [];
  const turn = new Map<number, number>();
  for (const blk of blocks) {
    const n = style.variants(blk.kind);
    if (n <= 1) continue;
    const t = turn.get(blk.kind) ?? 0;
    blk.variant = t % n;
    turn.set(blk.kind, t + 1);
  }
  return blocks;
}

// Spirale a chiave incisa (11x11) delle pietre del tempio nella giungla.
const JUNGLE_SPIRAL = [
  [0, 0, 11, 1], [0, 0, 1, 11], [0, 10, 11, 1], [10, 4, 1, 7], [4, 4, 6, 1], [4, 4, 1, 4], [4, 7, 3, 1],
] as const;

// Rosone inciso (12x12): quattro petali a croce e quattro bottoni in diagonale.
const JUNGLE_ROSETTE = [
  [5, 0, 2, 4], [5, 8, 2, 4], [0, 5, 4, 2], [8, 5, 4, 2], [1, 1, 2, 2], [9, 1, 2, 2], [1, 9, 2, 2], [9, 9, 2, 2],
] as const;

/** Radici della giungla: x di partenza, onde sui 128 px, ampiezza, fase. */
export const JUNGLE_ROOTS: readonly (readonly [number, number, number, number])[] = [
  [22, 2, 5, 0],
  [84, 3, 4, 1.3],
];

/** Un motivo largo 15 px attorno a `cx` non finisce sotto una radice. */
function clearOfRoots(cx: number): boolean {
  return JUNGLE_ROOTS.every(([rx, , amp]) => wrapDist(cx, rx + 0.5) > amp + 10);
}

const JUNGLE_MASONRY: MasonryStyle = {
  widths: [16, 32, 32, 48, 64],
  // 0 lastre sovrapposte, 1 rilievo quadrato, 2 spirale incisa, 3 terra battuta, 4 rosone inciso
  kinds: 5,
  medallions: [1, 2, 4],
  variants: () => 1,
  fits: (kind, x, w) => kind === 0 || kind === 3 || (w >= 32 && clearOfRoots((x + Math.floor(w / 2)) % 128)),
  draw: (ctx, P, x, y, w, h, kind, br) => {
    if (kind === 0) {
      bevelBlock(ctx, P, x, y, w, 16, 2);
      bevelBlock(ctx, P, x, y + 16, w, 16, 2);
      wear(ctx, P, br, x, y + 16, w, 16, P.blockDeep, P.blockMid, true);
    } else {
      bevelBlock(ctx, P, x, y, w, h, 2);
      const cx = x + Math.floor(w / 2);
      const cy = y + Math.floor(h / 2);
      if (kind === 1) {
        px(ctx, cx - 6, cy - 6, 12, 12, P.blockDeep);
        px(ctx, cx - 5, cy - 5, 10, 10, P.blockLo);
        px(ctx, cx - 3, cy - 3, 6, 6, P.blockMid);
        px(ctx, cx - 2, cy - 2, 3, 2, P.blockHi);
      } else if (kind === 2) {
        carve(ctx, P, cx - 6, cy - 6, JUNGLE_SPIRAL);
      } else if (kind === 3) {
        ditherRect(ctx, x + 3, y + 3, w - 6, 8, P.blockMid, P.block);
        pebbles(ctx, P, br, x, y, w, h, 1 + Math.floor(br() * 3));
      } else {
        carve(ctx, P, cx - 6, cy - 6, JUNGLE_ROSETTE);
        px(ctx, cx - 1, cy - 1, 2, 2, P.blockHi);
      }
      wear(ctx, P, br, x, y, w, h, P.blockDeep, P.blockMid, kind === 3);
    }
    // Muschio sul bordo alto, con gocce che pendono di lunghezze diverse
    if (br() < 0.55) {
      const x0 = x + 2 + Math.floor(br() * 4);
      const x1 = Math.min(x + w - 2, x0 + Math.max(6, Math.floor(w * (0.35 + br() * 0.5))));
      px(ctx, x0, y + 1, x1 - x0, 3, P.accentLo);
      px(ctx, x0 + 1, y + 1, x1 - x0 - 2, 2, P.accent);
      px(ctx, x0 + 2, y + 1, Math.max(1, Math.floor((x1 - x0) / 2) - 1), 1, P.accentHi);
      for (let dx = x0 + 1; dx < x1 - 1; dx += 2 + Math.floor(br() * 3)) {
        const d = 1 + Math.floor(br() * 6);
        px(ctx, dx, y + 4, 1, d, P.accentLo);
        if (d > 2) px(ctx, dx, y + 4, 1, 1, P.accent);
      }
    }
  },
};

/** Radici nodose che legano le file, con le radichette che corrono lungo i giunti orizzontali. */
function jungleRoots(ctx: Ctx, P: ZonePalette): void {
  const rootX = (startX: number, waves: number, amp: number, phase: number, y: number) =>
    startX + Math.round(Math.sin((y / 128) * Math.PI * 2 * waves + phase) * amp);
  for (const [startX, waves, amp, phase] of JUNGLE_ROOTS) {
    for (let y = 0; y < 128; y++) {
      const rx = rootX(startX, waves, amp, phase, y);
      wrapPx(ctx, 128, rx - 1, y, 4, 1, P.blockDeep);
      wrapPx(ctx, 128, rx, y, 2, 1, P.blockMid);
      if (y % 4 < 2) wrapPx(ctx, 128, rx, y, 1, 1, P.blockHi);
    }
    for (const [ry, dir] of [[ROW_H, 1], [ROW_H * 3, -1]] as const) {
      const rx = rootX(startX, waves, amp, phase, ry);
      for (let k = 0; k < 8; k++) {
        const fx = dir > 0 ? rx + 3 + k : rx - 2 - k;
        wrapPx(ctx, 128, fx, ry, 1, 1, P.blockMid);
        if (k % 3 === 1) wrapPx(ctx, 128, fx, ry + 1, 1, 1, P.blockDeep);
      }
    }
  }
}

/** Geroglifico nel riquadro 16x16 di un cartiglio. */
function desertGlyph(ctx: Ctx, P: ZonePalette, gx: number, gy: number, kind: number): void {
  if (kind === 0) {
    // Occhio stilizzato: sopracciglio, palpebre incise, iride di lapislazzuli, lacrima e coda a ricciolo
    px(ctx, gx + 3, gy + 2, 10, 1, P.blockDeep);
    px(ctx, gx + 2, gy + 3, 1, 1, P.blockDeep);
    px(ctx, gx + 2, gy + 6, 12, 3, P.blockHi);
    px(ctx, gx + 3, gy + 5, 10, 1, P.blockDeep);
    px(ctx, gx + 1, gy + 6, 1, 1, P.blockDeep);
    px(ctx, gx + 2, gy + 5, 1, 1, P.blockDeep);
    px(ctx, gx + 13, gy + 5, 1, 1, P.blockDeep);
    px(ctx, gx + 14, gy + 6, 1, 2, P.blockDeep);
    px(ctx, gx + 3, gy + 9, 10, 1, P.blockDeep);
    px(ctx, gx + 2, gy + 8, 1, 1, P.blockDeep);
    px(ctx, gx + 13, gy + 8, 1, 1, P.blockDeep);
    px(ctx, gx + 6, gy + 5, 4, 5, P.accentLo);
    px(ctx, gx + 6, gy + 6, 4, 3, P.accent);
    px(ctx, gx + 7, gy + 6, 1, 1, P.accentHi);
    px(ctx, gx + 6, gy + 10, 1, 4, P.blockDeep);
    px(ctx, gx + 10, gy + 10, 1, 2, P.blockDeep);
    px(ctx, gx + 11, gy + 12, 2, 1, P.blockDeep);
    px(ctx, gx + 13, gy + 11, 1, 1, P.blockDeep);
  } else if (kind === 1) {
    // Segno dell'acqua: tre onde turchesi incise
    for (const row of [3, 7, 11]) {
      for (let k = 0; k < 14; k++) {
        const up = k % 4 < 2 ? 0 : 1;
        px(ctx, gx + 1 + k, gy + row + up, 1, 1, P.accent);
        px(ctx, gx + 1 + k, gy + row + up + 1, 1, 1, P.accentLo);
      }
    }
  } else if (kind === 2) {
    // Chiave della vita: anello, traversa e stelo turchesi
    px(ctx, gx + 5, gy + 1, 6, 6, P.accentLo);
    px(ctx, gx + 6, gy + 2, 4, 4, P.block);
    px(ctx, gx + 5, gy + 1, 5, 1, P.accent);
    px(ctx, gx + 2, gy + 7, 12, 2, P.accent);
    px(ctx, gx + 2, gy + 9, 12, 1, P.accentLo);
    px(ctx, gx + 7, gy + 9, 2, 6, P.accent);
    px(ctx, gx + 9, gy + 9, 1, 6, P.accentLo);
  } else {
    // Disco solare con quattro raggi
    px(ctx, gx + 5, gy + 4, 6, 8, P.blockHi);
    px(ctx, gx + 4, gy + 5, 8, 6, P.blockHi);
    px(ctx, gx + 6, gy + 6, 4, 4, P.accentHi);
    px(ctx, gx + 10, gy + 10, 2, 1, P.blockLo);
    px(ctx, gx + 11, gy + 6, 1, 4, P.blockLo);
    px(ctx, gx + 7, gy + 1, 2, 2, P.blockHi);
    px(ctx, gx + 7, gy + 13, 2, 2, P.blockLo);
    px(ctx, gx + 1, gy + 7, 2, 2, P.blockHi);
    px(ctx, gx + 13, gy + 7, 2, 2, P.blockLo);
  }
}

const DESERT_MASONRY: MasonryStyle = {
  widths: [16, 32, 32, 48, 64],
  // 0 lesena, 1 cartiglio, 2 due corsi a strati, 3 blocco con la sabbia, 4 fregio lungo
  kinds: 5,
  medallions: [1],
  variants: (kind) => (kind === 1 ? 4 : 1),
  fits: (kind, _x, w) => (kind === 0 ? w === 16 : kind === 1 ? w >= 32 && w <= 48 : kind === 4 ? w >= 48 : w >= 32),
  draw: (ctx, P, x, y, w, h, kind, br, variant) => {
    if (kind === 0) {
      // Lesena con scanalatura verticale
      bevelBlock(ctx, P, x, y, w, h, 2);
      carve(ctx, P, x + 6, y + 5, [[0, 0, 2, 21]]);
    } else if (kind === 1) {
      // Cartiglio scolpito con un geroglifico
      bevelBlock(ctx, P, x, y, w, h, 2);
      const fx = x + Math.floor((w - 20) / 2);
      px(ctx, fx, y + 6, 20, 20, P.blockDeep);
      px(ctx, fx + 1, y + 7, 18, 18, P.blockLo);
      px(ctx, fx + 2, y + 8, 16, 16, P.block);
      // Il segno lo sceglie il piano, a turno: compaiono tutti prima che uno si ripeta
      desertGlyph(ctx, P, fx + 2, y + 8, variant);
      wear(ctx, P, br, x, y, w, h, P.blockDeep, P.blockHi, false);
    } else if (kind === 2) {
      // Due corsi di arenaria a strati, a volte con la barra di lapislazzuli
      bevelBlock(ctx, P, x, y, w, 16, 2);
      bevelBlock(ctx, P, x, y + 16, w, 16, 2);
      px(ctx, x + 4, y + 8, w - 8, 1, P.blockLo);
      px(ctx, x + 4, y + 9, w - 8, 1, P.blockMid);
      if (br() < 0.5) {
        const tw = Math.min(w - 12, 12 + Math.floor(br() * 3) * 8);
        const tx = x + Math.floor((w - tw) / 2);
        px(ctx, tx, y + 22, tw, 4, P.accentLo);
        px(ctx, tx + 1, y + 23, tw - 2, 2, P.accent);
        px(ctx, tx + 2, y + 23, Math.floor(tw / 3), 1, P.accentHi);
      } else {
        wear(ctx, P, br, x, y + 16, w, 16, P.blockDeep, P.blockHi, true);
      }
    } else if (kind === 3) {
      // Blocco consumato, con una duna di sabbia ai piedi: la cresta prende la luce, sotto la sabbia è più scura
      bevelBlock(ctx, P, x, y, w, h, 2);
      const phase = br() * Math.PI * 2;
      for (let xx = x + 3; xx < x + w - 3; xx++) {
        const dune = 3 + Math.round(Math.sin((xx - x) / 7 + phase) * 2);
        const top = y + h - 4 - dune;
        px(ctx, xx, top, 1, 1, P.blockMid);
        for (let yy = top + 1; yy < y + h - 3; yy++) if (((xx + yy) & 1) === 0) px(ctx, xx, yy, 1, 1, P.blockMid);
      }
      wear(ctx, P, br, x, y, w, h - 8, P.blockDeep, P.blockHi, true);
    } else {
      // Fregio lungo: fascia incassata con lo zig-zag dorato
      bevelBlock(ctx, P, x, y, w, h, 2);
      px(ctx, x + 4, y + 9, w - 8, 14, P.blockDeep);
      px(ctx, x + 5, y + 10, w - 10, 12, P.block);
      for (let k = 0; x + 6 + k + 2 <= x + w - 6; k += 2) {
        px(ctx, x + 6 + k, y + 12 + (k % 4 === 0 ? 0 : 3), 2, 2, P.blockHi);
        px(ctx, x + 6 + k, y + 17 + (k % 4 === 0 ? 2 : 0), 2, 2, P.blockLo);
      }
      wear(ctx, P, br, x, y, w, h, P.blockDeep, P.blockHi, false);
    }
  },
};

const ICE_MASONRY: MasonryStyle = {
  widths: [16, 24, 32, 40, 48],
  // 0 due lastre, 1 riflesso diagonale, 2 cristallo incastonato, 3 bolle d'aria, 4 ghiaccio a strati
  kinds: 5,
  medallions: [2],
  variants: () => 1,
  fits: (kind, _x, w) => kind === 0 || kind === 4 || w >= 24,
  draw: (ctx, P, x, y, w, h, kind, br) => {
    if (kind === 0) {
      bevelBlock(ctx, P, x, y, w, 16, 2);
      bevelBlock(ctx, P, x, y + 16, w, 16, 2);
      px(ctx, x + 4, y + 4, Math.min(8, w - 8), 2, P.blockHi);
      px(ctx, x + w - 10, y + 20, Math.min(6, w - 12), 2, P.accent);
      wear(ctx, P, br, x, y + 16, w, 16, P.blockLo, P.accentHi, true);
      return;
    }
    bevelBlock(ctx, P, x, y, w, h, 2);
    if (kind === 1) {
      // Riflesso diagonale sulla faccia del cristallo: le due strisce restano dentro la cornice
      const sx = x + 4 + Math.floor(br() * Math.max(1, w - 24));
      const len = Math.min(8 + Math.floor(br() * 8), x + w - 10 - sx, h - 8);
      for (let d = 0; d < len; d++) {
        px(ctx, sx + d, y + 4 + d, 3, 1, d < 4 ? P.accentHi : P.blockHi);
        if (d % 2 === 0) px(ctx, sx + d + 6, y + 4 + d, 2, 1, P.blockMid);
      }
      wear(ctx, P, br, x, y, w, h, P.blockLo, P.accentHi, false);
    } else if (kind === 2) {
      // Cristallo a diamante incastonato al centro del blocco (lì lo misura la regola dei medaglioni)
      const cx = x + Math.floor(w / 2) - 1;
      const cy = y + 16;
      px(ctx, cx, cy - 6, 2, 12, P.accent);
      px(ctx, cx - 2, cy - 4, 6, 8, P.accent);
      px(ctx, cx - 4, cy - 2, 10, 4, P.blockMid);
      px(ctx, cx - 1, cy - 5, 2, 4, P.accentHi);
      px(ctx, cx + 2, cy + 1, 2, 3, P.accentLo);
      wear(ctx, P, br, x, y, w, h, P.blockLo, P.accentHi, false);
    } else if (kind === 3) {
      // Bolle d'aria rimaste nel ghiaccio
      const n = 3 + Math.floor(br() * 3);
      for (let i = 0; i < n; i++) {
        const bx = x + 4 + Math.floor(br() * (w - 9));
        const by = y + 5 + Math.floor(br() * 20);
        px(ctx, bx, by, 4, 4, P.blockHi);
        px(ctx, bx + 1, by + 1, 2, 2, P.blockMid);
        px(ctx, bx, by, 1, 1, P.accentHi);
      }
      wear(ctx, P, br, x, y, w, h, P.blockLo, P.accentHi, false);
    } else {
      // Ghiaccio a strati: tre venature ondulate, chiare con l'ombra sotto, come gli anni di un ghiacciaio
      const phase = br() * Math.PI * 2;
      for (let k = 0; k < 3; k++) {
        for (let xx = x + 3; xx < x + w - 3; xx++) {
          const sy = y + 8 + k * 7 + Math.round(Math.sin((xx - x) / 5 + k * 1.7 + phase));
          px(ctx, xx, sy, 1, 1, P.blockMid);
          px(ctx, xx, sy + 1, 1, 1, P.blockLo);
        }
      }
      wear(ctx, P, br, x, y, w, h, P.blockLo, P.accentHi, false);
    }
  },
};

/** Stili delle murature, per bioma (usati dal piano e dai test). */
export const MASONRY_STYLES = { ice: ICE_MASONRY, jungle: JUNGLE_MASONRY, desert: DESERT_MASONRY } as const;
export type MasonryBiome = keyof typeof MASONRY_STYLES;

function stoneRng(b: ZoneBiome): () => number {
  return rng(4200 + b.length * 37 + b.charCodeAt(0) * 13);
}

/**
 * Seme del piano di ogni bioma, scelto una volta sola fuori dal gioco (scripts/pick-masonry-seeds.ts) fra quelli
 * che rispettano anche le regole troppo costose da cercare all'avvio: nessuna catena di giunti a 8 px o meno che
 * attraversa le 4 file (si leggerebbe come una crepa verticale), file a due di distanza uguali al massimo sul 60%
 * delle colonne a qualunque spostamento, al massimo un medaglione sopra un altro nelle file vicine (nella giungla,
 * con tre tipi di medaglione su cinque, zero non si raggiunge). Ghiaccio e giungla sono i primi dell'elenco dello
 * script; per il deserto il primo è il 147, che ha le stesse misure salvo un giunto in più (5 stretti su 14 invece
 * di 5 su 13), ma all'avvio rifà il piano molte più volte (circa 74 ms contro 13 su questa macchina): si è scelto il 278.
 */
export const MASONRY_SEEDS: Record<MasonryBiome, number> = { ice: 126, jungle: 84, desert: 278 };

/**
 * Il piano della muratura di un bioma, uguale a ogni avvio. Con `seed` se ne ottiene un altro con le stesse regole
 * (serve ai test, per controllarle su molti piani e non solo su quello del gioco, e alla scelta dei semi).
 */
export function masonryPlan(b: MasonryBiome, seed: number = MASONRY_SEEDS[b]): MasonryBlock[] {
  return masonryLayout(rng(seed), MASONRY_STYLES[b]);
}

// Quadrato latino 4x4: ogni simbolo una volta per fila e per colonna, e nessun simbolo tutto su una diagonale.
const LATIN_4 = [
  [0, 1, 2, 3],
  [2, 3, 0, 1],
  [3, 2, 1, 0],
  [1, 0, 3, 2],
] as const;

/** Una cella del piano a pannelli: colonna, fila, modulo e quante colonne occupa. */
export interface PanelCell {
  col: number;
  row: number;
  kind: number;
  span: 1 | 2;
}

/** Moduli del neon: 0 diamante magenta, 1 diamante ciano, 2 condotti, 3 barra di LED, 4 griglia, 5 piastra. */
export const NEON_DIAMONDS: readonly number[] = [0, 1];
/** Modulo della fortezza che occupa due colonne (piastra lunga con il tubo). */
export const FORTRESS_WIDE = 6;

/** Un simbolo del quadrato sta tutto su una diagonale della ripetizione ((col - fila) o (col + fila) costante)? */
export function onTorusDiagonal(cells: readonly (readonly [number, number])[]): boolean {
  if (cells.length < 2) return false;
  const d1 = new Set(cells.map(([row, col]) => (col - row + 4) % 4));
  const d2 = new Set(cells.map(([row, col]) => (col + row) % 4));
  return d1.size === 1 || d2.size === 1;
}

/**
 * Un quadrato latino 4x4 mescolato (file, colonne e simboli). Mescolare file e colonne può portare tutti i
 * simboli sulle diagonali: si rimescola finché nessuno ci sta. LATIN_4 così com'è non ne ha.
 */
function latinSquare(r: () => number): (row: number, col: number) => number {
  for (let t = 0; t < 200; t++) {
    const rows = shuffled([0, 1, 2, 3], r);
    const cols = shuffled([0, 1, 2, 3], r);
    const syms = shuffled([0, 1, 2, 3], r);
    const sym = (row: number, col: number) => syms[LATIN_4[rows[row]][cols[col]]];
    const diagonal = [0, 1, 2, 3].some((v) => {
      const cells: [number, number][] = [];
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) if (sym(row, col) === v) cells.push([row, col]);
      return onTorusDiagonal(cells);
    });
    if (!diagonal) return sym;
  }
  return (row, col) => LATIN_4[row][col];
}

/** Il piano a pannelli del neon o della fortezza, uguale a ogni avvio. */
export function panelPlan(b: 'neon' | 'fortress'): PanelCell[] {
  const r = stoneRng(b);
  if (b === 'neon') {
    const sym = latinSquare(r);
    const cells: PanelCell[] = [];
    // Simbolo 0 = diamante (magenta e ciano a file alterne), 1 = condotti o LED, 2 = griglia, 3 = piastra
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const s = sym(row, col);
        const kind = s === 0 ? row % 2 : s === 1 ? 2 + (row % 2) : s + 2;
        cells.push({ col, row, kind, span: 1 });
      }
    }
    return cells;
  }
  // Fortezza: simbolo 0 = energia, 1 = griglia, 2 = pericolo, 3 = dettaglio (croce, portello e spie, a turno
  // nell'ordine in cui compaiono). In alcune file due celle diventano una piastra lunga: mai in due file vicine
  // (con 4 colonne si toccherebbero almeno d'angolo, una scaletta di tubi) e mai sopra un dettaglio.
  // Si rifà finché c'è almeno una piastra lunga e ci sono tutti i 7 moduli.
  let cells: PanelCell[] = [];
  for (let t = 0; t < 100; t++) {
    const sym = latinSquare(r);
    const wideCols: number[] = [];
    cells = [];
    let detail = 0;
    for (let row = 0; row < 4; row++) {
      const nextToWide = [wideCols[row - 1], row === 3 ? wideCols[0] : undefined].some((o) => o !== undefined && o >= 0);
      const allowed = nextToWide ? [] : [0, 1, 2].filter((c) => sym(row, c) !== 3 && sym(row, c + 1) !== 3);
      const wide = r() < 0.55 && allowed.length > 0 ? allowed[Math.floor(r() * allowed.length)] : -1;
      wideCols.push(wide);
      for (let col = 0; col < 4; col++) {
        if (col === wide) {
          cells.push({ col, row, kind: FORTRESS_WIDE, span: 2 });
          col++;
          continue;
        }
        const s = sym(row, col);
        cells.push({ col, row, kind: s < 3 ? s : 3 + (detail++ % 3), span: 1 });
      }
    }
    if (wideCols.some((c) => c >= 0) && new Set(cells.map((c) => c.kind)).size === 7) break;
  }
  return cells;
}

function drawNeonModule(ctx: Ctx, P: ZonePalette, x: number, y: number, kind: number): void {
  bevelBlock(ctx, P, x, y, 32, 32, 2);
  if (kind <= 1) {
    // Modulo luminoso a diamante (magenta o ciano)
    px(ctx, x + 6, y + 6, 20, 20, P.mortar);
    ditherRect(ctx, x + 7, y + 7, 18, 18, P.blockDeep, P.blockLo);
    const col1 = kind === 0 ? P.accent : P.accentHi;
    const col2 = kind === 0 ? '#ffc4ec' : '#d0ffff';
    px(ctx, x + 8, y + 8, 16, 2, col1);
    px(ctx, x + 8, y + 22, 16, 2, col1);
    px(ctx, x + 8, y + 8, 2, 16, col1);
    px(ctx, x + 22, y + 8, 2, 16, col1);
    px(ctx, x + 13, y + 13, 6, 6, col1);
    px(ctx, x + 14, y + 14, 4, 4, col2);
  } else if (kind === 2) {
    // Condotti a croce con i LED dorati
    px(ctx, x + 2, y + 10, 28, 2, P.mortar);
    px(ctx, x + 2, y + 11, 28, 1, P.accentHi);
    px(ctx, x + 15, y + 2, 2, 28, P.mortar);
    px(ctx, x + 15, y + 2, 1, 28, P.accentHi);
    px(ctx, x + 13, y + 9, 5, 5, '#ffffff');
    px(ctx, x + 14, y + 10, 3, 3, P.accentHi);
    for (let i = 0; i < 3; i++) {
      px(ctx, x + 5 + i * 8, y + 22, 4, 4, P.mortar);
      px(ctx, x + 6 + i * 8, y + 23, 2, 2, i === 1 ? P.accentLo : P.accentHi);
    }
  } else if (kind === 3) {
    // Barra di LED in una canalina
    px(ctx, x + 4, y + 12, 24, 8, P.mortar);
    px(ctx, x + 5, y + 13, 22, 6, P.blockDeep);
    for (let i = 0; i < 5; i++) {
      px(ctx, x + 6 + i * 4, y + 14, 3, 3, i % 2 === 0 ? P.accent : P.accentHi);
      px(ctx, x + 6 + i * 4, y + 14, 1, 1, '#ffffff');
    }
    px(ctx, x + 4, y + 22, 24, 1, P.blockHi);
    px(ctx, x + 6, y + 25, 4, 2, P.accentLo);
  } else if (kind === 4) {
    // Griglia di ventilazione con la luce che filtra
    px(ctx, x + 6, y + 6, 20, 20, P.mortar);
    for (let v = 0; v < 4; v++) {
      px(ctx, x + 7, y + 7 + v * 5, 18, 3, P.blockMid);
      px(ctx, x + 7, y + 7 + v * 5, 18, 1, P.blockHi);
      px(ctx, x + 7, y + 10 + v * 5, 18, 1, P.accent);
    }
  } else {
    // Piastra liscia con le viti e la targhetta
    for (const [sx, sy] of [[4, 4], [26, 4], [4, 26], [26, 26]]) {
      px(ctx, x + sx, y + sy, 2, 2, P.blockHi);
      px(ctx, x + sx + 1, y + sy + 1, 1, 1, P.mortar);
    }
    px(ctx, x + 9, y + 13, 14, 6, P.mortar);
    px(ctx, x + 10, y + 14, 12, 4, P.blockLo);
    px(ctx, x + 11, y + 15, 3, 2, P.accentLo);
    px(ctx, x + 15, y + 15, 6, 1, P.blockHi);
  }
}

function drawFortressModule(ctx: Ctx, P: ZonePalette, x: number, y: number, kind: number): void {
  if (kind === FORTRESS_WIDE) {
    bevelBlock(ctx, P, x, y, 64, 32, 2);
    for (const [sx, sy] of [[4, 4], [58, 4], [4, 26], [58, 26]]) rivet(ctx, x + sx, y + sy, P.blockHi, P.mortar);
    // Tubo orizzontale con due valvole
    px(ctx, x + 8, y + 12, 48, 8, P.mortar);
    px(ctx, x + 8, y + 13, 48, 6, P.blockMid);
    px(ctx, x + 8, y + 13, 48, 1, P.blockHi);
    px(ctx, x + 8, y + 18, 48, 1, P.blockLo);
    for (const vx of [18, 42]) {
      px(ctx, x + vx, y + 10, 4, 12, P.mortar);
      px(ctx, x + vx + 1, y + 11, 2, 10, P.accentLo);
    }
    px(ctx, x + 30, y + 14, 4, 4, P.accent);
    return;
  }
  bevelBlock(ctx, P, x, y, 32, 32, 2);
  rivet(ctx, x + 4, y + 4, P.blockHi, P.mortar);
  rivet(ctx, x + 26, y + 4, P.blockHi, P.mortar);
  rivet(ctx, x + 4, y + 26, P.blockHi, P.mortar);
  rivet(ctx, x + 26, y + 26, P.blockHi, P.mortar);
  if (kind === 0) {
    // Condotto di energia ciano
    px(ctx, x + 8, y + 10, 16, 12, P.mortar);
    px(ctx, x + 9, y + 11, 14, 10, '#103854');
    px(ctx, x + 10, y + 13, 12, 6, P.accentHi);
    px(ctx, x + 11, y + 15, 10, 2, '#ffffff');
  } else if (kind === 1) {
    // Griglia di raffreddamento
    px(ctx, x + 7, y + 8, 18, 16, P.mortar);
    for (let v = 0; v < 4; v++) {
      px(ctx, x + 9, y + 10 + v * 4, 14, 2, P.blockMid);
      px(ctx, x + 9, y + 10 + v * 4, 14, 1, P.blockHi);
    }
  } else if (kind === 2) {
    // Fascia di pericolo gialla e nera con la spia rossa
    for (let yy = 0; yy < 6; yy++) {
      for (let xx = 0; xx < 20; xx++) {
        px(ctx, x + 6 + xx, y + 13 + yy, 1, 1, ((xx + yy) & 7) < 4 ? P.accentLo : '#141620');
      }
    }
    px(ctx, x + 14, y + 6, 4, 4, P.mortar);
    px(ctx, x + 15, y + 7, 2, 2, P.accent);
  } else if (kind === 3) {
    // Piastra con la croce di rinforzo
    px(ctx, x + 8, y + 8, 16, 16, P.blockLo);
    for (let k = 0; k < 14; k++) {
      px(ctx, x + 9 + k, y + 9 + k, 2, 2, P.blockMid);
      px(ctx, x + 21 - k, y + 9 + k, 2, 2, P.blockMid);
    }
    px(ctx, x + 14, y + 14, 4, 4, P.blockHi);
  } else if (kind === 4) {
    // Portello circolare
    px(ctx, x + 10, y + 8, 12, 16, P.mortar);
    px(ctx, x + 8, y + 10, 16, 12, P.mortar);
    px(ctx, x + 11, y + 9, 10, 14, P.blockLo);
    px(ctx, x + 9, y + 11, 14, 10, P.blockLo);
    px(ctx, x + 11, y + 9, 10, 1, P.blockMid);
    px(ctx, x + 9, y + 11, 1, 8, P.blockMid);
    px(ctx, x + 12, y + 15, 8, 2, P.blockHi);
    px(ctx, x + 15, y + 12, 2, 8, P.blockHi);
  } else {
    // Fila di spie di stato in una canalina
    px(ctx, x + 6, y + 12, 20, 8, P.mortar);
    px(ctx, x + 7, y + 13, 18, 6, P.blockDeep);
    [P.accent, P.accentLo, P.accentHi].forEach((c, i) => {
      px(ctx, x + 9 + i * 6, y + 14, 3, 3, c);
      px(ctx, x + 9 + i * 6, y + 14, 1, 1, '#ffffff');
    });
    px(ctx, x + 6, y + 22, 20, 1, P.blockHi);
  }
}

function buildStone(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(128, 128);
  px(ctx, 0, 0, 128, 128, P.mortar);
  if (b === 'neon' || b === 'fortress') {
    const draw = b === 'neon' ? drawNeonModule : drawFortressModule;
    for (const cell of panelPlan(b)) draw(ctx, P, cell.col * 32, cell.row * 32, cell.kind);
    return c;
  }
  for (const blk of masonryPlan(b)) wrapped(blk.x, blk.w, (x) => drawMasonryBlock(ctx, b, blk, x));
  if (b === 'jungle') jungleRoots(ctx, P);
  return c;
}

/** Disegna un blocco del piano di una muratura a partire dalla colonna `x` (la sua, o la copia che rientra). */
export function drawMasonryBlock(ctx: Ctx, b: MasonryBiome, blk: MasonryBlock, x = blk.x): void {
  MASONRY_STYLES[b].draw(ctx, ZONE_PALETTES[b], x, blk.y, blk.w, blk.h, blk.kind, rng(blk.seed), blk.variant);
}

// ---------------------------------------------------------------------------
// Walkable surface strip (128x20) with sculpted overhangs & opaque pixel shadow
// ---------------------------------------------------------------------------

function buildTop(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(128, 20);
  const r = rng(920 + b.charCodeAt(1) * 19);
  const rows = P.surface;

  // Base 7px walkable deck
  for (let i = 0; i < rows.length; i++) px(ctx, 0, i, 128, 1, rows[i]);

  if (b === 'ice') {
    // Sparkling snow cap with scalloped drifts + faceted hanging icicles with dark outline
    for (let x = 0; x < 128; x++) {
      const wave = Math.round(Math.sin((x / 16) * Math.PI * 2) * 1.5);
      px(ctx, x, 0, 1, 1, wave > 0 ? '#182868' : '#78ccf8');
      px(ctx, x, 1, 1, 2, '#ffffff');
      px(ctx, x, 6 + Math.max(0, wave), 1, 2, '#4498e0');
      px(ctx, x, 8 + Math.max(0, wave), 1, 1, '#142060');
    }
    for (let x = 3; x < 128; x += 10 + Math.floor(r() * 5)) {
      const len = 4 + Math.floor(r() * 7);
      for (let i = 0; i < len; i++) {
        const w = Math.max(1, Math.round(4 * (1 - i / len)));
        const ix = x + Math.floor((4 - w) / 2);
        px(ctx, ix - 1, 8 + i, w + 2, 1, '#142060');
        px(ctx, ix, 8 + i, w, 1, i === 0 ? '#ffffff' : i < 3 ? '#b8f4ff' : '#58b8f8');
      }
    }
  } else if (b === 'jungle') {
    // Lush jagged Sonic-style overhanging grass tufts + vibrant pink/gold jungle blooms + opaque drop-shadow
    for (let x = 0; x < 128; x++) {
      const tooth = (x % 8 < 4 ? (x % 4) : 3 - (x % 4));
      const drop = 7 + tooth * 2;
      px(ctx, x, 0, 1, 1, '#0c2818');
      px(ctx, x, 1, 1, 1, tooth >= 2 ? '#c4ff58' : '#a0f438');
      px(ctx, x, 2, 1, 2, '#48d42c');
      px(ctx, x, 4, 1, Math.max(2, drop - 5), '#1c9830');
      px(ctx, x, drop - 1, 1, 2, '#0e5434');
      px(ctx, x, drop + 1, 1, 2, '#140814');
    }
    for (let x = 8; x < 124; x += 22) {
      const col = x % 44 === 8 ? '#ff4ca8' : '#ffe438';
      px(ctx, x - 1, 2, 4, 3, '#0c2818');
      px(ctx, x, 2, 2, 2, col);
      px(ctx, x + 1, 2, 1, 1, '#ffffff');
    }
  } else if (b === 'desert') {
    // Carved golden sandstone cornice with stepped crenellations + turquoise jewel studs
    for (let x = 0; x < 128; x += 16) {
      px(ctx, x, 7, 16, 4, P.blockLo);
      px(ctx, x + 2, 7, 12, 3, P.block);
      px(ctx, x + 4, 8, 8, 2, P.accent);
      px(ctx, x + 5, 8, 4, 1, P.accentHi);
      px(ctx, x, 11, 16, 2, P.mortar);
    }
    for (let x = 0; x < 128; x += 8) {
      px(ctx, x + 1, 2, 5, 1, '#ffffff');
      px(ctx, x + 3, 4, 4, 1, '#dc8c2c');
    }
  } else if (b === 'neon') {
    // Sleek cyber-highway chrome lip + dual magenta/cyan glowing light rail + bolted under-girder
    for (let x = 0; x < 128; x += 16) {
      px(ctx, x, 7, 16, 4, '#120c2c');
      px(ctx, x + 1, 7, 14, 1, '#6858a8');
      px(ctx, x + 4, 3, 8, 2, '#ffffff');
      px(ctx, x + 12, 5, 4, 2, '#ff24a4');
      px(ctx, x + 2, 8, 4, 2, '#ffe030');
      px(ctx, x + 10, 8, 4, 2, '#24f4ff');
      px(ctx, x, 11, 16, 2, '#060410');
    }
  } else {
    // Fortress: riveted titanium walkway + bright cyan plasma rail + yellow/black under-trim
    for (let x = 0; x < 128; x += 16) {
      rivet(ctx, x + 4, 2, '#ffffff', '#243044');
      px(ctx, x + 1, 4, 10, 1, '#d0ffff');
      px(ctx, x, 7, 16, 4, '#121828');
      for (let xx = 0; xx < 16; xx++) {
        const on = ((x + xx) & 7) < 4;
        px(ctx, x + xx, 8, 1, 2, on ? '#f8c020' : '#141824');
      }
      px(ctx, x, 11, 16, 2, '#080c18');
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Objects: moving platform (64x24), bridge segment (16x16), breakable wall (32x64), push block (32x32)
// ---------------------------------------------------------------------------

function buildPlatform(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(64, 24);
  const r = rng(79 + b.charCodeAt(2) * 7);
  // Crisp 1px dark outer contour
  px(ctx, 0, 0, 64, 13, P.mortar);
  const rows = P.surface;
  for (let i = 1; i < Math.min(6, rows.length); i++) px(ctx, 1, i, 62, 1, rows[i]);
  bevelBlock(ctx, P, 1, 5, 62, 8, 2);

  if (b === 'ice') {
    for (let x = 5; x < 58; x += 7) {
      const len = 4 + Math.floor(r() * 7);
      for (let i = 0; i < len; i++) {
        const w = i > len / 2 ? 1 : 2;
        px(ctx, x - 1, 13 + i, w + 2, 1, P.mortar);
        px(ctx, x, 13 + i, w, 1, i < 2 ? '#e4fbff' : '#78ccf8');
      }
    }
  } else if (b === 'jungle') {
    for (let x = 8; x < 58; x += 12) px(ctx, x, 6, 2, 6, P.blockDeep);
    for (let x = 4; x < 58; x += 6) {
      const len = 3 + Math.floor(r() * 6);
      px(ctx, x - 1, 13, 4, len + 1, P.mortar);
      px(ctx, x, 13, 2, len, x % 12 === 4 ? P.accent : P.accentLo);
      px(ctx, x, 13, 1, Math.max(1, len - 2), P.accentHi);
    }
  } else if (b === 'desert') {
    for (let x = 6; x < 58; x += 12) {
      px(ctx, x, 7, 8, 4, P.accentLo);
      px(ctx, x + 1, 8, 6, 2, P.accent);
    }
    px(ctx, 8, 13, 48, 4, P.mortar);
    px(ctx, 10, 13, 44, 3, P.blockLo);
    px(ctx, 16, 16, 32, 3, P.blockDeep);
  } else if (b === 'neon') {
    px(ctx, 4, 13, 56, 3, P.mortar);
    px(ctx, 6, 14, 52, 2, '#ff24a4');
    px(ctx, 10, 16, 44, 2, '#24f4ff');
    px(ctx, 18, 18, 28, 2, 'rgba(36, 244, 255, 0.45)');
  } else {
    for (let x = 6; x < 58; x += 12) rivet(ctx, x, 8, P.blockHi, P.mortar);
    px(ctx, 22, 13, 20, 5, P.mortar);
    px(ctx, 24, 13, 16, 4, P.blockLo);
    px(ctx, 26, 17, 12, 3, '#38ecff');
    px(ctx, 29, 20, 6, 3, '#d8ffff');
  }
  return c;
}

function buildBridge(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(16, 16);
  px(ctx, 0, 0, 16, 10, P.mortar);
  px(ctx, 1, 1, 14, 1, b === 'neon' ? '#24f4ff' : P.blockHi);
  px(ctx, 1, 2, 14, 5, b === 'jungle' ? '#9c5c28' : P.block);
  px(ctx, 1, 7, 14, 2, P.blockLo);
  if (b === 'jungle') {
    px(ctx, 3, 3, 2, 3, '#5c2c14');
    px(ctx, 11, 4, 2, 2, '#5c2c14');
    px(ctx, 6, 10, 4, 5, '#0c2818');
    px(ctx, 7, 10, 2, 4, '#28b030');
  } else if (b === 'ice') {
    px(ctx, 3, 3, 8, 1, '#ffffff');
    px(ctx, 6, 10, 4, 4, P.mortar);
    px(ctx, 7, 10, 2, 3, '#b8f4ff');
  } else if (b === 'neon') {
    px(ctx, 3, 4, 10, 2, '#ff24a4');
    px(ctx, 5, 4, 6, 1, '#ffd0f0');
  } else {
    px(ctx, 2, 10, 3, 4, P.blockLo);
    px(ctx, 11, 10, 3, 4, P.blockLo);
  }
  return c;
}

function buildWall(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(32, 64);
  const r = rng(31 + b.charCodeAt(0));
  px(ctx, 0, 0, 32, 64, P.mortar);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) bevelBlock(ctx, P, col * 16, row * 16, 16, 16, 1);
  const crack = b === 'neon' ? '#24f4ff' : b === 'fortress' ? '#ff3838' : b === 'ice' ? '#ffffff' : '#ffe484';
  for (const [sx, sy, len] of [
    [6, 2, 16],
    [21, 16, 18],
    [8, 34, 16],
    [22, 44, 14],
  ]) {
    let x = sx;
    for (let i = 0; i < len; i++) {
      x += Math.round((r() - 0.5) * 2);
      px(ctx, x - 1, sy + i, 3, 1, P.mortar);
      px(ctx, x, sy + i, 1, 1, crack);
    }
  }
  return c;
}

function buildPushBlock(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(32, 32);
  px(ctx, 0, 0, 32, 32, P.mortar);
  bevelBlock(ctx, P, 0, 0, 32, 32, 2);
  px(ctx, 5, 5, 22, 22, P.mortar);
  px(ctx, 6, 6, 20, 20, P.blockLo);
  const mark = b === 'neon' ? '#ff24a4' : b === 'fortress' ? '#f8c020' : b === 'ice' ? '#b8f4ff' : P.accentHi;
  for (let i = 0; i < 16; i++) {
    px(ctx, 8 + i, 8 + i, 2, 2, mark);
    px(ctx, 22 - i, 8 + i, 2, 2, mark);
  }
  return c;
}

// ---------------------------------------------------------------------------
// 3-Layer Seamless 16-bit Parallax Bands: far (512x124), mid (384x116), near (320x92)
// Plus true Act 2 variants (far2 / mid2) so Act 2 has genuine pixel-art atmosphere!
// ---------------------------------------------------------------------------

function buildFar(b: ZoneBiome, night: boolean): HTMLCanvasElement {
  const w = 512;
  const h = 124;
  const [c, ctx] = makeCanvas(w, h);
  const r = rng(5150 + b.charCodeAt(0) * 11 + (night ? 77 : 0));

  if (b === 'ice') {
    // Towering alpine jagged peaks with lit sunlit side + cool indigo shadow side + dithered glacier mist
    const mountainRange = (
      base: number,
      amp: number,
      step: number,
      lit: string,
      shade: string,
      snowLit: string,
      snowShade: string,
      seed: number
    ) => {
      const rr = rng(seed);
      const peaks: number[] = [];
      for (let x = 0; x <= w; x += step) peaks.push(base - Math.floor(rr() * amp));
      peaks[peaks.length - 1] = peaks[0];
      for (let x = 0; x < w; x++) {
        const i = Math.floor(x / step);
        const t = (x % step) / step;
        const leftSlope = peaks[i + 1] < peaks[i];
        const top = Math.round(peaks[i] + (peaks[i + 1] - peaks[i]) * t);
        px(ctx, x, top, 1, h - top, leftSlope ? lit : shade);
        const cap = Math.max(4, Math.min(26, Math.round((base - top) * 0.48)));
        px(ctx, x, top, 1, cap, leftSlope ? snowLit : snowShade);
        if (x % 2 === 0 && top + cap < h - 2) {
          px(ctx, x, top + cap, 1, 2, leftSlope ? snowLit : snowShade);
        }
      }
    };
    if (night) {
      mountainRange(84, 62, 64, '#243a8c', '#121c54', '#70c8ff', '#3a68c8', 11);
      mountainRange(104, 40, 40, '#1c2c70', '#0c143c', '#a0e8ff', '#4884d8', 29);
    } else {
      mountainRange(82, 66, 64, '#70a8e8', '#3c64b0', '#ffffff', '#b8e4ff', 11);
      mountainRange(104, 42, 40, '#5088d4', '#284c94', '#f0fcff', '#90ccf8', 29);
    }
    return c;
  }

  if (b === 'jungle') {
    // Misty volcanic/jungle mountain silhouettes + triple distant roaring waterfalls
    const cols = night ? ['#164444', '#0e3034', '#082028'] : ['#58c098', '#30986c', '#1c704c'];
    const hiCols = night ? ['#246460', '#184848', '#10343a'] : ['#88e8b0', '#58c07c', '#349858'];
    for (let layer = 0; layer < 3; layer++) {
      const base = 44 + layer * 24;
      for (let x = 0; x < w; x++) {
        const y = Math.round(
          base +
            Math.sin((x / w) * Math.PI * 2 * (2 + layer)) * (12 - layer * 2) +
            Math.sin((x / w) * Math.PI * 2 * (7 + layer * 3)) * 4
        );
        px(ctx, x, y, 1, h - y, cols[layer]);
        px(ctx, x, y, 1, 2, hiCols[layer]);
      }
    }
    // Distant shimmering waterfalls
    for (const [wx, wy, ww] of [
      [142, 46, 10],
      [336, 38, 14],
    ]) {
      px(ctx, wx, wy, ww, h - wy, night ? '#3c88a8' : '#a8ecff');
      px(ctx, wx + 2, wy, Math.max(2, ww - 6), h - wy, night ? '#80d0e8' : '#ffffff');
      ditherRect(ctx, wx - 6, h - 14, ww + 12, 10, night ? '#246478' : '#d8ffff', night ? '#082028' : '#58c098');
    }
    return c;
  }

  if (b === 'desert') {
    // Colossal stepped pyramids with sunlit gold & plum-terracotta shadow faces + distant oasis ridge
    const pyramid = (cx: number, top: number, half: number, lit: string, mid: string, dark: string, gold: string) => {
      for (let y = top; y < h; y++) {
        const hw = Math.round(((y - top) / (h - top)) * half);
        const step = (y - top) % 6 === 0;
        wrapPx(ctx, w, cx - hw, y, hw, 1, step ? mid : lit);
        wrapPx(ctx, w, cx, y, hw, 1, step ? '#401828' : dark);
        if (y < top + 12) {
          wrapPx(ctx, w, cx - hw, y, hw * 2, 1, y < top + 6 ? '#fff8c0' : gold);
        }
      }
    };
    if (night) {
      pyramid(136, 22, 118, '#b45848', '#8c3c3c', '#481c3c', '#f0a848');
      pyramid(370, 44, 92, '#984440', '#742c38', '#341430', '#e09040');
    } else {
      pyramid(136, 20, 118, '#f8c86c', '#dc9c40', '#984c28', '#ffe878');
      pyramid(370, 44, 92, '#e8b058', '#c88834', '#7c3c24', '#ffd860');
    }
    // Sweeping sunlit sand dunes in front of the pyramids
    for (let x = 0; x < w; x++) {
      const y = Math.round(94 + Math.sin((x / w) * Math.PI * 4) * 10 + Math.cos((x / w) * Math.PI * 10) * 3);
      px(ctx, x, y, 1, h - y, night ? '#743038' : '#e8a848');
      px(ctx, x, y, 1, 2, night ? '#c86848' : '#fff0a8');
    }
    return c;
  }

  if (b === 'neon') {
    // Dense retro-futuristic mega-city skyline with glowing rooftop signs, spire beacons & lit window grids
    let x = 0;
    while (x < w) {
      const bw = 20 + Math.floor(r() * 28);
      const top = 16 + Math.floor(r() * 58);
      const body = night ? (r() < 0.5 ? '#100a2c' : '#18103e') : r() < 0.5 ? '#1e1248' : '#2a185c';
      const rim = night ? '#3c2c80' : '#6c3c9c';
      const cw = Math.min(bw, w - x);
      px(ctx, x, top, cw, h - top, body);
      px(ctx, x, top, cw, 2, rim);
      px(ctx, x, top, 1, h - top, rim);
      // Glowing rooftop neon stripe
      if (r() < 0.55 && cw >= 16) {
        const nc = r() < 0.5 ? '#ff24a4' : '#24f4ff';
        px(ctx, x + 2, top + 3, cw - 4, 2, nc);
      }
      // Crisp 16-bit lit window clusters
      for (let wy = top + 8; wy < h - 6; wy += 6) {
        for (let wx = x + 3; wx < x + cw - 4; wx += 5) {
          if (r() < 0.34) {
            const wc = r() < 0.45 ? '#24f4ff' : r() < 0.8 ? '#ff74d8' : '#ffe868';
            px(ctx, wx, wy, 2, 3, wc);
          }
        }
      }
      if (r() < 0.45) {
        const ax = x + Math.floor(cw / 2);
        px(ctx, ax, top - 14, 1, 14, rim);
        px(ctx, ax - 1, top - 16, 3, 2, '#ff2468');
      }
      x += bw + 2;
    }
    return c;
  }

  // Orbital Fortress: Act 1 = sweeping curved blue planet + clouds + orbital ring; Act 2 = giant reactor core rings!
  if (!night) {
    for (let x = 0; x < w; x++) {
      const t = (x / w) * Math.PI * 2;
      const y = Math.round(62 - Math.cos(t) * 16);
      px(ctx, x, y - 5, 1, 2, '#1844a8');
      px(ctx, x, y - 3, 1, 2, '#48a8ff');
      px(ctx, x, y - 1, 1, 2, '#b8f4ff');
      px(ctx, x, y + 1, 1, h - y, '#10347c');
      // Continents & swirling cloud bands
      const land = Math.sin(t * 3 + 0.5) * Math.cos(t * 7);
      if (land > 0.15) {
        px(ctx, x, y + 8, 1, 18, '#1c6c44');
        px(ctx, x, y + 10, 1, 8, '#309854');
      }
      if (Math.sin(t * 5 - 1.2) > 0.42) {
        px(ctx, x, y + 4 + ((x >> 2) % 6), 1, 3, '#e8f8ff');
      }
    }
    // Distant orbiting ring station silhouettes
    for (const sx of [96, 340]) {
      px(ctx, sx - 24, 24, 48, 3, '#587098');
      px(ctx, sx - 8, 18, 16, 15, '#30405c');
      px(ctx, sx - 4, 22, 8, 6, '#38ecff');
    }
  } else {
    // Act 2 Crimson Reactor Core chamber walls & giant glowing power conduits
    for (let i = 0; i < 4; i++) {
      const cx = i * 128 + 64;
      px(ctx, cx - 36, 0, 72, h, '#1a0814');
      px(ctx, cx - 36, 0, 3, h, '#4c1828');
      px(ctx, cx + 33, 0, 3, h, '#4c1828');
      px(ctx, cx - 10, 0, 20, h, '#3c0c18');
      px(ctx, cx - 5, 0, 10, h, '#c82028');
      px(ctx, cx - 2, 0, 4, h, '#ff9848');
      for (let y = 12; y < h; y += 22) {
        px(ctx, cx - 32, y, 64, 5, '#2c1020');
        px(ctx, cx - 32, y, 64, 1, '#7a2c40');
        px(ctx, cx - 14, y + 1, 28, 3, '#ff4038');
      }
    }
  }
  return c;
}

function buildMid(b: ZoneBiome, night: boolean): HTMLCanvasElement {
  const w = 384;
  const h = 116;
  const [c, ctx] = makeCanvas(w, h);
  const r = rng(6262 + b.charCodeAt(0) * 17 + (night ? 53 : 0));

  if (b === 'ice') {
    // Layered frost-laden pine forest + gleaming crystal stalagmites
    const treeDark = night ? '#0c1c48' : '#18406c';
    const treeMid = night ? '#183474' : '#246094';
    const snowCol = night ? '#90dcff' : '#f4ffff';
    for (let i = 0; i < 22; i++) {
      const cx = Math.floor((i / 22) * w + r() * 8);
      const top = 26 + Math.floor(r() * 38);
      for (let y = top; y < h - 8; y++) {
        const hw = Math.min(15, Math.floor(((y - top) % 14) * 0.85 + (y - top) * 0.22));
        wrapPx(ctx, w, cx - hw, y, hw, 1, treeMid);
        wrapPx(ctx, w, cx, y, hw + 1, 1, treeDark);
        if ((y - top) % 14 < 3) wrapPx(ctx, w, cx - hw, y, hw * 2 + 1, 2, snowCol);
      }
    }
    // Giant background ice crystal clusters
    for (const cx of [70, 210, 326]) {
      for (let i = 0; i < 42; i++) {
        const hw = Math.max(1, Math.round(10 * Math.min(1, i / 12)));
        wrapPx(ctx, w, cx - hw, h - 48 + i, hw, 1, night ? '#48c8ff' : '#b8f4ff');
        wrapPx(ctx, w, cx, h - 48 + i, hw, 1, night ? '#2068c8' : '#58a8e8');
      }
    }
    px(ctx, 0, h - 10, w, 10, night ? '#204088' : '#c8f0ff');
    px(ctx, 0, h - 10, w, 2, snowCol);
    return c;
  }

  if (b === 'jungle') {
    // Towering ancient banyan trunks, hanging moss vines, layered lush canopy & weathered Mayan archways
    const barkD = night ? '#181018' : '#341c14';
    const barkM = night ? '#2c1e24' : '#5c341c';
    const barkL = night ? '#443038' : '#844c28';
    for (let i = 0; i < 6; i++) {
      const tx = Math.floor((i / 6) * w + 12);
      const tw = 14 + (i % 3) * 4;
      px(ctx, tx, 0, tw, h, barkD);
      px(ctx, tx + 2, 0, tw - 5, h, barkM);
      px(ctx, tx + 3, 0, 3, h, barkL);
      // Hanging liana drapes
      for (let v = 0; v < 2; v++) {
        const vx = tx + tw + 6 + v * 12;
        const len = 36 + Math.floor(r() * 44);
        for (let y = 0; y < len; y++) {
          wrapPx(ctx, w, vx + Math.round(Math.sin(y / 6) * 2), y, 2, 1, night ? '#145848' : '#289030');
        }
      }
    }
    // Weathered temple ruin pillars in mid distance
    for (const rx of [100, 290]) {
      px(ctx, rx, 48, 28, h - 48, night ? '#18383c' : '#406c58');
      px(ctx, rx + 2, 48, 6, h - 48, night ? '#285c5c' : '#689c7c');
      px(ctx, rx - 4, 44, 36, 5, night ? '#285c5c' : '#689c7c');
    }
    // Layered pixel leaf clusters framing top & bottom
    for (let x = 0; x < w; x += 12) {
      const drop = 14 + Math.round(Math.sin(x * 0.08) * 6);
      px(ctx, x, 0, 14, drop, night ? '#0a3028' : '#187028');
      px(ctx, x + 2, 0, 10, drop - 4, night ? '#144c3c' : '#30a830');
    }
    for (let x = 0; x < w; x += 6) {
      const bh = 12 + (x % 12 === 0 ? 5 : 0);
      px(ctx, x, h - bh, 6, bh, night ? '#082420' : '#145424');
      px(ctx, x + 1, h - bh, 4, 2, night ? '#185444' : '#38b034');
    }
    return c;
  }

  if (b === 'desert') {
    // Ancient sandstone colonnades, carved obelisks, palm silhouettes & golden braziers
    const colD = night ? '#481c30' : '#8c441c';
    const colM = night ? '#743038' : '#c8782c';
    const colL = night ? '#b45844' : '#f4c058';
    for (let i = 0; i < 6; i++) {
      const cx = 16 + i * 64 + Math.floor(r() * 10);
      const top = 34 + Math.floor(r() * 26);
      px(ctx, cx, top, 14, h - top, colD);
      px(ctx, cx + 1, top, 9, h - top, colM);
      px(ctx, cx + 2, top, 3, h - top, colL);
      px(ctx, cx - 3, top - 4, 20, 5, colD);
      px(ctx, cx - 2, top - 3, 18, 2, colL);
      // Glowing fire brazier on Act 2 columns!
      if (night && i % 2 === 0) {
        px(ctx, cx + 3, top - 10, 8, 6, '#ff6018');
        px(ctx, cx + 5, top - 13, 4, 5, '#ffe848');
      }
    }
    // Stepped oasis ruins wall across bottom
    px(ctx, 0, h - 12, w, 12, colM);
    px(ctx, 0, h - 12, w, 2, colL);
    for (let x = 0; x < w; x += 16) px(ctx, x + 4, h - 8, 8, 3, night ? '#187088' : '#20b8b8');
    return c;
  }

  if (b === 'neon') {
    // Closer cyber skyscrapers, glowing neon billboards, elevated monorail track & spotlights
    let x = 0;
    while (x < w) {
      const bw = 34 + Math.floor(r() * 28);
      const top = 22 + Math.floor(r() * 42);
      const cw = Math.min(bw, w - x);
      px(ctx, x, top, cw, h - top, night ? '#0a061c' : '#120a2c');
      px(ctx, x, top, cw, 2, '#504098');
      px(ctx, x, top, 2, h - top, '#382c74');
      // Vibrant pixel billboard with glowing border & graphic bars
      if (cw >= 28 && r() < 0.72) {
        const sx = x + 4;
        const sy = top + 8 + Math.floor(r() * 14);
        const col = ['#ff24a4', '#24f4ff', '#ffe030', '#60ff68'][Math.floor(r() * 4)];
        px(ctx, sx, sy, cw - 8, 14, '#060312');
        px(ctx, sx, sy, cw - 8, 1, col);
        px(ctx, sx, sy + 13, cw - 8, 1, col);
        px(ctx, sx, sy, 1, 14, col);
        px(ctx, sx + cw - 9, sy, 1, 14, col);
        for (let k = sx + 3; k < sx + cw - 11; k += 5) {
          px(ctx, k, sy + 4, 3, 6, col);
          px(ctx, k, sy + 4, 3, 2, '#ffffff');
        }
      }
      for (let wy = top + 28; wy < h - 16; wy += 7) {
        for (let wx = x + 5; wx < x + cw - 5; wx += 6) {
          if (r() < 0.35) px(ctx, wx, wy, 3, 3, r() < 0.5 ? '#ffe888' : '#24f4ff');
        }
      }
      x += bw;
    }
    // Elevated neon highway deck running across the mid layer
    px(ctx, 0, h - 14, w, 14, '#080414');
    px(ctx, 0, h - 14, w, 2, '#24f4ff');
    px(ctx, 0, h - 8, w, 1, '#ff24a4');
    for (let hx = 8; hx < w; hx += 24) px(ctx, hx, h - 11, 12, 2, '#ffe030');
    return c;
  }

  // Orbital Fortress: massive steel trusswork, hull decks, blinking reactor nodes & warning beacons
  const steelD = night ? '#1c0c14' : '#1a2232';
  const steelM = night ? '#3a1a24' : '#2e3c54';
  const steelL = night ? '#743844' : '#647c9c';
  const glow = night ? '#ff3038' : '#38ecff';
  for (let i = 0; i < 4; i++) {
    const gx = i * 96 + 8;
    px(ctx, gx, 0, 8, h, steelD);
    px(ctx, gx + 1, 0, 3, h, steelM);
    px(ctx, gx + 44, 0, 8, h, steelD);
    px(ctx, gx + 45, 0, 3, h, steelM);
    for (let y = 0; y < h; y += 20) {
      for (let k = 0; k < 36; k++) {
        px(ctx, gx + 8 + k, y + Math.floor((k * 20) / 36), 2, 2, steelM);
        px(ctx, gx + 8 + k, y + 18 - Math.floor((k * 20) / 36), 2, 2, steelM);
      }
      px(ctx, gx, y, 52, 3, steelD);
      px(ctx, gx, y, 52, 1, steelL);
    }
    px(ctx, gx + 2, 12, 4, 4, glow);
    px(ctx, gx + 46, 12, 4, 4, '#f8c020');
  }
  px(ctx, 0, 64, w, 10, steelD);
  px(ctx, 0, 64, w, 2, steelL);
  px(ctx, 0, 68, w, 2, glow);
  return c;
}

function buildNear(b: ZoneBiome, night: boolean): HTMLCanvasElement {
  const w = 320;
  const h = 54;
  const [c, ctx] = makeCanvas(w, h);

  if (b === 'ice') {
    // Low frost-crystal ridge & shimmering snowbanks
    for (let x = 0; x < w; x++) {
      const y = Math.round(18 + Math.sin((x / w) * Math.PI * 6) * 6 + Math.cos((x / w) * Math.PI * 14) * 3);
      px(ctx, x, y, 1, h - y, night ? '#122458' : '#3874c0');
      px(ctx, x, y, 1, 3, night ? '#58a8e8' : '#e4fbff');
    }
  } else if (b === 'jungle') {
    // Foreground fern & ancient stone terrace silhouette
    for (let x = 0; x < w; x += 8) {
      const top = 16 + ((x * 7) % 12);
      px(ctx, x, top, 8, h - top, night ? '#061a18' : '#104420');
      px(ctx, x + 1, top, 6, 2, night ? '#185444' : '#38a834');
    }
  } else if (b === 'desert') {
    // Low golden dune crest + ruined parapet stones
    for (let x = 0; x < w; x++) {
      const y = Math.round(22 + Math.sin((x / w) * Math.PI * 4) * 6);
      px(ctx, x, y, 1, h - y, night ? '#501e2c' : '#b86824');
      px(ctx, x, y, 1, 2, night ? '#a04c3c' : '#f4c058');
    }
  } else if (b === 'neon') {
    // Lower glowing cyber bridge railings & light posts
    px(ctx, 0, 26, w, h - 26, '#0a061c');
    px(ctx, 0, 26, w, 2, '#ff24a4');
    for (let x = 10; x < w; x += 40) {
      px(ctx, x, 10, 3, 20, '#382c74');
      px(ctx, x - 3, 8, 9, 4, '#24f4ff');
      px(ctx, x - 1, 9, 5, 2, '#ffffff');
    }
  } else {
    // Fortress lower catwalk deck & glowing coolant pipes
    px(ctx, 0, 22, w, h - 22, night ? '#180a10' : '#161e2e');
    px(ctx, 0, 22, w, 2, night ? '#68303c' : '#586c8c');
    px(ctx, 0, 30, w, 4, night ? '#b82028' : '#2498c8');
    px(ctx, 0, 31, w, 1, night ? '#ff9848' : '#a0f4ff');
    for (let x = 0; x < w; x += 32) px(ctx, x, 22, 4, 24, night ? '#2c141c' : '#283448');
  }
  return c;
}

export function zoneSpriteNames(b: ZoneBiome) {
  return {
    stone: `${b}_stone_128`,
    top: `${b}_top_128`,
    platform: `spr_platform_${b}`,
    bridge: `spr_bridge_${b}`,
    wall: `spr_breakable_wall_${b}`,
    block: `spr_pushable_block_${b}`,
    far: `bg_${b}_far`,
    mid: `bg_${b}_mid`,
    near: `bg_${b}_near`,
    farNight: `bg_${b}_far_night`,
    midNight: `bg_${b}_mid_night`,
    nearNight: `bg_${b}_near_night`,
  };
}

export function registerZoneArt(atlas: CanvasSpriteSink): void {
  if (typeof document === 'undefined') return;
  for (const b of ZONE_BIOMES) {
    const n = zoneSpriteNames(b);
    atlas.registerCanvas(n.stone, buildStone(b), 0, 0);
    atlas.registerCanvas(n.top, buildTop(b), 0, 0);
    atlas.registerCanvas(n.platform, buildPlatform(b), 32, 10);
    atlas.registerCanvas(n.bridge, buildBridge(b), 8, 8);
    atlas.registerCanvas(n.wall, buildWall(b), 16, 32);
    atlas.registerCanvas(n.block, buildPushBlock(b), 16, 16);
    atlas.registerCanvas(n.far, buildFar(b, false), 0, 0);
    atlas.registerCanvas(n.mid, buildMid(b, false), 0, 0);
    atlas.registerCanvas(n.near, buildNear(b, false), 0, 0);
    atlas.registerCanvas(n.farNight, buildFar(b, true), 0, 0);
    atlas.registerCanvas(n.midNight, buildMid(b, true), 0, 0);
    atlas.registerCanvas(n.nearNight, buildNear(b, true), 0, 0);
  }
}
