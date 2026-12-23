import { afterEach, describe, expect, it } from 'vitest';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../src/engine/constants';
import { MUSIC_LOOPS, ONE_SHOT_TRACKS, loopRegion, musicTrackLoop, musicTrackUrl, pluginMusicTrack } from '../src/game/audio';
import type { BuiltinMusicTrack } from '../src/game/audio';
import { BIOME_IDS, allBiomes, baseBiome, biomeLabel, biomeZoneName, nextBiome, parseBiome } from '../src/game/biome';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import {
  type BiomePlugin,
  type BiomeWater,
  type BiomeWeather,
  getBiomePlugin,
  getMusicPlugin,
  listPlugins,
  registerBiomePlugin,
  registerMusicPlugin,
  unregisterBiomePlugin,
  unregisterMusicPlugin,
} from '../src/game/plugins';
import { StageSim } from '../src/game/stageSim';
import { musicForBiome } from '../src/game/stages';
import { accessibility } from '../src/game/accessibility';
import { backdropHasWeather, drawBiomeWater, drawBiomeWeather, foamSprite, ownWater, waterLookOf, weatherOf } from '../src/gfx/biomeAtmosphere';
import { drawBiomeSky, ensureBiomeImages } from '../src/gfx/biomeImages';
import { BIOME_STYLE, biomeStyle } from '../src/gfx/biomeStyle';
import { SpriteAtlas } from '../src/gfx/pixelAtlas';
import { PixelRenderer } from '../src/gfx/renderer';
import { springSpriteName } from '../src/gfx/springArt';

const MOON_STYLE = { ...BIOME_STYLE.fortress, platformFallback: '#ff7a28' };

function registerMoon(defaultMusic?: string): void {
  registerBiomePlugin({ id: 'lava-moon', label: 'Luna di lava', base: 'foundry', style: MOON_STYLE, zoneName: 'Lava Moon', defaultMusic });
}

afterEach(() => {
  unregisterBiomePlugin('lava-moon');
  unregisterMusicPlugin('moon-theme');
});

describe('Plugin di bioma (Milestone 8, punto 13)', () => {
  it('i livelli conservano l\'id di un bioma dei plugin, anche non registrato; il resto diventa Emerald', () => {
    expect(parseBiome('ice')).toBe('ice');
    expect(parseBiome('lava-moon')).toBe('lava-moon');
    expect(parseBiome('Bad Biome!')).toBe('emerald');
    expect(parseBiome(42)).toBe('emerald');
    expect(parseBiome(undefined)).toBe('emerald');
    // nomi che gli oggetti di JavaScript hanno già: mai, né nei livelli né come plugin
    expect(parseBiome('constructor')).toBe('emerald');
    expect(parseBiome('__proto__')).toBe('emerald');
    expect(biomeStyle('constructor')).toBe(BIOME_STYLE.emerald);
    expect(() => registerBiomePlugin({ id: 'constructor', label: 'X', style: MOON_STYLE })).toThrow();
    const level = createBlankCustomLevel();
    const json = serializeLevel(level) as unknown as Record<string, unknown>;
    json.biome = 'constructor';
    expect(deserializeLevel(sanitizeLevelJSON(json)!).biome).toBe('emerald');
  });

  it('l\'editor li propone dopo gli 8 di serie, col nome e la Zona del plugin', () => {
    expect(allBiomes()).toEqual([...BIOME_IDS]);
    registerMoon();
    expect(allBiomes()).toEqual([...BIOME_IDS, 'lava-moon']);
    expect(nextBiome('fortress')).toBe('lava-moon');
    expect(nextBiome('lava-moon')).toBe('emerald');
    expect(biomeLabel('lava-moon')).toBe('✦ LUNA DI LAVA');
    expect(biomeZoneName('lava-moon')).toBe('LAVA MOON');
    expect(biomeLabel('ice')).toBe('❄ GLACIER');
  });

  it('un plugin con l\'id di un bioma di serie non compare e non ne cambia lo stile', () => {
    registerBiomePlugin({ id: 'ice', label: 'Finto', style: MOON_STYLE });
    try {
      expect(allBiomes()).toEqual([...BIOME_IDS]);
      expect(biomeStyle('ice')).toBe(BIOME_STYLE.ice);
    } finally {
      unregisterBiomePlugin('ice');
    }
  });

  it('terreno e oggetti col suo stile, sfondo e meteo dal bioma «base»; senza plugin, Emerald', () => {
    registerMoon();
    expect(biomeStyle('lava-moon')).toBe(MOON_STYLE);
    expect(baseBiome('lava-moon')).toBe('foundry');
    expect(baseBiome('neon')).toBe('neon');
    unregisterBiomePlugin('lava-moon');
    expect(biomeStyle('lava-moon')).toBe(BIOME_STYLE.emerald);
    expect(baseBiome('lava-moon')).toBe('emerald');
    expect(biomeLabel('lava-moon')).toBe('✦ LAVA-MOON (PLUGIN MANCANTE)');
  });

  it('si salva, passa dai link condivisi e si ricarica col suo id', () => {
    const level = createBlankCustomLevel();
    level.biome = 'lava-moon';
    const json = serializeLevel(level);
    expect(json.biome).toBe('lava-moon');
    const shared = sanitizeLevelJSON(JSON.parse(JSON.stringify(json)));
    expect(shared).not.toBeNull();
    expect(deserializeLevel(shared!).biome).toBe('lava-moon');
    expect(serializeLevel(deserializeLevel(json)).biome).toBe('lava-moon');
  });

  it('musica: la sua (di serie o di un plugin), altrimenti quella del bioma «base»', () => {
    registerMoon();
    expect(musicForBiome('lava-moon', 1)).toBe(musicForBiome('foundry', 1));
    unregisterBiomePlugin('lava-moon');
    registerMoon('neon2');
    expect(musicForBiome('lava-moon', 1)).toBe('neon2');
    unregisterBiomePlugin('lava-moon');
    registerMoon('moon-theme');
    // la musica non è ancora registrata: quella del base
    expect(musicForBiome('lava-moon', 2)).toBe(musicForBiome('foundry', 2));
    registerMusicPlugin({ id: 'moon-theme', url: 'music/moon.ogg', loopStart: 6.4 });
    expect(musicForBiome('lava-moon', 2)).toBe('plugin:moon-theme');
    expect(musicForBiome('glacier' as never, 1)).toBe(musicForBiome('emerald', 1));
  });
});

