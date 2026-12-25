import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRecords, saveRecord } from '../src/game/runRecords';

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('Record degli Act', () => {
  it('un tempo più breve vale anche con meno punti e viceversa', () => {
    saveRecord('act1', 10000, 3600);
    saveRecord('act1', 9000, 3000);
    expect(loadRecords().act1).toEqual({ bestScore: 10000, bestTimeFrames: 3000 });
    saveRecord('act1', 12000, 4000);
    saveRecord('act1', 100, 5000);
    expect(loadRecords().act1).toEqual({ bestScore: 12000, bestTimeFrames: 3000 });
  });

  it('conserva gli altri Act e aggiorna i record già salvati', () => {
    data.set('sonic3_records_v1', JSON.stringify({ act1: { bestScore: 2000, bestTimeFrames: 1200 } }));
    saveRecord('act2', 700, 2600);
    saveRecord('act1', 2000, 1000);
    expect(loadRecords()).toEqual({
      act1: { bestScore: 2000, bestTimeFrames: 1000 },
      act2: { bestScore: 700, bestTimeFrames: 2600 },
    });
  });

  it('scarta le voci illeggibili senza bloccare il fine Act', () => {
    for (const raw of ['{', 'null', '[]', '{"act1":{"bestScore":500}}']) {
      data.set('sonic3_records_v1', raw);
      saveRecord('act1', 800, 900);
      expect(loadRecords().act1).toEqual({ bestScore: 800, bestTimeFrames: 900 });
    }
  });
});
