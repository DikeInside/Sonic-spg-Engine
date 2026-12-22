import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { LevelObjects } from '../src/game/objects';
import { STAGES, buildStage } from '../src/game/stages';
import { FISH_JUMP_HEIGHT, fishProblems, waterfallProblems } from '../src/game/waterRules';

const T = TILE_SIZE;
const WATER_ROW = 30;

/**
 * Una laguna di prova: a sinistra una scogliera piena (colonne 0–19, dalla riga 20), il fondale alla riga 36
 * (colonne 20–39), a destra una riva bassa (colonne 40–59, dalla riga 28). Il mare arriva alla riga 30.
 */
function lagoon(water = true): LevelData {
  const terrain = new TerrainMap(60, 40);
  const fill = (tx0: number, tx1: number, ty0: number) => {
    for (let tx = tx0; tx <= tx1; tx++) {
      terrain.setTile(tx, ty0, TILE.GRASS_FLAT, 'solid');
      for (let ty = ty0 + 1; ty < 40; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
  };
  fill(0, 19, 20);
  fill(20, 39, 36);
  fill(40, 59, 28);
  return {
    name: 'laguna', zoneName: 'PROVA', actNumber: 1, terrain, objects: new LevelObjects(),
    waterLevelY: water ? WATER_ROW * T : undefined, spawnX: 32, spawnY: 19 * T,
  };
}

function addFish(level: LevelData, x: number, y: number): void {
  level.objects.enemies.push({ x, y, startX: x, startY: y, vx: 0, vy: -7, patrolRange: 0, kind: 'chopper', alive: true, phase: 0 });
}

describe('Pesci che saltano (waterRules.ts)', () => {
  it('il salto del Chopper arriva a circa 9 tile e mezzo', () => {
    expect(FISH_JUMP_HEIGHT).toBeCloseTo(153.1, 1);
  });

  it('va bene un pesce appena sotto la superficie, con acqua sotto e un ponte sopra', () => {
    const lv = lagoon();
    lv.objects.addBridge(22 * T, WATER_ROW * T - 6 * T, 14);
    addFish(lv, 30 * T, WATER_ROW * T + 16);
    expect(fishProblems(lv)).toEqual([]);
  });

  it('va bene anche sotto una riva bassa (tile) che la strada attraversa', () => {
    const lv = lagoon();
    addFish(lv, 41 * T, WATER_ROW * T + 16);
    // la riva è alla riga 28 (32 px sopra l'acqua), ma sotto la partenza c'è terra: serve acqua sotto
    expect(fishProblems(lv).some((p) => p.includes("d'acqua"))).toBe(true);
    const lv2 = lagoon();
    for (let tx = 38; tx <= 39; tx++) lv2.terrain.setTile(tx, WATER_ROW - 2, TILE.PLATFORM_GRASS, 'solid');
    addFish(lv2, 38 * T, WATER_ROW * T + 16);
    expect(fishProblems(lv2)).toEqual([]);
  });

  it('un pesce in un livello senz’acqua, o sopra un prato, è un errore', () => {
    const dry = lagoon(false);
    addFish(dry, 10 * T, 20 * T - 16);
    expect(fishProblems(dry)).toEqual([`pesce a x ${10 * T}: il livello non ha acqua`]);

    const lv = lagoon();
    addFish(lv, 10 * T, 20 * T - 16);
    const p = fishProblems(lv);
    expect(p.some((s) => s.includes('sotto la superficie'))).toBe(true);
  });

  it('senza una strada sopra, in acqua bassa o vicino a un loop è un errore', () => {
    const noWalk = lagoon();
    addFish(noWalk, 30 * T, WATER_ROW * T + 16);
    expect(fishProblems(noWalk)).toEqual([
      `pesce a x ${30 * T}: sopra non passa una strada (ponte, pontile o riva fino a 120 px sopra l'acqua)`,
    ]);

    const high = lagoon();
    high.objects.addBridge(22 * T, WATER_ROW * T - 9 * T, 14);
    addFish(high, 30 * T, WATER_ROW * T + 16);
    expect(fishProblems(high).length).toBe(1);

    const shallow = lagoon();
    shallow.objects.addBridge(22 * T, WATER_ROW * T - 6 * T, 14);
    for (let tx = 28; tx <= 32; tx++) shallow.terrain.setTile(tx, WATER_ROW + 2, TILE.DIRT_FULL, 'solid');
    addFish(shallow, 30 * T, WATER_ROW * T + 16);
    expect(fishProblems(shallow)).toEqual([`pesce a x ${30 * T}: sotto ha solo 16 px d'acqua`]);

    const loop = lagoon();
    loop.objects.addBridge(22 * T, WATER_ROW * T - 6 * T, 14);
    loop.loops = [{ centerTx: 26, bottomFloorTy: 24, radiusTiles: 2 }];
    addFish(loop, 30 * T, WATER_ROW * T + 16);
    expect(fishProblems(loop)).toEqual([`pesce a x ${30 * T}: troppo vicino all'uscita di un loop`]);
  });
});

describe('Cascate (waterRules.ts)', () => {
  const fall = (lv: LevelData, tx: number, ty: number) => lv.objects.scenery.push({ x: tx * T + 8, y: ty * T, kind: 'waterfall' });

  it('va bene una cascata dal bordo della scogliera fino al mare', () => {
    const lv = lagoon();
    fall(lv, 21, 20);
    expect(waterfallProblems(lv)).toEqual([]);
  });

  it('una cascata senz’acqua, che cade sulla riva o che esce da una piattaforma sottile è un errore', () => {
    const dry = lagoon(false);
    fall(dry, 21, 20);
    expect(waterfallProblems(dry)).toEqual([`cascata a x ${21 * T + 8}: sotto non c'è acqua`]);

    const shore = lagoon();
    fall(shore, 41, 20);
    expect(waterfallProblems(shore).some((p) => p.includes('cade su un pavimento'))).toBe(true);

    const thin = lagoon();
    for (let tx = 25; tx <= 35; tx++) thin.terrain.setTile(tx, 15, TILE.PLATFORM_GRASS, 'solid');
    fall(thin, 30, 16);
    expect(waterfallProblems(thin)).toEqual([`cascata a x ${30 * T + 8}: non nasce dal bordo di una massa di roccia`]);
  });

  it('una cascata che copre un nemico, anche un pesce appena sotto la superficie, è un errore', () => {
    const lv = lagoon();
    fall(lv, 21, 20);
    addFish(lv, 21 * T, WATER_ROW * T + 16);
    expect(waterfallProblems(lv)).toEqual([`cascata a x ${21 * T + 8}: copre un nemico (chopper)`]);
  });
});

/**
 * Hydro Ruins: le cinque cascate escono da sotto gli acquedotti (il disegno le incornicia con un beccuccio di pietra).
 * Non sono masse di roccia: restano come eccezione scritta finché la Zona non si rifà (ROADMAP, Milestone 7).
 */
const AQUEDUCT_SPOUTS: Record<string, string[]> = {
  ruins: [1424, 2352, 5440].map((x) => `cascata a x ${x}: non nasce dal bordo di una massa di roccia`),
  ruins2: [1536, 2640].map((x) => `cascata a x ${x}: non nasce dal bordo di una massa di roccia`),
};

describe('Pesci e cascate nella campagna', () => {
  it('in tutti i 16 Act i pesci partono dal mare, sotto una strada, e le cascate rispettano le regole', () => {
    for (const st of STAGES) {
      const lv = buildStage(st.id);
      expect(fishProblems(lv), st.id).toEqual([]);
      expect(waterfallProblems(lv), st.id).toEqual(AQUEDUCT_SPOUTS[st.id] ?? []);
    }
  });

  it('il pilota di Emerald Coast Act 1 ha il mare: pesci sotto il ponte di tronchi e il pontile, due cascate, tutti nelle regole', () => {
    const lv = buildStage('act1');
    expect(lv.waterLevelY).toBe(44 * 16);
    expect(lv.objects.enemies.filter((e) => e.kind === 'chopper').length).toBeGreaterThanOrEqual(2);
    expect(lv.objects.scenery.filter((s) => s.kind === 'waterfall').length).toBe(2);
    expect(fishProblems(lv)).toEqual([]);
    expect(waterfallProblems(lv)).toEqual([]);
  });
});
