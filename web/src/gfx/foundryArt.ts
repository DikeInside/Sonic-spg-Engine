/**
 * Volcano Foundry (Zone 3) procedural 16-bit pixel art.
 * Every sprite is drawn once at startup into a canvas and registered in the atlas
 * with the same size/origin conventions as the matching Orbinaut sprites, so the
 * renderer can swap skins per biome without special cases.
 */

export interface CanvasSpriteSink {
  registerCanvas(name: string, canvas: HTMLCanvasElement, xorigin: number, yorigin: number, frameCount?: number): void;
}

type Ctx = CanvasRenderingContext2D;

const PAL = {
  mortar: '#120a0c',
  basalt: '#2c1a1e',
  basaltHi: '#4a2e30',
  basaltLeft: '#40282a',
  basaltLo: '#1a0e12',
  basaltRight: '#1e1014',
  basaltNoiseA: '#36222a',
  basaltNoiseB: '#22141a',
  ironDark: '#22242c',
  iron: '#3c404c',
  ironMid: '#5c6274',
  ironLight: '#8c92a4',
  ironLip: '#c8ccd8',
  rivet: '#e8ecf4',
  magmaDeep: '#7a1004',
  magmaRed: '#c02808',
  magma: '#f05010',
  magmaOrange: '#ff8c18',
  magmaYellow: '#ffc838',
  magmaWhite: '#fff0a0',
  hazardY: '#f0b818',
  hazardYHi: '#ffe060',
  hazardK: '#1c1a1e',
};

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

/** Deterministic PRNG (mulberry32) so the art is identical on every load. */
function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hazardStripes(ctx: Ctx, x: number, y: number, w: number, h: number, phase = 0): void {
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const on = (((x + xx + yy + phase) % 16) + 16) % 16 < 8;
      px(ctx, x + xx, y + yy, 1, 1, on ? (yy === 0 ? PAL.hazardYHi : PAL.hazardY) : PAL.hazardK);
    }
  }
}

function rivet(ctx: Ctx, x: number, y: number): void {
  px(ctx, x, y, 2, 2, PAL.rivet);
  px(ctx, x + 1, y + 1, 1, 1, PAL.ironDark);
}

/** Basalt block (w x h incl. 1px mortar on the top/left) with 2px bevels and ordered Bayer dithering (zero random speckle). */
function basaltBlock(ctx: Ctx, x: number, y: number, w: number, h: number, _r: () => number): void {
  px(ctx, x + 1, y + 1, w - 1, h - 1, PAL.basalt);
  // Ordered 2x2 Mega Drive Bayer dither shade across bottom third
  for (let yy = Math.max(2, h - 5); yy < h - 1; yy++) {
    for (let xx = 2 + (yy & 1); xx < w - 1; xx += 2) {
      px(ctx, x + xx, y + yy, 1, 1, PAL.basaltLo);
    }
  }
  // Upper-left warm specular sheen + 2px crisp bevel
  px(ctx, x + 1, y + 1, w - 1, 1, PAL.basaltHi);
  px(ctx, x + 2, y + 2, w - 3, 1, PAL.basaltNoiseA);
  px(ctx, x + 1, y + 2, 1, h - 2, PAL.basaltLeft);
  px(ctx, x + 1, y + h - 1, w - 1, 1, PAL.basaltLo);
  px(ctx, x + w - 1, y + 2, 1, h - 3, PAL.basaltRight);
}

function ironPlate(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  px(ctx, x + 1, y + 1, w - 1, h - 1, PAL.iron);
  px(ctx, x + 1, y + 1, w - 1, 1, PAL.ironMid);
  px(ctx, x + 1, y + h - 1, w - 1, 1, PAL.ironDark);
  px(ctx, x + w - 1, y + 2, 1, h - 3, PAL.ironDark);
  px(ctx, x + 3, y + 4, w - 6, 1, PAL.ironMid);
  rivet(ctx, x + 3, y + 3);
  rivet(ctx, x + w - 4, y + 3);
  rivet(ctx, x + 3, y + h - 4);
  rivet(ctx, x + w - 4, y + h - 4);
}

