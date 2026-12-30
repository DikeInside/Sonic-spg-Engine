// Authentic 1:1 Sonic 3 & Knuckles Sprite Atlas powered by Orbinaut Framework sprite strips
import { registerFoundryArt } from './foundryArt';
import { registerSpringArt } from './springArt';
import { registerZoneArt } from './zoneArt';
import { loadGroups } from '../game/loadOrder';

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

/** Indirizzo di un file del sito (gli asset stanno sotto la base della build). */
function siteUrl(p: string): string {
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './').replace(/\/?$/, '/');
  return `${base}${p.replace(/^\/+/, '')}`;
}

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

/** Crisp 5x7 16-bit mini-glyphs for punctuation absent from `spr_font_small` (< > % & ( ) / ?). */
const EXTRA_SMALL_GLYPHS: Record<string, readonly string[]> = {
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  "'": ['.##..', '.##..', '.#...', '.....', '.....', '.....', '.....'],
  '<': ['...#.', '..##.', '.##..', '##...', '.##..', '..##.', '...#.'],
  '>': ['.#...', '.##..', '..##.', '...##', '..##.', '.##..', '.#...'],
  '%': ['##..#', '##.#.', '..#..', '.#...', '#..##', '...##', '.....'],
  '&': ['.##..', '#..#.', '#..#.', '.##..', '#.#.#', '#..#.', '.##.#'],
  '(': ['..##.', '.#...', '#....', '#....', '#....', '.#...', '..##.'],
  ')': ['.##..', '...#.', '....#', '....#', '....#', '...#.', '.##..'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '?': ['.###.', '#...#', '...#.', '..#..', '..#..', '.....', '..#..'],
};

export class SpriteAtlas {
  private sprites = new Map<string, LoadedSprite>();
  private superCache = new Map<string, HTMLCanvasElement>();
  private eggmobileCache = new Map<string, HTMLCanvasElement>();
  private fontCache = new Map<string, HTMLCanvasElement>();
  ready = false;
  /** Si risolve quando il primo gruppo è arrivato (o si è perso). */
  readonly firstSettled: Promise<void>;
  private settleFirst: () => void = () => {};
  /** Si risolve quando ogni immagine è arrivata o si è persa. */
  readonly settled: Promise<void>;
  private readonly arrived = new Set<string>();
  private manifestNames: string[] = [];
  private settle: () => void = () => {};

  /** `first`: i gruppi di immagini da scaricare prima delle altre, uno dopo l'altro. */
  constructor(private readonly first: ReadonlyArray<readonly string[]> = []) {
    this.firstSettled = new Promise((done) => (this.settleFirst = done));
    this.settled = new Promise((done) => (this.settle = done));
    registerFoundryArt(this);
    registerZoneArt(this);
    registerSpringArt(this);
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

  /**
   * Un'immagine da un indirizzo (un plugin di bioma): si registra quando arriva, e finché non c'è `get` non la trova.
   * Gli indirizzi completi (https:, data:, //host…) restano come sono; gli altri sono file del sito.
   */
  loadImage(name: string, url: string, xorigin = 0, yorigin = 0, frameCount = 1): void {
    if (typeof Image === 'undefined') return;
    const img = new Image();
    const entry: LoadedSprite = { file: url, width: 0, height: 0, xorigin, yorigin, frameCount, img, loaded: false };
    this.sprites.set(name, entry);
    img.onload = () => {
      entry.width = Math.floor(img.width / frameCount);
      entry.height = img.height;
      entry.loaded = entry.width > 0 && entry.height > 0;
    };
    img.src = /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url) ? url : siteUrl(url);
  }

  private loadManifest(): void {
    if (typeof fetch === 'undefined' || typeof Image === 'undefined') return;
    fetch(siteUrl('/orbinaut/manifest.json'))
      .then((r) => r.json())
      .then(async (manifest: Record<string, SpriteMeta>) => {
        this.manifestNames = Object.keys(manifest);
        for (const group of loadGroups(this.manifestNames, this.first)) {
          await Promise.all(group.map((name) => this.loadSprite(name, manifest[name])));
          this.settleFirst();
        }
      })
      .catch(() => {})
      .finally(() => {
        this.ready = true;
        this.settleFirst();
        this.settle();
      });
  }

  /** Scarica un'immagine; la promessa si risolve anche se si perde. */
  private loadSprite(name: string, meta: SpriteMeta): Promise<void> {
    return new Promise((done) => {
      const img = new Image();
      const entry: LoadedSprite = { ...meta, img, loaded: false };
      this.sprites.set(name, entry);
      const end = (loaded: boolean) => () => {
        entry.loaded = loaded;
        this.arrived.add(name);
        done();
      };
      img.onload = end(true);
      img.onerror = end(false);
      img.src = siteUrl(meta.file);
    });
  }

  /** Tutte le immagini dell'elenco. */
  names(): readonly string[] {
    return this.manifestNames;
  }

  /** Quanta parte di queste immagini è arrivata, da 0 a 1 (quelle perse contano come arrivate: non le si aspetta). */
  progress(names: readonly string[]): number {
    if (this.ready) return 1;
    return names.filter((n) => this.arrived.has(n)).length / Math.max(1, names.length);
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
   * Disegna un ritaglio (`sx`, `sy`, `sw`, `sh` dentro il fotogramma `frame`) centrato in (`cx`, `cy`), ruotato di
   * `quarterTurns` quarti di giro: i pixel restano dritti. Serve ai pezzi degli oggetti che si rompono.
   */
  drawRegion(
    ctx: CanvasRenderingContext2D,
    name: string,
    frame: number,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    cx: number,
    cy: number,
    quarterTurns = 0
  ): boolean {
    const s = this.get(name);
    if (!s) return false;
    const f = ((Math.floor(frame) % s.frameCount) + s.frameCount) % s.frameCount;
    const q = ((quarterTurns % 4) + 4) % 4;
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    if (q !== 0) ctx.rotate((q * Math.PI) / 2);
    ctx.drawImage(s.img, f * s.width + sx, sy, sw, sh, -Math.floor(sw / 2), -Math.floor(sh / 2), sw, sh);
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

  /**
   * Draws crisp 16-bit Mega Drive bitmap text using `spr_font_small` (8x7, 43 glyphs: A-Z 1-9 0 * . : ! - + _).
   * Tints ONLY the white letter fills while keeping the 1px black pixel shadow sharp!
   */
  drawSmallText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color = '#ffffff',
    align: 'left' | 'center' | 'right' = 'left'
  ): boolean {
    const s = this.get('spr_font_small');
    const clean = text
      .toUpperCase()
      .replace(/[ÀÁÂÄ]/g, 'A')
      .replace(/[ÈÉÊË]/g, 'E')
      .replace(/[ÌÍÎÏ]/g, 'I')
      .replace(/[ÒÓÔÖ]/g, 'O')
      .replace(/[ÙÚÛÜ]/g, 'U')
      .replace(/[•★]/g, '*')
      .replace(/[↓]/g, 'V');
    if (!s) {
      ctx.save();
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.textAlign = align;
      ctx.fillStyle = '#081020';
      ctx.fillText(clean, Math.round(x) + 1, Math.round(y) + 6);
      ctx.fillStyle = color;
      ctx.fillText(clean, Math.round(x), Math.round(y) + 5);
      ctx.restore();
      return false;
    }

    const tinted = this.getOrBuildTintedFont(s, color);
    const step = 7;
    let totalW = 0;
    for (let i = 0; i < clean.length; i++) {
      totalW += clean[i] === ' ' ? 5 : step;
    }
    if (clean.length > 0 && clean[clean.length - 1] !== ' ') totalW -= 1;
    let drawX = align === 'center' ? Math.round(x - totalW / 2) : align === 'right' ? Math.round(x - totalW) : Math.round(x);
    const drawY = Math.round(y);

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === ' ') {
        drawX += 5;
        continue;
      }
      let frame = -1;
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) frame = code - 65; // A..Z -> 0..25
      else if (code >= 49 && code <= 57) frame = 26 + (code - 49); // 1..9 -> 26..34
      else if (ch === '0') frame = 35;
      else if (ch === '*') frame = 36;
      else if (ch === '.') frame = 37;
      else if (ch === ':') frame = 38;
      else if (ch === '!') frame = 39;
      else if (ch === '-') frame = 40;
      else if (ch === '+') frame = 41;
      else if (ch === '_') frame = 42;

      if (frame >= 0) {
        ctx.drawImage(tinted, frame * s.width, 0, s.width, s.height, drawX, drawY, s.width, s.height);
      } else {
        const extra = EXTRA_SMALL_GLYPHS[ch];
        if (extra) {
          for (let row = 0; row < extra.length; row++) {
            const bits = extra[row];
            for (let col = 0; col < 5; col++) {
              if (bits[col] !== '#') continue;
              ctx.fillStyle = '#081020';
              ctx.fillRect(drawX + col + 1, drawY + row + 1, 1, 1);
              ctx.fillStyle = color;
              ctx.fillRect(drawX + col, drawY + row, 1, 1);
            }
          }
        }
      }
      drawX += step;
    }
    return true;
  }

  /**
   * Pixel-exact Super Tails / Super Knuckles palette-swap (used in the 7-Emerald Good Ending,
   * replacing the old muddy CSS sepia filter!).
   */
  drawSuperPartner(
    ctx: CanvasRenderingContext2D,
    kind: 'tails' | 'knuckles',
    name: string,
    frame: number,
    x: number,
    y: number,
    phase: 0 | 1 | 2 | 3,
    flipX: 1 | -1 = 1
  ): boolean {
    const s = this.get(name);
    if (!s) return false;
    const img = this.getOrBuildSuperPartnerCanvas(kind, name, s, phase);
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

  private getOrBuildTintedFont(s: LoadedSprite, color: string): HTMLCanvasElement {
    const key = `font_${color}`;
    const existing = this.fontCache.get(key);
    if (existing) return existing;
    const fullW = s.width * s.frameCount;
    const [canvas, cctx] = makeCanvas(fullW, s.height);
    cctx.drawImage(s.img, 0, 0);
    if (color.toLowerCase() !== '#ffffff' && /^#[0-9a-f]{6}$/i.test(color)) {
      const tr = parseInt(color.slice(1, 3), 16);
      const tg = parseInt(color.slice(3, 5), 16);
      const tb = parseInt(color.slice(5, 7), 16);
      try {
        const imgData = cctx.getImageData(0, 0, fullW, s.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 128 && d[i] > 180 && d[i + 1] > 180 && d[i + 2] > 180) {
            d[i] = tr;
            d[i + 1] = tg;
            d[i + 2] = tb;
          }
        }
        cctx.putImageData(imgData, 0, 0);
      } catch {
        // ignore in headless stub
      }
    }
    this.fontCache.set(key, canvas);
    return canvas;
  }

  private getOrBuildSuperPartnerCanvas(
    kind: 'tails' | 'knuckles',
    name: string,
    s: LoadedSprite,
    phase: 0 | 1 | 2 | 3
  ): HTMLCanvasElement {
    const key = `${kind}_${name}_${phase}`;
    const existing = this.superCache.get(key);
    if (existing) return existing;
    const fullW = s.width * s.frameCount;
    const [canvas, cctx] = makeCanvas(fullW, s.height);
    cctx.drawImage(s.img, 0, 0);
    const boost = phase === 2 ? 0.62 : phase === 0 ? 0.22 : 0.42;
    try {
      const imgData = cctx.getImageData(0, 0, fullW, s.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (kind === 'tails') {
          // Tails orange/amber fur -> glowing sunlit gold-white (leave white belly & red shoes intact)
          const isOrangeFur = r > 150 && g > 70 && b < 90 && r - b > 80;
          if (isOrangeFur) {
            d[i] = Math.min(255, Math.round(r + (255 - r) * (boost + 0.25)));
            d[i + 1] = Math.min(255, Math.round(g + (248 - g) * (boost + 0.35)));
            d[i + 2] = Math.min(255, Math.round(b + (180 - b) * boost));
          }
        } else {
          // Knuckles crimson fur -> pulsing Super Pink-White (S3&K Super Knuckles!)
          const isRedFur = r > 120 && r > g + 55 && r > b + 45;
          if (isRedFur) {
            d[i] = Math.min(255, Math.round(r + (255 - r) * (boost + 0.2)));
            d[i + 1] = Math.min(255, Math.round(g + (210 - g) * (boost + 0.25)));
            d[i + 2] = Math.min(255, Math.round(b + (235 - b) * (boost + 0.3)));
          }
        }
      }
      cctx.putImageData(imgData, 0, 0);
    } catch {
      // ignore
    }
    this.superCache.set(key, canvas);
    return canvas;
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

export function createSpriteAtlas(first?: ReadonlyArray<readonly string[]>): SpriteAtlas {
  return new SpriteAtlas(first);
}
