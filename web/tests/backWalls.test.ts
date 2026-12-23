import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TILE } from '../src/engine/tiles';
import { validateEditorPlacement } from '../src/game/editor';
import { pickDraggableAt } from '../src/game/editorOps';
import { applyEditorTool, editorTool, EDITOR_TABS, eraseTerrainAt } from '../src/game/editorTools';
import { snapObjectDelta } from '../src/game/editorRegion';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { resizeLevel } from '../src/game/levelShare';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { eraseObjectsAt } from '../src/game/objectRegistry';
import { BACK_WALL_HANDLE, backWallRowsToGround } from '../src/game/objectTypes';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
/** Il pavimento del livello vuoto: la tile 26 è la superficie. */
const FLOOR_TY = 26;
const OPTS = { monitorKind: 'ring', zoneProp: 'cactus' } as const;

describe('Pareti di fondo (Milestone 7)', () => {
  it('scendono fino al terreno: attraversano la mensola da cui partono e arrivano al pavimento più profondo', () => {
    const level = createBlankCustomLevel();
    for (let tx = 50; tx <= 59; tx++) for (const ty of [18, 19]) level.terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    // da sotto la mensola e dalla mensola stessa
    expect(backWallRowsToGround(level.terrain, 52, 20, 4)).toBe(FLOOR_TY - 20);
    expect(backWallRowsToGround(level.terrain, 52, 18, 4)).toBe(FLOOR_TY - 18);
    // una buca sotto una colonna: la parete arriva fino al fondo della buca
    level.terrain.setTile(55, FLOOR_TY, TILE.EMPTY, 'solid');
    level.terrain.setTile(55, FLOOR_TY + 1, TILE.EMPTY, 'solid');
    expect(backWallRowsToGround(level.terrain, 52, 20, 4)).toBe(FLOOR_TY + 2 - 20);
    // senza terreno sotto arriva al fondo del livello; almeno una riga
    for (let ty = FLOOR_TY; ty < level.terrain.height; ty++) level.terrain.setTile(70, ty, TILE.EMPTY, 'solid');
    expect(backWallRowsToGround(level.terrain, 70, 20, 1)).toBe(level.terrain.height - 20);
    expect(backWallRowsToGround(level.terrain, 52, FLOOR_TY - 1, 1)).toBe(1);
  });

  it('stanno allineate alle tile, almeno una per lato', () => {
    const level = createBlankCustomLevel();
    level.objects.addBackWall(37, 70, 50, 3);
    expect(level.objects.backWalls[0]).toEqual({ x: 32, y: 64, w: 48, h: 16 });
  });

  it('si salvano solo se ci sono, si ricaricano uguali e il controllo dei file ne limita le misure', () => {
    const level = createBlankCustomLevel();
    expect('backWalls' in serializeLevel(level)).toBe(false);
    level.objects.addBackWall(40 * T, 18 * T, 4 * T, 8 * T);
    const json = serializeLevel(level);
    expect(json.backWalls).toEqual([{ x: 40 * T, y: 18 * T, w: 4 * T, h: 8 * T }]);
    expect(deserializeLevel(json).objects.backWalls).toEqual(level.objects.backWalls);

    const dirty = JSON.parse(JSON.stringify(json));
    dirty.backWalls.push({ y: 10, w: 32, h: 32 }, { x: 0, y: 0, w: 99999, h: 32 });
    const clean = sanitizeLevelJSON(dirty)!;
    expect(clean.backWalls).toEqual([json.backWalls![0], { x: 0, y: 0, w: 4096, h: 32 }]);
    dirty.backWalls = null;
    expect('backWalls' in sanitizeLevelJSON(dirty)!).toBe(false);
  });

  it('non hanno collisione: l\'eroe ci cade attraverso fino al pavimento e ci corre dentro', () => {
    const level = createBlankCustomLevel();
    level.objects.addBackWall(40 * T, 10 * T, 12 * T, (FLOOR_TY - 10) * T);
    const p = new Player(46 * T, 8 * T);
    const sim = new StageSim({ level, player: p, state: freshState(10, p.x, p.y) });
    for (let f = 0; f < 90; f++) sim.step(NO_INPUT);
    expect(p.grounded).toBe(true);
    expect(p.y + p.heightRadius).toBe(FLOOR_TY * T);

    const runner = new Player(30 * T, FLOOR_TY * T - 20);
    const run = new StageSim({ level, player: runner, state: freshState(10, runner.x, runner.y) });
    for (let f = 0; f < 150; f++) run.step({ ...NO_INPUT, right: true });
    expect(runner.x).toBeGreaterThan(56 * T);
    expect(runner.grounded).toBe(true);
  });

  it('nell\'editor: strumento «Parete» nella scheda del terreno, posa fino al terreno, si prende e si cancella dalla maniglia', () => {
    expect(EDITOR_TABS.find((t) => t.id === 'terreno')!.tools).toContain('back_wall');
    const spec = editorTool('back_wall')!;
    expect(spec.anchor).toBe('terrain');
    const level = createBlankCustomLevel();
    // anche dentro una mensola
    level.terrain.setTile(60, 18, TILE.DIRT_FULL, 'solid');
    const check = validateEditorPlacement(level, 'back_wall', 60, 18);
    expect(check.valid).toBe(true);
    const out = applyEditorTool('back_wall', level, 60, 18, { ...OPTS, size: 3 });
    expect(out?.toast).toBe(`PARETE DI FONDO 3×${FLOOR_TY - 18} TILE`);
    const w = level.objects.backWalls[0];
    expect(w).toEqual({ x: 60 * T, y: 18 * T, w: 3 * T, h: (FLOOR_TY - 18) * T });

    // la maniglia si prende per spostarla; il resto della parete lascia fare la selezione a riquadro
    expect(pickDraggableAt(level, w.x + 4, w.y + 4)?.key).toBe('backWalls');
    expect(pickDraggableAt(level, w.x + w.w / 2, w.y + w.h / 2)).toBeNull();
    // la gomma in mezzo o sulla tile accanto alla maniglia non la prende
    expect(eraseObjectsAt(level.objects, w.x + w.w / 2, w.y + w.h / 2)).toBe(0);
    expect(eraseObjectsAt(level.objects, w.x + T + 8, w.y + 8)).toBe(0);
    expect(eraseObjectsAt(level.objects, w.x + 8, w.y + T + 8)).toBe(0);
    // sulla maniglia, dentro la mensola: il primo clic toglie il terreno e lascia la parete, il secondo la toglie
    const erased = eraseTerrainAt(level, 60, 18, w.x + 8, w.y + 8, 'solid');
    expect(erased.tile).toBe('solid');
    expect(eraseObjectsAt(level.objects, w.x + 8, w.y + 8, erased.tile !== null)).toBe(0);
    expect(eraseTerrainAt(level, 60, 18, w.x + 8, w.y + 8, 'solid').tile).toBeNull();
    expect(eraseObjectsAt(level.objects, w.x + BACK_WALL_HANDLE / 2, w.y + BACK_WALL_HANDLE / 2)).toBe(1);
    expect(level.objects.backWalls).toEqual([]);
  });

  it('si trascinano a tile intere e non escono dal bordo destro della mappa', () => {
    expect([8, -8, 1, 23, -25].map((d) => snapObjectDelta(d, false, T))).toEqual([16, -0, 0, 16, -32]);
    expect(snapObjectDelta(7, true, T)).toBe(0);
    expect(snapObjectDelta(9, true)).toBe(9);
    const level = createBlankCustomLevel();
    const tx = level.terrain.width - 2;
    applyEditorTool('back_wall', level, tx, 18, { ...OPTS, size: 8 });
    expect(level.objects.backWalls[0].w).toBe(2 * T);
  });

  it('restringendo la mappa una parete a cavallo del bordo si accorcia; quelle dentro restano com\'erano', () => {
    const level = createBlankCustomLevel();
    level.objects.addBackWall(10 * T, 10 * T, 6 * T, 4 * T);
    level.objects.addBackWall(110 * T, 20 * T, 30 * T, 24 * T);
    level.objects.addBackWall(150 * T, 20 * T, 4 * T, 4 * T);
    const small = resizeLevel(level, 120, 32);
    expect(small.objects.backWalls).toEqual([
      { x: 10 * T, y: 10 * T, w: 6 * T, h: 4 * T },
      { x: 110 * T, y: 20 * T, w: 10 * T, h: 12 * T },
    ]);
    // l'originale non cambia
    expect(level.objects.backWalls[1]).toEqual({ x: 110 * T, y: 20 * T, w: 30 * T, h: 24 * T });
  });
});
