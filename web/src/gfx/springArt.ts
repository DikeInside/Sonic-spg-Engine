/**
 * Molle con il disegno del bioma (Milestone 9, punto 2.5). Ogni bioma ha la sua base, bassa, nel materiale del suo
 * terreno, e una spirale del suo colore; il cuscinetto resta rosso o giallo, perché dice quanto spinge la molla.
 * Hanno la misura, l'origine e i 10 fotogrammi delle molle classiche (gli sprite `spr_spring_*` degli asset), con il cuscinetto negli stessi punti: si posano e scattano allo stesso modo.
 *
 * Il disegno si fa in coordinate della molla: `u` cresce dalla base verso la faccia che spinge, `w` va di traverso
 * (0 in mezzo). Le molle dritte leggono un pixel per pixel, la diagonale ruota le coordinate di 45°.
 */
import { BIOME_IDS, type BiomeId } from '../game/biome';
import { getBiomePlugin } from '../game/plugins';
import { pluginBiome, pluginImageName } from './biomeImages';
import type { CanvasSpriteSink } from './foundryArt';
import { ZONE_PALETTES } from './zoneArt';

export type SpringColor = 'red' | 'yellow';
/** Verticale, diagonale (in su a destra) e orizzontale (verso destra), come gli sprite classici. */
export type SpringFacing = 'v' | 'd' | 'h';
export type SpringState = 'rest' | 'compressed' | 'extended';
export type SpringMotif = 'shell' | 'gold_band' | 'rivets' | 'frost' | 'vine' | 'carving' | 'neon' | 'hazard';

export interface SpringLook {
  outline: string;
  /** Base: scura, media, chiara. */
  base: readonly [string, string, string];
  /** Spirale: scura, chiara. */
  coil: readonly [string, string];
  /** Il segno del bioma sulla base. */
  motif: SpringMotif;
  motifColors: readonly [string, string];
}

/** Cuscinetto: scuro, pieno, lucido. Gli stessi in tutti i biomi. */
export const SPRING_PADS: Record<SpringColor, readonly [string, string, string]> = {
  red: ['#8c0c14', '#e8343c', '#ff9aa0'],
  yellow: ['#8c6400', '#f8c830', '#fff0a0'],
};

const Z = ZONE_PALETTES;

export const SPRING_LOOKS: Record<BiomeId, SpringLook> = {
  // Emerald: una conchiglia della spiaggia, color sabbia con le coste corallo, spirale d'acciaio.
  emerald: { outline: '#4a1c14', base: ['#c87858', '#f4c8a0', '#fff4e0'], coil: ['#5c6484', '#d4dcec'], motif: 'shell', motifColors: ['#d05c40', '#ffffff'] },
  // Rovine: pietra di giada con una fascia d'oro, spirale di bronzo.
  ruins: { outline: '#12102c', base: ['#1e5262', '#30788a', '#58a8b0'], coil: ['#8a6420', '#ecc868'], motif: 'gold_band', motifColors: ['#b88a2c', '#f4dc8c'] },
  // Fonderia: ferro scuro con i chiodi roventi, spirale di rame.
  foundry: { outline: '#0e0608', base: ['#2a1a1c', '#4a3034', '#6e5054'], coil: ['#7a3c20', '#d88850'], motif: 'rivets', motifColors: ['#ff8c18', '#ffe070'] },
  // Ghiacciaio: ghiaccio con la brina sopra e i ghiaccioli, spirale d'acciaio chiaro.
  ice: { outline: Z.ice.mortar, base: [Z.ice.blockLo, Z.ice.block, Z.ice.blockMid], coil: ['#5888b8', '#e0f8ff'], motif: 'frost', motifColors: [Z.ice.blockHi, '#ffffff'] },
  // Giungla: legno con una liana e le foglie, spirale brunita.
  jungle: { outline: Z.jungle.mortar, base: [Z.jungle.blockLo, Z.jungle.block, Z.jungle.blockHi], coil: ['#4c5a2c', '#b8c878'], motif: 'vine', motifColors: [Z.jungle.accentLo, Z.jungle.accentHi] },
  // Deserto: arenaria con intarsi turchesi a losanga, spirale di bronzo.
  desert: { outline: Z.desert.mortar, base: [Z.desert.blockLo, Z.desert.block, Z.desert.blockMid], coil: ['#7c4c24', '#e0b070'], motif: 'carving', motifColors: [Z.desert.accentLo, Z.desert.accentHi] },
  // Neon: metallo scuro con una linea al neon, spirale cromata.
  neon: { outline: Z.neon.mortar, base: [Z.neon.blockLo, Z.neon.block, Z.neon.blockHi], coil: ['#7880a8', '#e8ecff'], motif: 'neon', motifColors: [Z.neon.accent, Z.neon.accentHi] },
  // Fortezza: canna di fucile con le strisce di pericolo, spirale d'acciaio.
  fortress: { outline: Z.fortress.mortar, base: [Z.fortress.blockLo, Z.fortress.block, Z.fortress.blockMid], coil: ['#5c708c', '#d8e8f8'], motif: 'hazard', motifColors: [Z.fortress.accentLo, Z.fortress.blockDeep] },
};

