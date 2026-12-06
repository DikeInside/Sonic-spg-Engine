// Authentic 1:1 Sonic 3 & Knuckles Sprite Atlas powered by Orbinaut Framework sprite strips
import { registerFoundryArt } from './foundryArt';
import { registerZoneArt } from './zoneArt';

export interface SpriteMeta {
  file: string;
  width: number;
  height: number;
  xorigin: number;
  yorigin: number;
  frameCount: number;
}

export interface LoadedSprite extends SpriteMeta {
  img: HTMLImageElement | HTMLCanvasElement;
  loaded: boolean;
}

export type SuperPaletteMode = 0 | 1 | 2 | 3 | 'flash';

// Authentic Sonic 3 & Knuckles Mega Drive CRAM 4-step golden-yellow cycling ramps
// Maps ONLY Sonic's 4 exact blue fur shades: (36,36,182), (36,73,219), (73,73,255), (109,109,255)
const SUPER_GOLD_RAMPS: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  // Phase 0: Warm rich gold
  [
    [182, 109, 0],
    [219, 182, 0],
    [255, 219, 36],
    [255, 255, 146],
  ],
  // Phase 1: Bright solar gold
  [
    [219, 146, 0],
    [255, 219, 0],
    [255, 255, 73],
    [255, 255, 182],
  ],
  // Phase 2: Radiant peak flash
  [
    [219, 182, 36],
    [255, 219, 73],
    [255, 255, 146],
    [255, 255, 255],
  ],
  // Phase 3: Mid return
  [
    [219, 146, 0],
    [255, 219, 0],
    [255, 255, 73],
    [255, 255, 182],
  ],
];

export type EggmobileTint =
  | 'frost'
  | 'blizzard'
  | 'thorn'
  | 'mantis'
  | 'drill'
  | 'pharaoh'
  | 'disco'
  | 'pinball'
  | 'guardian'
  | 'omega'
  | 'inferno'
  | 'vulcan';

// Target RGB multipliers (R, G, B) applied selectively ONLY to Eggmobile's blue-grey steel hull,
// leaving Robotnik's peach face, red nose, brown mustache, and cyan cockpit 100% untouched!
const EGGMOBILE_HULL_COLORS: Record<EggmobileTint, readonly [number, number, number]> = {
  frost: [0.55, 0.95, 1.35],
  blizzard: [0.95, 1.15, 1.35],
  thorn: [0.52, 0.95, 0.45],
  mantis: [0.68, 1.15, 0.35],
  drill: [1.18, 0.78, 0.36],
  pharaoh: [1.35, 1.08, 0.38],
  disco: [1.15, 0.42, 1.25],
  pinball: [0.42, 1.08, 1.28],
  guardian: [0.68, 0.72, 0.92],
  omega: [1.18, 0.28, 0.32],
  inferno: [1.22, 0.52, 0.25],
  vulcan: [0.76, 0.72, 0.74],
};

export class SpriteAtlas {
  private sprites = new Map<string, LoadedSprite>();
  private superCache = new Map<string, HTMLCanvasElement>();
  private eggmobileCache = new Map<string, HTMLCanvasElement>();
  ready = false;

  // Procedural scenery props (palm trees & sunflowers) kept for Emerald Coast background
  palmTree: HTMLCanvasElement;
  sunflower: HTMLCanvasElement[];

  constructor() {
    this.palmTree = buildPalmTree();
    this.sunflower = buildSunflowers();
    registerFoundryArt(this);
    registerZoneArt(this);
    this.loadManifest();
  }

  /** Register a procedurally drawn sprite strip (frames laid out horizontally). */
  registerCanvas(name: string, canvas: HTMLCanvasElement, xorigin: number, yorigin: number, frameCount = 1): void {
    this.sprites.set(name, {
      file: '',
      width: Math.floor(canvas.width / frameCount),
      height: canvas.height,
      xorigin,
      yorigin,
      frameCount,
      img: canvas,
      loaded: true,
    });
  }

  private loadManifest(): void {
    if (typeof fetch === 'undefined' || typeof Image === 'undefined') return;
    fetch('/orbinaut/manifest.json')
      .then((r) => r.json())
      .then((manifest: Record<string, SpriteMeta>) => {
        const entries = Object.entries(manifest);
        let remaining = entries.length;
        for (const [name, meta] of entries) {
          const img = new Image();
          const entry: LoadedSprite = { ...meta, img, loaded: false };
          this.sprites.set(name, entry);
          img.onload = () => {
            entry.loaded = true;
            remaining--;
            if (remaining <= 0) this.ready = true;
          };
          img.onerror = () => {
            remaining--;
            if (remaining <= 0) this.ready = true;
          };
          img.src = meta.file;
        }
      })
      .catch(() => {});
  }

