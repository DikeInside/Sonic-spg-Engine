/**
 * Procedural 16-bit pixel art for Zones 4-8 (Glacier, Jungle, Desert, Neon, Fortress).
 * Like foundryArt.ts, every sprite is drawn once at startup into a canvas and registered
 * in the atlas with the same size/origin conventions as the Orbinaut sprites it replaces,
 * so the renderer and the editor can skin any biome without special cases.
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

/** Deterministic PRNG (mulberry32): the art is identical on every load. */
function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Colours of one biome: ground blocks, the walkable surface, platforms and accents. */
export interface ZonePalette {
  mortar: string;
  block: string;
  blockHi: string;
  blockLo: string;
  noiseA: string;
  noiseB: string;
  accent: string;
  accentHi: string;
  /** Surface strip rows from the top edge down. */
  surface: string[];
  surfaceShade: string;
  /** Thumbnail / fallback colours. */
  sky: [string, string];
  skyNight: [string, string];
  ground: string;
}

export const ZONE_PALETTES: Record<ZoneBiome, ZonePalette> = {
  ice: {
    mortar: '#0c1c34',
    block: '#4a78b0',
    blockHi: '#9cc8f0',
    blockLo: '#203c6c',
    noiseA: '#5a88c0',
    noiseB: '#3a6498',
    accent: '#c8ecff',
    accentHi: '#ffffff',
    surface: ['#7898c0', '#ffffff', '#f4fbff', '#e4f2ff', '#cce4fa', '#b0d0f0', '#8cb4e0'],
    surfaceShade: '#5a84b8',
    sky: ['#3a7ad8', '#c8e8ff'],
    skyNight: ['#040a24', '#1c2c6a'],
    ground: '#cce4fa',
  },
  jungle: {
    mortar: '#140c06',
    block: '#5a3a1c',
    blockHi: '#8a5a2c',
    blockLo: '#2c1a0c',
    noiseA: '#6a4624',
    noiseB: '#4a2e14',
    accent: '#3aa02a',
    accentHi: '#8ae84a',
    surface: ['#143a0c', '#4ac82a', '#7ae83c', '#3aa824', '#2a8a1c', '#1c6a14', '#3a2a10'],
    surfaceShade: '#24160a',
    sky: ['#2a9ad8', '#b8f0c8'],
    skyNight: ['#020a10', '#0c2a28'],
    ground: '#1c6a14',
  },
  desert: {
    mortar: '#6a4418',
    block: '#d8a050',
    blockHi: '#f8d08c',
    blockLo: '#a8702c',
    noiseA: '#e0ac60',
    noiseB: '#c08840',
    accent: '#7a4c1c',
    accentHi: '#30a8b8',
    surface: ['#a8702c', '#fff0b8', '#f8dc8c', '#f0c870', '#e0b058', '#d0a050', '#b88438'],
    surfaceShade: '#8a5a24',
    sky: ['#3888e8', '#ffe0a0'],
    skyNight: ['#1a0c3a', '#e86848'],
    ground: '#f0c870',
  },
  neon: {
    mortar: '#06040e',
    block: '#1c1830',
    blockHi: '#3c3460',
    blockLo: '#0c0a18',
    noiseA: '#241e3c',
    noiseB: '#14102a',
    accent: '#ff2a9c',
    accentHi: '#28e8ff',
    surface: ['#0a0818', '#8a86a8', '#5c5880', '#28e8ff', '#a0f8ff', '#28e8ff', '#1c1830'],
    surfaceShade: '#06040e',
    sky: ['#120628', '#6a1a6a'],
    skyNight: ['#04020c', '#1a1040'],
    ground: '#1c1830',
  },
  fortress: {
    mortar: '#0a0e16',
    block: '#3a4454',
    blockHi: '#7a8aa0',
    blockLo: '#1c2430',
    noiseA: '#444e60',
    noiseB: '#2c3442',
    accent: '#ff3838',
    accentHi: '#40e0ff',
    surface: ['#0e141c', '#c8d4e4', '#9aa8bc', '#6a788c', '#40e0ff', '#2a8cb0', '#28303c'],
    surfaceShade: '#10161e',
    sky: ['#000008', '#0a1840'],
    skyNight: ['#08000a', '#3a0a14'],
    ground: '#3a4454',
  },
};