/** Fotogrammi come quelli classici: 0 a riposo, 1, 2 e 9 schiacciata, da 3 a 8 distesa. */
export const SPRING_FRAME_STATES: readonly SpringState[] = [
  'rest',
  'compressed',
  'compressed',
  'extended',
  'extended',
  'extended',
  'extended',
  'extended',
  'extended',
  'compressed',
];

/** Misura del fotogramma e origine, uguali agli sprite classici (nel manifest degli asset di Orbinaut). */
export const SPRING_FRAME: Record<SpringFacing, { w: number; h: number; ox: number; oy: number }> = {
  v: { w: 32, h: 32, ox: 16, oy: 24 },
  h: { w: 32, h: 32, ox: 8, oy: 16 },
  d: { w: 44, h: 43, ox: 17, oy: 26 },
};

/**
 * La base è una coppa: un fondo alto `SPRING_BASE` e due sponde che salgono fino sotto il cuscinetto a riposo.
 * Il cuscinetto (spesso 8 px) comincia a `SPRING_PAD_U`: schiacciato poggia sul fondo, fra le sponde.
 */
export const SPRING_BASE = 5;
export const SPRING_PAD_THICK = 8;
export const SPRING_PAD_U: Record<SpringState, number> = { rest: 8, compressed: SPRING_BASE, extended: 24 };

function isStockBiome(id: string): id is BiomeId {
  return (BIOME_IDS as readonly string[]).includes(id);
}

/**
 * Il bioma di serie di cui una molla prende il disegno: il suo, o per un plugin di bioma quello scelto con `springs`
 * (di serie quello di `base`, poi Emerald). Un bioma che non c'è ha le molle di Emerald.
 */
export function springLookId(biome: string | undefined): BiomeId {
  if (!biome) return 'emerald';
  if (isStockBiome(biome)) return biome;
  const plugin = getBiomePlugin(biome);
  return plugin?.springs ?? plugin?.base ?? 'emerald';
}

export function springLook(biome: string | undefined): SpringLook {
  return SPRING_LOOKS[springLookId(biome)];
}

/** Nome dello sprite della molla nel bioma: quella del plugin di bioma se ne porta una. */
export function springSpriteName(biome: string | undefined, facing: SpringFacing, color: SpringColor): string {
  const plugin = pluginBiome(biome);
  const own = plugin?.springImages?.[facing]?.[color];
  if (plugin && own) return pluginImageName(plugin, own);
  return `spr_spring_${facing}_${color}_${springLookId(biome)}`;
}