  get(name: string): LoadedSprite | undefined {
    const s = this.sprites.get(name);
    return s && s.loaded ? s : undefined;
  }

  /**
   * Draws a single frame of an authentic 1x pixel-art sprite using its exact GameMaker xorigin/yorigin!
   */
  draw(
    ctx: CanvasRenderingContext2D,
    name: string,
    frame: number,
    x: number,
    y: number,
    flipX: 1 | -1 = 1,
    rotationRad = 0
  ): boolean {
    const s = this.get(name);
    if (!s) return false;

    const f = ((Math.floor(frame) % s.frameCount) + s.frameCount) % s.frameCount;
    const sx = f * s.width;

    if (flipX === 1 && rotationRad === 0) {
      ctx.drawImage(
        s.img,
        sx,
        0,
        s.width,
        s.height,
        Math.round(x - s.xorigin),
        Math.round(y - s.yorigin),
        s.width,
        s.height
      );
      return true;
    }

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (rotationRad !== 0) ctx.rotate(rotationRad);
    if (flipX !== 1) ctx.scale(flipX, 1);
    ctx.drawImage(
      s.img,
      sx,
      0,
      s.width,
      s.height,
      -s.xorigin,
      -s.yorigin,
      s.width,
      s.height
    );
    ctx.restore();
    return true;
  }

  /**
   * Draws a Sonic sprite using a pixel-exact Mega Drive CRAM palette swap for Super Sonic:
   * - Swaps ONLY Sonic's 4 blue fur shades into cycling golden-yellow shades (phase 0..3)
   * - Turns Sonic's eye pupils vivid ruby red (classic S3&K Super Sonic look!)
   * - Keeps peach skin, red shoes, white gloves/socks/sclera & black outlines 100% intact!
   * - 'flash' mode draws pure white silhouette for the transform burst frame.
   */
  drawSuper(
    ctx: CanvasRenderingContext2D,
    name: string,
    frame: number,
    x: number,
    y: number,
    phase: SuperPaletteMode,
    flipX: 1 | -1 = 1,
    rotationRad = 0
  ): boolean {
    const s = this.get(name);
    if (!s) return false;

    const swapped = this.getOrBuildSuperCanvas(name, s, phase);
    const f = ((Math.floor(frame) % s.frameCount) + s.frameCount) % s.frameCount;
    const sx = f * s.width;

    if (flipX === 1 && rotationRad === 0) {
      ctx.drawImage(
        swapped,
        sx,
        0,
        s.width,
        s.height,
        Math.round(x - s.xorigin),
        Math.round(y - s.yorigin),
        s.width,
        s.height
      );
      return true;
    }

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (rotationRad !== 0) ctx.rotate(rotationRad);
    if (flipX !== 1) ctx.scale(flipX, 1);
    ctx.drawImage(swapped, sx, 0, s.width, s.height, -s.xorigin, -s.yorigin, s.width, s.height);
    ctx.restore();
    return true;
  }

  /**
   * Draws `spr_eggmobile` with selective metallic-hull palette recoloring per boss,
   * preserving Robotnik's face, red nose, mustache, and cyan glass cockpit!
   */
  drawEggmobileTinted(
    ctx: CanvasRenderingContext2D,
    frame: number,
    x: number,
    y: number,
    tint: EggmobileTint,
    flipX: 1 | -1 = 1,
    hitFlash = false
  ): boolean {
    const s = this.get('spr_eggmobile');
    if (!s) return false;
    const img = hitFlash ? this.getOrBuildFlashCanvas('spr_eggmobile', s) : this.getOrBuildEggmobileCanvas(s, tint);
    const f = ((Math.floor(frame) % s.frameCount) + s.frameCount) % s.frameCount;
    const sx = f * s.width;

    if (flipX === 1) {
      ctx.drawImage(img, sx, 0, s.width, s.height, Math.round(x - s.xorigin), Math.round(y - s.yorigin), s.width, s.height);
      return true;
    }
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(flipX, 1);
    ctx.drawImage(img, sx, 0, s.width, s.height, -s.xorigin, -s.yorigin, s.width, s.height);
    ctx.restore();
    return true;
  }