/** Bevelled block with dithered grain (w x h incl. 1px mortar on the top/left). */
function block(ctx: Ctx, P: ZonePalette, x: number, y: number, w: number, h: number, r: () => number): void {
  px(ctx, x + 1, y + 1, w - 1, h - 1, P.block);
  px(ctx, x + 1, y + 1, w - 1, 1, P.blockHi);
  px(ctx, x + 1, y + 1, 1, h - 1, P.blockHi);
  px(ctx, x + 1, y + h - 1, w - 1, 1, P.blockLo);
  px(ctx, x + w - 1, y + 1, 1, h - 1, P.blockLo);
  const n = Math.floor((w * h) / 22);
  for (let i = 0; i < n; i++) {
    const gx = x + 2 + Math.floor(r() * (w - 4));
    const gy = y + 2 + Math.floor(r() * (h - 4));
    px(ctx, gx, gy, 1, 1, r() < 0.5 ? P.noiseA : P.noiseB);
  }
}

function rivet(ctx: Ctx, x: number, y: number, hi: string, lo: string): void {
  px(ctx, x, y, 2, 2, hi);
  px(ctx, x + 1, y + 1, 1, 1, lo);
}

// ---------------------------------------------------------------------------
// Ground texture (128x128, seamless)
// ---------------------------------------------------------------------------

