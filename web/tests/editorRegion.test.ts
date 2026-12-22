import { describe, expect, it } from 'vitest';
import { SensorDir, TILE_SIZE } from '../src/engine/constants';
import { TILE, flipTileId } from '../src/engine/tiles';
import {
  PasteReport,
  SELECTION_LIST,
  clampRegionDelta,
  clearRegion,
  clipHasObjects,
  clipTerrainOnly,
  deleteListObject,
  placeFloating,
  copyRegion,
  countRegion,
  deleteObjectsInRegion,
  flaggedTilesInRegion,
  toggleRegionFlag,
  isClipEmpty,
  moveObject,
  moveRegion,
  objectsInRegion,
  pasteRegion,
  rectFromCorners,
  clampRect,
  pasteAnchor,
  regionSummary,
  snapObjectDelta,
  tileInRect,
} from '../src/game/editorRegion';
import {
  SonicLevelJSON,
  createBlankCustomLevel,
  decodeSolidRLE,
  deserializeLevel,
  serializeLevel,
} from '../src/game/levelSerializer';
import { STAGES, buildStage } from '../src/game/stages';
import { LEVEL_LIMITS, sanitizeLevelJSON } from '../src/game/levelValidation';
import { SelectionType, dragTargetFor, pickDraggableAt, selectionBounds } from '../src/game/editorOps';

/** Livello vuoto con terreno a riga 26, una piattaforma, anelli e un nemico noti. */
function sample(): SonicLevelJSON {
  const level = createBlankCustomLevel();
  // Piattaforma 3x1 a (20..22, 20) e un anello e un nemico sopra.
  for (let x = 20; x <= 22; x++) level.terrain.setTile(x, 20, TILE.GRASS_FLAT, 'solid');
  level.objects.rings.length = 0;
  level.objects.addRing(21 * TILE_SIZE + 8, 19 * TILE_SIZE + 8);
  const json = serializeLevel(level);
  json.enemies.push({ startX: 21 * TILE_SIZE, startY: 19 * TILE_SIZE, vx: 1, patrolRange: 40, kind: 'motobug' });
  return json;
}

function tileAt(json: SonicLevelJSON, tx: number, ty: number): number {
  const solid = new Uint16Array(json.width * json.height);
  decodeSolidRLE(json.solidRuns, solid);
  return solid[ty * json.width + tx];
}

const AROUND_PLATFORM = rectFromCorners(19, 18, 23, 20);