  private getOrBuildSuperCanvas(name: string, s: LoadedSprite, phase: SuperPaletteMode): HTMLCanvasElement {
    const key = `${name}__super_${phase}`;
    const existing = this.superCache.get(key);
    if (existing) return existing;

    const fullW = s.width * s.frameCount;
    const fullH = s.height;
    const [canvas, cctx] = makeCanvas(fullW, fullH);
    cctx.drawImage(s.img, 0, 0);

    try {
      const imgData = cctx.getImageData(0, 0, fullW, fullH);
      const d = imgData.data;

      if (phase === 'flash') {
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 20) {
            d[i] = 255;
            d[i + 1] = 255;
            d[i + 2] = 240;
          }
        }
        cctx.putImageData(imgData, 0, 0);
        this.superCache.set(key, canvas);
        return canvas;
      }

      const ramp = SUPER_GOLD_RAMPS[phase];
      // Snapshot original RGBA to detect eye pupils adjacent to sclera accurately
      const orig = new Uint8ClampedArray(d);
      const isWhiteAt = (pxX: number, pxY: number, fStart: number, fEnd: number): boolean => {
        if (pxX < fStart || pxX >= fEnd || pxY < 0 || pxY >= fullH) return false;
        const idx = (pxY * fullW + pxX) * 4;
        return orig[idx + 3] > 200 && orig[idx] > 235 && orig[idx + 1] > 235 && orig[idx + 2] > 235;
      };
      const isTransparentAt = (pxX: number, pxY: number, fStart: number, fEnd: number): boolean => {
        if (pxX < fStart || pxX >= fEnd || pxY < 0 || pxY >= fullH) return true;
        return orig[(pxY * fullW + pxX) * 4 + 3] < 128;
      };