describe('Musiche con introduzione e punto di ripartenza del loop', () => {
  it('il tratto da ripetere: tutto il file, o da loopStart a loopEnd dentro il file', () => {
    expect(loopRegion(undefined, 30)).toBeNull();
    expect(loopRegion({ start: 0 }, 30)).toBeNull();
    expect(loopRegion({ start: 6.5 }, 30)).toEqual({ start: 6.5, end: 30 });
    expect(loopRegion({ start: 6.5, end: 28 }, 30)).toEqual({ start: 6.5, end: 28 });
    expect(loopRegion({ start: 2, end: 99 }, 30)).toEqual({ start: 2, end: 30 });
    expect(loopRegion({ start: -3, end: 20 }, 30)).toEqual({ start: 0, end: 20 });
    // fuori dal file o più corto di 50 ms: tutto il file
    expect(loopRegion({ start: 40 }, 30)).toBeNull();
    expect(loopRegion({ start: 10, end: 10.01 }, 30)).toBeNull();
    expect(loopRegion({ start: Number.NaN }, 30)).toBeNull();
    expect(loopRegion({ start: 5 }, 0)).toBeNull();
  });

  it('una musica di un plugin ha il suo file e il suo loop; un nome di serie resta di serie', () => {
    registerMusicPlugin({ id: 'moon-theme', url: 'music/moon.ogg', loopStart: 6.4, loopEnd: 40 });
    expect(listPlugins().music).toContain('moon-theme');
    expect(pluginMusicTrack('moon-theme')).toBe('plugin:moon-theme');
    expect(musicTrackUrl('plugin:moon-theme')).toBe('music/moon.ogg');
    expect(musicTrackLoop('plugin:moon-theme')).toEqual({ start: 6.4, end: 40 });
    expect(pluginMusicTrack('boss')).toBe('boss');
    expect(musicTrackUrl('boss')).toMatch(/\.ogg$/);
    expect(musicTrackLoop('boss')).toEqual({ start: 19.4, end: 83.2 });
    expect(musicTrackLoop('neon')).toBeUndefined();
    expect(pluginMusicTrack('nessuna')).toBeNull();
    expect(pluginMusicTrack('none')).toBeNull();
    // le fanfare non sono musiche da livello
    expect(pluginMusicTrack('act_clear')).toBeNull();
    expect(musicTrackUrl('plugin:nessuna')).toBeNull();
  });

  it('le musiche di serie: il loop sta dentro il file e finisce dove finisce la musica, prima del silenzio in fondo', async () => {
    // i test girano in Node, ma i tipi del progetto sono quelli del browser
    const fs = (await import('node:fs' as string)) as { readFileSync(p: URL): Uint8Array };
    const find = (b: Uint8Array, text: string, fromEnd: boolean): number => {
      const codes = [...text].map((c) => c.charCodeAt(0));
      const at = (i: number) => codes.every((c, k) => b[i + k] === c);
      if (fromEnd) {
        for (let i = b.length - codes.length; i >= 0; i--) if (at(i)) return i;
      } else {
        for (let i = 0; i + codes.length <= b.length; i++) if (at(i)) return i;
      }
      return -1;
    };
    /** Durata di un file OGG Vorbis dalle intestazioni: frequenza dal primo pacchetto, campioni dall'ultima pagina. */
    const oggDuration = (url: string): number => {
      const b = fs.readFileSync(new URL(`../../assets${url}`, import.meta.url));
      const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const rate = view.getUint32(find(b, '\x01vorbis', false) + 12, true);
      return Number(view.getBigUint64(find(b, 'OggS', true) + 6, true)) / rate;
    };
    const tracks = Object.keys(MUSIC_LOOPS) as Exclude<BuiltinMusicTrack, 'none'>[];
    expect(tracks).toHaveLength(10);
    for (const t of tracks) {
      const loop = MUSIC_LOOPS[t]!;
      const url = musicTrackUrl(t)!;
      expect(url, t).toMatch(/^\/orbinaut_audio\//);
      expect(ONE_SHOT_TRACKS.has(t), t).toBe(false);
      const duration = oggDuration(url);
      // dentro il file, non tagliato da loopRegion, e al più 0,45 s prima della fine (silenzio, o una coda breve)
      expect(loopRegion(loop, duration), t).toEqual({ start: loop.start, end: loop.end });
      expect(duration - loop.end!, t).toBeGreaterThanOrEqual(0);
      expect(duration - loop.end!, t).toBeLessThan(0.45);
      expect(loop.start, t).toBeLessThan(20);
    }
    // le tracce generate non hanno punti: durano esattamente le loro battute (8 battute a 128 BPM = 15 s)
    expect(oggDuration(musicTrackUrl('neon')!)).toBeCloseTo(15, 3);
  });

  it('una musica di un plugin vuole un id valido e un indirizzo', () => {
    expect(() => registerMusicPlugin({ id: 'Bad ID!', url: 'a.ogg' })).toThrow();
    expect(() => registerMusicPlugin({ id: 'ok-id', url: '' })).toThrow();
    expect(getMusicPlugin('ok-id')).toBeUndefined();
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

const CANVAS = { width: 128, height: 128 } as unknown as HTMLCanvasElement;

function registerPainted(extra: Partial<BiomePlugin> = {}): void {
  registerBiomePlugin({
    id: 'painted-moon',
    label: 'Luna dipinta',
    base: 'foundry',
    style: { ...BIOME_STYLE.fortress, stoneTex: 'stone', movingPlatform: 'deck' },
    images: {
      stone: { canvas: CANVAS },
      deck: { url: 'moon/deck.png', xorigin: 32, yorigin: 10 },
      hills: { url: 'data:image/png;base64,AAAA', frames: 1 },
      clouds: { canvas: CANVAS },
      spring: { canvas: CANVAS, xorigin: 16, yorigin: 24, frames: 10 },
    },
    sky: {
      colors: ['#102040', '#4080c0', '#c0e0ff'],
      layers: [
        { image: 'hills', y: 120, speed: 0.25, speedY: 0.1 },
        { image: 'clouds', y: 20, speed: 0, drift: 0.5 },
      ],
      night: { colors: ['#000010', '#201040'] },
    },
    springs: 'neon',
    springImages: { v: { red: 'spring' } },
    ...extra,
  });
}

describe('Immagini e cielo dei plugin di bioma (Milestone 9, blocco 3)', () => {
  afterEach(() => unregisterBiomePlugin('painted-moon'));

  it('le immagini del plugin entrano nello stile col loro nome; le altre restano del gioco', () => {
    registerPainted();
    const s = biomeStyle('painted-moon');
    expect(s.stoneTex).toBe('biome:painted-moon/stone');
    expect(s.movingPlatform).toBe('biome:painted-moon/deck');
    expect(s.topTex).toBe(BIOME_STYLE.fortress.topTex);
    expect(s.edgeDark).toBe(BIOME_STYLE.fortress.edgeDark);
    expect(biomeStyle('painted-moon')).toBe(s);
    // il plugin non cambia lo stile che ha dato
    expect(getBiomePlugin('painted-moon')!.style.stoneTex).toBe('stone');
  });

  it('il gioco le mette nell\'atlante una volta sola per atlante, col punto d\'appoggio e i fotogrammi', () => {
    registerPainted();
    const calls: string[] = [];
    const atlasA = {
      registerCanvas: (name: string, _c: unknown, ox: number, oy: number, frames = 1) => void calls.push(`A tela ${name} ${ox},${oy} ×${frames}`),
      loadImage: (name: string, url: string, ox = 0, oy = 0, frames = 1) => void calls.push(`A file ${name} ${url} ${ox},${oy} ×${frames}`),
    };
    ensureBiomeImages(atlasA, 'painted-moon');
    ensureBiomeImages(atlasA, 'painted-moon');
    ensureBiomeImages(atlasA, 'ice');
    ensureBiomeImages(atlasA, 'lava-moon');
    expect(calls).toEqual([
      'A tela biome:painted-moon/stone 0,0 ×1',
      'A file biome:painted-moon/deck moon/deck.png 32,10 ×1',
      'A file biome:painted-moon/hills data:image/png;base64,AAAA 0,0 ×1',
      'A tela biome:painted-moon/clouds 0,0 ×1',
      'A tela biome:painted-moon/spring 16,24 ×10',
    ]);
    // il renderer le chiede da solo quando disegna il bioma (anche la vista della mappa, senza cielo)
    const doc = globalThis as { document?: unknown };
    const keep = doc.document;
    doc.document = { createElement: () => sink() };
    try {
      const names: string[] = [];
      const atlas = sink() as SpriteAtlas & Record<string, unknown>;
      atlas.registerCanvas = (name: string) => void names.push(name);
      atlas.loadImage = (name: string) => void names.push(name);
      const level = createBlankCustomLevel();
      level.biome = 'painted-moon';
      new PixelRenderer(atlas).renderWorldLayers(sink(), level, 0, 0, 0, 'sonic');
      expect(names).toHaveLength(5);
      const other = sink() as SpriteAtlas & Record<string, unknown>;
      other.registerCanvas = (name: string) => void names.push(name);
      other.loadImage = (name: string) => void names.push(name);
      new PixelRenderer(other).renderEditorWorld(sink(), level, 0, 0, 0, 'sonic');
      expect(names).toHaveLength(10);
    } finally {
      doc.document = keep;
    }
  });

  it('ricaricare un plugin con lo stesso id e un\'altra roccia ridisegna il terreno; ridisegnare lo stesso no', () => {
    const doc = globalThis as { document?: unknown };
    const keep = doc.document;
    let made = 0;
    doc.document = {
      createElement: () => {
        made++;
        return sink();
      },
    };
    try {
      const sprites = new Map<string, { img: unknown; width: number; height: number }>();
      const atlas = sink() as SpriteAtlas & Record<string, unknown>;
      atlas.get = (name: string) => sprites.get(name) as ReturnType<SpriteAtlas['get']>;
      atlas.registerCanvas = (name: string, img: unknown) => void sprites.set(name, { img, width: 128, height: 128 });
      atlas.loadImage = () => {};
      const level = createBlankCustomLevel();
      level.biome = 'painted-moon';
      const renderer = new PixelRenderer(atlas);
      const draw = () => {
        made = 0;
        renderer.renderWorldLayers(sink(), level, 0, 200, 0, 'sonic');
        return made;
      };
      registerPainted();
      const first = draw();
      expect(first).toBeGreaterThan(0);
      expect(draw()).toBe(0);
      // stesso stile, un'altra tela per la roccia
      const stone = { width: 128, height: 128 } as unknown as HTMLCanvasElement;
      registerPainted({ images: { ...getBiomePlugin('painted-moon')!.images, stone: { canvas: stone } } });
      expect(draw()).toBe(first);
      expect(draw()).toBe(0);
      // la stessa roccia, altri colori dello stile
      registerPainted({ style: { ...BIOME_STYLE.neon, stoneTex: 'stone', movingPlatform: 'deck' } });
      expect(draw()).toBeGreaterThan(0);
      expect(draw()).toBe(0);
    } finally {
      doc.document = keep;
    }
  });

  it('un file arriva nell\'atlante quando è caricato, con la misura del fotogramma; indirizzi del sito e completi', () => {
    const made: { src: string; width: number; height: number; onload: (() => void) | null }[] = [];
    const g = globalThis as { Image?: unknown };
    const keep = g.Image;
    g.Image = class {
      src = '';
      width = 300;
      height = 40;
      onload: (() => void) | null = null;
      constructor() {
        made.push(this);
      }
    };
    try {
      const fake = { sprites: new Map() } as unknown as SpriteAtlas;
      SpriteAtlas.prototype.loadImage.call(fake, 'a', 'moon/hills.png', 0, 0, 3);
      SpriteAtlas.prototype.loadImage.call(fake, 'b', 'https://example.org/x.png');
      SpriteAtlas.prototype.loadImage.call(fake, 'c', 'data:image/png;base64,AAAA');
      // un file del sito sotto la base della build (`./` nel sito, `/` qui); gli indirizzi completi come sono
      expect(made[0].src).toMatch(/^\.?\/moon\/hills\.png$/);
      expect(made.slice(1).map((m) => m.src)).toEqual(['https://example.org/x.png', 'data:image/png;base64,AAAA']);
      expect(SpriteAtlas.prototype.get.call(fake, 'a')).toBeUndefined();
      made[0].onload!();
      const a = SpriteAtlas.prototype.get.call(fake, 'a')!;
      expect([a.width, a.height, a.frameCount]).toEqual([100, 40, 3]);
    } finally {
      g.Image = keep;
    }
  });

  it('cielo proprio: sfumatura dei suoi colori, fasce spostate dalla camera e dal tempo; nell\'Act 2 quello di notte', () => {
    registerPainted();
    const draw = (night: boolean, camX: number, camY: number, tick: number) => {
      const plugin = getBiomePlugin('painted-moon')!;
      const stops: string[] = [];
      const images: string[] = [];
      let fill: unknown = null;
      const ctx = {
        set fillStyle(v: unknown) {
          fill = v;
        },
        createLinearGradient: () => ({ addColorStop: (_o: number, c: string) => void stops.push(c) }),
        fillRect: () => void images.push(`riempito ${typeof fill === 'string' ? fill : 'sfumatura'}`),
        drawImage: (img: { id: string }, _sx: number, _sy: number, _w: number, _h: number, x: number, y: number) => void images.push(`${img.id} ${x},${y}`),
      };
      const sprites: Record<string, { img: { id: string }; width: number; height: number }> = {
        'biome:painted-moon/hills': { img: { id: 'colline' }, width: 100, height: 40 },
        'biome:painted-moon/clouds': { img: { id: 'nuvole' }, width: 200, height: 30 },
      };
      drawBiomeSky(ctx as never, { get: (n) => sprites[n] as never }, plugin, night, camX, camY, tick);
      return { stops, images };
    };
    const day = draw(false, 1000, 300, 10);
    expect(day.stops).toEqual(['#102040', '#4080c0', '#c0e0ff']);
    // colline: 1000 × 0,25 = 250 → spostate di 50 su 100; in verticale 120 − 300 × 0,1 = 90. Nuvole: 10 × 0,5 = 5.
    expect(day.images).toEqual([
      'riempito sfumatura',
      ...[-50, 50, 150, 250, 350].map((x) => `colline ${x},90`),
      ...[-5, 195, 395].map((x) => `nuvole ${x},20`),
    ]);
    const night = draw(true, 1000, 300, 10);
    expect(night.stops).toEqual(['#000010', '#201040']);
    expect(night.images).toEqual(['riempito sfumatura']);
    // un'immagine non ancora arrivata: la fascia si salta
    unregisterBiomePlugin('painted-moon');
    registerPainted({ sky: { colors: ['#336699'], layers: [{ image: 'deck', y: 0, speed: 1 }] } });
    const flat = draw(false, 0, 0, 0);
    expect(flat.stops).toEqual([]);
    expect(flat.images).toEqual(['riempito #336699']);
  });

  it('nel gioco e nell\'editor il cielo del plugin; senza cielo quello del bioma base', () => {
    const doc = globalThis as { document?: unknown };
    const keep = doc.document;
    doc.document = { createElement: () => sink() };
    try {
      const renderer = new PixelRenderer(sink());
      const stopsOf = (theme: 'morning' | 'sunset') => {
        const stops: string[] = [];
        const ctx = sink() as Record<string, unknown>;
        ctx.createLinearGradient = () => ({ addColorStop: (_o: number, c: string) => void stops.push(c) });
        const level = createBlankCustomLevel();
        level.biome = 'painted-moon';
        level.theme = theme;
        renderer.renderEditorWorld(ctx as never, level, 0, 0, 0, 'sonic');
        return stops;
      };
      registerPainted();
      expect(stopsOf('morning').slice(0, 3)).toEqual(['#102040', '#4080c0', '#c0e0ff']);
      expect(stopsOf('sunset').slice(0, 2)).toEqual(['#000010', '#201040']);
      unregisterBiomePlugin('painted-moon');
      registerPainted({ sky: undefined });
      const base = stopsOf('morning');
      expect(base).not.toContain('#102040');
      // il cielo della fonderia
      expect(base.slice(0, 2)).toEqual(['#0c0408', '#2a080c']);
    } finally {
      doc.document = keep;
    }
  });

  it('molle proprie per direzione e colore; quelle che mancano col disegno di springs', () => {
    registerPainted();
    expect(springSpriteName('painted-moon', 'v', 'red')).toBe('biome:painted-moon/spring');
    expect(springSpriteName('painted-moon', 'v', 'yellow')).toBe('spr_spring_v_yellow_neon');
    expect(springSpriteName('painted-moon', 'd', 'red')).toBe('spr_spring_d_red_neon');
    // un plugin con l'id di un bioma di serie non cambia le sue molle
    registerBiomePlugin({ id: 'ice', label: 'Finto', style: MOON_STYLE, images: { s: { canvas: CANVAS } }, springImages: { v: { red: 's' } } });
    try {
      expect(springSpriteName('ice', 'v', 'red')).toBe('spr_spring_v_red_ice');
    } finally {
      unregisterBiomePlugin('ice');
    }
  });

  it('si registra solo se ogni immagine ha un file o una tela e cielo e molle nominano immagini che ci sono', () => {
    const style = MOON_STYLE;
    const bad: Partial<BiomePlugin>[] = [
      { images: { a: {} } },
      { images: { a: { url: '' } } },
      { images: { a: { canvas: CANVAS, frames: 0 } } },
      { images: { a: { canvas: CANVAS, frames: 1.5 } } },
      { sky: { colors: [] } },
      { sky: { colors: ['#000000'], night: { colors: [] } } },
      { sky: { colors: ['#000000'], layers: [{ image: 'missing', y: 0, speed: 0 }] } },
      { images: { a: { canvas: CANVAS } }, sky: { colors: ['#000000'], layers: [{ image: 'a', y: 0, speed: Number.NaN }] } },
      { springImages: { h: { yellow: 'missing' } } },
      // un nome che gli oggetti di JavaScript hanno già non è un'immagine
      { sky: { colors: ['#000000'], layers: [{ image: 'toString', y: 0, speed: 0 }] } },
    ];
    for (const extra of bad) {
      expect(() => registerBiomePlugin({ id: 'painted-moon', label: 'X', style, ...extra }), JSON.stringify(extra)).toThrow();
      expect(getBiomePlugin('painted-moon')).toBeUndefined();
    }
    registerPainted();
    expect(getBiomePlugin('painted-moon')).toBeDefined();
  });
});

/** Disegna il meteo di un plugin e racconta che cosa ha disegnato: rettangoli, immagini e riempimenti a tutto schermo. */
function weatherShot(id: string, opt: { night?: boolean; camX?: number; camY?: number; tick?: number; waterY?: number } = {}) {
  const plugin = getBiomePlugin(id)!;
  const rects: { x: number; y: number; w: number; h: number; color: string }[] = [];
  const images: { name: string; frame: number; x: number; y: number }[] = [];
  const full: string[] = [];
  const stops: string[] = [];
  let fill: unknown = '';
  const ctx = {
    set fillStyle(v: unknown) {
      fill = v;
    },
    createLinearGradient: () => ({ addColorStop: (_o: number, c: string) => void stops.push(c) }),
    fillRect: (x: number, y: number, w: number, h: number) => {
      if (w === SCREEN_WIDTH && h === SCREEN_HEIGHT) full.push(typeof fill === 'string' ? fill : 'sfumatura');
      else rects.push({ x, y, w, h, color: String(fill) });
    },
  };
  const atlas = {
    get: (name: string) => (name.endsWith('/leaf') ? { img: CANVAS, width: 8, height: 8, xorigin: 0, yorigin: 0, frameCount: 2 } : undefined),
    registerCanvas: () => {},
    draw: (_c: unknown, name: string, frame: number, x: number, y: number) => {
      images.push({ name, frame, x, y });
      return true;
    },
  };
  drawBiomeWeather(ctx as never, atlas, plugin, plugin.weather as BiomeWeather, opt.night ?? false, opt.camX ?? 0, opt.camY ?? 0, opt.tick ?? 0, opt.waterY);
  return { rects, images, full, stops };
}

function registerRainy(weather: BiomePlugin['weather'], extra: Partial<BiomePlugin> = {}): void {
  registerBiomePlugin({ id: 'rainy', label: 'Pioggia', base: 'ice', style: MOON_STYLE, images: { leaf: { canvas: CANVAS }, late: { url: 'late.png' } }, weather, ...extra });
}

describe('Meteo proprio dei plugin di bioma (Milestone 9, punto 3.3)', () => {
  afterEach(() => {
    unregisterBiomePlugin('rainy');
    accessibility.reduceFlashes = false;
  });

  it('senza `weather` quello del bioma base; con un bioma di serie il suo; col proprio lo sfondo perde le particelle del base', () => {
    registerRainy(undefined);
    expect(weatherOf('rainy')).toBe('ice');
    expect(backdropHasWeather('rainy')).toBe(true);
    registerRainy('jungle');
    expect(weatherOf('rainy')).toBe('jungle');
    expect(backdropHasWeather('rainy')).toBe(false);
    registerRainy({});
    expect(weatherOf('rainy')).toEqual({});
    expect(weatherOf('neon')).toBe('neon');
    expect(weatherOf('plugin-mancante')).toBe('emerald');
    expect(backdropHasWeather('neon')).toBe(true);
  });

  it('una fascia: il numero giusto di particelle sparse su tutto lo schermo, coi colori a turno, uguali a ogni disegno', () => {
    registerRainy({ layers: [{ count: 60, colors: ['#a0c0ff', '#6080c0', '#ffffff'], size: [1, 6], fall: 5, wind: -1 }] });
    const shot = weatherShot('rainy', { tick: 500, camX: 1234, camY: 321 });
    expect(shot.rects).toHaveLength(60);
    for (const c of ['#a0c0ff', '#6080c0', '#ffffff']) expect(shot.rects.filter((r) => r.color === c)).toHaveLength(20);
    // ogni ottavo dello schermo ha le sue gocce: né mucchi né vuoti
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        const inside = shot.rects.filter((r) => Math.floor((r.x + 1) / 107) === i && Math.floor((r.y + 6) / 123) === j).length;
        expect(inside, `riquadro ${i},${j}`).toBeGreaterThanOrEqual(2);
      }
    }
    expect(shot.rects.every((r) => Number.isInteger(r.x) && Number.isInteger(r.y) && r.w === 1 && r.h === 6)).toBe(true);
    expect(weatherShot('rainy', { tick: 500, camX: 1234, camY: 321 })).toEqual(shot);
  });

  it('cadono, vanno col vento e scorrono con la camera; entrano ed escono dai bordi senza comparire in mezzo', () => {
    registerRainy({ layers: [{ count: 40, size: [6, 6], fall: 2, wind: 1, speed: 0.5 }] });
    let before = weatherShot('rainy', { tick: 0 }).rects;
    for (let tick = 1; tick < 400; tick++) {
      const now = weatherShot('rainy', { tick }).rects;
      now.forEach((r, i) => {
        const dx = r.x - before[i].x;
        const dy = r.y - before[i].y;
        // un passo avanti (il vento 0,75–1,25, la caduta 1,5–2,5, coi pixel interi), oppure il giro dal bordo opposto
        if (dx < 0) expect([before[i].x >= SCREEN_WIDTH - 2, r.x <= -4]).toEqual([true, true]);
        else expect(dx).toBeLessThanOrEqual(2);
        if (dy < 0) expect([before[i].y >= SCREEN_HEIGHT - 3, r.y <= -3]).toEqual([true, true]);
        else expect(dy).toBeGreaterThanOrEqual(1);
      });
      before = now;
    }
    // la camera va a destra di 20: le particelle a sinistra di 10
    const a = weatherShot('rainy', { camX: 100 }).rects;
    const b = weatherShot('rainy', { camX: 120 }).rects;
    const shifts = a.map((r, i) => (((r.x - b[i].x) % (SCREEN_WIDTH + 6)) + SCREEN_WIDTH + 6) % (SCREEN_WIDTH + 6));
    expect(new Set(shifts)).toEqual(new Set([10]));
  });

  it('la pioggia si ferma all\'acqua, le bolle restano sotto, il resto dappertutto', () => {
    const count = (where: 'air' | 'water' | 'everywhere' | undefined, waterY?: number) => {
      registerRainy({ layers: [{ count: 50, where }] });
      return weatherShot('rainy', { waterY }).rects;
    };
    const air = count(undefined, 120);
    const water = count('water', 120);
    expect(air.every((r) => r.y < 120)).toBe(true);
    expect(water.every((r) => r.y >= 119)).toBe(true);
    expect(air.length + water.length).toBe(50);
    expect(Math.min(air.length, water.length)).toBeGreaterThan(10);
    expect(count('everywhere', 120)).toHaveLength(50);
    // un livello senza acqua: niente bolle, pioggia intera; tutto sott'acqua: il contrario
    expect(count('water')).toHaveLength(0);
    expect(count('air')).toHaveLength(50);
    expect(count('air', -500)).toHaveLength(0);
  });

  it('con un\'immagine del plugin al posto del colore, coi suoi fotogrammi; se il file non è arrivato la fascia si salta', () => {
    registerRainy({ layers: [{ count: 5, image: 'leaf', frameTicks: 10, fall: 1 }, { count: 9, image: 'late' }] });
    const shot = weatherShot('rainy', { tick: 25 });
    expect(shot.images.map((m) => [m.name, m.frame])).toEqual([0, 1, 2, 3, 4].map((i) => ['biome:rainy/leaf', 2 + i]));
    expect(shot.rects).toHaveLength(0);
  });

  it('velo di colore e aspetto dell\'Act 2', () => {
    registerRainy({ tint: ['rgba(0, 0, 40, 0.1)'], night: { tint: ['rgba(0, 0, 0, 0)', 'rgba(255, 0, 0, 0.1)'], layers: [{ count: 3 }] } });
    expect(weatherShot('rainy')).toMatchObject({ full: ['rgba(0, 0, 40, 0.1)'], rects: [], stops: [] });
    const night = weatherShot('rainy', { night: true });
    expect(night.full).toEqual(['sfumatura']);
    expect(night.stops).toEqual(['rgba(0, 0, 0, 0)', 'rgba(255, 0, 0, 0.1)']);
    expect(night.rects).toHaveLength(3);
    // senza aspetto di notte l'Act 2 è come il primo; il sereno non disegna niente
    registerRainy({ tint: ['#112233'] });
    expect(weatherShot('rainy', { night: true }).full).toEqual(['#112233']);
    registerRainy({});
    expect(weatherShot('rainy')).toEqual({ rects: [], images: [], full: [], stops: [] });
  });

  it('i lampi: uno per periodo, mai a meno di un secondo l\'uno dall\'altro, nessuno con «riduci lampi»', () => {
    registerRainy({ flash: { color: '#ffffff', every: 120, ticks: 5 } });
    const starts: number[] = [];
    let lit = 0;
    for (let tick = 0; tick < 120 * 50; tick++) {
      const on = weatherShot('rainy', { tick }).full.length > 0;
      if (!on) continue;
      lit++;
      if (tick === 0 || weatherShot('rainy', { tick: tick - 1 }).full.length === 0) starts.push(tick);
    }
    expect(starts).toHaveLength(50);
    expect(lit).toBe(250);
    const gaps = starts.slice(1).map((t, i) => t - starts[i]);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(60);
    // non a ritmo fisso
    expect(new Set(gaps).size).toBeGreaterThan(20);
    accessibility.reduceFlashes = true;
    for (const t of starts) expect(weatherShot('rainy', { tick: t }).full).toEqual([]);
  });

  it('nel gioco: il meteo del plugin al posto di quello del base', () => {
    const doc = globalThis as { document?: unknown };
    const keep = doc.document;
    doc.document = { createElement: () => sink() };
    try {
      const colorsOf = (biome: string) => {
        const colors: string[] = [];
        const ctx = new Proxy({} as Record<string, unknown>, {
          get: (t, k) => (k in t ? t[k as string] : sink()),
          set: (t, k, v) => {
            if (k === 'fillStyle' && typeof v === 'string') colors.push(v);
            t[k as string] = v;
            return true;
          },
        });
        const level = createBlankCustomLevel();
        level.biome = biome;
        const sim = StageSim.start(level, { character: 'sonic' });
        new PixelRenderer(sink()).render(
          ctx as never, level.terrain, sim.player, { sprite: 'spr_sonic_idle', frame: 0 }, level.objects, sim.camera,
          10, 0, 0, 3, 0, 1, '', 'morning', biome, undefined, null, null, 0, 0, null, 0, { active: false, selectedIndex: 0 }, false, 0, false
        );
        return colors;
      };
      // la neve del ghiaccio: davanti (#b8f0ff) e nello sfondo (#c0f4ff)
      registerRainy(undefined);
      const base = colorsOf('rainy');
      const near = (colors: string[]) => colors.filter((c) => c === '#b8f0ff').length;
      expect(base).toContain('#c0f4ff');
      registerRainy({ layers: [{ count: 4, colors: ['#123456'] }] });
      const own = colorsOf('rainy');
      expect(own.filter((c) => c === '#123456')).toHaveLength(1);
      // 14 dei 22 fiocchi vicini hanno questo colore, che è anche nel cielo del ghiaccio
      expect(near(base) - near(own)).toBe(14);
      expect(own).not.toContain('#c0f4ff');
      registerRainy('neon');
      const neon = colorsOf('rainy');
      expect(neon).toContain('rgba(60, 240, 255, 0.45)');
      expect(neon).not.toContain('#c0f4ff');
    } finally {
      doc.document = keep;
    }
  });

  it('un meteo sbagliato non si registra', () => {
    const layer = (extra: object) => ({ layers: [{ count: 5, ...extra }] });
    const bad: unknown[] = [
      'lava-moon', null, [], { night: 3 }, { layers: {} }, { layers: Array.from({ length: 9 }, () => ({ count: 1 })) },
      layer({ count: 0 }), layer({ count: 121 }), layer({ count: 2.5 }), layer({ image: 'missing' }), layer({ colors: [] }),
      layer({ size: [1] }), layer({ size: [0, 4] }), layer({ fall: Number.NaN }), layer({ wind: 99 }), layer({ speed: -1 }), layer({ where: 'sky' }),
      layer({ frameTicks: 0 }), { tint: [] }, { flash: { color: '#fff', every: 30 } }, { flash: { color: '#fff', every: 200, ticks: 60 } },
      { flash: { every: 200 } }, { night: layer({ count: 0 }) },
    ];
    for (const weather of bad) {
      expect(() => registerRainy(weather as BiomeWeather), JSON.stringify(weather)).toThrow();
      expect(getBiomePlugin('rainy')).toBeUndefined();
    }
  });
});

/** Un atlante finto con la cresta (4 fotogrammi 64×16), gli schizzi e una cresta di un plugin (2 fotogrammi 32×8). */
function waterAtlas() {
  const sprite = (width: number, height: number, yorigin: number, frameCount: number) => ({ img: CANVAS as CanvasImageSource, width, height, xorigin: 0, yorigin, frameCount });
  const sprites = new Map([
    ['spr_water', sprite(64, 16, 8, 4)],
    ['spr_water_splash', sprite(32, 32, 32, 7)],
    ['biome:swamp/crest', sprite(32, 8, 4, 2)],
  ]);
  const drawn: { name: string; frame: number; x: number; y: number }[] = [];
  return {
    drawn,
    get: (name: string) => sprites.get(name),
    registerCanvas: (name: string, _c: unknown, xorigin: number, yorigin: number, frameCount = 1) =>
      void sprites.set(name, { ...sprite(0, 0, yorigin, frameCount), xorigin, width: (_c as HTMLCanvasElement).width / frameCount, height: (_c as HTMLCanvasElement).height }),
    draw: (_c: unknown, name: string, frame: number, x: number, y: number) => {
      drawn.push({ name, frame, x, y });
      return true;
    },
  };
}

function waterShot(biome: string, night: boolean, waterY: number, camX = 0, tick = 0) {
  const atlas = waterAtlas();
  const fills: { color: string; y?: number; h?: number }[] = [];
  let color = '';
  const ctx = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    set fillStyle(v: string) {
      color = v;
    },
    fillRect: (_x: number, y: number, _w: number, h: number) => void fills.push({ color, y, h }),
    fill: () => void fills.push({ color }),
  };
  drawBiomeWater(ctx as never, atlas, biome, night, waterY, camX, 0, tick);
  return { fills, drawn: atlas.drawn };
}

function registerSwamp(water: BiomePlugin['water'], base: BiomePlugin['base'] = 'ruins'): void {
  registerBiomePlugin({ id: 'swamp', label: 'Palude', base, style: MOON_STYLE, images: { crest: { canvas: CANVAS, frames: 2, yorigin: 4 } }, water });
}

describe('Acqua propria dei plugin di bioma (Milestone 9, punto 3.4)', () => {
  afterEach(() => unregisterBiomePlugin('swamp'));

  /** Un documento finto con le tele: `getImageData` dà i quattro toni di grigio degli sprite dell'acqua, uno trasparente. */
  function withCanvas(run: (put: number[][]) => void): void {
    const doc = globalThis as { document?: unknown };
    const keep = doc.document;
    const put: number[][] = [];
    doc.document = {
      createElement: () => {
        const ctx = sink() as Record<string, unknown>;
        ctx.getImageData = () => ({ data: [255, 255, 255, 255, 146, 146, 146, 255, 0, 0, 0, 0] });
        ctx.putImageData = (d: { data: number[] }) => void put.push(d.data);
        return { width: 0, height: 0, getContext: () => ctx };
      },
    };
    try {
      run(put);
    } finally {
      doc.document = keep;
    }
  }

  it('senza `water` quella del bioma base; con un bioma di serie la sua; con la propria i suoi colori, anche nell\'Act 2', () => {
    const ruins = waterLookOf('ruins', false);
    const blue = waterLookOf('emerald', false);
    expect(ruins.color).not.toBe(blue.color);
    expect(waterLookOf('emerald', true).color).not.toBe(blue.color);
    registerSwamp(undefined);
    expect(waterLookOf('swamp', false)).toEqual(ruins);
    registerSwamp('neon');
    expect(waterLookOf('swamp', false)).toEqual(blue);
    expect(ownWater('swamp', false)).toBeNull();
    registerSwamp({ color: 'rgba(60, 110, 20, 0.5)', night: { color: 'rgba(20, 40, 10, 0.6)' } });
    expect(waterLookOf('swamp', false).color).toBe('rgba(60, 110, 20, 0.5)');
    expect(ownWater('swamp', true)!.color).toBe('rgba(20, 40, 10, 0.6)');
    registerSwamp({ color: '#123456' });
    expect(waterLookOf('swamp', true).color).toBe('#123456');
    expect(waterLookOf('plugin-mancante', false)).toEqual(blue);
  });

  it('il velo va dalla superficie al fondo dello schermo; i fasci di luce solo se il plugin li chiede', () => {
    registerSwamp({ color: 'verde' });
    expect(waterShot('swamp', false, 100).fills).toEqual([{ color: 'verde', y: 100, h: 140 }]);
    // la superficie è sopra lo schermo: tutto sott'acqua, senza cresta
    expect(waterShot('swamp', false, -300)).toEqual({ fills: [{ color: 'verde', y: 0, h: 240 }], drawn: [] });
    // l'acqua è sotto lo schermo: niente
    expect(waterShot('swamp', false, 400)).toEqual({ fills: [], drawn: [] });
    registerSwamp({ color: 'verde', rays: 'luce' });
    const lit = waterShot('swamp', false, 100).fills;
    expect(lit.filter((f) => f.color === 'luce')).toHaveLength(11);
    // come l'acqua di serie, che ha i suoi
    expect(waterShot('emerald', false, 100).fills).toHaveLength(12);
  });

  it('cresta propria: ripetuta su tutta la larghezza, coi suoi fotogrammi, ferma rispetto al mondo', () => {
    registerSwamp({ color: 'verde', surface: 'crest', surfaceTicks: 10 });
    const { drawn } = waterShot('swamp', false, 100, 40, 25);
    expect(new Set(drawn.map((d) => `${d.name} ${d.frame} ${d.y}`))).toEqual(new Set(['biome:swamp/crest 2 100']));
    expect(drawn[0].x).toBe(-8);
    drawn.slice(1).forEach((d, i) => expect(d.x - drawn[i].x).toBe(32));
    expect(drawn[drawn.length - 1].x + 32).toBeGreaterThanOrEqual(SCREEN_WIDTH);
    // senza, quella del gioco
    registerSwamp({ color: 'verde' });
    expect(waterShot('swamp', false, 100, 0, 25).drawn.slice(0, 2)).toMatchObject([{ name: 'spr_water', frame: 4 }, { x: 64 }]);
  });

  it('schiuma: cresta e schizzi tinti del suo colore, preparati una volta sola; le immagini del gioco restano com\'erano', () => {
    withCanvas((put) => {
      const atlas = waterAtlas();
      const name = foamSprite(atlas, 'spr_water_splash', '#C08040');
      expect(name).toBe('foam:#c08040/spr_water_splash');
      expect(atlas.get(name)).toMatchObject({ width: 32, height: 32, yorigin: 32, frameCount: 7 });
      expect(put).toEqual([[192, 128, 64, 255, 110, 73, 37, 255, 0, 0, 0, 0]]);
      expect(foamSprite(atlas, 'spr_water_splash', '#c08040')).toBe(name);
      expect(put).toHaveLength(1);
      expect(foamSprite(atlas, 'spr_water_splash', undefined)).toBe('spr_water_splash');
      // non ancora caricata: resta il nome di serie, e si riprova al disegno dopo
      expect(foamSprite(atlas, 'spr_water_trail', '#c08040')).toBe('spr_water_trail');
      registerSwamp({ color: 'verde', foam: '#c08040' });
      expect(waterShot('swamp', false, 100).drawn[0].name).toBe('foam:#c08040/spr_water');
    });
  });

  it('nel gioco, nell\'editor e sulla mappa: colore del plugin, schizzi e scia tinti', () => {
    withCanvas(() => {
      registerSwamp({ color: 'verde', foam: '#c08040' });
      const level = createBlankCustomLevel();
      level.biome = 'swamp';
      level.waterLevelY = 200;
      const names: string[] = [];
      const known = waterAtlas();
      const grey = known.get('spr_water')!;
      const atlas = new Proxy(sink() as Record<string, unknown>, {
        get: (t, k) => {
          if (k === 'get') return (n: string) => known.get(n) ?? (n === 'spr_water_trail' ? grey : undefined);
          if (k === 'registerCanvas') return known.registerCanvas;
          if (k === 'draw') return (_c: unknown, n: string) => (names.push(n), true);
          return t[k as string];
        },
      }) as unknown as SpriteAtlas;
      const colors: string[] = [];
      const ctx = () =>
        new Proxy({} as Record<string, unknown>, {
          get: (t, k) => (k in t ? t[k as string] : sink()),
          set: (t, k, v) => {
            if (k === 'fillStyle') colors.push(String(v));
            t[k as string] = v;
            return true;
          },
        }) as never;
      const renderer = new PixelRenderer(atlas);
      const seen = (draw: () => void) => {
        colors.length = 0;
        draw();
        return colors.includes('verde');
      };
      expect(seen(() => renderer.renderEditorWorld(ctx(), level, 0, 0, 0, 'sonic'))).toBe(true);
      expect(seen(() => renderer.renderWorldLayers(ctx(), level, 0, 0, 0, 'sonic'))).toBe(true);
      const sim = StageSim.start(level, { character: 'sonic' });
      sim.player.skimmingWater = true;
      level.objects.spawnWaterSplash(sim.camera.x + 50, 200);
      names.length = 0;
      expect(
        seen(() =>
          renderer.render(
            ctx(), level.terrain, sim.player, { sprite: 'spr_sonic_idle', frame: 0 }, level.objects, sim.camera,
            10, 0, 0, 3, 0, 1, '', 'morning', 'swamp', 200, null, null, 0, 0, null, 0, { active: false, selectedIndex: 0 }, false, 0, false
          )
        )
      ).toBe(true);
      expect(names).toEqual(expect.arrayContaining(['foam:#c08040/spr_water_splash', 'foam:#c08040/spr_water_trail']));
      expect(names).not.toContain('spr_water_splash');
      expect(names).not.toContain('spr_water_trail');
    });
  });

  it('un\'acqua sbagliata non si registra', () => {
    const bad: unknown[] = [
      'lava-moon', null, [], {}, { color: '' }, { color: 3 }, { color: 'a', foam: 'white' }, { color: 'a', foam: '#fff' }, { color: 'a', rays: 1 },
      { color: 'a', surface: 'missing' }, { color: 'a', surfaceTicks: 0 }, { color: 'a', night: {} }, { color: 'a', night: null },
    ];
    for (const water of bad) {
      expect(() => registerSwamp(water as BiomeWater), JSON.stringify(water)).toThrow();
      expect(getBiomePlugin('swamp')).toBeUndefined();
    }
  });
});