/**
 * Colore del segno del bioma su un pixel della base: `r` è la riga interna (0 in basso), `top` l'ultima riga interna
 * di quella colonna (2 sul fondo, 5 sulle sponde), `c` la colonna.
 */
function motifPixel(look: SpringLook, r: number, top: number, c: number): string {
  const [dark, mid, light] = look.base;
  const plain = r === top ? light : r === 0 ? dark : mid;
  const [m0, m1] = look.motifColors;
  switch (look.motif) {
    case 'shell':
      // Le coste si allargano dal fondo al bordo, come in un ventaglio; il bordo è chiaro e smerlato
      if (r === top) return c % 4 === 2 ? m0 : m1;
      if (r === 0) return c % 4 === 0 ? m0 : dark;
      return c % 4 === 2 ? m0 : c % 4 === 3 ? light : mid;
    case 'gold_band':
      return r === 1 ? (c % 6 === 3 ? m1 : m0) : plain;
    case 'rivets':
      if (r !== 1 && r !== 4) return plain;
      return c % 6 === 3 ? m1 : c % 6 === 2 || c % 6 === 4 ? m0 : plain;
    case 'frost':
      if (r === top) return m1;
      return r === top - 1 && c % 5 === 1 ? m0 : plain;
    case 'vine': {
      if (r === [0, 1, 2, 1][c % 4]) return m1;
      if (r === 2 && c % 8 === 6) return m0;
      return r === 1 && c % 7 === 0 ? dark : plain;
    }
    case 'carving': {
      const k = c % 10;
      if (k === 5) return r === 1 ? m1 : m0;
      return r === 1 && (k === 4 || k === 6) ? m0 : plain;
    }
    case 'neon':
      return r === 1 ? (c < 5 || c > 26 ? m0 : m1) : plain;
    case 'hazard':
      return ((c + r) >> 1) % 2 === 0 ? m0 : m1;
    default:
      return plain;
  }
}

/**
 * Colore della molla nel punto (u, w) delle sue coordinate, o null se è vuoto. `half` è mezza lunghezza del cuscinetto
 * (la base è 1 px più stretta per parte).
 */
export function springPixel(look: SpringLook, color: SpringColor, state: SpringState, u: number, w: number, half: number): string | null {
  const pad = SPRING_PADS[color];
  const aw = Math.abs(w);
  const p0 = SPRING_PAD_U[state];
  const p1 = p0 + SPRING_PAD_THICK;
  if (u >= p0 && u < p1 && aw < half) {
    if (u < p0 + 1 || u >= p1 - 1 || aw >= half - 1) return look.outline;
    if (u >= p1 - 2) return pad[2];
    if (u < p0 + 2) return pad[0];
    // Un riflesso corto verso sinistra (in alto per la molla diagonale).
    if (u >= p1 - 3 && w > -half + 2 && w < -half + 8) return pad[2];
    return pad[1];
  }
  const bh = half - 1;
  const wall = half >= 16 ? 4 : 3;
  const inner = bh - wall;
  const wallTop = SPRING_PAD_U.rest;
  if (u >= 0 && aw < bh && (u < SPRING_BASE || (aw >= inner && u < wallTop))) {
    const top = aw >= inner ? wallTop : SPRING_BASE;
    if (u < 1 || u >= top - 1 || aw >= bh - 1) return look.outline;
    // Il fianco interno delle sponde, sopra il fondo.
    if (aw < inner + 1 && u >= SPRING_BASE - 1) return look.outline;
    return motifPixel(look, Math.floor(u) - 1, top - 3, Math.floor(w + 16));
  }
  const coilHalf = Math.min(8, inner - 1);
  if (u >= SPRING_BASE && u < p0 && aw < coilHalf) {
    const len = p0 - SPRING_BASE;
    if (len <= 3) {
      // A riposo: anelli stretti uno sull'altro.
      if (aw >= coilHalf - 1) return look.outline;
      return Math.floor(u) % 2 === 0 ? look.coil[1] : look.coil[0];
    }
    // Distesa: un filo a zig-zag, un giro ogni 10 px, senza buchi fra una riga e l'altra.
    const amp = coilHalf - 2.5;
    const t = ((u - SPRING_BASE) % 10) / 10;
    const target = -amp + 2 * amp * (t < 0.5 ? t * 2 : 2 - t * 2);
    const d = Math.abs(w - target);
    if (d < 1.25) return look.coil[1];
    if (d < 2.25) return look.coil[0];
  }
  return null;
}