/** Reticolo di crepe vistoso del muro rompibile (fa capire subito che si può rompere). */
function breakableVein(ctx: Ctx, x: number, y: number, len: number, r: () => number): void {
  let cx = x;
  let cy = y;
  for (let i = 0; i < len; i++) {
    px(ctx, cx, cy, 1, 1, i % 3 === 1 ? PAL.magmaOrange : PAL.magmaRed);
    cx += r() < 0.5 ? 1 : 0;
    cy += r() < 0.6 ? 1 : 0;
    if (r() < 0.3) cx -= 1;
  }
}

/**
 * Crepa di magma che scende verso il centro del mattone, una riga per pixel, con qualche scatto sempre dalla
 * stessa parte (così non disegna lettere): bordo sinistro in ombra, nucleo rosso e arancio, alone scuro a
 * scacchiera sulla destra; solo le crepe più calde hanno il punto giallo.
 */
function magmaCrack(ctx: Ctx, x: number, y: number, c: FoundryCrack, r: () => number): void {
  const mid = Math.floor(c.len / 2);
  let cx = x;
  for (let i = 0; i < c.len; i++) {
    const inner = i >= 2 && i < c.len - 2;
    const core = c.hot && i === mid ? PAL.magmaYellow : inner ? PAL.magmaOrange : PAL.magmaRed;
    px(ctx, cx - 1, y + i, 1, 1, PAL.mortar);
    px(ctx, cx, y + i, 1, 1, core);
    if (inner && (i & 1) === 0) px(ctx, cx + 1, y + i, 1, 1, PAL.magmaDeep);
    if (r() < c.slope) cx += c.dir;
  }
}

/** Crepa di un mattone: colonna di partenza nel mattone, lunghezza, verso, pendenza e se ha il punto giallo. */
export interface FoundryCrack {
  dx: number;
  len: number;
  dir: 1 | -1;
  slope: number;
  hot: boolean;
}

/** Un mattone della texture della Zona 3 (32x16, con la malta sulla riga e sulla colonna di partenza). */
export interface FoundryBrick {
  x: number;
  y: number;
  plate: boolean;
  seed: number;
  crack: FoundryCrack | null;
}

/** Una venatura di magma lungo un giunto orizzontale. */
export interface FoundrySeam {
  x: number;
  y: number;
  len: number;
}

/** Due mattoni (32x16, file sfalsate di 16 px) si toccano di lato, sopra o sotto, anche oltre i bordi? */
export function foundryBricksTouch(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const dy = Math.min((a.y - b.y + 128) % 128, (b.y - a.y + 128) % 128);
  const dx = Math.min((a.x - b.x + 128) % 128, (b.x - a.x + 128) % 128);
  return (dy === 0 && dx <= 32) || (dy === 16 && dx < 32);
}

/**
 * Il piano della texture della Zona 3, uguale a ogni avvio. Usa la stessa sequenza di numeri casuali di prima:
 * una piastra d'acciaio che ne toccherebbe un'altra diventa basalto liscio, e lunghezza, pendenza e calore
 * delle crepe vengono dal seme del mattone, così il resto della texture non cambia.
 */
export function foundryPlan(): { bricks: FoundryBrick[]; seams: FoundrySeam[] } {
  const r = rng(7331);
  const bricks: FoundryBrick[] = [];
  const seams: FoundrySeam[] = [];
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let col = 0; col < 4; col++) {
      const x = col * 32 + off;
      const plateRoll = r() < 0.14;
      const crackRoll = plateRoll ? 1 : r();
      const plate = plateRoll && !bricks.some((b) => b.plate && foundryBricksTouch(b, { x, y }));
      const crackX = 6 + Math.floor(r() * 18);
      const seed = Math.floor(r() * 1e9);
      const crack: FoundryCrack | null =
        !plate && crackRoll < 0.34
          ? { dx: crackX + 1, len: 6 + (seed % 5), dir: crackX < 15 ? 1 : -1, slope: 0.25 + ((seed >> 3) % 8) * 0.05, hot: (seed >> 7) % 3 === 0 }
          : null;
      bricks.push({ x, y, plate, seed, crack });
    }
    for (let s = 0; s < 3; s++) {
      if (r() < 0.55) seams.push({ x: Math.floor(r() * 128), y, len: 6 + Math.floor(r() * 14) });
    }
  }
  return { bricks, seams };
}

