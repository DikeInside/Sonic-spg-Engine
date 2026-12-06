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

export class SpriteAtlas {
  private sprites = new Map<string, LoadedSprite>();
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