describe('Editor: zone rettangolari', () => {
  it('normalizza e taglia i rettangoli', () => {
    expect(rectFromCorners(5, 9, 2, 3)).toEqual({ tx: 2, ty: 3, w: 4, h: 7 });
    expect(clampRect({ tx: -3, ty: -1, w: 5, h: 4 }, 100, 40)).toEqual({ tx: 0, ty: 0, w: 2, h: 3 });
    expect(clampRect({ tx: 120, ty: 0, w: 5, h: 4 }, 100, 40)).toBeNull();
  });

  it('trova gli oggetti nella zona e li conta con il terreno', () => {
    const json = sample();
    const refs = objectsInRegion(json, AROUND_PLATFORM);
    expect(refs.map((r) => r.list).sort()).toEqual(['enemies', 'rings']);
    expect(countRegion(json, AROUND_PLATFORM)).toEqual({ tiles: 3, objects: 2, loops: 0 });
  });

  it('copia e incolla: terreno e oggetti spostati, l originale resta', () => {
    const json = sample();
    const clip = copyRegion(json, AROUND_PLATFORM);
    expect(isClipEmpty(clip)).toBe(false);
    const placed = pasteRegion(json, clip, 59, 18);
    expect(placed).toEqual({ tx: 59, ty: 18, w: 5, h: 3 });
    for (let x = 60; x <= 62; x++) expect(tileAt(json, x, 20)).toBe(TILE.GRASS_FLAT);
    expect(tileAt(json, 21, 20)).toBe(TILE.GRASS_FLAT);
    expect(json.rings.some((r) => r.x === 61 * TILE_SIZE + 8 && r.y === 19 * TILE_SIZE + 8)).toBe(true);
    expect(json.enemies.filter((e) => e.kind === 'motobug').map((e) => e.startX).sort((a, b) => a - b)).toEqual([
      21 * TILE_SIZE,
      61 * TILE_SIZE,
    ]);
  });

  it('le celle vuote della copia non cancellano il terreno sotto (timbro)', () => {
    const json = sample();
    const clip = copyRegion(json, AROUND_PLATFORM);
    // Incolla sopra il suolo: la riga 26 resta piena anche dove la copia è vuota.
    pasteRegion(json, clip, 30, 24);
    expect(tileAt(json, 30, 26)).toBe(TILE.GRASS_FLAT);
    expect(tileAt(json, 34, 26)).toBe(TILE.GRASS_FLAT);
  });

  it('scarta ciò che finirebbe fuori dal livello', () => {
    const json = sample();
    const clip = copyRegion(json, AROUND_PLATFORM);
    const before = json.rings.length;
    const placed = pasteRegion(json, clip, json.width - 2, 18);
    expect(placed?.w).toBe(2);
    expect(json.rings.length).toBe(before); // l'anello sarebbe a x = width + 0.5 tile: fuori
  });

  it('sposta la zona: l origine si svuota, la destinazione si riempie', () => {
    const json = sample();
    const moved = moveRegion(json, AROUND_PLATFORM, 10, -2);
    expect(moved).toEqual({ tx: 29, ty: 16, w: 5, h: 3 });
    expect(tileAt(json, 21, 20)).toBe(TILE.EMPTY);
    expect(tileAt(json, 31, 18)).toBe(TILE.GRASS_FLAT);
    expect(objectsInRegion(json, AROUND_PLATFORM)).toEqual([]);
    expect(objectsInRegion(json, moved!).length).toBe(2);
    expect(deserializeLevel(json).objects.enemies.length).toBe(1);
  });

  it('spostando una zona con la partenza dentro, la partenza segue', () => {
    const json = sample();
    const spawnTx = Math.floor(json.spawnX / TILE_SIZE);
    const spawnTy = Math.floor(json.spawnY / TILE_SIZE);
    const r = rectFromCorners(spawnTx - 1, spawnTy - 1, spawnTx + 1, spawnTy + 1);
    const x0 = json.spawnX;
    moveRegion(json, r, 4, 0);
    expect(json.spawnX).toBe(x0 + 4 * TILE_SIZE);
    // Copiare invece non duplica la partenza: la copia non ha campi della partenza.
    const clip = copyRegion(json, r);
    expect(Object.keys(clip.objects)).not.toContain('spawn');
  });

  it('svuota la zona o ne elimina solo gli oggetti', () => {
    const a = sample();
    deleteObjectsInRegion(a, AROUND_PLATFORM);
    expect(countRegion(a, AROUND_PLATFORM)).toEqual({ tiles: 3, objects: 0, loops: 0 });
    const b = sample();
    clearRegion(b, AROUND_PLATFORM);
    expect(countRegion(b, AROUND_PLATFORM)).toEqual({ tiles: 0, objects: 0, loops: 0 });
  });

  it('copia un loop solo se ci sta tutto dentro e lo rimette a posto incollando', () => {
    const json = sample();
    json.loops = [{ centerTx: 60, bottomFloorTy: 26, radiusTiles: 6 }];
    const tight = rectFromCorners(50, 10, 70, 26);
    expect(countRegion(json, tight).loops).toBe(1);
    expect(countRegion(json, rectFromCorners(55, 10, 70, 26)).loops).toBe(0);
    const clip = copyRegion(json, tight);
    pasteRegion(json, clip, 100, 10);
    expect(json.loops).toContainEqual({ centerTx: 110, bottomFloorTy: 26, radiusTiles: 6 });
    expect(() => deserializeLevel(json)).not.toThrow();
  });
});

