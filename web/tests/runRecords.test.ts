import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GhostRecorder } from '../src/game/ghost';
import { cloneLevelData, createBlankCustomLevel } from '../src/game/levelSerializer';
import { loadRecords, runResults, saveRecord } from '../src/game/runRecords';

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
  it('Scegli livello mantiene record e fantasmi, solo Avventura aggiorna o chiude la partita salvata', () => {
    for (const adventure of [false, true]) {
      let run = runResults('act1', adventure ? { adventure: true } : {});
      for (const stage of ['act1', 'act2', 'ruins', 'fortress2'] as const) {
        run = runResults(stage, { practice: run.practice, adventure: run.adventure });
        const ghost = stage === 'act1' ? 'full:v3.1:act1' : `full:v3:${stage}`;
        expect(run).toEqual({ adventure, practice: false, stage, ghost });
      }
    }
    expect(runResults(createBlankCustomLevel(), { adventure: true }).adventure).toBe(false);
  });

  it('un tempo più breve vale anche con meno punti e viceversa', () => {
    saveRecord('act1', 10000, 3600);
    saveRecord('act1', 9000, 3000);
    expect(loadRecords().act1).toEqual({ bestScore: 10000, bestTimeFrames: 3000 });
    saveRecord('act1', 12000, 4000);
    saveRecord('act1', 100, 5000);
    expect(loadRecords().act1).toEqual({ bestScore: 12000, bestTimeFrames: 3000 });
  });

  it('i vecchi risultati di Arena restano nello storico senza battere un Act intero', () => {
    const old = JSON.stringify({ act1: { bestScore: 20000, bestTimeFrames: 600 }, act2: { bestScore: 700, bestTimeFrames: 2600 } });
    data.set('sonic3_records_v1', old);
    expect(loadRecords().act1).toEqual({ bestScore: 20000, bestTimeFrames: 600, legacy: true });
    saveRecord('act1', 15000, 3600);
    saveRecord('act1', 25000, 4200);
    expect(loadRecords()).toEqual({
      act1: { bestScore: 25000, bestTimeFrames: 3600 },
      act2: { bestScore: 700, bestTimeFrames: 2600, legacy: true },
    });
    expect(data.get('sonic3_records_v1')).toBe(old);
    expect(JSON.parse(data.get('sonic3_records_v3.1')!)).not.toHaveProperty('act2');
    saveRecord('act2', 100, 4000);
    expect(loadRecords().act2).toEqual({ bestScore: 100, bestTimeFrames: 4000 });
    expect(loadRecords().act1?.bestTimeFrames).toBe(3600);
  });

  it('il record del tracciato precedente resta storico e non condiziona il primo giro sulla nuova mappa', () => {
    data.set('sonic3_records_v1', JSON.stringify({ act1: { bestScore: 20000, bestTimeFrames: 200 } }));
    data.set('sonic3_records_v2', JSON.stringify({ act1: { bestScore: 10000, bestTimeFrames: 500 } }));
    data.set('sonic3_campaign_save_v1', JSON.stringify({ stageId: 'ruins2', score: 3300, lives: 4 }));
    data.set('sonic3_custom_slots_v1', '[{"name":"La mia mappa"}]');
    const previous = [...data.entries()];
    expect(loadRecords().act1).toEqual({ bestScore: 10000, bestTimeFrames: 500, legacy: true });
    saveRecord('act1', 500, 3000);
    expect(loadRecords().act1).toEqual({ bestScore: 500, bestTimeFrames: 3000 });
    for (const [key, value] of previous) expect(data.get(key)).toBe(value);
  });

  it('la grotta separa solo il primo Act e conserva la tabella v3 anche dopo una corsa su Act 2', () => {
    const act1 = { bestScore: 12000, bestTimeFrames: 1000 };
    const act2 = { bestScore: 6000, bestTimeFrames: 2400 };
    const previous = JSON.stringify({ act1, act2 });
    data.set('sonic3_records_v3', previous);
    expect(loadRecords()).toEqual({ act1: { ...act1, legacy: true }, act2 });
    saveRecord('act2', 7000, 2500);
    const updated = { ...act2, bestScore: 7000 };
    expect(JSON.parse(data.get('sonic3_records_v3')!)).toEqual({ act1, act2: updated });
    const coast = { bestScore: 100, bestTimeFrames: 5400 };
    saveRecord('act1', coast.bestScore, coast.bestTimeFrames);
    expect(loadRecords()).toEqual({ act1: coast, act2: updated });
    expect(JSON.parse(data.get('sonic3_records_v3.1')!)).toEqual({ act1: coast });
    expect(JSON.parse(data.get('sonic3_records_v3')!)).toEqual({ act1, act2: updated });
  });

  it('la tabella della grotta danneggiata non oscura i risultati validi degli altri Act', () => {
    const old = { bestScore: 500, bestTimeFrames: 300 };
    data.set('sonic3_records_v3', JSON.stringify({ act1: old, act2: old }));
    data.set('sonic3_records_v3.1', JSON.stringify({ act1: {}, act2: { bestScore: 900, bestTimeFrames: 50 } }));
    expect(loadRecords()).toEqual({ act1: { ...old, legacy: true }, act2: old });
  });

  it('scarta le voci illeggibili senza bloccare il fine Act', () => {
    for (const raw of ['{', 'null', '[]', '{"act1":{"bestScore":500}}']) {
      data.set('sonic3_records_v3', raw);
      data.set('sonic3_records_v3.1', raw);
      saveRecord('act1', 800, 900);
      saveRecord('act2', 300, 1200);
      expect(loadRecords()).toEqual({
        act1: { bestScore: 800, bestTimeFrames: 900 },
        act2: { bestScore: 300, bestTimeFrames: 1200 },
      });
    }
  });
});

