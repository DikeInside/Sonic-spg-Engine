import { afterEach, describe, expect, it } from 'vitest';
import { MUSIC_LOOPS, ONE_SHOT_TRACKS, loopRegion, musicTrackLoop, musicTrackUrl, pluginMusicTrack } from '../src/game/audio';
import type { BuiltinMusicTrack } from '../src/game/audio';
import { BIOME_IDS, allBiomes, baseBiome, biomeLabel, biomeZoneName, nextBiome, parseBiome } from '../src/game/biome';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import {
  getMusicPlugin,
  listPlugins,
  registerBiomePlugin,
  registerMusicPlugin,
  unregisterBiomePlugin,
  unregisterMusicPlugin,
} from '../src/game/plugins';
import { musicForBiome } from '../src/game/stages';
import { BIOME_STYLE, biomeStyle } from '../src/gfx/biomeStyle';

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