describe('Editor: spostare un oggetto scelto', () => {
  it('sposta un nemico e resta dentro il livello', () => {
    const json = sample();
    const i = json.enemies.length - 1;
    expect(moveObject(json, 'enemy', i, 32, -16)).toBe(true);
    expect(json.enemies[i].startX).toBe(21 * TILE_SIZE + 32);
    expect(json.enemies[i].startY).toBe(19 * TILE_SIZE - 16);
    moveObject(json, 'enemy', i, -99999, -99999);
    expect(json.enemies[i].startX).toBe(0);
    expect(json.enemies[i].startY).toBe(0);
    expect(moveObject(json, 'enemy', 999, 1, 1)).toBe(false);
  });

  it('spostando il boss si sposta anche la sua arena', () => {
    const json = serializeLevel(buildStage('act1'));
    const b = json.boss!;
    const before = { ...b };
    moveObject(json, 'boss', 0, -64, 0);
    expect(b.homeX).toBe(before.homeX - 64);
    expect(b.arenaMinX).toBe(before.arenaMinX - 64);
    expect(b.arenaMaxX).toBe(before.arenaMaxX - 64);
    expect(b.triggerX).toBe(before.triggerX - 64);
  });

  it('ogni tipo selezionabile corrisponde, indice per indice, alla lista salvata', () => {
    for (const st of STAGES) {
      const level = buildStage(st.id);
      const json = serializeLevel(level) as unknown as Record<string, unknown[]>;
      const runtime = level.objects as unknown as Record<string, unknown[]>;
      for (const [type, list] of Object.entries(SELECTION_LIST)) {
        const n = (runtime[list] ?? []).length;
        expect((json[list] ?? []).length, `${st.id}.${list}`).toBe(n);
        if (n === 0) continue;
        // Spostare l'elemento i nel JSON deve spostare proprio l'elemento i del livello ricostruito.
        const i = n - 1;
        const sel = { type: type as SelectionType, index: i };
        const b0 = selectionBounds(level, sel)!;
        const moved = serializeLevel(level);
        expect(moveObject(moved, type, i, 16, 0), `${st.id}.${type}`).toBe(true);
        const b1 = selectionBounds(deserializeLevel(moved), sel)!;
        expect(b1.x - b0.x, `${st.id}.${type}[${i}]`).toBe(16);
      }
    }
  });

  it('sposta anche anelli, spine, partenza, cartello e, solo di lato, le colonne anti-G', () => {
    const json = sample();
    const ring = json.rings.length - 1;
    const rx = json.rings[ring].x;
    expect(moveObject(json, 'rings', ring, 8, -8)).toBe(true);
    expect(json.rings[ring].x).toBe(rx + 8);
    const sx = json.spawnX;
    expect(moveObject(json, 'spawn', 0, 32, 0)).toBe(true);
    expect(json.spawnX).toBe(sx + 32);
    json.signpost = { x: 300, y: 400, groundY: 400 };
    expect(moveObject(json, 'signpost', 0, 16, -16)).toBe(true);
    expect(json.signpost).toMatchObject({ x: 316, y: 384, groundY: 384 });
    json.gravityZones = [{ x: 960, width: 320, scale: 0.45 }];
    expect(moveObject(json, 'gravityZones', 0, 48, 200)).toBe(true);
    expect(json.gravityZones[0]).toEqual({ x: 1008, width: 320, scale: 0.45 });
    expect(moveObject(json, 'rocks', 0, 1, 1)).toBe(false);
  });
});

describe('Editor: aiuti dello strumento Selezione', () => {
  it('un oggetto trascinato si muove a passi di 8 px, di 1 px con Maiusc', () => {
    expect(snapObjectDelta(3, false)).toBe(0);
    expect(snapObjectDelta(5, false)).toBe(8);
    expect(snapObjectDelta(-13, false)).toBe(-16);
    expect(snapObjectDelta(-13, true)).toBe(-13);
    expect(snapObjectDelta(0.4, true)).toBe(0);
  });

  it('riconosce i tile dentro e fuori dalla zona', () => {
    const r = { tx: 10, ty: 5, w: 3, h: 2 };
    expect(tileInRect(r, 10, 5)).toBe(true);
    expect(tileInRect(r, 12, 6)).toBe(true);
    expect(tileInRect(r, 13, 6)).toBe(false);
    expect(tileInRect(r, 10, 7)).toBe(false);
    expect(tileInRect(r, 9, 5)).toBe(false);
  });

  it('incolla sotto il puntatore, altrimenti al centro della vista', () => {
    const view = { tx: 100, ty: 20, w: 27, h: 15 };
    expect(pasteAnchor({ w: 5, h: 3 }, { tx: 7, ty: 9 }, view)).toEqual({ tx: 7, ty: 9 });
    expect(pasteAnchor({ w: 5, h: 3 }, null, view)).toEqual({ tx: 111, ty: 26 });
  });

  it('riassume la zona per il messaggio', () => {
    const r = { tx: 0, ty: 0, w: 12, h: 6 };
    expect(regionSummary(r, { tiles: 40, objects: 5, loops: 0 })).toBe('ZONA 12×6: 40 TILE, 5 OGGETTI');
    expect(regionSummary(r, { tiles: 0, objects: 1, loops: 1 })).toBe('ZONA 12×6: 0 TILE, 1 OGGETTO, 1 LOOP');
  });

  it('copia, sposta e incolla restano coerenti con un livello della campagna', () => {
    const json = serializeLevel(buildStage('act1'));
    const r = { tx: 30, ty: 10, w: 20, h: 20 };
    const before = countRegion(json, r);
    const clip = copyRegion(json, r);
    const moved = moveRegion(json, r, 40, 0)!;
    expect(moved).toEqual({ tx: 70, ty: 10, w: 20, h: 20 });
    const after = countRegion(json, moved);
    expect(after.tiles).toBeGreaterThanOrEqual(before.tiles);
    expect(after.objects).toBeGreaterThanOrEqual(before.objects);
    const placed = pasteRegion(json, clip, 30, 10)!;
    expect(placed).toEqual(r);
    expect(() => deserializeLevel(json)).not.toThrow();
  });
});