/** La molla diagonale: il punto u = 0 (dietro la base) e la diagonale verso cui spinge. */
const DIAG_ANCHOR = { x: 20 - 12 / Math.SQRT2, y: 23 + 12 / Math.SQRT2 };
const DIAG_HALF = 12;
/** Ultima riga del piede della molla diagonale: la riga sotto il pavimento, come quella classica. */
const DIAG_FOOT_BOTTOM = 40;

/** Colore di un pixel del fotogramma (x, y). */
export function springFramePixel(look: SpringLook, color: SpringColor, facing: SpringFacing, state: SpringState, x: number, y: number): string | null {
  const F = SPRING_FRAME[facing];
  if (facing === 'v') return springPixel(look, color, state, F.h - 1 - y + 0.5, x + 0.5 - F.w / 2, F.w / 2);
  if (facing === 'h') return springPixel(look, color, state, x + 0.5, y + 0.5 - F.h / 2, F.h / 2);
  const rx = x + 0.5 - DIAG_ANCHOR.x;
  const ry = y + 0.5 - DIAG_ANCHOR.y;
  const u = (rx - ry) / Math.SQRT2;
  const w = (rx + ry) / Math.SQRT2;
  const c = springPixel(look, color, state, u, w, DIAG_HALF);
  if (c) return c;
  // Il piede: dietro la base, fino al pavimento e al bordo sinistro.
  const bh = DIAG_HALF - 1;
  if (u < 0 && Math.abs(w) < bh && x >= 1 && y <= DIAG_FOOT_BOTTOM) {
    if (x === 1 || y === DIAG_FOOT_BOTTOM || Math.abs(w) >= bh - 1) return look.outline;
    return y >= DIAG_FOOT_BOTTOM - 2 ? look.base[0] : look.base[1];
  }
  return null;
}

/** Striscia dei 10 fotogrammi di una molla, uno accanto all'altro. */
export function buildSpringStrip(look: SpringLook, color: SpringColor, facing: SpringFacing): HTMLCanvasElement {
  const F = SPRING_FRAME[facing];
  const c = document.createElement('canvas');
  c.width = F.w * SPRING_FRAME_STATES.length;
  c.height = F.h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  SPRING_FRAME_STATES.forEach((state, f) => {
    for (let y = 0; y < F.h; y++) {
      // Pixel uguali vicini in una riga: un solo rettangolo.
      let runColor: string | null = null;
      let runStart = 0;
      for (let x = 0; x <= F.w; x++) {
        const col = x < F.w ? springFramePixel(look, color, facing, state, x, y) : null;
        if (col !== runColor) {
          if (runColor) {
            ctx.fillStyle = runColor;
            ctx.fillRect(f * F.w + runStart, y, x - runStart, 1);
          }
          runColor = col;
          runStart = x;
        }
      }
    }
  });
  return c;
}

/** Registra le molle di ogni bioma. */
export function registerSpringArt(atlas: CanvasSpriteSink): void {
  for (const biome of BIOME_IDS) {
    const look = SPRING_LOOKS[biome];
    for (const facing of ['v', 'd', 'h'] as const) {
      for (const color of ['red', 'yellow'] as const) {
        const F = SPRING_FRAME[facing];
        atlas.registerCanvas(springSpriteName(biome, facing, color), buildSpringStrip(look, color, facing), F.ox, F.oy, SPRING_FRAME_STATES.length);
      }
    }
  }
}