/** Disegna un mattone del piano a partire dalla colonna `x` (la sua, o la copia che rientra dal bordo). */
export function drawFoundryBrick(ctx: Ctx, b: FoundryBrick, x = b.x): void {
  if (b.plate) {
    ironPlate(ctx, x, b.y, 32, 16);
    return;
  }
  basaltBlock(ctx, x, b.y, 32, 16, rng(b.seed));
  if (b.crack) magmaCrack(ctx, x + b.crack.dx, b.y + 3, b.crack, rng(b.seed + 1));
}

function buildStoneTexture(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(128, 128);
  px(ctx, 0, 0, 128, 128, PAL.mortar);
  const { bricks, seams } = foundryPlan();
  for (const b of bricks) {
    drawFoundryBrick(ctx, b);
    if (b.x + 32 > 128) drawFoundryBrick(ctx, b, b.x - 128);
  }
  // Il bagliore delle venature scalda i bordi del basalto, non quelli delle piastre d'acciaio
  const onPlate = (gx: number, gy: number) =>
    bricks.some((b) => b.plate && gy > b.y && gy < b.y + 16 && (gx - b.x + 128) % 128 > 0 && (gx - b.x + 128) % 128 < 32);
  for (const { x: sx, y, len } of seams) {
    const above = (y + 127) % 128;
    const below = (y + 1) % 128;
    const mid = Math.floor(len / 2);
    for (let i = 1; i < len - 1; i++) {
      const gx = (sx + i) % 128;
      // Solido vicino al punto più caldo, a scacchiera verso le estremità
      const hot = Math.abs(i - mid) <= 2;
      if ((hot || (gx & 1) === 0) && !onPlate(gx, above)) px(ctx, gx, above, 1, 1, PAL.magmaDeep);
      if ((hot || (gx & 1) === 1) && !onPlate(gx, below)) px(ctx, gx, below, 1, 1, PAL.magmaDeep);
    }
    for (let i = 0; i < len; i++) {
      const gx = (sx + i) % 128;
      px(ctx, gx, y, 1, 1, i > 1 && i < len - 2 ? PAL.magmaOrange : PAL.magmaRed);
    }
    px(ctx, (sx + mid) % 128, y, 2, 1, PAL.magmaYellow);
  }
  return c;
}

/** Steel walkway strip with hazard stripes (drawn 4px above every walkable surface). */
function buildTopStrip(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(128, 20);
  px(ctx, 0, 0, 128, 1, '#2a2c34');
  px(ctx, 0, 1, 128, 1, PAL.ironLip);
  px(ctx, 0, 2, 128, 2, PAL.ironLight);
  px(ctx, 0, 4, 128, 1, PAL.ironMid);
  px(ctx, 0, 5, 128, 2, PAL.iron);
  for (let x = 6; x < 128; x += 16) rivet(ctx, x, 2);
  hazardStripes(ctx, 0, 7, 128, 6);
  px(ctx, 0, 13, 128, 1, PAL.hazardK);
  for (let y = 14; y < 20; y++) {
    ctx.fillStyle = `rgba(10, 4, 6, ${(0.7 - (y - 14) * 0.11).toFixed(2)})`;
    ctx.fillRect(0, y, 128, 1);
  }
  return c;
}

function buildBreakableWall(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 64);
  const r = rng(99);
  px(ctx, 0, 0, 32, 64, PAL.mortar);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      basaltBlock(ctx, col * 16, row * 16, 16, 16, r);
    }
  }
  // Bright crack network: the wall is clearly breakable
  breakableVein(ctx, 6, 2, 14, r);
  breakableVein(ctx, 20, 18, 16, r);
  breakableVein(ctx, 9, 36, 14, r);
  breakableVein(ctx, 22, 46, 12, r);
  px(ctx, 0, 0, 32, 1, PAL.basaltHi);
  px(ctx, 0, 63, 32, 1, PAL.basaltLo);
  return c;
}

function buildPushBlock(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 32);
  px(ctx, 0, 0, 32, 32, PAL.ironDark);
  px(ctx, 1, 1, 30, 30, PAL.iron);
  hazardStripes(ctx, 1, 1, 30, 5);
  px(ctx, 1, 6, 30, 1, PAL.ironDark);
  px(ctx, 3, 8, 26, 21, PAL.ironMid);
  // X brace
  for (let i = 0; i < 21; i++) {
    const a = 3 + Math.round((i * 25) / 20);
    px(ctx, a, 8 + i, 2, 1, PAL.iron);
    px(ctx, 28 - Math.round((i * 25) / 20), 8 + i, 2, 1, PAL.iron);
  }
  px(ctx, 3, 8, 26, 1, PAL.ironLight);
  rivet(ctx, 4, 9);
  rivet(ctx, 26, 9);
  rivet(ctx, 4, 26);
  rivet(ctx, 26, 26);
  return c;
}