function buildStone(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(128, 128);
  const r = rng(4100 + b.length * 31 + b.charCodeAt(0));
  px(ctx, 0, 0, 128, 128, P.mortar);

  if (b === 'neon' || b === 'fortress') {
    // Square panels with seams, rivets and light details
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 32;
        const y = row * 32;
        block(ctx, P, x, y, 32, 32, r);
        if (b === 'fortress') {
          rivet(ctx, x + 3, y + 3, P.blockHi, P.mortar);
          rivet(ctx, x + 27, y + 3, P.blockHi, P.mortar);
          rivet(ctx, x + 3, y + 27, P.blockHi, P.mortar);
          rivet(ctx, x + 27, y + 27, P.blockHi, P.mortar);
          const k = r();
          if (k < 0.3) {
            // Vent slits
            for (let v = 0; v < 4; v++) px(ctx, x + 8, y + 9 + v * 4, 16, 2, P.mortar);
          } else if (k < 0.45) {
            px(ctx, x + 13, y + 13, 6, 6, P.mortar);
            px(ctx, x + 14, y + 14, 4, 4, r() < 0.5 ? P.accent : P.accentHi);
          } else if (k < 0.7) {
            px(ctx, x + 6, y + 15, 20, 2, P.blockLo);
            px(ctx, x + 6, y + 15, 20, 1, P.blockHi);
          }
        } else {
          // Neon: circuit traces along the panels
          const col1 = r() < 0.5 ? P.accent : P.accentHi;
          if (r() < 0.55) {
            const ty = y + 6 + Math.floor(r() * 20);
            px(ctx, x + 2, ty, 18 + Math.floor(r() * 10), 1, col1);
            px(ctx, x + 2, ty, 2, 2, col1);
          }
          if (r() < 0.4) {
            const tx = x + 6 + Math.floor(r() * 20);
            px(ctx, tx, y + 3, 1, 14 + Math.floor(r() * 12), col1);
          }
          if (r() < 0.3) {
            for (let w = 0; w < 3; w++) px(ctx, x + 8 + w * 6, y + 24, 3, 3, r() < 0.5 ? '#ffd840' : P.blockHi);
          }
        }
      }
    }
    return c;
  }

  if (b === 'jungle') {
    // Rounded field stones packed in dark soil, crossed by roots and moss
    px(ctx, 0, 0, 128, 128, '#2a1a0c');
    for (let i = 0; i < 70; i++) {
      const cx = Math.floor(r() * 128);
      const cy = Math.floor(r() * 128);
      const rw = 5 + Math.floor(r() * 9);
      const rh = 4 + Math.floor(r() * 6);
      for (const ox of [0, -128, 128]) {
        for (const oy of [0, -128, 128]) {
          ctx.fillStyle = P.blockLo;
          ctx.beginPath();
          ctx.ellipse(cx + ox, cy + oy, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = r() < 0.5 ? P.block : P.noiseA;
          ctx.beginPath();
          ctx.ellipse(cx + ox - 1, cy + oy - 1, rw - 1, rh - 1, 0, 0, Math.PI * 2);
          ctx.fill();
          px(ctx, cx + ox - rw + 3, cy + oy - rh + 1, rw, 1, P.blockHi);
        }
      }
    }
    // Roots
    for (let k = 0; k < 5; k++) {
      let x = Math.floor(r() * 128);
      for (let y = 0; y < 128; y++) {
        x += Math.round((r() - 0.5) * 2);
        px(ctx, ((x % 128) + 128) % 128, y, 2, 1, '#6a4a24');
        px(ctx, (((x + 1) % 128) + 128) % 128, y, 1, 1, '#8a6434');
      }
    }
    // Moss
    for (let i = 0; i < 40; i++) px(ctx, Math.floor(r() * 126), Math.floor(r() * 126), 2, 1, r() < 0.6 ? P.accent : P.accentHi);
    return c;
  }

  // Brick-like bonds: ice blocks (crystals) and sandstone (strata + glyphs)
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let col = 0; col < 4; col++) {
      const x = col * 32 + off;
      const seed = Math.floor(r() * 1e9);
      const deco = r();
      for (const wrapX of [x, x - 128]) {
        if (wrapX + 32 <= 0 || wrapX >= 128) continue;
        block(ctx, P, wrapX, y, 32, 16, rng(seed));
        if (b === 'ice') {
          // Diagonal frost streaks and an embedded crystal now and then
          const rr = rng(seed + 7);
          for (let s = 0; s < 2; s++) {
            const sx = wrapX + 4 + Math.floor(rr() * 20);
            for (let i = 0; i < 6; i++) px(ctx, sx + i, y + 3 + i, 1, 1, P.blockHi);
          }
          if (deco < 0.22) {
            const cx = wrapX + 10 + Math.floor(rr() * 12);
            px(ctx, cx, y + 4, 2, 8, P.accent);
            px(ctx, cx - 1, y + 6, 4, 4, P.accent);
            px(ctx, cx, y + 5, 1, 2, P.accentHi);
          }
        } else {
          // Desert: horizontal strata, carved glyphs on some bricks
          px(ctx, wrapX + 2, y + 9, 28, 1, P.noiseB);
          if (deco < 0.25) {
            const gx = wrapX + 9;
            px(ctx, gx, y + 4, 2, 7, P.accent);
            px(ctx, gx + 4, y + 4, 4, 2, P.accent);
            px(ctx, gx + 4, y + 8, 4, 3, P.accent);
            px(ctx, gx + 11, y + 5, 3, 3, P.accent);
            px(ctx, gx + 12, y + 8, 1, 3, P.accent);
          } else if (deco < 0.32) {
            px(ctx, wrapX + 12, y + 5, 8, 6, P.accentHi);
            px(ctx, wrapX + 13, y + 6, 6, 4, '#58d0d8');
          }
        }
      }
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Walkable surface strip (128x20) drawn `topOffset` px above every walkable top
// ---------------------------------------------------------------------------

function buildTop(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(128, 20);
  const r = rng(900 + b.charCodeAt(1));
  const rows = P.surface;
  for (let i = 0; i < rows.length; i++) px(ctx, 0, i, 128, 1, rows[i]);
  for (let y = rows.length; y < 20; y++) {
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.55 - (y - rows.length) * 0.05).toFixed(2)})`;
    ctx.fillRect(0, y, 128, 1);
  }
  if (b === 'ice') {
    // Snow lumps on top, icicles hanging under the snow cap
    for (let x = 0; x < 128; x += 1) if (r() < 0.25) px(ctx, x, 0, 1, 1, '#ffffff');
    for (let x = 2; x < 128; x += 7 + Math.floor(r() * 6)) {
      const len = 3 + Math.floor(r() * 7);
      for (let i = 0; i < len; i++) {
        const w = Math.max(1, 3 - Math.floor((i * 3) / len));
        px(ctx, x + Math.floor((3 - w) / 2), 7 + i, w, 1, i === 0 ? '#e4f2ff' : '#b0d8f8');
      }
    }
  } else if (b === 'jungle') {
    // Grass blades and little flowers
    for (let x = 0; x < 128; x++) {
      if (r() < 0.45) px(ctx, x, 0, 1, 1, rows[2]);
      if (r() < 0.06) px(ctx, x, 1, 2, 2, r() < 0.5 ? '#ff6ab0' : '#ffe040');
    }
    for (let x = 0; x < 128; x += 3) px(ctx, x, 5 + (x % 2), 1, 1, '#145a0c');
  } else if (b === 'desert') {
    // Wind ripples
    for (let x = 0; x < 128; x += 9) {
      px(ctx, x, 2, 5, 1, '#fff8d8');
      px(ctx, x + 3, 4, 4, 1, '#d8a850');
    }
    for (let i = 0; i < 30; i++) px(ctx, Math.floor(r() * 128), 2 + Math.floor(r() * 4), 1, 1, '#c89848');
  } else if (b === 'neon') {
    // Glowing light strip with bright pulses
    for (let x = 4; x < 128; x += 16) {
      px(ctx, x, 3, 6, 3, '#ffffff');
      px(ctx, x + 8, 1, 2, 1, '#ff2a9c');
    }
  } else {
    // Fortress deck: rivets and a cyan light rail
    for (let x = 6; x < 128; x += 16) rivet(ctx, x, 1, '#ffffff', '#40485a');
    for (let x = 0; x < 128; x += 8) px(ctx, x, 4, 4, 1, '#a0f4ff');
  }
  return c;
}

// ---------------------------------------------------------------------------
// Objects: moving platform (64x24), bridge segment (16x16), breakable wall (32x64), push block (32x32)
// ---------------------------------------------------------------------------

function buildPlatform(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(64, 24);
  const r = rng(77 + b.charCodeAt(2));
  const rows = P.surface;
  for (let i = 0; i < Math.min(6, rows.length); i++) px(ctx, 0, i, 64, 1, rows[i]);
  px(ctx, 2, 6, 60, 6, P.block);
  px(ctx, 2, 6, 60, 1, P.blockHi);
  px(ctx, 2, 11, 60, 1, P.blockLo);
  if (b === 'ice') {
    for (let x = 4; x < 60; x += 6) {
      const len = 3 + Math.floor(r() * 8);
      for (let i = 0; i < len; i++) px(ctx, x + (i > len / 2 ? 1 : 0), 12 + i, i > len / 2 ? 1 : 2, 1, '#b0d8f8');
    }
  } else if (b === 'jungle') {
    // Log platform with hanging leaves
    for (let x = 6; x < 60; x += 10) px(ctx, x, 7, 1, 4, P.blockLo);
    for (let x = 3; x < 60; x += 5) {
      const len = 2 + Math.floor(r() * 6);
      px(ctx, x, 12, 2, len, r() < 0.5 ? '#2a8a1c' : '#3aa824');
    }
  } else if (b === 'desert') {
    for (let x = 4; x < 60; x += 12) px(ctx, x, 7, 6, 3, P.accent);
    px(ctx, 10, 12, 44, 2, P.blockLo);
    for (let x = 12; x < 52; x += 4) px(ctx, x, 14 + (x % 3), 1, 3, '#e0b058');
  } else if (b === 'neon') {
    px(ctx, 2, 12, 60, 2, '#0c0a18');
    px(ctx, 6, 14, 52, 1, '#ff2a9c');
    px(ctx, 10, 15, 44, 1, 'rgba(255, 42, 156, 0.5)');
    px(ctx, 16, 16, 32, 1, 'rgba(255, 42, 156, 0.25)');
  } else {
    for (let x = 6; x < 60; x += 12) rivet(ctx, x, 8, '#c8d4e4', '#1c2430');
    px(ctx, 24, 12, 16, 4, P.blockLo);
    px(ctx, 26, 16, 12, 2, '#40e0ff');
    px(ctx, 29, 18, 6, 2, '#a0f4ff');
  }
  return c;
}

function buildBridge(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(16, 16);
  const plank = b === 'jungle' ? '#8a5a2c' : b === 'desert' ? '#d8a050' : b === 'ice' ? '#9cc8f0' : b === 'neon' ? '#3c3460' : '#7a8aa0';
  px(ctx, 0, 0, 16, 1, P.surface[0]);
  px(ctx, 0, 1, 16, 1, b === 'neon' ? '#28e8ff' : P.blockHi);
  px(ctx, 0, 2, 16, 4, plank);
  px(ctx, 0, 6, 16, 1, P.blockLo);
  px(ctx, 0, 2, 1, 4, P.blockLo);
  if (b === 'jungle') {
    px(ctx, 3, 3, 1, 2, '#5a3a1c');
    px(ctx, 11, 4, 1, 1, '#5a3a1c');
    px(ctx, 7, 7, 1, 5, '#c8a060');
  } else if (b === 'ice') {
    px(ctx, 4, 3, 5, 1, '#ffffff');
    px(ctx, 7, 7, 2, 3, '#b0d8f8');
  } else {
    px(ctx, 1, 7, 2, 4, P.block);
    px(ctx, 13, 7, 2, 4, P.block);
  }
  return c;
}

function buildWall(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(32, 64);
  const r = rng(31 + b.charCodeAt(0));
  px(ctx, 0, 0, 32, 64, P.mortar);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) block(ctx, P, col * 16, row * 16, 16, 16, r);
  // Bright crack network: clearly breakable
  const crack = b === 'neon' ? '#28e8ff' : b === 'fortress' ? '#ff3838' : b === 'ice' ? '#ffffff' : '#1a0e04';
  for (const [sx, sy, len] of [
    [6, 2, 14],
    [20, 18, 16],
    [9, 36, 14],
    [22, 46, 12],
  ]) {
    let x = sx;
    for (let i = 0; i < len; i++) {
      x += Math.round((r() - 0.5) * 2);
      px(ctx, x, sy + i, 1, 1, crack);
    }
  }
  return c;
}

function buildPushBlock(b: ZoneBiome): HTMLCanvasElement {
  const P = ZONE_PALETTES[b];
  const [c, ctx] = makeCanvas(32, 32);
  px(ctx, 0, 0, 32, 32, P.mortar);
  px(ctx, 1, 1, 30, 30, P.block);
  px(ctx, 1, 1, 30, 2, P.blockHi);
  px(ctx, 1, 29, 30, 2, P.blockLo);
  px(ctx, 4, 6, 24, 20, P.noiseB);
  const mark = b === 'neon' ? '#ff2a9c' : b === 'fortress' ? '#f0b818' : b === 'ice' ? '#ffffff' : P.accent;
  for (let i = 0; i < 20; i++) {
    const a = 4 + Math.round((i * 22) / 19);
    px(ctx, a, 6 + i, 2, 1, mark);
    px(ctx, 26 - Math.round((i * 22) / 19), 6 + i, 2, 1, mark);
  }
  return c;
}

// ---------------------------------------------------------------------------
// Parallax bands: far (512x120) and mid (384x112), both seamless
// ---------------------------------------------------------------------------

function wrapPx(ctx: Ctx, w: number, x: number, y: number, ww: number, hh: number, color: string): void {
  for (const o of [0, -w, w]) px(ctx, x + o, y, ww, hh, color);
}

function buildFar(b: ZoneBiome): HTMLCanvasElement {
  const w = 512;
  const h = 120;
  const [c, ctx] = makeCanvas(w, h);
  const r = rng(5150 + b.charCodeAt(0) * 7);
  if (b === 'ice') {
    // Two ranges of snow-capped peaks
    const range = (base: number, amp: number, step: number, body: string, snow: string, seed: number) => {
      const rr = rng(seed);
      const peaks: number[] = [];
      for (let x = 0; x <= w; x += step) peaks.push(base - Math.floor(rr() * amp));
      peaks[peaks.length - 1] = peaks[0];
      for (let x = 0; x < w; x++) {
        const i = Math.floor(x / step);
        const t = (x % step) / step;
        const top = Math.round(peaks[i] + (peaks[i + 1] - peaks[i]) * t);
        px(ctx, x, top, 1, h - top, body);
        const capDepth = Math.max(0, 10 - Math.abs(Math.round((t - 0.5) * 12)));
        px(ctx, x, top, 1, capDepth, snow);
      }
    };
    range(70, 56, 64, '#6a88b8', '#f4fbff', 11);
    range(96, 34, 40, '#4a6a9c', '#dceeff', 23);
  } else if (b === 'jungle') {
    // Misty layered canopy hills with a distant waterfall
    for (let layer = 0; layer < 3; layer++) {
      const base = 50 + layer * 22;
      const col = ['#5aa86a', '#3a8a4a', '#246a32'][layer];
      for (let x = 0; x < w; x++) {
        const y = Math.round(base + Math.sin((x / w) * Math.PI * 2 * (3 + layer)) * 6 + Math.sin((x / w) * Math.PI * 2 * (9 + layer * 2)) * 3);
        px(ctx, x, y, 1, h - y, col);
      }
      for (let x = 0; x < w; x += 6 + layer * 2) {
        const y = Math.round(base + Math.sin((x / w) * Math.PI * 2 * (3 + layer)) * 6) - 2;
        wrapPx(ctx, w, x, y, 5, 3, col);
      }
    }
    px(ctx, 300, 40, 8, 70, '#d8f4ff');
    px(ctx, 302, 40, 2, 70, '#ffffff');
    px(ctx, 292, 104, 24, 4, '#e8fcff');
  } else if (b === 'desert') {
    // Pyramids over rolling dunes
    const pyramid = (cx: number, top: number, half: number, lit: string, dark: string) => {
      for (let y = top; y < h; y++) {
        const hw = Math.round(((y - top) / (h - top)) * half);
        wrapPx(ctx, w, cx - hw, y, hw, 1, lit);
        wrapPx(ctx, w, cx, y, hw, 1, dark);
      }
    };
    pyramid(140, 30, 120, '#e8b468', '#b47c38');
    pyramid(380, 52, 90, '#dca860', '#a87034');
    for (let x = 0; x < w; x++) {
      const y = Math.round(92 + Math.sin((x / w) * Math.PI * 4) * 8 + Math.sin((x / w) * Math.PI * 10) * 3);
      px(ctx, x, y, 1, h - y, '#e8c070');
      px(ctx, x, y, 1, 1, '#fff0b8');
    }
  } else if (b === 'neon') {
    // Far skyline: tall towers with sparse windows and blinking antenna lights
    let x = 0;
    while (x < w) {
      const bw = 18 + Math.floor(r() * 26);
      const top = 20 + Math.floor(r() * 60);
      const col = r() < 0.5 ? '#1a1238' : '#22164a';
      px(ctx, x, top, Math.min(bw, w - x), h - top, col);
      for (let wy = top + 4; wy < h - 4; wy += 6) {
        for (let wx = x + 3; wx < x + bw - 3; wx += 5) {
          if (r() < 0.22) px(ctx, wx, wy, 2, 3, r() < 0.5 ? '#ff7ad0' : '#80f0ff');
        }
      }
      if (r() < 0.4) {
        px(ctx, x + Math.floor(bw / 2), top - 10, 1, 10, col);
        px(ctx, x + Math.floor(bw / 2), top - 11, 2, 2, '#ff3060');
      }
      x += bw + Math.floor(r() * 4);
    }
  } else {
    // Planet horizon with a glowing atmosphere rim
    for (let x = 0; x < w; x++) {
      const t = (x / w) * Math.PI * 2;
      const y = Math.round(70 - Math.cos(t) * 10);
      px(ctx, x, y - 3, 1, 1, '#2a6ad8');
      px(ctx, x, y - 2, 1, 2, '#58b8ff');
      px(ctx, x, y, 1, h - y, '#123a7a');
      if ((x * 7) % 23 < 9) px(ctx, x, y + 6 + ((x * 3) % 17), 1, 6, '#1c5a3a');
      if ((x * 11) % 29 < 6) px(ctx, x, y + 2 + ((x * 5) % 9), 1, 2, '#e8f4ff');
    }
  }
  return c;
}

function buildMid(b: ZoneBiome): HTMLCanvasElement {
  const w = 384;
  const h = 112;
  const [c, ctx] = makeCanvas(w, h);
  const r = rng(6262 + b.charCodeAt(0) * 13);
  if (b === 'ice') {
    // Snowy pine forest
    for (let i = 0; i < 26; i++) {
      const cx = Math.floor((i / 26) * w + r() * 8);
      const top = 30 + Math.floor(r() * 40);
      for (let y = top; y < h; y++) {
        const hw = Math.min(14, Math.floor((y - top) / 2.4));
        wrapPx(ctx, w, cx - hw, y, hw * 2 + 1, 1, '#1c3a5a');
        if ((y - top) % 9 === 0) wrapPx(ctx, w, cx - hw, y, hw * 2 + 1, 2, '#e8f4ff');
      }
    }
    px(ctx, 0, h - 10, w, 10, '#e4f2ff');
  } else if (b === 'jungle') {
    // Giant trunks, hanging vines and leaf clusters
    for (let i = 0; i < 7; i++) {
      const tx = Math.floor((i / 7) * w + r() * 20);
      const tw = 10 + Math.floor(r() * 8);
      px(ctx, tx, 0, tw, h, '#3a2410');
      px(ctx, tx + 2, 0, 2, h, '#5a3a1c');
      for (let v = 0; v < 3; v++) {
        const vx = tx + tw + 4 + v * 7;
        const len = 30 + Math.floor(r() * 50);
        for (let y = 0; y < len; y++) wrapPx(ctx, w, vx + Math.round(Math.sin(y / 6) * 1.5), y, 1, 1, '#2a7a1c');
      }
    }
    for (let i = 0; i < 40; i++) {
      const lx = Math.floor(r() * w);
      const ly = Math.floor(r() * 30);
      ctx.fillStyle = r() < 0.5 ? '#1c6a14' : '#2a8a1c';
      for (const o of [0, -w, w]) {
        ctx.beginPath();
        ctx.ellipse(lx + o, ly, 14 + r() * 10, 7 + r() * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let x = 0; x < w; x += 4) px(ctx, x, h - 12 + (x % 8 === 0 ? -3 : 0), 4, 12, '#144a0c');
  } else if (b === 'desert') {
    // Ruined columns, an obelisk and cacti
    for (let i = 0; i < 6; i++) {
      const cx = 20 + i * 64 + Math.floor(r() * 14);
      const top = 40 + Math.floor(r() * 30);
      px(ctx, cx, top, 12, h - top, '#c08840');
      px(ctx, cx, top, 12, 2, '#f0c870');
      px(ctx, cx - 2, top - 3, 16, 3, '#a87034');
      for (let y = top + 6; y < h; y += 8) px(ctx, cx + 3, y, 1, 5, '#a87034');
    }
    for (let y = 10; y < h; y++) {
      const hw = Math.max(2, Math.floor(8 - (h - y) / 16));
      px(ctx, 210 - hw, y, hw * 2, 1, '#9a6430');
    }
    for (const cx of [60, 150, 300, 350]) {
      px(ctx, cx, 70, 5, h - 70, '#3a7a2a');
      px(ctx, cx - 6, 80, 6, 3, '#3a7a2a');
      px(ctx, cx - 6, 72, 3, 10, '#3a7a2a');
      px(ctx, cx + 5, 86, 6, 3, '#3a7a2a');
      px(ctx, cx + 8, 78, 3, 10, '#3a7a2a');
    }
    px(ctx, 0, h - 8, w, 8, '#e0b058');
  } else if (b === 'neon') {
    // Close buildings with neon signs and billboards
    let x = 0;
    while (x < w) {
      const bw = 30 + Math.floor(r() * 30);
      const top = 26 + Math.floor(r() * 50);
      px(ctx, x, top, Math.min(bw, w - x), h - top, '#0e0a20');
      px(ctx, x, top, Math.min(bw, w - x), 1, '#3c3460');
      if (r() < 0.6 && x + bw < w) {
        const sx = x + 4;
        const sy = top + 8 + Math.floor(r() * 16);
        const col = ['#ff2a9c', '#28e8ff', '#ffd840', '#8aff5a'][Math.floor(r() * 4)];
        px(ctx, sx, sy, bw - 8, 10, '#06040e');
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, bw - 9, 9);
        for (let k = sx + 3; k < sx + bw - 10; k += 5) px(ctx, k, sy + 3, 3, 4, col);
      }
      for (let wy = top + 30; wy < h - 4; wy += 7) {
        for (let wx = x + 4; wx < x + bw - 4; wx += 6) if (r() < 0.3) px(ctx, wx, wy, 3, 3, '#ffe0a0');
      }
      x += bw;
    }
  } else {
    // Station girders with blinking beacons
    for (let i = 0; i < 4; i++) {
      const gx = i * 96 + 10;
      px(ctx, gx, 0, 6, h, '#2c3442');
      px(ctx, gx + 40, 0, 6, h, '#2c3442');
      for (let y = 0; y < h; y += 16) {
        for (let k = 0; k < 40; k++) {
          px(ctx, gx + 6 + k, y + Math.floor((k * 16) / 40), 1, 1, '#3a4454');
          px(ctx, gx + 6 + k, y + 16 - Math.floor((k * 16) / 40), 1, 1, '#3a4454');
        }
        px(ctx, gx, y, 46, 2, '#444e60');
      }
      px(ctx, gx + 1, 8, 3, 3, '#ff3838');
    }
    px(ctx, 0, 56, w, 6, '#1c2430');
    px(ctx, 0, 56, w, 1, '#7a8aa0');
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
    atlas.registerCanvas(n.far, buildFar(b), 0, 0);
    atlas.registerCanvas(n.mid, buildMid(b), 0, 0);
  }
}
