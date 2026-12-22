import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BIOME_IDS, type BiomeId } from '../src/game/biome';
import { editorTool } from '../src/game/editorTools';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import { registerBiomePlugin, registerGimmickPlugin, unregisterBiomePlugin, unregisterGimmickPlugin } from '../src/game/plugins';
import { spring8Plugin } from '../src/game/stockGimmicks';
import { BIOME_STYLE } from '../src/gfx/biomeStyle';
import type { SpriteAtlas } from '../src/gfx/pixelAtlas';
import { PixelRenderer } from '../src/gfx/renderer';
import {
  SPRING_FRAME,
  SPRING_FRAME_STATES,
  SPRING_LOOKS,
  SPRING_PADS,
  registerSpringArt,
  springLookId,
  springSpriteName,
  type SpringColor,
  type SpringFacing,
} from '../src/gfx/springArt';

/** Canvas finto: capisce solo fillStyle e fillRect, che è tutto ciò che usa la pixel art. 0 = vuoto. */
class FakeCanvas {
  width = 0;
  height = 0;
  px: Uint32Array = new Uint32Array(0);
  translucent = false;
  getContext() {
    this.px = new Uint32Array(this.width * this.height);
    let fill = 0;
    const canvas = this;
    return {
      imageSmoothingEnabled: false,
      set fillStyle(v: string) {
        if (/^#[0-9a-f]{6}$/i.test(v)) fill = color(v);
        else canvas.translucent = true;
      },
      fillRect(x: number, y: number, w: number, h: number) {
        expect(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && Number.isInteger(h)).toBe(true);
        for (let yy = Math.max(0, y); yy < Math.min(canvas.height, y + h); yy++) {
          for (let xx = Math.max(0, x); xx < Math.min(canvas.width, x + w); xx++) canvas.px[yy * canvas.width + xx] = fill;
        }
      },
    };
  }
}

const color = (hex: string) => (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0;

interface Strip {
  canvas: FakeCanvas;
  ox: number;
  oy: number;
  frames: number;
}

const STRIPS = new Map<string, Strip>();
const FACINGS: readonly SpringFacing[] = ['v', 'd', 'h'];
const COLORS: readonly SpringColor[] = ['red', 'yellow'];
const NEW_BIOMES = BIOME_IDS.filter((b) => b !== 'emerald');

beforeAll(() => {
  (globalThis as { document?: unknown }).document = { createElement: () => new FakeCanvas() };
  registerSpringArt({
    registerCanvas: (name, canvas, ox, oy, frames = 1) => void STRIPS.set(name, { canvas: canvas as unknown as FakeCanvas, ox, oy, frames }),
  });
});

const strip = (b: BiomeId, f: SpringFacing, c: SpringColor) => STRIPS.get(springSpriteName(b, f, c))!;

/** Pixel del fotogramma `frame` di una striscia. */
function pixel(s: Strip, f: SpringFacing, frame: number, x: number, y: number): number {
  const F = SPRING_FRAME[f];
  return s.canvas.px[y * s.canvas.width + frame * F.w + x];
}

/** Riquadro (e centro) dei pixel che hanno uno dei colori dati. */
function boxOf(s: Strip, f: SpringFacing, frame: number, colors: readonly string[]) {
  const want = new Set(colors.map(color));
  const F = SPRING_FRAME[f];
  let [x0, y0, x1, y1, n, sx, sy] = [99, 99, -1, -1, 0, 0, 0];
  for (let y = 0; y < F.h; y++) {
    for (let x = 0; x < F.w; x++) {
      if (!want.has(pixel(s, f, frame, x, y))) continue;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      n++;
      sx += x;
      sy += y;
    }
  }
  return { x0, y0, x1, y1, n, cx: sx / n, cy: sy / n };
}

/** Le molle classiche negli asset: misura, origine e fotogrammi. */
const MANIFEST = JSON.parse(
  Object.values(import.meta.glob('../../assets/orbinaut/manifest.json', { query: '?raw', import: 'default', eager: true }))[0] as string
) as Record<string, { width: number; height: number; xorigin: number; yorigin: number; frameCount: number }>;

/**
 * Dove sta il cuscinetto (i suoi pixel rossi o gialli) nelle molle classiche, misurato sugli sprite degli asset:
 * verticale per righe, orizzontale per colonne, diagonale per centro. Fotogramma 0 a riposo, 3 disteso, 1 schiacciato.
 */
const CLASSIC_PAD = {
  v: { rest: [17, 22], extended: [1, 6], compressed: [25, 30] },
  h: { rest: [9, 14], extended: [25, 30], compressed: [1, 6] },
  d: { rest: [19.5, 22.5], extended: [30.5, 12.5], compressed: [13.5, 28.5] },
};

describe('Molle per bioma (Milestone 9, punto 2.5)', () => {
  afterEach(() => {
    unregisterBiomePlugin('test-springs');
    unregisterBiomePlugin('test-base');
    unregisterBiomePlugin('test-none');
    unregisterGimmickPlugin('test-biome-probe');
  });

  it('ogni bioma ha la sua molla, Emerald la classica; misura, origine e 10 fotogrammi come le classiche', () => {
    expect(STRIPS.size).toBe(NEW_BIOMES.length * FACINGS.length * COLORS.length);
    for (const f of FACINGS) {
      for (const c of COLORS) {
        const classic = MANIFEST[`spr_spring_${f}_${c}`];
        expect(springSpriteName('emerald', f, c)).toBe(`spr_spring_${f}_${c}`);
        expect(STRIPS.has(`spr_spring_${f}_${c}`)).toBe(false);
        for (const b of NEW_BIOMES) {
          const name = springSpriteName(b, f, c);
          expect(name).toBe(`spr_spring_${f}_${c}_${b}`);
          const s = STRIPS.get(name)!;
          expect(s, name).toBeDefined();
          expect([s.canvas.width / s.frames, s.canvas.height, s.ox, s.oy, s.frames]).toEqual([
            classic.width,
            classic.height,
            classic.xorigin,
            classic.yorigin,
            classic.frameCount,
          ]);
        }
      }
    }
    expect(SPRING_FRAME_STATES).toEqual(['rest', 'compressed', 'compressed', ...Array(6).fill('extended'), 'compressed']);
  });

  it('pixel art: colori pieni, al più 12 tinte per molla, solo quelle del bioma e del cuscinetto', () => {
    for (const b of NEW_BIOMES) {
      const L = SPRING_LOOKS[b];
      for (const c of COLORS) {
        const allowed = new Set([L.outline, ...L.base, ...L.coil, ...L.motifColors, ...SPRING_PADS[c]].map(color));
        for (const f of FACINGS) {
          const s = strip(b, f, c);
          expect(s.canvas.translucent).toBe(false);
          const used = new Set([...s.canvas.px].filter((p) => p !== 0));
          expect(used.size, `${b} ${f} ${c}`).toBeLessThanOrEqual(12);
          for (const p of used) expect(allowed.has(p), `${b} ${f} ${c} #${(p & 0xffffff).toString(16)}`).toBe(true);
        }
      }
    }
  });

  it('il cuscinetto sta dove sta nelle molle classiche: a riposo e disteso negli stessi pixel, schiacciato sopra la base', () => {
    for (const b of NEW_BIOMES) {
      for (const c of COLORS) {
        const pad = SPRING_PADS[c];
        for (const f of FACINGS) {
          const s = strip(b, f, c);
          SPRING_FRAME_STATES.forEach((state, frame) => {
            const box = boxOf(s, f, frame, pad);
            const where = `${b} ${f} ${c} fotogramma ${frame}`;
            expect(box.n, where).toBeGreaterThan(0);
            if (f === 'v') {
              if (state !== 'compressed') expect([box.y0, box.y1], where).toEqual(CLASSIC_PAD.v[state]);
              else expect(box.y0 > CLASSIC_PAD.v.rest[1] - 6 && box.y1 < 31 - 4, where).toBe(true);
            } else if (f === 'h') {
              if (state !== 'compressed') expect([box.x0, box.x1], where).toEqual(CLASSIC_PAD.h[state]);
              else expect(box.x0 < CLASSIC_PAD.h.rest[0] && box.x0 > 4, where).toBe(true);
            } else {
              const [cx, cy] = CLASSIC_PAD.d[state];
              if (state !== 'compressed') expect(Math.hypot(box.cx - cx, box.cy - cy), where).toBeLessThan(1.5);
              else {
                // Fra la posizione a riposo e la classica schiacciata (che non ha la base sotto).
                const rest = CLASSIC_PAD.d.rest;
                expect(box.cx < rest[0] && box.cx > cx && box.cy > rest[1] && box.cy < cy, where).toBe(true);
              }
            }
          });
        }
      }
    }
  });

  it('la base poggia come la molla classica: sul pavimento, contro il muro, il piede della diagonale; si vede in ogni fotogramma', () => {
    for (const b of NEW_BIOMES) {
      const L = SPRING_LOOKS[b];
      for (const f of FACINGS) {
        const s = strip(b, f, 'red');
        const F = SPRING_FRAME[f];
        for (let frame = 0; frame < 10; frame++) {
          const filled = (x: number, y: number) => pixel(s, f, frame, x, y) !== 0;
          if (f === 'v') expect([...Array(F.w).keys()].filter((x) => filled(x, F.h - 1)).length).toBeGreaterThanOrEqual(28);
          if (f === 'h') expect([...Array(F.h).keys()].filter((y) => filled(0, y)).length).toBeGreaterThanOrEqual(28);
          if (f === 'd') {
            // Il piede scende fino alla riga del pavimento (40, sotto l'origine di 14 px), come quella classica (40–42).
            let bottom = -1;
            for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) if (filled(x, y)) bottom = y;
            expect(bottom).toBe(40);
          }
          const base = boxOf(s, f, frame, [L.base[1], ...L.motifColors]);
          expect(base.n, `${b} ${f} ${frame}`).toBeGreaterThanOrEqual(f === 'd' ? 40 : 30);
        }
      }
    }
  });

  it('ogni bioma si riconosce: due biomi diversi cambiano più di metà della base; rossa e gialla cambiano solo il cuscinetto', () => {
    const restV = (b: BiomeId, c: SpringColor) => {
      const s = strip(b, 'v', c);
      return [...Array(32 * 32).keys()].map((i) => pixel(s, 'v', 0, i % 32, Math.floor(i / 32)));
    };
    for (const a of NEW_BIOMES) {
      for (const b of NEW_BIOMES) {
        if (a >= b) continue;
        const pa = restV(a, 'red');
        const pb = restV(b, 'red');
        // Righe della coppa: dalla 24 alla 31.
        const cup = [...Array(32 * 8).keys()].map((i) => i + 24 * 32).filter((i) => pa[i] !== 0 || pb[i] !== 0);
        const diff = cup.filter((i) => pa[i] !== pb[i]).length;
        expect(diff / cup.length, `${a} ${b}`).toBeGreaterThan(0.5);
      }
    }
    for (const b of NEW_BIOMES) {
      for (const f of FACINGS) {
        const red = strip(b, f, 'red').canvas.px;
        const yellow = strip(b, f, 'yellow').canvas.px;
        const pads = new Set([...SPRING_PADS.red, ...SPRING_PADS.yellow].map(color));
        for (let i = 0; i < red.length; i++) {
          if (red[i] !== yellow[i]) expect(pads.has(red[i]) && pads.has(yellow[i]), `${b} ${f} ${i}`).toBe(true);
        }
      }
    }
  });

  it('il segno del bioma si vede sulla base e la spirale distesa è un filo continuo', () => {
    for (const b of NEW_BIOMES) {
      const L = SPRING_LOOKS[b];
      for (const f of FACINGS) {
        const s = strip(b, f, 'red');
        // A riposo: almeno 6 pixel di ognuna delle due tinte del segno, o di quella che il segno usa sulla coppa.
        const motif = L.motifColors.map((m) => boxOf(s, f, 0, [m]).n);
        expect(Math.max(...motif), `${b} ${f}`).toBeGreaterThanOrEqual(6);
        expect(motif[0] + motif[1], `${b} ${f}`).toBeGreaterThanOrEqual(10);
      }
      // Molla verticale distesa: in ogni riga fra la base e il cuscinetto c'è il filo chiaro, attaccato a quello della riga sotto.
      const s = strip(b, 'v', 'yellow');
      const light = color(L.coil[1]);
      let prev: number[] | null = null;
      for (let y = 26; y >= 8; y--) {
        const xs = [...Array(32).keys()].filter((x) => pixel(s, 'v', 3, x, y) === light);
        expect(xs.length, `${b} riga ${y}`).toBeGreaterThan(0);
        if (prev) expect(xs.some((x) => prev!.some((p) => Math.abs(p - x) <= 1)), `${b} riga ${y}`).toBe(true);
        prev = xs;
      }
    }
  });

  it('un plugin di bioma sceglie le molle con springs, se no prende quelle di base, se no Emerald', () => {
    for (const b of BIOME_IDS) expect(springLookId(b)).toBe(b);
    expect(springLookId(undefined)).toBe('emerald');
    expect(springLookId('non-registrato')).toBe('emerald');
    const style = BIOME_STYLE.emerald;
    registerBiomePlugin({ id: 'test-springs', label: 'A', style, base: 'ice', springs: 'neon' });
    registerBiomePlugin({ id: 'test-base', label: 'B', style, base: 'desert' });
    registerBiomePlugin({ id: 'test-none', label: 'C', style });
    expect(springLookId('test-springs')).toBe('neon');
    expect(springLookId('test-base')).toBe('desert');
    expect(springLookId('test-none')).toBe('emerald');
    expect(springSpriteName('test-springs', 'd', 'yellow')).toBe('spr_spring_d_yellow_neon');
    expect(springSpriteName('test-none', 'v', 'red')).toBe('spr_spring_v_red');
  });

  it('il gioco e l\'editor disegnano la molla del bioma del livello e passano il bioma ai gimmick dei plugin', () => {
    // Il renderer si fa le sue tele di lavoro: qui accettano qualunque disegno.
    const doc = globalThis as { document?: unknown };
    const keep = doc.document;
    doc.document = { createElement: () => sink() };
    const drawn: string[] = [];
    const atlas = sink() as SpriteAtlas & Record<string, unknown>;
    atlas.draw = (_ctx: unknown, name: string) => drawn.push(name) > 0;
    const renderer = new PixelRenderer(atlas);
    const seen: (string | undefined)[] = [];
    registerGimmickPlugin({
      kind: 'test-biome-probe',
      label: 'Sonda',
      create: (x, y) => ({ kind: 'test-biome-probe', x, y, data: {} }) as never,
      step: () => {},
      draw: (_c, _i, _x, _y, _t, biome) => void seen.push(biome),
    });
    for (const biome of ['ice', 'emerald']) {
      const level = createBlankCustomLevel();
      level.biome = biome;
      const y = 26 * 16;
      level.objects.springs.push(
        { x: 200, y, dir: 'up', color: 'red', animTimer: 0 },
        { x: 260, y, dir: 'up_right', color: 'yellow', animTimer: 0 },
        { x: 320, y, dir: 'right', color: 'red', animTimer: 0 }
      );
      level.objects.pluginGimmicks.push({ kind: 'test-biome-probe', startX: 380, startY: y - 16, config: {}, inst: null });
      drawn.length = 0;
      seen.length = 0;
      renderer.renderWorldLayers(sink(), level, 100, y - 160, 0, 'sonic');
      const springs = drawn.filter((n) => n.startsWith('spr_spring_'));
      const suffix = biome === 'emerald' ? '' : `_${biome}`;
      expect(springs).toEqual([`spr_spring_v_red${suffix}`, `spr_spring_d_yellow${suffix}`, `spr_spring_h_red${suffix}`]);
      expect(seen).toEqual([biome]);
      // L'editor: l'anteprima delle molle sotto il cursore.
      drawn.length = 0;
      const g = { ctx: sink(), atlas, level, gx: 0, gy: 0, cx: 0, cy: 0, floorY: 0, camX: 0, camY: 0, worldCx: 0, tick: 0 };
      editorTool('spring_up')!.ghost!(g as never);
      editorTool('spring_diag')!.ghost!(g as never);
      expect(drawn).toEqual([`spr_spring_v_red${suffix}`, `spr_spring_d_red${suffix}`]);
    }
    doc.document = keep;
  });

  it('la molla in 8 direzioni prende corpo e spirale del bioma, il cuscinetto resta rosso o giallo; in Emerald è com\'era', () => {
    const fills = (biome: string | undefined, dir: number, power: number, anim = 0) => {
      const out: string[] = [];
      let cur = '';
      const ctx = {
        set fillStyle(v: string) {
          cur = v;
        },
        fillRect: () => void out.push(cur),
      };
      const g = spring8Plugin.create(0, 0, { dir, power });
      (g.data as { anim: number }).anim = anim;
      spring8Plugin.draw!(ctx as never, g, 100, 100, 0, biome);
      return out;
    };
    // I colori di prima (metallo scuro, cuscinetto rosso o giallo, spirale chiara).
    const OLD = new Set(['#1a1620', '#4a4c5c', '#6a6e82', '#e8343c', '#ff9aa0', '#f8c830', '#fff0a0', '#c8ccd8']);
    for (const dir of [0, 45, 90, 135, 180, 270]) {
      for (const power of [10, 14]) {
        for (const anim of [0, 4, 8]) {
          const emerald = fills('emerald', dir, power, anim);
          expect(fills(undefined, dir, power, anim)).toEqual(emerald);
          for (const c of emerald) expect(OLD.has(c), c).toBe(true);
          for (const b of NEW_BIOMES) {
            const L = SPRING_LOOKS[b];
            const used = fills(b, dir, power, anim);
            expect(used, b).toContain(L.base[1]);
            expect(used, b).toContain(L.outline);
            expect(used, b).toContain(L.motifColors[0]);
            expect(used, b).toContain(SPRING_PADS[power >= 13 ? 'red' : 'yellow'][1]);
            expect(used, b).not.toContain('#4a4c5c');
            if (anim > 5 && (dir % 90 === 0)) expect(used, b).toContain(L.coil[1]);
          }
        }
      }
    }
  });
});

/** Un oggetto che accetta qualunque chiamata e qualunque valore: basta per disegnare senza una tela vera. */
function sink(): never {
  const store: Record<PropertyKey, unknown> = {};
  const fn = (): unknown => proxy;
  const proxy: unknown = new Proxy(fn, {
    get: (_t, k) => (k in store ? store[k] : k === 'measureText' ? () => ({ width: 0 }) : k === Symbol.toPrimitive ? () => 0 : fn),
    set: (_t, k, v) => {
      store[k] = v;
      return true;
    },
  });
  return proxy as never;
}