function buildPlatform(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(64, 24);
  px(ctx, 0, 0, 64, 1, '#2a2c34');
  px(ctx, 0, 1, 64, 1, PAL.ironLip);
  px(ctx, 0, 2, 64, 3, PAL.ironLight);
  for (let x = 4; x < 64; x += 14) rivet(ctx, x, 2);
  hazardStripes(ctx, 0, 5, 64, 5);
  px(ctx, 0, 10, 64, 2, PAL.ironDark);
  // Truss underside
  px(ctx, 4, 12, 56, 1, PAL.iron);
  for (let i = 0; i < 7; i++) {
    const bx = 6 + i * 8;
    px(ctx, bx, 12, 1, 5, PAL.iron);
    px(ctx, bx + 1, 13 + (i % 2), 3, 1, PAL.ironMid);
  }
  px(ctx, 8, 17, 48, 1, PAL.ironDark);
  // Hover thruster with a magma glow
  px(ctx, 26, 18, 12, 3, PAL.iron);
  px(ctx, 28, 21, 8, 1, PAL.magmaRed);
  px(ctx, 29, 22, 6, 1, PAL.magmaOrange);
  px(ctx, 31, 23, 2, 1, PAL.magmaYellow);
  return c;
}

function buildBridgeSegment(): HTMLCanvasElement {
  // Drawn with origin (8,8) at surfaceY + 6, so row 0 sits 2px above the walkable surface.
  const [c, ctx] = makeCanvas(16, 16);
  px(ctx, 0, 0, 16, 1, '#2a2c34');
  px(ctx, 0, 1, 16, 1, PAL.ironLip);
  px(ctx, 0, 2, 16, 4, PAL.ironMid);
  px(ctx, 3, 3, 3, 2, PAL.hazardK);
  px(ctx, 10, 3, 3, 2, PAL.hazardK);
  px(ctx, 0, 2, 1, 4, PAL.ironDark);
  px(ctx, 0, 6, 16, 1, PAL.ironDark);
  px(ctx, 1, 7, 2, 4, PAL.iron);
  px(ctx, 13, 7, 2, 4, PAL.iron);
  px(ctx, 1, 11, 2, 1, PAL.ironDark);
  px(ctx, 13, 11, 2, 1, PAL.ironDark);
  return c;
}

function buildSmokestack(): HTMLCanvasElement {
  const w = 48;
  const h = 160;
  const [c, ctx] = makeCanvas(w, h);
  const r = rng(4242);
  // Base housing
  px(ctx, 2, h - 30, 44, 30, PAL.ironDark);
  px(ctx, 4, h - 28, 40, 26, PAL.iron);
  px(ctx, 4, h - 28, 40, 1, PAL.ironMid);
  hazardStripes(ctx, 4, h - 8, 40, 4);
  px(ctx, 10, h - 22, 10, 8, PAL.magmaRed);
  px(ctx, 11, h - 21, 8, 6, PAL.magmaOrange);
  px(ctx, 13, h - 20, 4, 3, PAL.magmaYellow);
  px(ctx, 28, h - 22, 10, 8, PAL.mortar);
  rivet(ctx, 6, h - 26);
  rivet(ctx, 40, h - 26);
  // Brick chimney (tapering)
  for (let y = 8; y < h - 30; y++) {
    const t = (y - 8) / (h - 38);
    const half = Math.round(11 + t * 4);
    const cx = w / 2;
    for (let x = cx - half; x < cx + half; x++) {
      const brickRow = Math.floor(y / 6);
      const mortar = y % 6 === 0 || (x + (brickRow % 2) * 5) % 10 === 0;
      const n = r();
      px(ctx, x, y, 1, 1, mortar ? PAL.mortar : n < 0.15 ? PAL.basaltNoiseA : PAL.basalt);
    }
    px(ctx, cx - half, y, 1, 1, PAL.basaltHi);
    px(ctx, cx + half - 1, y, 1, 1, PAL.basaltLo);
  }
  // Steel bands
  for (const by of [30, 70, 110]) {
    px(ctx, 9, by, 30, 3, PAL.ironMid);
    px(ctx, 9, by, 30, 1, PAL.ironLight);
  }
  // Rim with ember glow
  px(ctx, 8, 2, 32, 6, PAL.ironDark);
  px(ctx, 9, 3, 30, 1, PAL.ironLight);
  px(ctx, 12, 0, 24, 2, PAL.magmaRed);
  px(ctx, 16, 0, 16, 1, PAL.magmaOrange);
  return c;
}

