import { describe, expect, it } from 'vitest';
import { MAX_CACHED_TRACKS, rememberTrack } from '../src/game/audio';

describe('cache delle musiche', () => {
  it('tiene al massimo MAX_CACHED_TRACKS tracce e scarta la più vecchia', () => {
    const cache = new Map<string, number>();
    for (const [i, t] of ['stage', 'boss', 'act_clear', 'stage2'].entries()) {
      rememberTrack(cache, t, i, MAX_CACHED_TRACKS, []);
    }
    expect(MAX_CACHED_TRACKS).toBe(3);
    expect([...cache.keys()]).toEqual(['boss', 'act_clear', 'stage2']);
  });

  it('una traccia riusata torna in fondo e non viene scartata', () => {
    const cache = new Map<string, number>();
    rememberTrack(cache, 'stage', 1, 3, []);
    rememberTrack(cache, 'invincibility', 2, 3, []);
    rememberTrack(cache, 'stage', 1, 3, []); // finita l'invincibilità si torna alla zona
    rememberTrack(cache, 'boss', 3, 3, []);
    rememberTrack(cache, 'act_clear', 4, 3, []);
    expect([...cache.keys()]).toEqual(['stage', 'boss', 'act_clear']);
  });

  it('non scarta mai la traccia in riproduzione o quella in attesa', () => {
    const cache = new Map<string, number>([
      ['stage', 1],
      ['super', 2],
      ['boss', 3],
    ]);
    rememberTrack(cache, 'act_clear', 4, 3, ['stage', 'none']);
    expect([...cache.keys()]).toEqual(['stage', 'boss', 'act_clear']);
    rememberTrack(cache, 'game_over', 5, 3, ['stage', 'boss']);
    expect([...cache.keys()]).toEqual(['stage', 'boss', 'game_over']);
  });

  it('se tutte le tracce sono protette può superare il limite senza perdere nulla', () => {
    const cache = new Map<string, number>([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
    rememberTrack(cache, 'd', 4, 3, ['a', 'b', 'c']);
    expect([...cache.keys()]).toEqual(['a', 'b', 'c', 'd']);
  });
});
