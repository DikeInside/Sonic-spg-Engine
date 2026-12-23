import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import {
  TILE,
  TILE_BASE_MASK,
  TILE_FLIP_H,
  TILE_FLIP_V,
  TileRegistry,
  decodeTileMask,
  encodeTileMask,
  flipTileId,
} from '../src/engine/tiles';
import {
  TILE_BLOCK_MAX_DIM,
  TileBlock,
  TileBlockLibrary,
  captureTileBlock,
  isTileBlockEmpty,
  sanitizeTileBlock,
  stampTileBlock,
  transformTileBlock,
} from '../src/engine/tileBlocks';
import {
  MAX_BLOCK_IMPORT_CHARS,
  MAX_SAVED_BLOCKS,
  blockObjectCount,
  blockToRegionClip,
  deleteSavedBlock,
  exportBlockLibraryJSON,
  getBuiltinTileBlocks,
  importBlockLibraryJSON,
  importBlocksIntoLibrary,
  listSavedBlocks,
  makeUniqueBlockId,
  regionClipToTileBlock,
  saveBlockToLibrary,
} from '../src/game/blockLibrary';
import { copyRegion, pasteRegion, placeFloating, rectFromCorners, stampAnchor } from '../src/game/editorRegion';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import type { StorageLike } from '../src/game/levelSlots';
import { LEVEL_LIMITS, sanitizeLevelJSON } from '../src/game/levelValidation';
import { LevelObjects } from '../src/game/objects';
import { maskRects } from '../src/gfx/editorRegionArt';
import { NO_INPUT, frame } from './kit';

function memoryStorage(failOnSet = false): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(k: string) {
      return data.has(k) ? data.get(k)! : null;
    },
    setItem(k: string, v: string) {
      if (failOnSet) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
  };
}