describe('Editor: correzioni della revisione', () => {
  it('lo strumento Selezione prende qualunque oggetto, il più piccolo sotto il puntatore', () => {
    const level = createBlankCustomLevel();
    level.objects.rings.length = 0;
    level.objects.addCollapsingLedge(400, 300, 96);
    level.objects.addRing(400, 296);
    level.objects.addBumper(600, 300);
    const ring = pickDraggableAt(level, 401, 297);
    expect(ring).toMatchObject({ key: 'rings', index: 0, sel: null });
    expect(pickDraggableAt(level, 360, 304)).toMatchObject({ key: 'collapsingLedges', sel: { type: 'collapsing', index: 0 } });
    expect(pickDraggableAt(level, 600, 300)).toMatchObject({ key: 'bumpers', index: 0 });
    expect(pickDraggableAt(level, level.spawnX, level.spawnY)).toMatchObject({ key: 'spawn' });
    expect(pickDraggableAt(level, 1200, 100)).toBeNull();
  });

  it('una colonna anti-G si prende solo dalla maniglia al centro', () => {
    const level = createBlankCustomLevel();
    level.objects.addGravityZone(1600, 320);
    expect(pickDraggableAt(level, 1600 + 60, 200)).toBeNull();
    expect(pickDraggableAt(level, 1600 + 6, 200)).toMatchObject({ key: 'gravityZones', index: 0, sel: { type: 'gravity' } });
  });

  it('una zona piccola non conta, non svuota e non sposta una colonna anti-G intera', () => {
    const json = sample();
    json.gravityZones = [{ x: 60 * TILE_SIZE, width: 320, scale: 0.45 }];
    const small = rectFromCorners(58, 24, 61, 26);
    expect(objectsInRegion(json, small)).toEqual([]);
    clearRegion(json, small);
    deleteObjectsInRegion(json, small);
    expect(json.gravityZones.length).toBe(1);
    moveRegion(json, small, 5, 0);
    expect(json.gravityZones[0].x).toBe(60 * TILE_SIZE);
    // Coprendo tutta la sua larghezza (o tutta l'altezza del livello) invece la si prende.
    const wide = rectFromCorners(50, 20, 70, 26);
    expect(objectsInRegion(json, wide)).toEqual([{ list: 'gravityZones', index: 0 }]);
    const tall = { tx: 59, ty: 0, w: 3, h: json.height };
    expect(objectsInRegion(json, tall)).toEqual([{ list: 'gravityZones', index: 0 }]);
    moveRegion(json, wide, 4, 0);
    expect(json.gravityZones[0].x).toBe(64 * TILE_SIZE);
  });

  it('una zona con boss, capsula e cartello dentro li sposta insieme, senza duplicarli', () => {
    const json = serializeLevel(buildStage('act1'));
    const b = json.boss!;
    const bossTx = Math.floor(b.homeX / TILE_SIZE);
    const bossTy = Math.floor(b.homeY / TILE_SIZE);
    const r = rectFromCorners(bossTx - 2, bossTy - 2, bossTx + 2, bossTy + 2);
    const before = { ...b };
    moveRegion(json, r, -3, 0);
    expect(json.boss!.homeX).toBe(before.homeX - 48);
    expect(json.boss!.arenaMinX).toBe(before.arenaMinX - 48);
    expect(json.boss!.triggerX).toBe(before.triggerX - 48);

    const j2 = sample();
    j2.capsule = { x: 30 * TILE_SIZE, y: 26 * TILE_SIZE - 1 };
    j2.signpost = { x: 34 * TILE_SIZE, y: 26 * TILE_SIZE - 1, groundY: 26 * TILE_SIZE - 1 };
    const r2 = rectFromCorners(28, 22, 36, 25);
    moveRegion(j2, r2, 6, 0);
    expect(j2.capsule).toEqual({ x: 36 * TILE_SIZE, y: 26 * TILE_SIZE - 1 });
    expect(j2.signpost).toMatchObject({ x: 40 * TILE_SIZE });
    expect(() => deserializeLevel(j2)).not.toThrow();
  });

  it('una zona con un loop lo sposta e il livello si ricostruisce', () => {
    const json = sample();
    json.loops = [{ centerTx: 60, bottomFloorTy: 26, radiusTiles: 8 }];
    const r = rectFromCorners(49, 7, 71, 26);
    expect(countRegion(json, r).loops).toBe(1);
    const moved = moveRegion(json, r, 20, -1)!;
    expect(json.loops).toEqual([{ centerTx: 80, bottomFloorTy: 25, radiusTiles: 8 }]);
    expect(countRegion(json, moved).loops).toBe(1);
    expect(deserializeLevel(json).loops).toEqual([{ centerTx: 80, bottomFloorTy: 25, radiusTiles: 8 }]);
  });

  it('lo spostamento di una zona si ferma ai bordi del livello', () => {
    const W = 200;
    const H = 40;
    expect(clampRegionDelta({ tx: 5, ty: 5, w: 4, h: 4 }, -20, -20, W, H)).toEqual({ dtx: -5, dty: -5 });
    expect(clampRegionDelta({ tx: 190, ty: 30, w: 4, h: 4 }, 50, 50, W, H)).toEqual({ dtx: 6, dty: 6 });
    // Una copia che già sporge può restare dov'è ma non uscire di più.
    expect(clampRegionDelta({ tx: -2, ty: 0, w: 4, h: 4 }, -3, 0, W, H)).toEqual({ dtx: 0, dty: 0 });
    expect(clampRegionDelta({ tx: -2, ty: 0, w: 4, h: 4 }, 3, 0, W, H)).toEqual({ dtx: 3, dty: 0 });
    const json = sample();
    const moved = moveRegion(json, AROUND_PLATFORM, -500, 0)!;
    expect(moved.tx).toBe(0);
    expect(countRegion(json, moved)).toEqual({ tiles: 3, objects: 2, loops: 0 });
  });

  it('incollare sopra altro contenuto aggiunge senza togliere nulla', () => {
    const json = sample();
    const clip = copyRegion(json, AROUND_PLATFORM);
    // Terreno diverso dove andrà la copia: le celle vuote della copia lo lasciano com'è.
    pasteRegion(json, { w: 1, h: 1, solid: [TILE.DIRT_FULL], objects: {}, loops: [] }, 41, 18);
    const rings = json.rings.length;
    const enemies = json.enemies.length;
    pasteRegion(json, clip, 40, 18);
    expect(tileAt(json, 41, 18)).toBe(TILE.DIRT_FULL);
    expect(tileAt(json, 42, 20)).toBe(TILE.GRASS_FLAT);
    expect(json.rings.length).toBe(rings + 1);
    expect(json.enemies.length).toBe(enemies + 1);
  });

  it('incollare rispetta i limiti del formato e conta ciò che resta fuori', () => {
    const json = sample();
    const clip = copyRegion(json, AROUND_PLATFORM);
    json.rings = Array.from({ length: LEVEL_LIMITS.maxObjectsPerList }, (_, i) => ({ x: 8 + (i % 100), y: 8 }));
    const report: PasteReport = { dropped: 0, outside: 0 };
    pasteRegion(json, clip, 60, 18, report);
    expect(json.rings.length).toBe(LEVEL_LIMITS.maxObjectsPerList);
    expect(report.dropped).toBe(1);

    const j2 = sample();
    j2.loops = Array.from({ length: LEVEL_LIMITS.maxLoops }, (_, i) => ({ centerTx: 12 + i, bottomFloorTy: 26, radiusTiles: 8 }));
    const loopClip = { w: 23, h: 20, solid: new Array(23 * 20).fill(TILE.EMPTY), objects: {}, loops: [{ centerTx: 11, bottomFloorTy: 19, radiusTiles: 8 }] };
    const r2: PasteReport = { dropped: 0, outside: 0 };
    pasteRegion(j2, loopClip, 100, 7, r2);
    expect(j2.loops.length).toBe(LEVEL_LIMITS.maxLoops);
    expect(r2.dropped).toBe(1);
  });
});