describe('Fantasmi e modalità di prova', () => {
  function complete(rec: GhostRecorder, frames: number): boolean {
    for (let f = 1; f <= frames; f++) rec.recordFrame(f, f, 100, 1, 'run', 0);
    return rec.finishRunAndMaybeSave(frames);
  }

  it('Arena, Boss Rush, Super Test e prove editor non leggono né scrivono record normali', () => {
    const rec = new GhostRecorder();
    const normal = runResults('act1', {});
    expect(normal.stage).toBe('act1');
    rec.startRun(normal.ghost, 'sonic');
    expect(complete(rec, 120)).toBe(true);
    for (const mode of [{ atBoss: true }, { bossRush: true }, { superTest: true }, { practice: true }, { editor: true }, { fromPoint: true }]) {
      const test = runResults('act1', mode);
      expect(test).toEqual({ adventure: false, practice: true, stage: null, ghost: null });
      expect(runResults('act1', { ...mode, adventure: true }).adventure).toBe(false);
      rec.startRun(test.ghost, 'sonic');
      expect(rec.hasGhost()).toBe(false);
      expect(rec.getPlaybackSample(0)).toBeNull();
      expect(complete(rec, 40)).toBe(false);
    }
    const next = new GhostRecorder();
    next.startRun(normal.ghost, 'sonic');
    expect(next.getBestGhostFrames()).toBe(120);
    expect(data.size).toBe(1);
  });

  it('Arena resta una prova anche passando a un Act dalla partenza normale e riavviandolo', () => {
    const arena = runResults('act1', { atBoss: true });
    const next = runResults('act2', { practice: arena.practice });
    const restart = runResults('act2', { practice: next.practice });
    expect(next).toEqual(arena);
    expect(restart).toEqual(arena);
    expect(runResults('act2', {}).stage).toBe('act2');
  });

  it('i livelli omonimi hanno fantasmi distinti, stabili dopo il caricamento', () => {
    const a = createBlankCustomLevel();
    const b = cloneLevelData(a);
    b.objects.signpost!.x -= 200;
    const rec = new GhostRecorder();
    expect(runResults(a, {}).stage).toBeNull();
    expect(runResults(a, { editor: true }).ghost).toBeNull();
    expect(runResults(b, { fromPoint: true }).ghost).toBeNull();
    rec.startRun(runResults(a, {}).ghost, 'sonic');
    expect(complete(rec, 100)).toBe(true);
    rec.startRun(runResults(b, {}).ghost, 'sonic');
    expect(rec.hasGhost()).toBe(false);
    expect(complete(rec, 60)).toBe(true);
    rec.startRun(runResults(cloneLevelData(a), {}).ghost, 'sonic');
    expect(rec.getBestGhostFrames()).toBe(100);
    expect(data.size).toBe(2);
  });

  it.each(['act1', 'full:act1', 'full:v3:act1'])('il vecchio fantasma %s resta intatto e non blocca il nuovo percorso', (oldKey) => {
    const old = new GhostRecorder();
    old.startRun(oldKey, 'sonic');
    expect(complete(old, 40)).toBe(true);
    const fresh = new GhostRecorder();
    fresh.startRun(runResults('act1', {}).ghost, 'sonic');
    expect(fresh.hasGhost()).toBe(false);
    expect(complete(fresh, 120)).toBe(true);
    old.startRun(oldKey, 'sonic');
    expect(old.getBestGhostFrames()).toBe(40);
  });
});