describe('Engine: libreria di blocchi riusabili (tileBlocks)', () => {
  it('cattura e riposa tile di base, pendii e piattaforme senza modificare le celle vuote in modalità timbro', () => {
    const src = new TerrainMap(12, 8);
    src.setTile(2, 4, TILE.SLOPE_45_UP, 'solid');
    src.setTile(3, 4, TILE.GRASS_FLAT, 'solid');
    src.setTile(4, 4, TILE.SLOPE_45_DOWN, 'solid');
    src.setTile(3, 2, TILE.PLATFORM_GRASS, 'solid');

    const block = src.captureBlock(2, 2, 3, 3, 'mini_hill', 'MINI COLLINA');
    expect(block.width).toBe(3);
    expect(block.height).toBe(3);
    expect(block.customTiles).toBeUndefined();
    expect(isTileBlockEmpty(block)).toBe(false);

    const dst = new TerrainMap(20, 12);
    // Pre-popola una tile che corrisponde a una cella vuota del blocco: in modalità timbro deve restare.
    dst.setTile(10, 5, TILE.DIRT_FULL, 'solid');
    const res = dst.stampBlock(block, 10, 5);
    expect(res).toEqual({ placedTiles: 4, placedSwitchers: 0 });
    expect(dst.getLayerTileId(10, 5, 'solid')).toBe(TILE.DIRT_FULL);
    expect(dst.getLayerTileId(11, 5, 'solid')).toBe(TILE.PLATFORM_GRASS);
    expect(dst.getLayerTileId(10, 7, 'solid')).toBe(TILE.SLOPE_45_UP);
    expect(dst.getLayerTileId(11, 7, 'solid')).toBe(TILE.GRASS_FLAT);
    expect(dst.getLayerTileId(12, 7, 'solid')).toBe(TILE.SLOPE_45_DOWN);

    // Con overwriteEmpty: true le celle vuote del blocco sovrascrivono anche il terreno esistente.
    dst.stampBlock(block, 10, 5, { overwriteEmpty: true });
    expect(dst.getLayerTileId(10, 5, 'solid')).toBe(TILE.EMPTY);
  });

  it('cattura tile custom (curve, lrb_only, capovolte) e le rimappa senza conflitti su un TerrainMap con altri id dinamici', () => {
    const src = new TerrainMap(16, 10);
    src.stampLaunchRamp(2, 7, 6, 3, 'right', { hasGrassTop: true });
    // Aggiunge una tile lrb_only custom capovolta in verticale.
    const lrbMask = new Uint8Array(256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) lrbMask[y * 16 + x] = 1;
    const lrbId = src.registry.registerCustomTile(lrbMask, 128, 'checkered_wall', false, false, 'lrb_only');
    src.setTile(2, 4, flipTileId(lrbId, false, true), 'solid');

    const block = captureTileBlock(src, { tx: 2, ty: 4, w: 6, h: 3 }, { id: 'ramp_lrb', name: 'RAMPA + LRB' });
    expect(block.customTiles && block.customTiles.length).toBeGreaterThan(2);
    // Gli id locali del blocco partono canonici da DYNAMIC_START (32).
    expect(block.customTiles![0].id).toBe(TILE.DYNAMIC_START);

    // Prepara un terreno bersaglio che occupa già gli id 32..37 con maschere COMPLETAMENTE diverse!
    const dst = new TerrainMap(24, 12);
    const conflictMasks: number[] = [];
    for (let k = 0; k < 6; k++) {
      const m = new Uint8Array(256);
      m[k * 16 + k] = 1;
      const cid = dst.registry.registerCustomTile(m, (k * 17) & 0xff, 'dirt_full', false, false, 'solid');
      dst.setTile(1 + k, 1, cid, 'solid');
      conflictMasks.push(cid);
    }

    const res = dst.stampBlock(block, 10, 5);
    expect(res.placedTiles).toBeGreaterThan(5);

    // Le tile preesistenti del bersaglio sono rimaste intatte.
    for (let k = 0; k < 6; k++) {
      const def = dst.registry.get(conflictMasks[k]);
      expect(def.mask[k * 16 + k]).toBe(1);
      expect(def.angle).toBe((k * 17) & 0xff);
    }

    // Ogni cella stampata sul bersaglio ha esattamente la stessa maschera, solidità e angolo della sorgente!
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 6; x++) {
        const srcDef = src.getTileDefAt(2 + x, 4 + y, 0);
        const dstDef = dst.getTileDefAt(10 + x, 5 + y, 0);
        expect(dstDef.kind).toBe(srcDef.kind);
        expect(dstDef.angle).toBe(srcDef.angle);
        expect(dstDef.flagged).toBe(srcDef.flagged);
        expect(encodeTileMask(dstDef.mask)).toBe(encodeTileMask(srcDef.mask));
      }
    }

    // Ristampare lo stesso blocco deduplica le tile custom nel registro bersaglio senza consumare nuovi id.
    const countBefore = dst.registry.getCustomTiles().length;
    dst.stampBlock(block, 17, 5);
    expect(dst.registry.getCustomTiles().length).toBe(countBefore);
  });

  it('esclude di default le tile e gli switcher dei loop, ma cattura strati A/B/FG e switcher manuali', () => {
    const t = new TerrainMap(32, 24);
    t.stampLoop(14, 20, 6);
    t.setTile(10, 18, TILE.GRASS_FLAT, 'planeA');
    t.setTile(11, 18, TILE.CHECKERED_WALL, 'planeB');
    t.setTile(12, 18, TILE.DIRT_FULL, 'fg');
    t.addPlaneSwitcher({ x: 10 * TILE_SIZE, y: 17 * TILE_SIZE, w: 16, h: 32, targetLayerRight: 1, targetLayerLeft: 0 });

    const manualOnly = captureTileBlock(t, { tx: 8, ty: 15, w: 12, h: 6 }, { id: 'manual_ab', name: 'A/B' });
    expect(manualOnly.planeA).toBeDefined();
    expect(manualOnly.planeB).toBeDefined();
    expect(manualOnly.fg).toBeDefined();
    // Solo il nostro switcher manuale, non i 3 switcher generati da stampLoop.
    expect(manualOnly.switchers?.length).toBe(1);
    expect(manualOnly.switchers![0]).toMatchObject({ x: 2 * TILE_SIZE, y: 2 * TILE_SIZE, targetLayerRight: 1, targetLayerLeft: 0 });

    // Nel blocco manuale devono comparire solo le 3 tile manuali, non quelle del loop.
    const nonEmptyA = manualOnly.planeA!.filter((id) => id !== TILE.EMPTY).length;
    const nonEmptyB = manualOnly.planeB!.filter((id) => id !== TILE.EMPTY).length;
    const nonEmptyFg = manualOnly.fg!.filter((id) => id !== TILE.EMPTY).length;
    expect([nonEmptyA, nonEmptyB, nonEmptyFg]).toEqual([1, 1, 1]);

    // Con includeLoopTiles: true include anche la geometria del loop.
    const withLoop = captureTileBlock(
      t,
      { tx: 8, ty: 15, w: 12, h: 6 },
      { id: 'with_loop', name: 'CON LOOP' },
      { includeLoopTiles: true }
    );
    expect(withLoop.planeA!.filter((id) => id !== TILE.EMPTY).length).toBeGreaterThan(5);
  });

  it('specchia H/V griglia, bit di capovolgimento delle tile e direzione dei cambi di strato', () => {
    const t = new TerrainMap(8, 6);
    t.setTile(0, 2, TILE.SLOPE_45_UP, 'solid');
    t.setTile(3, 0, TILE.GRASS_FLAT, 'solid');
    t.addPlaneSwitcher({ x: 0, y: 0, w: 16, h: 32, targetLayerRight: 1, targetLayerLeft: 0, axis: 'x' });
    t.addPlaneSwitcher({ x: 16, y: 0, w: 32, h: 16, targetLayerRight: 1, targetLayerLeft: 0, axis: 'y', targetLayerDown: 1, targetLayerUp: 0 });
    t.addPlaneSwitcher({ x: 32, y: 16, w: 16, h: 16, targetLayerRight: 1, targetLayerLeft: 0, mode: 'set' });

    const orig = captureTileBlock(t, { tx: 0, ty: 0, w: 4, h: 3 }, { id: 'flip_me', name: 'FLIP' });
    const flippedH = transformTileBlock(orig, { flipH: true });

    // (0, 2) -> (3, 2) con TILE_FLIP_H; (3, 0) -> (0, 0) con TILE_FLIP_H
    expect(flippedH.solid[2 * 4 + 3]).toBe(TILE.SLOPE_45_UP | TILE_FLIP_H);
    expect(flippedH.solid[0 * 4 + 0]).toBe(TILE.GRASS_FLAT | TILE_FLIP_H);
    // Switcher axis:'x' invertito di posizione (64 - 16 = 48) e di direzioni (right↔left)
    expect(flippedH.switchers![0]).toMatchObject({ x: 48, y: 0, targetLayerRight: 0, targetLayerLeft: 1 });
    // Switcher mode:'set' sposta x (64 - 48 = 16) ma mantiene targetLayerRight = 1
    expect(flippedH.switchers![2]).toMatchObject({ x: 16, y: 16, mode: 'set', targetLayerRight: 1 });

    // Specchiare in verticale inverte y e down↔up per axis:'y'
    const flippedV = transformTileBlock(orig, { flipV: true });
    expect(flippedV.solid[0 * 4 + 0]).toBe(TILE.SLOPE_45_UP | TILE_FLIP_V);
    expect(flippedV.switchers![1]).toMatchObject({ y: 32, axis: 'y', targetLayerDown: 0, targetLayerUp: 1 });

    // Doppio flipH + doppio flipV riporta esattamente all'originale
    const back = transformTileBlock(transformTileBlock(orig, { flipH: true, flipV: true }), { flipH: true, flipV: true });
    expect(back).toEqual(orig);
  });

  it('fisica reale: Sonic si lancia da una rampa base stampata dritta e specchiata H', () => {
    const builtins = getBuiltinTileBlocks();
    const ramp = builtins.find((b) => b.id === 'builtin_ramp_launch')!;
    expect(ramp).toBeDefined();

    // 1. Rampa dritta (verso destra): Sonic corre a destra e decolla in alto
    const lvlR = createBlankCustomLevel();
    lvlR.terrain.stampBlock(ramp, 24, 23); // appoggiata sul pavimento a riga 26 (23 + 3 = 26)
    const pR = new Player(10 * TILE_SIZE, 26 * TILE_SIZE - 20, 'sonic');
    pR.grounded = true;
    pR.gsp = 10;
    pR.xsp = 10;
    let minYR = pR.y;
    let launchedR = false;
    for (let f = 0; f < 90; f++) {
      frame(lvlR, pR, { ...NO_INPUT, right: true });
      if (pR.y < minYR) minYR = pR.y;
      if (!pR.grounded && pR.ysp < -2 && pR.x > 26 * TILE_SIZE) launchedR = true;
    }
    expect(launchedR).toBe(true);
    expect(minYR).toBeLessThan(21 * TILE_SIZE);

    // 2. Stessa rampa specchiata H (verso sinistra): Sonic corre a sinistra e decolla in alto!
    const lvlL = createBlankCustomLevel();
    lvlL.terrain.stampBlock(ramp, 24, 23, { flipH: true });
    const pL = new Player(42 * TILE_SIZE, 26 * TILE_SIZE - 20, 'sonic');
    pL.grounded = true;
    pL.gsp = -10;
    pL.xsp = -10;
    let minYL = pL.y;
    let launchedL = false;
    for (let f = 0; f < 90; f++) {
      frame(lvlL, pL, { ...NO_INPUT, left: true });
      if (pL.y < minYL) minYL = pL.y;
      if (!pL.grounded && pL.ysp < -2 && pL.x < 28 * TILE_SIZE) launchedL = true;
    }
    expect(launchedL).toBe(true);
    expect(minYL).toBeLessThan(21 * TILE_SIZE);
  });

  it('fisica reale: il blocco base INCROCIO A/B si attraversa sia sul ponte alto (Piano B) sia sotto (Piano A)', () => {
    const overpass = getBuiltinTileBlocks().find((b) => b.id === 'builtin_overpass_ab')!;
    expect(overpass).toBeDefined();

    const lvl = createBlankCustomLevel();
    // Pavimento di accesso per la corsia alta (riga 22) prima e dopo il blocco (colonne 20..29, righe 20..26)
    for (let x = 10; x < 20; x++) lvl.terrain.setTile(x, 22, TILE.GRASS_FLAT, 'solid');
    for (let x = 30; x < 65; x++) lvl.terrain.setTile(x, 22, TILE.GRASS_FLAT, 'solid');
    lvl.terrain.stampBlock(overpass, 20, 20);

    // Percorso alto: parte su layer 0, entra sul ponte → passa su layer 1 → esce e torna su layer 0
    const pTop = new Player(15 * TILE_SIZE, 22 * TILE_SIZE - 20, 'sonic');
    pTop.grounded = true;
    pTop.gsp = 6;
    pTop.xsp = 6;
    let sawLayerB = false;
    for (let f = 0; f < 80; f++) {
      frame(lvl, pTop, { ...NO_INPUT, right: true });
      if (pTop.layer === 1) sawLayerB = true;
      expect(pTop.y).toBeLessThan(22 * TILE_SIZE);
    }
    expect(sawLayerB).toBe(true);
    expect(pTop.x).toBeGreaterThan(32 * TILE_SIZE);
    expect(pTop.grounded).toBe(true);
    expect(pTop.layer).toBe(0);

    // Percorso basso: resta su layer 0 e passa indisturbato sotto il ponte
    const pBot = new Player(15 * TILE_SIZE, 26 * TILE_SIZE - 20, 'sonic');
    pBot.grounded = true;
    pBot.gsp = 6;
    pBot.xsp = 6;
    for (let f = 0; f < 90; f++) {
      frame(lvl, pBot, { ...NO_INPUT, right: true });
    }
    expect(pBot.x).toBeGreaterThan(32 * TILE_SIZE);
    expect(pBot.y).toBeGreaterThan(23 * TILE_SIZE);
    expect(pBot.layer).toBe(0);
  });

  it('TileBlockLibrary: registrazione, copia difensiva, stamp per id e round-trip JSON', () => {
    const builtins = getBuiltinTileBlocks();
    const lib = new TileBlockLibrary(builtins);
    expect(lib.size).toBe(builtins.length);
    expect(lib.has('builtin_hill_14')).toBe(true);

    // Modificare il blocco letto da get() non altera la libreria
    const got = lib.get('builtin_hill_14')!;
    got.solid[0] = TILE.EMPTY;
    expect(lib.get('builtin_hill_14')!.solid[0]).toBe(TILE.SLOPE_14_UP_1);

    const t = new TerrainMap(30, 10);
    expect(lib.stamp(t, 'inexistent', 0, 0)).toBeNull();
    const res = lib.stamp(t, 'builtin_hill_14', 5, 6);
    expect(res?.placedTiles).toBe(20);

    const parsed = TileBlockLibrary.fromJSON(JSON.parse(JSON.stringify(lib.toJSON())));
    expect(parsed).not.toBeNull();
    expect(parsed!.size).toBe(lib.size);
    expect(parsed!.get('builtin_overpass_ab')).toEqual(lib.get('builtin_overpass_ab'));

    expect(lib.remove('builtin_hill_14')).toBe(true);
    expect(lib.remove('builtin_hill_14')).toBe(false);
    expect(lib.size).toBe(builtins.length - 1);
  });

  it('sanitizeTileBlock scarta strutture invalide e ripulisce id dinamici orfani', () => {
    expect(sanitizeTileBlock(null)).toBeNull();
    expect(sanitizeTileBlock({ version: 2, width: 2, height: 2, solid: [1, 1, 1, 1] })).toBeNull();
    expect(sanitizeTileBlock({ version: 1, width: 0, height: 2, solid: [] })).toBeNull();
    expect(sanitizeTileBlock({ version: 1, width: TILE_BLOCK_MAX_DIM + 1, height: 1, solid: [] })).toBeNull();
    expect(sanitizeTileBlock({ version: 1, width: 2, height: 2, solid: [1, 1] })).toBeNull();
    expect(sanitizeTileBlock({ version: 1, width: 1, height: 1, solid: [-1] })).toBeNull();
    expect(sanitizeTileBlock({ version: 1, width: 1, height: 1, solid: [1], customTiles: 'bad' })).toBeNull();

    // Un id dinamico (40) senza definizione in customTiles viene azzerato, una tile custom inutilizzata viene potata.
    const validMask = 'f'.repeat(64);
    const clean = sanitizeTileBlock({
      version: 1,
      id: 'My Block!!',
      name: '  TEST\u0007  ',
      width: 2,
      height: 1,
      solid: [TILE.GRASS_FLAT, 40],
      customTiles: [
        { id: 35, angle: 10, mask: validMask }, // non riferita → potata
        { id: 36, angle: 10, mask: 'not-hex' }, // invalida → scartata
      ],
      switchers: [
        { x: Number.POSITIVE_INFINITY, y: 0, w: 16, h: 16, targetLayerRight: 1, targetLayerLeft: 0 },
        { x: 0, y: 0, w: 16, h: 32, targetLayerRight: 1, targetLayerLeft: 0 },
      ],
    });
    expect(clean).not.toBeNull();
    expect(clean!.id).toBe('my_block');
    expect(clean!.name).toBe('TEST');
    expect(clean!.solid).toEqual([TILE.GRASS_FLAT, TILE.EMPTY]);
    expect(clean!.customTiles).toBeUndefined();
    expect(clean!.switchers?.length).toBe(1);
  });
});