describe('Editor: copia incollata «sollevata»', () => {
  it('spostarla lascia intatto ciò che c era sotto e non crea doppioni', () => {
    const before = sample();
    // Terreno e un anello dove andrà la copia.
    pasteRegion(before, { w: 1, h: 1, solid: [TILE.DIRT_FULL], objects: { rings: [{ x: 8, y: 8 }] }, loops: [] }, 41, 19);
    const frozen = JSON.stringify(before);
    const clip = copyRegion(before, AROUND_PLATFORM);
    const first = placeFloating(before, clip, 40, 18);
    expect(first.placed).toEqual({ tx: 40, ty: 18, w: 5, h: 3 });
    expect(first.json.rings.length).toBe(before.rings.length + 1);
    // Spostata altrove: si riparte da before, quindi sotto torna tutto e la copia c'è una volta sola.
    const second = placeFloating(before, clip, 70, 10);
    expect(JSON.stringify(before)).toBe(frozen);
    expect(tileAt(second.json, 41, 19)).toBe(TILE.DIRT_FULL);
    expect(second.json.rings.some((r) => r.x === 41 * TILE_SIZE + 8 && r.y === 19 * TILE_SIZE + 8)).toBe(true);
    expect(second.json.rings.length).toBe(before.rings.length + 1);
    expect(second.json.enemies.length).toBe(before.enemies.length + 1);
    expect(tileAt(second.json, 42, 20)).toBe(TILE.EMPTY);
    expect(tileAt(second.json, 72, 12)).toBe(TILE.GRASS_FLAT);
  });

  it('solo oggetti sulla copia ne tiene terreno e loop, come su una zona normale', () => {
    const json = sample();
    json.loops = [{ centerTx: 60, bottomFloorTy: 26, radiusTiles: 8 }];
    const r = rectFromCorners(19, 7, 71, 26);
    const clip = copyRegion(json, r);
    expect(clip.loops.length).toBe(1);
    expect(clipHasObjects(clip)).toBe(true);
    const bare = clipTerrainOnly(clip);
    expect(clipHasObjects(bare)).toBe(false);
    expect(bare.solid).toEqual(clip.solid);
    expect(bare.loops).toEqual(clip.loops);
    expect(clip.objects.rings?.length).toBe(1);
    // Una copia con solo terreno e loop non ha oggetti da togliere.
    expect(clipHasObjects({ ...bare, loops: [{ centerTx: 3, bottomFloorTy: 5, radiusTiles: 8 }] })).toBe(false);
  });

  it('solo oggetti su una copia sollevata: spariscono i suoi oggetti, restano quelli sotto', () => {
    const before = sample();
    const clip = copyRegion(before, AROUND_PLATFORM);
    // Sotto la destinazione c'è già un anello.
    before.rings.push({ x: 41 * TILE_SIZE + 8, y: 19 * TILE_SIZE + 8 });
    const pasted = placeFloating(before, clip, 40, 18).json;
    expect(pasted.rings.length).toBe(before.rings.length + 1);
    const { json, placed } = placeFloating(before, clipTerrainOnly(clip), 40, 18);
    expect(placed).toEqual({ tx: 40, ty: 18, w: 5, h: 3 });
    expect(json.rings).toEqual(before.rings);
    expect(json.enemies).toEqual(before.enemies);
    expect(tileAt(json, 42, 20)).toBe(TILE.GRASS_FLAT);
  });
});

