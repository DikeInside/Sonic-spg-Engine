import { afterEach, describe, expect, it } from 'vitest';
import { MUSIC_LOOPS, ONE_SHOT_TRACKS, loopRegion, musicTrackLoop, musicTrackUrl, pluginMusicTrack } from '../src/game/audio';
import type { BuiltinMusicTrack } from '../src/game/audio';
import { BIOME_IDS, allBiomes, baseBiome, biomeLabel, biomeZoneName, nextBiome, parseBiome } from '../src/game/biome';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import {
  type BiomePlugin,
  getBiomePlugin,
  getMusicPlugin,
  listPlugins,
  registerBiomePlugin,
  registerMusicPlugin,
  unregisterBiomePlugin,
  unregisterMusicPlugin,
} from '../src/game/plugins';
import { musicForBiome } from '../src/game/stages';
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