      const eyeMinY = Math.floor(fullH * 0.14);
      const eyeMaxY = Math.floor(fullH * 0.50);
      for (let py = 0; py < fullH; py++) {
        for (let pxX = 0; pxX < fullW; pxX++) {
          const i = (py * fullW + pxX) * 4;
          const a = orig[i + 3];
          if (a < 128) continue;
          const r = orig[i];
          const g = orig[i + 1];
          const b = orig[i + 2];

          // 1. Sonic's 4 blue fur shades -> 4-step golden CRAM ramp
          if (b > r + 24 && b > g + 14) {
            let shade = 1;
            if (b < 200) shade = 0; // (36,36,182) deep shadow
            else if (b < 238) shade = 1; // (36,73,219) base blue
            else if (r < 90) shade = 2; // (73,73,255) bright blue
            else shade = 3; // (109,109,255) highlight blue
            const [nr, ng, nb] = ramp[shade];
            d[i] = nr;
            d[i + 1] = ng;
            d[i + 2] = nb;
          } else if (r < 24 && g < 24 && b < 24 && py >= eyeMinY && py <= eyeMaxY) {
            // 2. Eye pupils: black pixel inside eye band bordering >= 2 white sclera pixels in 3x3
            //    (works cleanly for both rear eye & frontal eye on dash_super without tinting gloves/shoes!)
            const fIdx = Math.floor(pxX / s.width);
            const fStart = fIdx * s.width;
            const fEnd = fStart + s.width;
            const scleraLeft = isWhiteAt(pxX - 1, py, fStart, fEnd);
            const scleraRight = isWhiteAt(pxX + 1, py, fStart, fEnd);
            if (scleraLeft || scleraRight) {
              let whiteNeighbors = 0;
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  if ((dx !== 0 || dy !== 0) && isWhiteAt(pxX + dx, py + dy, fStart, fEnd)) {
                    whiteNeighbors++;
                  }
                }
              }
              const topAir = isTransparentAt(pxX, py - 1, fStart, fEnd);
              if (whiteNeighbors >= 2 && !topAir) {
                d[i] = 224;
                d[i + 1] = 20;
                d[i + 2] = 36;
              }
            }
          }
        }
      }
      cctx.putImageData(imgData, 0, 0);
    } catch {
      // Fallback safely if canvas is tainted in a non-browser test stub
    }

    this.superCache.set(key, canvas);
    return canvas;
  }

  private getOrBuildFlashCanvas(name: string, s: LoadedSprite): HTMLCanvasElement {
    const key = `${name}__flash`;
    const existing = this.eggmobileCache.get(key);
    if (existing) return existing;
    const fullW = s.width * s.frameCount;
    const [canvas, cctx] = makeCanvas(fullW, s.height);
    cctx.drawImage(s.img, 0, 0);
    try {
      const imgData = cctx.getImageData(0, 0, fullW, s.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 20) {
          d[i] = 255;
          d[i + 1] = 255;
          d[i + 2] = 240;
        }
      }
      cctx.putImageData(imgData, 0, 0);
    } catch {
      // ignore
    }
    this.eggmobileCache.set(key, canvas);
    return canvas;
  }

  private getOrBuildEggmobileCanvas(s: LoadedSprite, tint: EggmobileTint): HTMLCanvasElement {
    const key = `eggmobile__${tint}`;
    const existing = this.eggmobileCache.get(key);
    if (existing) return existing;

    const fullW = s.width * s.frameCount;
    const [canvas, cctx] = makeCanvas(fullW, s.height);
    cctx.drawImage(s.img, 0, 0);
    const [mr, mg, mb] = EGGMOBILE_HULL_COLORS[tint];

    try {
      const imgData = cctx.getImageData(0, 0, fullW, s.height);
      const d = imgData.data;
      const orig = new Uint8ClampedArray(d);
      const fw = s.width;
      // Use Frame 0's pixel coordinates as the exact metallic-hull mask across ALL 3 frames
      // (Frame 2 has an overheated red hull in the source PNG, so checking Frame 0 preserves the biome
      //  livery even when the boss is hurt or enraged, while adding a warm overheat sheen on Frame 2!)
      for (let py = 0; py < s.height; py++) {
        for (let pxX = 0; pxX < fullW; pxX++) {
          const i = (py * fullW + pxX) * 4;
          if (orig[i + 3] < 128) continue;
          const fIdx = Math.floor(pxX / fw);
          const f0x = pxX % fw;
          const refI = (py * fullW + f0x) * 4;
          const rr = orig[refI];
          const rg = orig[refI + 1];
          const rb = orig[refI + 2];
          const isHullSteel = rb > rr + 6 && rg >= rr - 4 && rr < 210 && !(rg > 165 && rb > 175 && rr < 65);
          if (isHullSteel) {
            const lum = rr * 0.3 + rg * 0.45 + rb * 0.25;
            const heatR = fIdx === 2 ? 42 : 0;
            const heatG = fIdx === 2 ? 10 : 0;
            d[i] = Math.min(255, Math.round(lum * mr) + heatR);
            d[i + 1] = Math.min(255, Math.round(lum * mg) + heatG);
            d[i + 2] = Math.min(255, Math.round(lum * mb));
          }
        }
      }
      cctx.putImageData(imgData, 0, 0);
    } catch {
      // ignore
    }

    this.eggmobileCache.set(key, canvas);
    return canvas;
  }
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function buildPalmTree(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(64, 96);
  for (let i = 0; i < 10; i++) {
    const ty = 90 - i * 7;
    const tx = 28 + Math.round(Math.sin(i * 0.35) * 4);
    px(ctx, tx, ty, 10, 7, '#683010');
    px(ctx, tx + 1, ty + 1, 8, 5, '#a85820');
    px(ctx, tx + 2, ty + 1, 4, 2, '#d07c38');
  }
  const fronds = [
    [-26, -4, 28, 8],
    [2, -4, 28, 8],
    [-22, -14, 24, 7],
    [2, -14, 24, 7],
    [-12, -20, 24, 6],
  ];
  for (const [fx, fy, fw, fh] of fronds) {
    px(ctx, 32 + fx, 22 + fy, fw, fh, '#005818');
    px(ctx, 32 + fx + 2, 22 + fy + 1, fw - 4, fh - 2, '#18a828');
    px(ctx, 32 + fx + 4, 22 + fy + 1, fw - 8, 2, '#68e838');
  }
  px(ctx, 29, 22, 5, 5, '#582808');
  px(ctx, 34, 23, 5, 5, '#582808');
  return c;
}

function buildSunflowers(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < 2; f++) {
    const [c, ctx] = makeCanvas(24, 36);
    px(ctx, 11, 16, 2, 20, '#007818');
    px(ctx, 6, 24, 5, 3, '#18b828');
    px(ctx, 13, 27, 5, 3, '#18b828');
    const p1 = f === 0 ? '#ffd820' : '#ff9810';
    const p2 = f === 0 ? '#ff9810' : '#ffd820';
    px(ctx, 4, 4, 16, 16, p1);
    px(ctx, 2, 7, 20, 10, p2);
    px(ctx, 7, 2, 10, 20, p2);
    px(ctx, 8, 8, 8, 8, '#582408');
    px(ctx, 9, 9, 6, 6, '#904010');
    px(ctx, 10, 10, 2, 2, '#ffd820');
    frames.push(c);
  }
  return frames;
}

export function createSpriteAtlas(): SpriteAtlas {
  return new SpriteAtlas();
}