describe('Editor: libreria persistente e ponte RegionClip (blockLibrary)', () => {
  it('tutti i blocchi base sono validi, unici e non vuoti', () => {
    const builtins = getBuiltinTileBlocks();
    expect(builtins.length).toBeGreaterThanOrEqual(6);
    const ids = new Set<string>();
    for (const b of builtins) {
      expect(ids.has(b.id)).toBe(false);
      ids.add(b.id);
      expect(isTileBlockEmpty(b)).toBe(false);
      expect(sanitizeTileBlock(b)).toEqual(b);
    }
  });

  it('salva, elenca, aggiorna, limita ed elimina blocchi in storage (senza Math.random)', () => {
    const st = memoryStorage();
    const hill = getBuiltinTileBlocks().find((b) => b.id === 'builtin_hill_14')!;
    const b1: TileBlock = { ...hill, id: 'mia_collina', name: 'MIA COLLINA' };
    const b2: TileBlock = { ...hill, id: 'collina_2', name: 'COLLINA 2' };

    const r1 = saveBlockToLibrary(b1, st, 1000);
    expect(r1).toMatchObject({ ok: true, created: true });
    const r2 = saveBlockToLibrary(b2, st, 2000);
    expect(r2).toMatchObject({ ok: true, created: true });

    // Ordine: più recente per primo
    expect(listSavedBlocks(st).map((e) => e.block.id)).toEqual(['collina_2', 'mia_collina']);

    // Sovrascrittura dello stesso id aggiorna senza duplicare
    const r1Upd = saveBlockToLibrary({ ...b1, name: 'COLLINA AGGIORNATA' }, st, 3000);
    expect(r1Upd).toMatchObject({ ok: true, created: false });
    expect(listSavedBlocks(st).map((e) => e.block.name)).toEqual(['COLLINA AGGIORNATA', 'COLLINA 2']);

    // Cancellazione
    expect(deleteSavedBlock('collina_2', st)).toBe(true);
    expect(deleteSavedBlock('collina_2', st)).toBe(false);
    expect(listSavedBlocks(st).length).toBe(1);

    // Raggiungimento limite MAX_SAVED_BLOCKS
    for (let i = 1; i < MAX_SAVED_BLOCKS; i++) {
      expect(saveBlockToLibrary({ ...b1, id: `blk_${i}`, name: `B${i}` }, st, 4000 + i).ok).toBe(true);
    }
    expect(saveBlockToLibrary({ ...b1, id: 'overflow', name: 'OVERFLOW' }, st, 9999)).toEqual({
      ok: false,
      reason: 'full',
    });

    // Storage in errore quota o assente
    expect(saveBlockToLibrary(b1, memoryStorage(true))).toEqual({ ok: false, reason: 'quota' });
    expect(saveBlockToLibrary(b1, null)).toEqual({ ok: false, reason: 'unavailable' });

    // Id deterministico senza collisioni
    const existing = new Set(['arco', 'arco_2']);
    expect(makeUniqueBlockId('Arco!', existing, 1234)).toBe('arco_3');
  });

  it('export/import JSON accetta sia librerie sia singoli blocchi e scarta file corrotti', () => {
    const builtins = getBuiltinTileBlocks().slice(0, 3);
    const jsonStr = exportBlockLibraryJSON(builtins);
    const imported = importBlockLibraryJSON(jsonStr);
    expect(imported).toEqual(builtins);

    const single = importBlockLibraryJSON(JSON.stringify(builtins[0]));
    expect(single).toEqual([builtins[0]]);

    expect(importBlockLibraryJSON('{not valid')).toBeNull();
    expect(importBlockLibraryJSON('{"version": 1, "blocks": []}')).toBeNull();
    expect(importBlockLibraryJSON('[]')).toBeNull();
  });

  it('ponte RegionClip <-> TileBlock conserva customTiles, strati A/B/FG e switcher e si posa in un altro livello', () => {
    const srcLevel = createBlankCustomLevel();
    srcLevel.terrain.stampLaunchRamp(10, 26, 6, 3, 'right', { hasGrassTop: true });
    srcLevel.terrain.setTile(10, 23, TILE.GRASS_FLAT, 'planeA');
    srcLevel.terrain.setTile(11, 23, TILE.CHECKERED_WALL, 'planeB');
    srcLevel.terrain.setTile(12, 23, TILE.DIRT_FULL, 'fg');
    srcLevel.terrain.addPlaneSwitcher({
      x: 10 * TILE_SIZE,
      y: 23 * TILE_SIZE,
      w: 16,
      h: 32,
      targetLayerRight: 1,
      targetLayerLeft: 0,
    });
    srcLevel.objects.addRing(12 * TILE_SIZE, 24 * TILE_SIZE);

    const srcJson = serializeLevel(srcLevel);
    const clip = copyRegion(srcJson, rectFromCorners(10, 23, 15, 25));
    const block = regionClipToTileBlock(clip, 'rampa_custom', 'RAMPA CUSTOM');
    expect(block).not.toBeNull();
    expect(block!.customTiles && block!.customTiles.length).toBeGreaterThan(0);
    expect(block!.planeA).toBeDefined();
    expect(block!.planeB).toBeDefined();
    expect(block!.fg).toBeDefined();
    expect(block!.switchers?.length).toBe(1);

    // Posa il blocco specchiato H in un altro livello JSON con customTiles diverse già presenti!
    const dstLevel = createBlankCustomLevel();
    const dummyMask = new Uint8Array(256);
    dummyMask[0] = 1;
    const dummyId = dstLevel.terrain.registry.registerCustomTile(dummyMask, 7, 'dirt_full');
    dstLevel.terrain.setTile(2, 20, dummyId, 'solid');
    const dstJson = serializeLevel(dstLevel);

    const stampedClip = blockToRegionClip(block!, { flipH: true });
    expect(stampedClip.objects.rings).toContainEqual({ x: 4 * TILE_SIZE, y: TILE_SIZE }); // era a 2 tile da sinistra su 6
    const placed = pasteRegion(dstJson, stampedClip, 30, 23);
    expect(placed).toEqual({ tx: 30, ty: 23, w: 6, h: 3 });

    const rebuilt = deserializeLevel(dstJson);
    // La vecchia tile custom a (2, 20) è intatta
    expect(rebuilt.terrain.getTileDefAt(2, 20, 0).angle).toBe(7);
    // Gli strati A/B/FG sono stati specchiati H e posati
    expect(rebuilt.terrain.getLayerTileId(35, 23, 'planeA') & TILE_BASE_MASK).toBe(TILE.GRASS_FLAT);
    expect(rebuilt.terrain.getLayerTileId(34, 23, 'planeB') & TILE_BASE_MASK).toBe(TILE.CHECKERED_WALL);
    expect(rebuilt.terrain.getLayerTileId(33, 23, 'fg') & TILE_BASE_MASK).toBe(TILE.DIRT_FULL);
    // Lo switcher specchiato H ha invertito le direzioni
    const sw = rebuilt.terrain.getManualSwitchers();
    expect(sw.length).toBe(1);
    expect(sw[0]).toMatchObject({ x: 35 * TILE_SIZE, y: 23 * TILE_SIZE, targetLayerRight: 0, targetLayerLeft: 1 });
  });

  it('posa con un clic: il blocco è centrato sotto il puntatore e ai bordi resta intero', () => {
    const size = { w: 6, h: 3 };
    expect(stampAnchor(size, 50, 20, 200, 44)).toEqual({ tx: 47, ty: 19 });
    expect(stampAnchor({ w: 1, h: 1 }, 50, 20, 200, 44)).toEqual({ tx: 50, ty: 20 });
    expect(stampAnchor(size, 0, 0, 200, 44)).toEqual({ tx: 0, ty: 0 });
    expect(stampAnchor(size, 199, 43, 200, 44)).toEqual({ tx: 194, ty: 41 });
    // più grande del livello: dall'angolo, il resto si taglia
    expect(stampAnchor({ w: 64, h: 64 }, 100, 20, 200, 44)).toEqual({ tx: 68, ty: 0 });
  });

  it('posa con un clic: ogni blocco base si posa intero più volte e un passo di Annulla toglie solo l\'ultima copia', () => {
    const base = serializeLevel(createBlankCustomLevel());
    for (const block of getBuiltinTileBlocks()) {
      const clip = blockToRegionClip(block);
      const stamp = (json: typeof base, tx: number, ty: number) => {
        const at = stampAnchor(clip, tx, ty, base.width, base.height);
        const out = placeFloating(json, clip, at.tx, at.ty);
        expect(out.placed, block.name).toEqual({ ...at, w: clip.w, h: clip.h });
        return out.json;
      };
      const before = JSON.stringify(base);
      const one = stamp(base, 40, 10);
      expect(JSON.stringify(base), block.name).toBe(before);
      const oneText = JSON.stringify(one);
      const two = stamp(one, 120, 10);
      expect(JSON.stringify(one), block.name).toBe(oneText);
      // le due copie hanno le stesse tile, le celle vuote del blocco non cancellano nulla
      const copy = (json: typeof base, tx: number) => {
        const at = stampAnchor(clip, tx, 10, base.width, base.height);
        return copyRegion(json, { ...at, w: clip.w, h: clip.h }).solid;
      };
      expect(copy(two, 40), block.name).toEqual(copy(one, 40));
      expect(copy(two, 120), block.name).toEqual(copy(one, 40));
    }
  });

  it('un blocco tiene oggetti e loop: salvato, riletto e posato altrove li rimette allo stesso posto; con «solo terreno» no (Milestone 9, blocco 5)', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    for (let x = 30; x < 34; x++) level.terrain.setTile(x, 20, TILE.GRASS_FLAT, 'solid');
    level.objects.addRing(31 * TILE_SIZE + 8, 18 * TILE_SIZE);
    level.objects.addPluginGimmick('path-tube', 32 * TILE_SIZE, 19 * TILE_SIZE, { dx1: 5, speed: 6 });
    level.objects.addRing(60 * TILE_SIZE, 18 * TILE_SIZE); // fuori dalla zona
    const json = serializeLevel(level);
    json.loops.push({ centerTx: 36, bottomFloorTy: 26, radiusTiles: 5 });
    const zone = { tx: 26, ty: 13, w: 20, h: 14 };
    const block = regionClipToTileBlock(copyRegion(json, zone), 'pezzo', 'PEZZO')!;
    expect(blockObjectCount(block)).toBe(3);

    const storage = memoryStorage();
    expect(saveBlockToLibrary(block, storage)).toMatchObject({ ok: true });
    const saved = listSavedBlocks(storage)[0].block;
    expect(saved).toEqual(block);
    expect(importBlockLibraryJSON(exportBlockLibraryJSON([saved]))).toEqual([block]);

    const target = serializeLevel(createBlankCustomLevel());
    target.rings = [];
    const { json: placed } = placeFloating(target, blockToRegionClip(saved), 100, 10);
    const back = deserializeLevel(sanitizeLevelJSON(placed)!);
    expect(back.objects.rings.map((r) => [r.x, r.y])).toEqual([[105 * TILE_SIZE + 8, 15 * TILE_SIZE]]);
    expect(back.objects.pluginGimmicks[0]).toMatchObject({ kind: 'path-tube', startX: 106 * TILE_SIZE, startY: 16 * TILE_SIZE });
    expect(back.objects.pluginGimmicks[0].config).toMatchObject({ dx1: 5, speed: 6 });
    expect(back.loops!.map((l) => [l.centerTx, l.bottomFloorTy, l.radiusTiles])).toEqual([[110, 23, 5]]);
    // una zona che finisce appena sopra il pavimento del loop lo tiene lo stesso
    const above = regionClipToTileBlock(copyRegion(json, { ...zone, h: 13 }), 'sopra', 'SOPRA')!;
    expect(above.loops).toEqual([{ centerTx: 10, bottomFloorTy: 13, radiusTiles: 5 }]);
    // posarlo non cambia il blocco in libreria
    expect(listSavedBlocks(storage)[0].block).toEqual(block);

    for (const opts of [{ terrainOnly: true }, { terrainOnly: true, flipH: true }]) {
      const clip = blockToRegionClip(saved, opts);
      expect(clip.objects, JSON.stringify(opts)).toEqual({});
      expect(clip.loops, JSON.stringify(opts)).toEqual([]);
      expect(clip.solid.some((id) => id !== TILE.EMPTY)).toBe(true);
    }
  });

  it('anche soli oggetti fanno un blocco; quelli rovinati o fuori dal blocco si tolgono, il terreno resta', () => {
    const only = createBlankCustomLevel();
    only.objects = new LevelObjects();
    only.objects.addRing(33 * TILE_SIZE, 5 * TILE_SIZE);
    const rings = regionClipToTileBlock(copyRegion(serializeLevel(only), { tx: 30, ty: 2, w: 6, h: 6 }), 'anelli', 'ANELLI')!;
    expect(rings.objects).toEqual({ rings: [{ x: 48, y: 48 }] });
    expect(saveBlockToLibrary(rings, memoryStorage())).toMatchObject({ ok: true });

    const raw = {
      ...rings,
      solid: rings.solid.map((_, i) => (i === 0 ? TILE.DIRT_FULL : 0)),
      objects: {
        rings: [{ x: 8, y: 8 }, { x: 'x', y: 8 }, { x: 5000, y: 8 }, { x: -4, y: 8 }, null],
        enemies: [{ startX: 20, startY: 20, vx: 1, patrolRange: 10, kind: 'constructor' }],
        monitors: 'boh',
        __proto__: [{ x: 1, y: 1 }],
        inventati: [{ x: 1, y: 1 }],
      },
      loops: [{ centerTx: 2, bottomFloorTy: 5, radiusTiles: 9999 }, { centerTx: 50, bottomFloorTy: 5, radiusTiles: 4 }, 3],
    };
    const [clean] = importBlockLibraryJSON(JSON.stringify(raw))!;
    expect(clean.objects).toEqual({ rings: [{ x: 8, y: 8 }] });
    expect(clean.loops).toEqual([{ centerTx: 2, bottomFloorTy: 5, radiusTiles: LEVEL_LIMITS.loopRadius[1] }]);
    expect(clean.solid[0]).toBe(TILE.DIRT_FULL);
    // numeri assurdi: niente oggetti, ma il blocco si apre
    const [broken] = importBlockLibraryJSON(JSON.stringify({ ...raw, objects: { rings: [{ x: 1e300, y: 0 }] }, loops: [] }))!;
    expect(broken.objects).toBeUndefined();
    // un blocco salvato prima (senza oggetti) resta com'era
    const { objects: _o, loops: _l, ...old } = clean;
    expect(importBlockLibraryJSON(JSON.stringify(old))).toEqual([old]);
  });

  it('anteprima: ogni tile si vede con la sua forma, e una tile piena è un solo rettangolo', () => {
    const covered = (rects: ReturnType<typeof maskRects>) => {
      const m = new Uint8Array(TILE_SIZE * TILE_SIZE);
      for (const [x, y, w, h] of rects) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) m[j * TILE_SIZE + i]++;
      return Array.from(m);
    };
    const reg = new TileRegistry();
    expect(maskRects(reg.get(TILE.DIRT_FULL).mask)).toEqual([[0, 0, 16, 16]]);
    expect(maskRects(new Uint8Array(256))).toEqual([]);
    // i rettangoli coprono la maschera, pixel per pixel, una volta sola: pendenze, capovolte e curve dei blocchi base
    const masks = [TILE.SLOPE_45_UP, TILE.SLOPE_45_UP | TILE_FLIP_V].map((id) => reg.get(id).mask);
    for (const block of getBuiltinTileBlocks()) for (const ct of block.customTiles ?? []) masks.push(decodeTileMask(ct.mask)!);
    expect(masks.length).toBeGreaterThan(10);
    for (const mask of masks) expect(covered(maskRects(mask))).toEqual(Array.from(mask, (v) => (v ? 1 : 0)));
  });

  it('regressioni revisione: import non sovrascrive id esistenti, normalizza vuoti capovolti, niente flipV su top_only, limite dimensione JSON', () => {
    // 1. Import JSON con collisione di id riassegna un id libero senza sovrascrivere il blocco utente esistente
    const st = memoryStorage();
    const [ramp, qpipe] = getBuiltinTileBlocks();
    const existing: TileBlock = { ...ramp, id: 'blocco_6x3', name: 'MIO ORIGINALE' };
    saveBlockToLibrary(existing, st, 1000);

    const incoming: TileBlock = { ...qpipe, id: 'blocco_6x3', name: 'IMPORTATO' };
    const rep = importBlocksIntoLibrary([incoming], st, 2000);
    expect(rep).toEqual({ saved: 1, renamed: 1, skippedFull: 0, storageError: false });
    const list = listSavedBlocks(st);
    expect(list.length).toBe(2);
    expect(list.find((e) => e.block.id === 'blocco_6x3')?.block.name).toBe('MIO ORIGINALE');
    expect(list.find((e) => e.block.id === 'blocco_6x3_2')?.block.name).toBe('IMPORTATO');

    // Errore di quota segnalato separatamente da libreria piena
    const quotaRep = importBlocksIntoLibrary([incoming], memoryStorage(true), 3000);
    expect(quotaRep).toEqual({ saved: 0, renamed: 0, skippedFull: 0, storageError: true });

    // 2. Celle vuote con bit di flip (0x4000 / 0x8000) normalizzate a TILE.EMPTY da sanitizeTileBlock
    const emptyFlipped = sanitizeTileBlock({
      version: 1,
      id: 'fake',
      name: 'FAKE',
      width: 2,
      height: 1,
      solid: [TILE_FLIP_H, TILE_FLIP_V],
    });
    expect(emptyFlipped).not.toBeNull();
    expect(emptyFlipped!.solid).toEqual([TILE.EMPTY, TILE.EMPTY]);
    expect(isTileBlockEmpty(emptyFlipped!)).toBe(true);

    // 3. Piattaforme top_only non ricevono un bit TILE_FLIP_V inerte quando si specchia verticalmente
    const steps = getBuiltinTileBlocks().find((b) => b.id === 'builtin_steps')!;
    const stepsV = transformTileBlock(steps, { flipV: true });
    for (const id of stepsV.solid) {
      if ((id & TILE_BASE_MASK) === TILE.PLATFORM_GRASS) {
        expect(id & TILE_FLIP_V).toBe(0);
      }
    }

    // 4. Limite dimensione stringa in importBlockLibraryJSON
    const huge = ' '.repeat(MAX_BLOCK_IMPORT_CHARS + 1);
    expect(importBlockLibraryJSON(huge)).toBeNull();
  });
});