describe('Editor: oggetti senza Inspector', () => {
  it('si eliminano dalla loro lista, partenza e cartello no', () => {
    const json = sample();
    json.rings = [
      { x: 10, y: 10 },
      { x: 20, y: 20 },
      { x: 30, y: 30 },
    ];
    expect(deleteListObject(json, 'rings', 1)).toBe(true);
    expect(json.rings).toEqual([
      { x: 10, y: 10 },
      { x: 30, y: 30 },
    ]);
    const enemies = json.enemies.slice(0, -1);
    expect(deleteListObject(json, 'enemy', json.enemies.length - 1)).toBe(true);
    expect(json.enemies).toEqual(enemies);
    expect(deleteListObject(json, 'rings', 999)).toBe(false);
    expect(deleteListObject(json, 'spawn', 0)).toBe(false);
    expect(deleteListObject(json, 'signpost', 0)).toBe(false);
    expect(deleteListObject(json, 'boss', 0)).toBe(false);
  });

  it('la cornice di un oggetto scelto si ritrova da chiave e indice', () => {
    const level = createBlankCustomLevel();
    level.objects.rings.length = 0;
    level.objects.addRing(400, 296);
    level.objects.addBumper(600, 300);
    const ring = pickDraggableAt(level, 400, 296)!;
    expect(dragTargetFor(level, ring.key, ring.index)).toEqual(ring);
    expect(dragTargetFor(level, 'bumpers', 0)?.bounds).toEqual({ x: 584, y: 284, w: 32, h: 32 });
    expect(dragTargetFor(level, 'spawn', 0)?.key).toBe('spawn');
    expect(dragTargetFor(level, 'rings', 5)).toBeNull();
    level.objects.addCollapsingLedge(800, 300, 64);
    expect(dragTargetFor(level, 'collapsingLedges', 0)?.sel).toEqual({ type: 'collapsing', index: 0 });
  });
});