function buildMagmaBomb(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 16);
  for (let f = 0; f < 2; f++) {
    const ox = f * 16;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d > 6.6) continue;
        const shade = d > 5.6 ? '#1a0a08' : y < 6 ? '#5a2a20' : '#3a1a14';
        px(ctx, ox + x, y, 1, 1, shade);
      }
    }
    px(ctx, ox + 5, 3, 3, 1, '#7a4a38');
    const glow = f === 0 ? PAL.magmaOrange : PAL.magmaYellow;
    px(ctx, ox + 4, 8, 3, 1, PAL.magmaRed);
    px(ctx, ox + 6, 9, 3, 1, glow);
    px(ctx, ox + 9, 6, 1, 3, glow);
    px(ctx, ox + 8, 11, 3, 1, PAL.magmaRed);
    px(ctx, ox + 10, 10, 1, 1, PAL.magmaWhite);
  }
  return c;
}

/** Far parallax: twin volcanoes with glowing craters and lava rivers (512px, seamless). */
function buildFarVolcanoes(): HTMLCanvasElement {
  const w = 512;
  const h = 120;
  const [c, ctx] = makeCanvas(w, h);
  const volcano = (cx: number, topY: number, crater: number, base: number, color: string, rim: string) => {
    for (let y = topY; y < h; y++) {
      const t = (y - topY) / (h - topY);
      const half = Math.round(crater / 2 + t * base);
      for (const wrap of [0, -w, w]) {
        px(ctx, cx - half + wrap, y, half * 2, 1, color);
        px(ctx, cx - half + wrap, y, 2, 1, rim);
      }
    }
    // Lava rivers spilling down the flanks
    const rr = rng(cx);
    for (let k = 0; k < 3; k++) {
      let x = cx - crater / 2 + 4 + k * (crater / 3);
      for (let y = topY + 1; y < h - 6; y++) {
        x += (rr() - 0.5 + (k - 1) * 0.35) * 1.4;
        const col = y < topY + 20 ? PAL.magmaOrange : y < topY + 50 ? PAL.magma : PAL.magmaRed;
        for (const wrap of [0, -w, w]) px(ctx, Math.round(x) + wrap, y, 2, 1, col);
      }
    }
    // Crater glow
    for (const wrap of [0, -w, w]) {
      px(ctx, cx - crater / 2 + wrap, topY - 1, crater, 2, PAL.magmaOrange);
      px(ctx, cx - crater / 2 + 4 + wrap, topY - 2, crater - 8, 1, PAL.magmaYellow);
    }
  };
  volcano(150, 20, 44, 150, '#3a0e14', '#5a1a1c');
  volcano(400, 48, 28, 120, '#300c12', '#4e1618');
  return c;
}

