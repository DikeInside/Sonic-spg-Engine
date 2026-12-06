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

function buildStone(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(128, 128);
  const r = rng(4200 + b.length * 37 + b.charCodeAt(0) * 13);
  px(ctx, 0, 0, 128, 128, P.mortar);

  if (b === 'ice') {
    // Ice Cap style: faceted asymmetric crystal masonry + glowing aquamarine veins + diagonal shine
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const shift = (row % 2) * 32;
      for (let col = 0; col < 2; col++) {
        const bx = (col * 64 + shift) % 128;
        // Wide crystal slab (40x32) + tall vertical crystal block (24x32)
        for (const o of [0, -128]) {
          if (bx + o + 40 > 0 && bx + o < 128) {
            bevelBlock(ctx, P, bx + o, y, 40, 32, 2);
            // Faceted diagonal specular reflection
            for (let d = 0; d < 14; d++) {
              px(ctx, bx + o + 6 + d, y + 5 + d, 3, 1, d < 5 ? P.accentHi : P.blockHi);
              px(ctx, bx + o + 14 + d, y + 4 + d, 2, 1, P.blockMid);
            }
            // Embedded diamond ice crystal in alternating slabs
            if ((row + col) % 2 === 0) {
              const cx = bx + o + 28;
              const cy = y + 16;
              px(ctx, cx, cy - 6, 2, 12, P.accent);
              px(ctx, cx - 2, cy - 4, 6, 8, P.accent);
              px(ctx, cx - 4, cy - 2, 10, 4, P.blockMid);
              px(ctx, cx - 1, cy - 5, 2, 4, P.accentHi);
            }
          }
          const sx = bx + 40 + o;
          if (sx + 24 > 0 && sx < 128) {
            bevelBlock(ctx, P, sx, y, 24, 16, 2);
            bevelBlock(ctx, P, sx, y + 16, 24, 16, 2);
            px(ctx, sx + 5, y + 4, 8, 2, P.blockHi);
            px(ctx, sx + 10, y + 20, 6, 2, P.accent);
          }
        }
      }
    }
    return c;
  }

  if (b === 'jungle') {
    // Angel Island / Mystic Jungle: rich checkerboard earth + carved moss-draped temple blocks + thick tree roots
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 32;
        const y = row * 32;
        const alt = (row + col) % 2 === 0;
        if (alt) {
          // Warm faceted earth block with checkerboard sub-stones
          bevelBlock(ctx, P, x, y, 32, 32, 2);
          ditherRect(ctx, x + 3, y + 3, 12, 12, P.blockMid, P.block);
          ditherRect(ctx, x + 17, y + 17, 12, 12, P.block, P.blockLo);
          // Carved golden-moss relief motif
          px(ctx, x + 10, y + 10, 12, 12, P.blockDeep);
          px(ctx, x + 11, y + 11, 10, 10, P.blockLo);
          px(ctx, x + 13, y + 13, 6, 6, P.blockMid);
          px(ctx, x + 14, y + 14, 3, 2, P.blockHi);
        } else {
          // Stacked horizontal temple slabs with creeping emerald moss
          bevelBlock(ctx, P, x, y, 32, 16, 2);
          bevelBlock(ctx, P, x, y + 16, 16, 16, 2);
          bevelBlock(ctx, P, x + 16, y + 16, 16, 16, 2);
          // Lush moss clinging along seams
          px(ctx, x + 3, y + 1, 14, 3, P.accentLo);
          px(ctx, x + 4, y + 1, 10, 2, P.accent);
          px(ctx, x + 6, y + 1, 4, 1, P.accentHi);
          px(ctx, x + 18, y + 16, 10, 3, P.accentLo);
          px(ctx, x + 19, y + 16, 7, 2, P.accent);
        }
      }
    }
    // Winding gnarled jungle roots tying the tile together vertically
    for (const startX of [22, 86]) {
      let rx = startX;
      for (let y = 0; y < 128; y++) {
        rx = startX + Math.round(Math.sin((y / 128) * Math.PI * 4) * 5);
        wrapPx(ctx, 128, rx - 1, y, 4, 1, P.blockDeep);
        wrapPx(ctx, 128, rx, y, 2, 1, P.blockMid);
        if (y % 4 < 2) wrapPx(ctx, 128, rx, y, 1, 1, P.blockHi);
      }
    }
    return c;
  }

  if (b === 'desert') {
    // Sandopolis Zone: sculpted sandstone masonry with inlaid turquoise lapis tiles & golden hieroglyphs
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const off = (row % 2) * 32;
      for (let col = 0; col < 2; col++) {
        const bx = (col * 64 + off) % 128;
        for (const o of [0, -128]) {
          // Tall carved pyramid block (32x32)
          if (bx + o + 32 > 0 && bx + o < 128) {
            bevelBlock(ctx, P, bx + o, y, 32, 32, 2);
            // Recessed sandstone cartouche frame
            px(ctx, bx + o + 6, y + 6, 20, 20, P.blockDeep);
            px(ctx, bx + o + 7, y + 7, 18, 18, P.blockLo);
            px(ctx, bx + o + 8, y + 8, 16, 16, P.block);
            // Turquoise lapis-lazuli eye/ankh jewel inlay
            if ((row + col) % 2 === 0) {
              px(ctx, bx + o + 12, y + 10, 8, 8, P.accentLo);
              px(ctx, bx + o + 13, y + 11, 6, 6, P.accent);
              px(ctx, bx + o + 14, y + 12, 3, 2, P.accentHi);
              px(ctx, bx + o + 15, y + 18, 2, 6, P.blockHi);
              px(ctx, bx + o + 11, y + 20, 10, 2, P.blockHi);
            } else {
              // Stepped gold zigzag frieze
              for (let k = 0; k < 14; k += 2) {
                px(ctx, bx + o + 9 + k, y + 12 + (k % 4 === 0 ? 0 : 3), 2, 2, P.blockHi);
                px(ctx, bx + o + 9 + k, y + 18 + (k % 4 === 0 ? 2 : 0), 2, 2, P.blockDeep);
              }
            }
          }
          // Twin horizontal strata bricks (32x16 x 2)
          const sx = bx + 32 + o;
          if (sx + 32 > 0 && sx < 128) {
            bevelBlock(ctx, P, sx, y, 32, 16, 2);
            bevelBlock(ctx, P, sx, y + 16, 32, 16, 2);
            px(ctx, sx + 4, y + 8, 24, 1, P.blockLo);
            px(ctx, sx + 4, y + 9, 24, 1, P.blockMid);
            // Inlaid lapis trim bar
            px(ctx, sx + 8, y + 22, 16, 4, P.accentLo);
            px(ctx, sx + 9, y + 23, 14, 2, P.accent);
            px(ctx, sx + 10, y + 23, 6, 1, P.accentHi);
          }
        }
      }
    }
    return c;
  }

  if (b === 'neon') {
    // Studiopolis / Stardust Speedway: deep violet-steel panels, glowing neon circuit rails & gold casino studs
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 32;
        const y = row * 32;
        bevelBlock(ctx, P, x, y, 32, 32, 2);
        const checker = (row + col) % 2 === 0;
        if (checker) {
          // Recessed neon diamond light module
          px(ctx, x + 6, y + 6, 20, 20, P.mortar);
          ditherRect(ctx, x + 7, y + 7, 18, 18, P.blockDeep, P.blockLo);
          const col1 = row % 2 === 0 ? P.accent : P.accentHi;
          const col2 = row % 2 === 0 ? '#ffc4ec' : '#d0ffff';
          px(ctx, x + 8, y + 8, 16, 2, col1);
          px(ctx, x + 8, y + 22, 16, 2, col1);
          px(ctx, x + 8, y + 8, 2, 16, col1);
          px(ctx, x + 22, y + 8, 2, 16, col1);
          px(ctx, x + 13, y + 13, 6, 6, col1);
          px(ctx, x + 14, y + 14, 4, 4, col2);
        } else {
          // Brushed circuit conduits + gold arcade indicator LEDs
          const rail = col % 2 === 0 ? P.accentHi : P.accent;
          px(ctx, x + 2, y + 10, 28, 2, P.mortar);
          px(ctx, x + 2, y + 11, 28, 1, rail);
          px(ctx, x + 15, y + 2, 2, 28, P.mortar);
          px(ctx, x + 15, y + 2, 1, 28, rail);
          px(ctx, x + 13, y + 9, 5, 5, '#ffffff');
          px(ctx, x + 14, y + 10, 3, 3, rail);
          for (let i = 0; i < 3; i++) {
            px(ctx, x + 5 + i * 8, y + 22, 4, 4, P.mortar);
            px(ctx, x + 6 + i * 8, y + 23, 2, 2, i === 1 ? P.accentLo : P.accentHi);
          }
        }
      }
    }
    return c;
  }

  // Orbital Fortress (Death Egg): riveted titanium armor plating, hazard bars, vents & reactor conduits
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 32;
      const y = row * 32;
      bevelBlock(ctx, P, x, y, 32, 32, 2);
      rivet(ctx, x + 4, y + 4, P.blockHi, P.mortar);
      rivet(ctx, x + 26, y + 4, P.blockHi, P.mortar);
      rivet(ctx, x + 4, y + 26, P.blockHi, P.mortar);
      rivet(ctx, x + 26, y + 26, P.blockHi, P.mortar);

      const mode = (row * 3 + col) % 4;
      if (mode === 0) {
        // Glowing cyan energy core conduit
        px(ctx, x + 8, y + 10, 16, 12, P.mortar);
        px(ctx, x + 9, y + 11, 14, 10, '#103854');
        px(ctx, x + 10, y + 13, 12, 6, P.accentHi);
        px(ctx, x + 11, y + 15, 10, 2, '#ffffff');
      } else if (mode === 1) {
        // Cooling vent grille
        px(ctx, x + 7, y + 8, 18, 16, P.mortar);
        for (let v = 0; v < 4; v++) {
          px(ctx, x + 9, y + 10 + v * 4, 14, 2, P.blockMid);
          px(ctx, x + 9, y + 10 + v * 4, 14, 1, P.blockHi);
        }
      } else if (mode === 2) {
        // Diagonal yellow-black hazard strip + red status light
        for (let yy = 0; yy < 6; yy++) {
          for (let xx = 0; xx < 20; xx++) {
            const on = ((xx + yy) & 7) < 4;
            px(ctx, x + 6 + xx, y + 13 + yy, 1, 1, on ? P.accentLo : '#141620');
          }
        }
        px(ctx, x + 14, y + 6, 4, 4, P.mortar);
        px(ctx, x + 15, y + 7, 2, 2, P.accent);
      } else {
        // Cross-braced X-girder armor plate
        px(ctx, x + 8, y + 8, 16, 16, P.blockLo);
        for (let k = 0; k < 14; k++) {
          px(ctx, x + 9 + k, y + 9 + k, 2, 2, P.blockMid);
          px(ctx, x + 21 - k, y + 9 + k, 2, 2, P.blockMid);
        }
        px(ctx, x + 14, y + 14, 4, 4, P.blockHi);
      }
      // Consume rng slightly for future determinism parity
      r();
    }
  }
  return c;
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