describe('Editor: zone con customTiles, strati A/B/FG e switcher', () => {
  it('copia, incolla su un altro livello con id in conflitto, sposta e svuota potando le customTiles inutilizzate', () => {
    const src = createBlankCustomLevel();
    src.terrain.stampLaunchRamp(20, 26, 6, 3, 'right', { hasGrassTop: true });
    src.terrain.setTile(20, 23, TILE.GRASS_FLAT, 'planeA');
    src.terrain.setTile(21, 23, TILE.CHECKERED_WALL, 'planeB');
    src.terrain.setTile(22, 23, TILE.DIRT_FULL, 'fg');
    src.terrain.addPlaneSwitcher({
      x: 20 * TILE_SIZE,
      y: 23 * TILE_SIZE,
      w: 16,
      h: 32,
      targetLayerRight: 1,
      targetLayerLeft: 0,
    });
    const srcJson = serializeLevel(src);
    const rect = rectFromCorners(20, 23, 25, 25);

    expect(countRegion(srcJson, rect).tiles).toBeGreaterThan(0);
    const clip = copyRegion(srcJson, rect);
    expect(clip.customTiles && clip.customTiles.length).toBeGreaterThan(0);
    expect(clip.planeA).toBeDefined();
    expect(clip.planeB).toBeDefined();
    expect(clip.fg).toBeDefined();
    expect(clip.switchers?.length).toBe(1);

    // Incolla su un livello bersaglio che usa già gli id dinamici 32..34 con altre maschere.
    const dst = createBlankCustomLevel();
    for (let k = 0; k < 3; k++) {
      const m = new Uint8Array(256);
      m[k] = 1;
      const cid = dst.terrain.registry.registerCustomTile(m, 11 + k, 'dirt_full');
      dst.terrain.setTile(2 + k, 20, cid, 'solid');
    }
    const dstJson = serializeLevel(dst);
    const placed = pasteRegion(dstJson, clip, 40, 23);
    expect(placed).toEqual({ tx: 40, ty: 23, w: 6, h: 3 });

    const rebuilt = deserializeLevel(dstJson);
    expect(rebuilt.terrain.getTileDefAt(2, 20, 0).angle).toBe(11);
    expect(rebuilt.terrain.getLayerTileId(40, 23, 'planeA')).toBe(TILE.GRASS_FLAT);
    expect(rebuilt.terrain.getLayerTileId(41, 23, 'planeB')).toBe(TILE.CHECKERED_WALL);
    expect(rebuilt.terrain.getLayerTileId(42, 23, 'fg')).toBe(TILE.DIRT_FULL);
    expect(rebuilt.terrain.getManualSwitchers()).toMatchObject([
      { x: 40 * TILE_SIZE, y: 23 * TILE_SIZE, targetLayerRight: 1, targetLayerLeft: 0 },
    ]);

    // Sposta la zona nel livello sorgente: strati A/B/FG e switcher si spostano insieme
    const moved = moveRegion(srcJson, rect, 10, 0)!;
    expect(moved).toEqual({ tx: 30, ty: 23, w: 6, h: 3 });
    const movedLvl = deserializeLevel(srcJson);
    expect(movedLvl.terrain.getLayerTileId(20, 23, 'planeA')).toBe(TILE.EMPTY);
    expect(movedLvl.terrain.getLayerTileId(30, 23, 'planeA')).toBe(TILE.GRASS_FLAT);
    expect(movedLvl.terrain.getManualSwitchers()[0].x).toBe(30 * TILE_SIZE);

    // Svuotando la nuova zona spariscono anche planeARuns, planeBRuns, fgRuns, switchers e customTiles orfane
    clearRegion(srcJson, moved);
    expect(srcJson.planeARuns).toBeUndefined();
    expect(srcJson.planeBRuns).toBeUndefined();
    expect(srcJson.fgRuns).toBeUndefined();
    expect(srcJson.switchers).toBeUndefined();
    expect(srcJson.customTiles).toBeUndefined();
  });

  it('rispetta LEVEL_LIMITS.maxSwitchers e isClipEmpty riconosce copie con soli strati A/B o switcher', () => {
    const json = sample();
    json.switchers = Array.from({ length: LEVEL_LIMITS.maxSwitchers }, (_, i) => ({
      x: i * 8,
      y: 100,
      w: 16,
      h: 32,
      targetLayerRight: 1 as const,
      targetLayerLeft: 0 as const,
    }));
    const clip = {
      w: 2,
      h: 2,
      solid: [0, 0, 0, 0],
      switchers: [{ x: 0, y: 0, w: 16, h: 32, targetLayerRight: 1 as const, targetLayerLeft: 0 as const }],
      objects: {},
      loops: [],
    };
    expect(isClipEmpty(clip)).toBe(false);
    const report: PasteReport = { dropped: 0, outside: 0 };
    pasteRegion(json, clip, 10, 10, report);
    expect(report.dropped).toBe(1);
    expect(json.switchers.length).toBe(LEVEL_LIMITS.maxSwitchers);
  });
});