/** Mid parallax: dark factory skyline with chimneys, tanks, gantries and lit windows (384px, seamless). */
function buildFactorySkyline(): HTMLCanvasElement {
  const w = 384;
  const h = 112;
  const [c, ctx] = makeCanvas(w, h);
  const r = rng(2024);
  const dark = '#1c0a0e';
  const rim = '#4a1a16';
  const blocks: Array<[number, number, number]> = [
    [0, 50, 40],
    [40, 34, 52],
    [92, 62, 30],
    [122, 24, 46],
    [168, 56, 60],
    [228, 40, 38],
    [266, 70, 44],
    [310, 30, 74],
  ];
  for (const [x, top, bw] of blocks) {
    px(ctx, x, top, bw, h - top, dark);
    px(ctx, x, top, bw, 1, rim);
    // Lit windows
    for (let wy = top + 6; wy < h - 8; wy += 9) {
      for (let wx = x + 4; wx < x + bw - 4; wx += 8) {
        const n = r();
        if (n < 0.28) px(ctx, wx, wy, 3, 4, n < 0.1 ? '#ffd860' : '#ff8c18');
        else if (n < 0.4) px(ctx, wx, wy, 3, 4, '#3a1410');
      }
    }
  }
  // Chimneys
  for (const [x, top] of [
    [58, 4],
    [140, 0],
    [246, 10],
    [334, 2],
  ] as Array<[number, number]>) {
    px(ctx, x, top, 10, 40, dark);
    px(ctx, x - 1, top, 12, 3, rim);
    px(ctx, x + 2, top - 1, 6, 1, PAL.magmaRed);
  }
  // Round storage tanks
  for (const [cx, cy, rad] of [
    [104, 70, 16],
    [290, 76, 18],
  ] as Array<[number, number, number]>) {
    for (let y = -rad; y <= rad; y++) {
      const half = Math.round(Math.sqrt(rad * rad - y * y));
      px(ctx, cx - half, cy + y, half * 2, 1, dark);
    }
    px(ctx, cx - rad + 3, cy - 4, rad * 2 - 6, 1, rim);
    px(ctx, cx - rad, cy, rad * 2, h - cy, dark);
  }
  // Gantry crane
  px(ctx, 196, 14, 3, 42, dark);
  px(ctx, 196, 14, 70, 3, dark);
  for (let gx = 200; gx < 264; gx += 6) px(ctx, gx, 17, 1, 3, dark);
  px(ctx, 250, 17, 1, 18, '#2a1012');
  px(ctx, 246, 35, 9, 6, dark);
  px(ctx, 247, 41, 7, 1, PAL.magmaOrange);
  return c;
}

/** Near parallax: heavy steel pipes, furnace grates & molten catwalk trusses (320x56, seamless). */
function buildNearTruss(): HTMLCanvasElement {
  const w = 320;
  const h = 56;
  const [c, ctx] = makeCanvas(w, h);
  // Thick overhead molten-iron conduit pipe & rivets
  px(ctx, 0, 24, w, 10, '#14060a');
  px(ctx, 0, 25, w, 3, '#3c181a');
  px(ctx, 0, 28, w, 4, '#240c10');
  for (let x = 8; x < w; x += 32) {
    px(ctx, x, 22, 6, 14, '#14060a');
    px(ctx, x + 1, 23, 4, 12, '#5a221c');
    px(ctx, x + 2, 24, 2, 3, '#ff8c18');
  }
  // Vertical furnace support pillars with glowing slag grates
  for (let x = 20; x < w; x += 80) {
    px(ctx, x, 0, 14, h, '#12060a');
    px(ctx, x + 2, 0, 4, h, '#301216');
    px(ctx, x + 4, 10, 6, 8, PAL.magmaRed);
    px(ctx, x + 5, 11, 4, 6, PAL.magmaOrange);
    px(ctx, x + 6, 12, 2, 3, PAL.magmaYellow);
  }
  px(ctx, 0, 42, w, 14, '#160608');
  px(ctx, 0, 42, w, 2, '#5a2018');
  return c;
}

export function registerFoundryArt(atlas: CanvasSpriteSink): void {
  if (typeof document === 'undefined') return;
  atlas.registerCanvas('foundry_stone_128', buildStoneTexture(), 0, 0);
  atlas.registerCanvas('foundry_top_128', buildTopStrip(), 0, 0);
  atlas.registerCanvas('spr_breakable_wall_foundry', buildBreakableWall(), 16, 32);
  atlas.registerCanvas('spr_pushable_block_foundry', buildPushBlock(), 16, 16);
  atlas.registerCanvas('spr_platform_foundry', buildPlatform(), 32, 10);
  atlas.registerCanvas('spr_bridge_foundry', buildBridgeSegment(), 8, 8);
  atlas.registerCanvas('spr_foundry_stack', buildSmokestack(), 24, 160);
  atlas.registerCanvas('spr_magma_bomb', buildMagmaBomb(), 8, 8, 2);
  atlas.registerCanvas('bg_foundry_far', buildFarVolcanoes(), 0, 0);
  atlas.registerCanvas('bg_foundry_mid', buildFactorySkyline(), 0, 0);
  atlas.registerCanvas('bg_foundry_near', buildNearTruss(), 0, 0);
}