describe('Editor: angolo dritto (segnalato) sulle tile di una zona (Milestone 9, blocco 5)', () => {
  const T = TILE_SIZE;
  const ZONE = { tx: 39, ty: 24, w: 6, h: 4 };
  /** Livello vuoto con una rampa di 45° (una dritta e una capovolta) e una piattaforma nella zona. */
  function ramp() {
    const level = createBlankCustomLevel();
    level.terrain.setTile(40, 25, TILE.SLOPE_45_UP);
    level.terrain.setTile(42, 25, flipTileId(TILE.SLOPE_45_UP, false, true), 'planeA');
    level.terrain.setTile(43, 24, TILE.PLATFORM_GRASS);
    return level;
  }

  it('mette il segno solo sulle tile sagomate: il sensore dà l\'angolo cardinale, la sagoma non cambia; di nuovo lo toglie', () => {
    const level = ramp();
    const t = level.terrain;
    const plain = serializeLevel(level);
    const floor = () => t.castSensor(40 * T + 12, 25 * T, SensorDir.DOWN, 0);
    const wall = () => t.castSensor(40 * T + 2, 25 * T + 12, SensorDir.RIGHT, 0);
    expect(floor().angle).toBe(32);
    const distance = floor().distance;
    expect(toggleRegionFlag(t, ZONE)).toEqual({ flagged: true, tiles: 2 });
    expect(floor()).toMatchObject({ angle: 0, distance, flagged: true });
    expect(wall()).toMatchObject({ angle: 64, flagged: true });
    expect(flaggedTilesInRegion(t, ZONE)).toEqual([{ tx: 40, ty: 25 }, { tx: 42, ty: 25 }]);
    // fuori dalla zona niente, e la piattaforma e i blocchi pieni restano quelli di prima
    expect(t.solid[24 * t.width + 43]).toBe(TILE.PLATFORM_GRASS);
    expect(t.solid[26 * t.width + 40]).toBe(createBlankCustomLevel().terrain.solid[26 * t.width + 40]);
    // si salva e si rilegge
    const back = deserializeLevel(sanitizeLevelJSON(JSON.parse(JSON.stringify(serializeLevel(level))))!);
    expect(back.terrain.castSensor(40 * T + 12, 25 * T, SensorDir.DOWN, 0)).toMatchObject({ angle: 0, flagged: true });
    // tolto: le tile tornano quelle di serie, il livello si salva identico a prima
    expect(toggleRegionFlag(t, ZONE)).toEqual({ flagged: false, tiles: 2 });
    expect(floor().angle).toBe(32);
    expect(serializeLevel(level)).toEqual(plain);
  });

  it('se il livello finirebbe oltre il numero di tile su misura che si salvano, non cambia niente e lo dice', () => {
    const level = createBlankCustomLevel();
    const t = level.terrain;
    const half = LEVEL_LIMITS.maxCustomTiles / 2 + 1;
    for (let i = 0; i < half; i++) {
      const mask = new Uint8Array(256);
      for (let b = 0; b < 12; b++) mask[b] = (i >> b) & 1;
      mask[255] = 1;
      const id = t.registry.registerCustomTile(mask, 32, 'grass_slope', false, false);
      t.setTile(i % 50, Math.floor(i / 50), id);
      t.setTile(100 + (i % 50), Math.floor(i / 50), id);
    }
    const before = Array.from(t.solid);
    expect(toggleRegionFlag(t, { tx: 0, ty: 0, w: 50, h: 22 })).toEqual({ flagged: true, tiles: 0, full: true });
    expect(Array.from(t.solid)).toEqual(before);
    expect(toggleRegionFlag(t, { tx: 0, ty: 0, w: 50, h: 1 })).toEqual({ flagged: true, tiles: 50 });
    expect(sanitizeLevelJSON(serializeLevel(level))!.customTiles).toHaveLength(half + 50);
  });

  it('con una zona mista completa il segno; senza tile sagomate non fa niente; i loop non si toccano', () => {
    const level = ramp();
    const t = level.terrain;
    toggleRegionFlag(t, { tx: 40, ty: 25, w: 1, h: 1 });
    expect(toggleRegionFlag(t, ZONE)).toEqual({ flagged: true, tiles: 1 });
    expect(toggleRegionFlag(t, { tx: 0, ty: 0, w: 10, h: 40 })).toMatchObject({ tiles: 0 });
    // una zona oltre il bordo non dà errori
    expect(toggleRegionFlag(t, { tx: t.width - 1, ty: t.height - 1, w: 5, h: 5 })).toMatchObject({ tiles: 0 });
    const loop = createBlankCustomLevel();
    loop.terrain.stampLoop(60, 26, 7);
    const before = [Array.from(loop.terrain.planeA), Array.from(loop.terrain.planeB)];
    toggleRegionFlag(loop.terrain, { tx: 45, ty: 5, w: 30, h: 20 });
    expect([Array.from(loop.terrain.planeA), Array.from(loop.terrain.planeB)]).toEqual(before);
  });
});
