import { describe, expect, it } from 'vitest';
import {
  CollisionMode,
  LOOP_RADIUS_MAX,
  LOOP_RADIUS_MIN,
  Player,
  SensorDir,
  TILE,
  TILE_BASE_MASK,
  TILE_FLIP_H,
  TILE_FLIP_V,
  TILE_SIZE,
  TerrainMap,
  TileRegistry,
  decodeTileMask,
  encodeTileMask,
  flipTileId,
} from '../src/engine';
import { LevelObjects } from '../src/game/objects';
import { LevelData } from '../src/game/levelEmeraldCoast';
import { buildEmeraldCoastAct1 } from '../src/game/levelEmeraldCoastAct1';
import { deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { decodeLevelFromShareCode, encodeLevelToShareCode, resizeLevelWidth } from '../src/game/levelShare';
import { LEVEL_LIMITS, sanitizeLevelJSON } from '../src/game/levelValidation';
import { toggleRegionFlag } from '../src/game/editorRegion';
import { NO_INPUT } from './kit';

const keys = (overrides: Partial<typeof NO_INPUT> = {}) => ({ ...NO_INPUT, ...overrides });

function flatTerrain(w = 120, h = 44, floorTy = 30): TerrainMap {
  const t = new TerrainMap(w, h);
  for (let tx = 0; tx < w; tx++) {
    t.setTile(tx, floorTy, TILE.GRASS_FLAT, 'solid');
    for (let ty = floorTy + 1; ty < h; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  }
  return t;
}

function wrapLevel(terrain: TerrainMap, loops: LevelData['loops'] = []): LevelData {
  return {
    name: 'TERRAIN TEST',
    zoneName: 'TERRAIN TEST',
    actNumber: 1,
    biome: 'emerald',
    theme: 'morning',
    terrain,
    objects: new LevelObjects(),
    loops,
    spawnX: 64,
    spawnY: 30 * TILE_SIZE - 22,
  };
}

function makePlayerOnFloor(x: number, floorTy: number): Player {
  const p = new Player(x, floorTy * TILE_SIZE - 19);
  p.grounded = true;
  p.mode = CollisionMode.FLOOR;
  p.angle = 0;
  return p;
}

describe('Maschere esadecimali e registro tile custom', () => {
  it('codifica e decodifica una maschera 16×16 in 64 cifre hex senza perdita', () => {
    const m = new Uint8Array(256);
    // Diagonale + pixel agli angoli (bit 15 = x=0, bit 0 = x=15)
    for (let i = 0; i < 16; i++) m[i * 16 + i] = 1;
    m[0 * 16 + 15] = 1;
    m[15 * 16 + 0] = 1;

    const hex = encodeTileMask(m);
    expect(hex).toHaveLength(64);
    expect(hex.slice(0, 4)).toBe('8001'); // riga 0: x=0 e x=15
    expect(hex.slice(60, 64)).toBe('8001'); // riga 15: x=0 e x=15

    const decoded = decodeTileMask(hex);
    expect(decoded).not.toBeNull();
    expect(Array.from(decoded!)).toEqual(Array.from(m));

    expect(decodeTileMask('1234')).toBeNull();
    expect(decodeTileMask('z'.repeat(64))).toBeNull();
  });

  it('deduplica per solidità e non sovrascrive mai gli id caricati da JSON', () => {
    const r = new TileRegistry();
    const full = new Uint8Array(256).fill(1);
    const idSolid = r.registerCustomTile(full, 0, 'loop_curve', false, true, 'solid');
    const idLrb = r.registerCustomTile(full, 0, 'loop_curve', false, true, 'lrb_only');
    const idLrbDup = r.registerCustomTile(full, 0, 'loop_curve', false, true, 'lrb_only');
    expect(idSolid).not.toBe(idLrb);
    expect(idLrbDup).toBe(idLrb);

    // Registrazione a id esplicito alto: il contatore dinamico avanza oltre
    r.registerCustomTileWithId(120, full, 16, 'grass_slope', false, false, 'lrb_only');
    const nextId = r.registerCustomTile(new Uint8Array(256).fill(1), 24, 'grass_slope', false, false, 'solid');
    expect(nextId).toBeGreaterThan(120);
    expect(r.get(120).kind).toBe('lrb_only');
    expect(r.get(120).angle).toBe(16);
  });
});

describe('Terzo tipo di solidità SPG (lrb_only)', () => {
  it('ignora i sensori verso il basso ma ferma soffitto e muri, anche capovolta', () => {
    const t = new TerrainMap(12, 12);
    const full = new Uint8Array(256).fill(1);
    const lrbId = t.registry.registerCustomTile(full, 0, 'checkered_wall', false, true, 'lrb_only');
    t.setTile(5, 5, lrbId, 'solid');

    // Sensore verso il basso: passa attraverso
    expect(t.castSensor(5 * TILE_SIZE + 8, 5 * TILE_SIZE + 2, SensorDir.DOWN, 0, false).found).toBe(false);
    // Sensori su, sinistra, destra: solidi
    expect(t.castSensor(5 * TILE_SIZE + 8, 5 * TILE_SIZE + 14, SensorDir.UP, 0, true).found).toBe(true);
    expect(t.castSensor(5 * TILE_SIZE + 2, 5 * TILE_SIZE + 8, SensorDir.RIGHT, 0, true).found).toBe(true);
    expect(t.castSensor(5 * TILE_SIZE + 14, 5 * TILE_SIZE + 8, SensorDir.LEFT, 0, true).found).toBe(true);

    // Capovolta in verticale: mantiene lrb_only e capovolge maschera e angolo
    const slopeMask = new Uint8Array(256);
    for (let x = 0; x < 16; x++) {
      for (let y = 15 - x; y < 16; y++) slopeMask[y * 16 + x] = 1;
    }
    const lrbSlope = t.registry.registerCustomTile(slopeMask, 32, 'grass_slope', false, false, 'lrb_only');
    const flipped = t.registry.get(flipTileId(lrbSlope, false, true));
    expect(flipped.kind).toBe('lrb_only');
    expect(flipped.angle).toBe(96); // 128 - 32
    expect(flipped.heightFromTop[15]).toBe(16);
  });

  it('l\'eroe attraversa una tile lrb_only dall\'alto senza spostamenti laterali, ma sbatte contro muro e soffitto', () => {
    const t = flatTerrain(28, 24, 18);
    const full = new Uint8Array(256).fill(1);
    const lrbId = t.registry.registerCustomTile(full, 0, 'checkered_wall', false, true, 'lrb_only');
    // Mensola lrb_only a riga 14 (4 tile sopra il pavimento)
    for (let tx = 4; tx <= 10; tx++) t.setTile(tx, 14, lrbId, 'solid');

    // 1. Cadendo dall'alto si attraversa la mensola esattamente alla stessa X e si atterra sul pavimento a riga 18
    const startX = 7 * TILE_SIZE;
    const dropper = new Player(startX, 11 * TILE_SIZE);
    dropper.grounded = false;
    for (let f = 0; f < 90; f++) dropper.step(keys(), t);
    expect(dropper.grounded).toBe(true);
    expect(dropper.x).toBe(startX);
    expect(dropper.y).toBeCloseTo(18 * TILE_SIZE - dropper.heightRadius, 0);

    // 1b. Botola lrb_only incassata fra due muri solidi (tx=17 solido, tx=18..19 lrb_only, tx=20 solido): cade dritto nel pozzo
    for (let ty = 12; ty < 18; ty++) {
      t.setTile(17, ty, TILE.DIRT_FULL, 'solid');
      t.setTile(20, ty, TILE.DIRT_FULL, 'solid');
    }
    t.setTile(18, 14, lrbId, 'solid');
    t.setTile(19, 14, lrbId, 'solid');
    const trapDrop = new Player(19 * TILE_SIZE, 11 * TILE_SIZE);
    trapDrop.grounded = false;
    for (let f = 0; f < 90; f++) trapDrop.step(keys(), t);
    expect(trapDrop.grounded).toBe(true);
    expect(trapDrop.x).toBe(19 * TILE_SIZE);
    expect(trapDrop.y).toBeCloseTo(18 * TILE_SIZE - trapDrop.heightRadius, 0);

    // 2. Saltando dal pavimento sotto la mensola si urta il soffitto lrb_only
    const jumper = makePlayerOnFloor(7 * TILE_SIZE, 18);
    let minY = jumper.y;
    jumper.step(keys({ jumpHeld: true, jumpPressed: true }), t);
    for (let f = 0; f < 30; f++) {
      jumper.step(keys({ jumpHeld: true }), t);
      minY = Math.min(minY, jumper.y);
    }
    // Il soffitto è a 15 * 16 = 240: il centro dell'eroe non sale oltre ~240 + heightRadius
    expect(minY).toBeGreaterThanOrEqual(15 * TILE_SIZE + 10);

    // 3. Correndo di lato contro una parete lrb_only (sia a terra sia in aria) ci si ferma contro il muro
    for (let ty = 15; ty <= 17; ty++) t.setTile(14, ty, lrbId, 'solid');
    const runner = makePlayerOnFloor(10 * TILE_SIZE, 18);
    runner.gsp = 5;
    for (let f = 0; f < 40; f++) runner.step(keys({ right: true }), t);
    expect(runner.x).toBeLessThan(14 * TILE_SIZE);

    const airHit = new Player(12 * TILE_SIZE, 16 * TILE_SIZE);
    airHit.grounded = false;
    airHit.xsp = 6;
    airHit.ysp = 0;
    for (let f = 0; f < 15; f++) airHit.step(keys({ right: true }), t);
    expect(airHit.x).toBeLessThan(14 * TILE_SIZE);
  });
});

describe('Generatori di terreno: curve, quarter-pipe, half-pipe, rampe e loop multi-misura', () => {
  it('stampCurve supporta raggi qualsiasi (anche non multipli di 16) e tutti gli orientamenti', () => {
    const t = new TerrainMap(40, 30);
    // Raggio non multiplo di 16: 40 px (2,5 tile). Con triangolo 3-4-5 (32²+24²=40²) l'arco passa da (5,12) e (6,11), mentre (6,12) è pieno.
    t.stampCurve({ tx: 4, ty: 10, radiusPx: 40, corner: 'concave_br', backingTiles: 1, hasGrassTop: true });
    // Controlla che i blocchi interni pieni siano segnalati (riuso DIRT_FULL / GRASS_FLAT)
    expect(t.solid[10 * t.width + 7]).toBe(TILE.GRASS_FLAT);
    expect(t.solid[12 * t.width + 7]).toBe(TILE.DIRT_FULL);
    expect(t.solid[12 * t.width + 6]).toBe(TILE.DIRT_FULL);
    const lowerArc = t.getTileDefAt(5, 12, 0);
    const upperArc = t.getTileDefAt(6, 11, 0);
    expect(lowerArc.kind).toBe('solid');
    expect(upperArc.kind).toBe('solid');
    expect(lowerArc.angle).toBeGreaterThan(10);
    expect(lowerArc.angle).toBeLessThan(upperArc.angle);
    expect(upperArc.angle).toBeLessThan(64);

    // Curva convessa (collina in discesa a destra) di raggio 50 px
    t.stampCurve({ tx: 16, ty: 10, radiusPx: 50, corner: 'convex_bl', hasGrassTop: true });
    const crestDown = t.getTileDefAt(18, 11, 0);
    expect(crestDown.kind).toBe('solid');
    expect(crestDown.angle).toBeGreaterThan(192); // discesa verso destra (200..255)
  });

  it.each([
    { dir: 'right' as const, radiusPx: 48 },
    { dir: 'right' as const, radiusPx: 64 },
    { dir: 'right' as const, radiusPx: 96 },
    { dir: 'left' as const, radiusPx: 64 },
  ])('quarter-pipe $dir raggio $radiusPx px: l\'eroe risale in verticale e si lancia in alto', ({ dir, radiusPx }) => {
    const floorTy = 30;
    const t = flatTerrain(80, 40, floorTy);
    const startTx = dir === 'right' ? 35 : 40;
    t.stampQuarterPipe(startTx, floorTy, radiusPx, dir, { hasGrassTop: true });

    const startX = dir === 'right' ? (startTx - 10) * TILE_SIZE : (startTx + 11) * TILE_SIZE;
    const p = makePlayerOnFloor(startX, floorTy);
    p.gsp = dir === 'right' ? 10 : -10;

    let minY = p.y;
    let sawWallMode = false;
    let launchedUp = false;
    for (let f = 0; f < 100; f++) {
      p.step(keys(dir === 'right' ? { right: true } : { left: true }), t);
      minY = Math.min(minY, p.y);
      if (p.mode === (dir === 'right' ? CollisionMode.RIGHT_WALL : CollisionMode.LEFT_WALL)) sawWallMode = true;
      if (!p.grounded && p.ysp < -4) launchedUp = true;
    }

    const lipY = floorTy * TILE_SIZE - Math.ceil(radiusPx / TILE_SIZE) * TILE_SIZE;
    expect(sawWallMode).toBe(true);
    expect(launchedUp).toBe(true);
    expect(minY).toBeLessThan(lipY - 40);

    // Atterrando sulla cima piatta della spalla del quarter-pipe si atterra in piano (angolo 0)
    const spanTiles = Math.ceil(radiusPx / TILE_SIZE);
    const backingTx = dir === 'right' ? startTx + spanTiles : startTx - spanTiles;
    const lander = new Player(backingTx * TILE_SIZE + 8, lipY - 40);
    lander.grounded = false;
    for (let f = 0; f < 60; f++) lander.step(keys(), t);
    expect(lander.grounded).toBe(true);
    expect(lander.angle).toBe(0);
  });

  it.each([
    { dir: 'right' as const, radiusPx: 72 },
    { dir: 'left' as const, radiusPx: 72 },
    { dir: 'right' as const, radiusPx: 64 },
    { dir: 'left' as const, radiusPx: 56 },
  ])('labbro sopra un quarter-pipe $dir di raggio $radiusPx: di lato è un muro, in cima un piano, anche a metà tile', ({ dir, radiusPx }) => {
    const floorTy = 30;
    const t = flatTerrain(80, 40, floorTy);
    const startTx = 40;
    t.stampQuarterPipe(startTx, floorTy, radiusPx, dir, { lipTiles: 2 });
    const span = Math.ceil(radiusPx / TILE_SIZE);
    const topY = (floorTy - span - 2) * TILE_SIZE;
    // la faccia verticale: a `radiusPx` dal bordo del blocco, dal lato della curva
    const x0 = dir === 'right' ? startTx * TILE_SIZE : (startTx + 1) * TILE_SIZE;
    const wallX = dir === 'right' ? x0 + radiusPx : x0 - radiusPx;
    const into = dir === 'right' ? 1 : -1;
    const side = t.castSensor(wallX - into * 6, topY + 20, dir === 'right' ? SensorDir.RIGHT : SensorDir.LEFT, 0);
    expect(side.found).toBe(true);
    expect(side.distance).toBeCloseTo(6, 5);
    expect(side.angle).toBe(dir === 'right' ? 64 : 192);
    // il blocco finisce una tile dopo la curva
    for (let dx = 1; dx < span * TILE_SIZE - radiusPx + 16; dx += 3) {
      const top = t.castSensor(wallX + into * dx, topY - 8, SensorDir.DOWN, 0);
      expect(top.found, `${dx}`).toBe(true);
      expect(top.angle, `${dx} px dentro il labbro`).toBe(0);
    }
    // tolto il segno dall'editor (che lo toglie anche al labbro) di lato resta un muro, non un pavimento
    const bare = flatTerrain(80, 40, floorTy);
    bare.stampQuarterPipe(startTx, floorTy, radiusPx, dir, { lipTiles: 2 });
    const all = { tx: 30, ty: 0, w: 30, h: floorTy };
    expect(toggleRegionFlag(bare, all).flagged).toBe(true);
    expect(toggleRegionFlag(bare, all).flagged).toBe(false);
    expect(bare.castSensor(wallX - into * 6, topY + 20, dir === 'right' ? SensorDir.RIGHT : SensorDir.LEFT, 0)).toMatchObject({
      found: true,
      angle: dir === 'right' ? 64 : 192,
    });
    // e chi cade sul labbro segnato resta in piedi
    const p = new Player(wallX + into * 5, topY - 60);
    p.grounded = false;
    for (let f = 0; f < 40; f++) p.step(keys(), t);
    expect(p.grounded).toBe(true);
    expect(p.angle).toBe(0);
    expect(p.y + p.heightRadius).toBeCloseTo(topY, 5);
  });

  it('half-pipe: l\'eroe risale da un lato, scende nella conca e risale dal lato opposto', () => {
    const floorTy = 30;
    const t = new TerrainMap(80, 40);
    t.stampHalfPipe(40, floorTy, 64, 4, { hasGrassTop: true, lipTiles: 1 });

    // Parte al centro della conca a velocità moderata: risale a destra, ricade e risale a sinistra
    const p = makePlayerOnFloor(40 * TILE_SIZE, floorTy);
    p.gsp = 7.5;
    let climbedRight = false;
    let climbedLeft = false;
    for (let f = 0; f < 160; f++) {
      p.step(keys(), t);
      if (p.x > 42 * TILE_SIZE && p.y < floorTy * TILE_SIZE - 40) climbedRight = true;
      if (climbedRight && p.x < 38 * TILE_SIZE && p.y < floorTy * TILE_SIZE - 40) climbedLeft = true;
    }
    expect(climbedRight).toBe(true);
    expect(climbedLeft).toBe(true);
  });

  it.each([
    { dir: 'right' as const, w: 4, h: 2 },
    { dir: 'right' as const, w: 6, h: 3 },
    { dir: 'left' as const, w: 5, h: 2 },
  ])('rampa di lancio $dir ${w}×${h}: transizione dolce dal pavimento e lancio diagonale', ({ dir, w, h }) => {
    const floorTy = 30;
    const t = flatTerrain(80, 40, floorTy);
    const startTx = dir === 'right' ? 30 : 45;
    t.stampLaunchRamp(startTx, floorTy, w, h, dir);

    const startX = dir === 'right' ? (startTx - 8) * TILE_SIZE : (startTx + 9) * TILE_SIZE;
    const p = makePlayerOnFloor(startX, floorTy);
    p.gsp = dir === 'right' ? 9.5 : -9.5;

    let minY = p.y;
    let maxAirVx = 0;
    let minAirVy = 0;
    for (let f = 0; f < 90; f++) {
      p.step(keys(dir === 'right' ? { right: true } : { left: true }), t);
      minY = Math.min(minY, p.y);
      if (!p.grounded) {
        maxAirVx = Math.max(maxAirVx, Math.abs(p.xsp));
        minAirVy = Math.min(minAirVy, p.ysp);
      }
    }

    const rampTopY = (floorTy - h) * TILE_SIZE;
    expect(minAirVy).toBeLessThan(-3.5);
    expect(maxAirVx).toBeGreaterThan(4.5);
    expect(minY).toBeLessThan(rampTopY - 32);
  });

  it.each([5, 6, 8, 10, 12, 16])('loop 360° di raggio %i tile: attraversamento completo da A a B e uscita in piano', (rad) => {
    const floorTy = rad >= 14 ? 54 : 44;
    const centerTx = rad >= 14 ? 60 : 45;
    const t = flatTerrain(rad >= 14 ? 140 : 110, floorTy + 8, floorTy);
    t.stampLoop(centerTx, floorTy, rad);

    // Per loop grandi (rad=16) la spalla esterna deve arrivare dolcemente al pavimento senza tagliarsi in un muro verticale
    if (rad === 16) {
      expect(t.getLayerTileId(centerTx + 21, floorTy - 1, 'planeA')).not.toBe(TILE.EMPTY);
      expect(t.getLayerTileId(centerTx - 22, floorTy - 1, 'planeB')).not.toBe(TILE.EMPTY);
    }

    const startX = (centerTx - rad - 14) * TILE_SIZE;
    const p = makePlayerOnFloor(startX, floorTy);
    p.gsp = rad >= 14 ? 14 : 12;

    let sawRightWall = false;
    let sawCeiling = false;
    let sawLeftWall = false;
    let sawLayerB = false;
    const exitX = (centerTx + rad + 10) * TILE_SIZE;

    for (let f = 0; f < 320; f++) {
      p.step(keys({ right: true }), t);
      if (p.mode === CollisionMode.RIGHT_WALL) sawRightWall = true;
      if (p.mode === CollisionMode.CEILING) sawCeiling = true;
      if (p.mode === CollisionMode.LEFT_WALL) sawLeftWall = true;
      if (p.layer === 1) sawLayerB = true;
      if (p.x >= exitX && p.grounded && p.mode === CollisionMode.FLOOR) break;
    }

    expect(sawRightWall).toBe(true);
    expect(sawCeiling).toBe(true);
    expect(sawLeftWall).toBe(true);
    expect(sawLayerB).toBe(true);
    expect(p.x).toBeGreaterThanOrEqual(exitX);
    expect(p.layer).toBe(0); // tornato su Plane A dopo il cambio di uscita
  });
});

describe('Strati A/B e cambi di strato posabili a mano', () => {
  it('incrocio manuale A/B con cambio orizzontale, verticale e incondizionato (mode: set)', () => {
    const floorTy = 26;
    const t = flatTerrain(50, 34, floorTy);

    // Muro solido solo sul piano A (colonna 15) e pavimento alto solo sul piano B (colonne 12..22, riga 22)
    for (let ty = 22; ty < floorTy; ty++) t.setTile(15, ty, TILE.DIRT_FULL, 'planeA');
    for (let tx = 12; tx <= 22; tx++) t.setTile(tx, 22, TILE.GRASS_FLAT, 'planeB');

    // Cambio di strato orizzontale prima del muro: verso destra passa a B (1), verso sinistra torna ad A (0)
    t.addPlaneSwitcher({
      x: 11 * TILE_SIZE,
      y: 20 * TILE_SIZE,
      w: 16,
      h: 96,
      targetLayerRight: 1,
      targetLayerLeft: 0,
    });

    // 1. Correndo a destra attraversa lo switcher -> passa sul piano B e oltrepassa il muro sul piano A
    const p = makePlayerOnFloor(8 * TILE_SIZE, floorTy);
    p.gsp = 6;
    for (let f = 0; f < 50; f++) p.step(keys({ right: true }), t);
    expect(p.layer).toBe(1);
    expect(p.x).toBeGreaterThan(17 * TILE_SIZE);

    // 2. Tornando a sinistra attraversa lo switcher al contrario -> torna sul piano A
    p.gsp = -6;
    for (let f = 0; f < 60; f++) p.step(keys({ left: true }), t);
    expect(p.layer).toBe(0);
    expect(p.x).toBeLessThan(10 * TILE_SIZE);

    // 3. Cambio verticale (axis: 'y'): salendo passa a B, scendendo torna ad A
    const tv = flatTerrain(24, 24, 18);
    tv.addPlaneSwitcher({
      x: 8 * TILE_SIZE,
      y: 13 * TILE_SIZE,
      w: 64,
      h: 32,
      targetLayerRight: 0,
      targetLayerLeft: 1,
      axis: 'y',
      targetLayerDown: 0,
      targetLayerUp: 1,
    });
    const pv = makePlayerOnFloor(10 * TILE_SIZE, 18);
    pv.step(keys({ jumpHeld: true, jumpPressed: true }), tv);
    let switchedUp = false;
    for (let f = 0; f < 50; f++) {
      pv.step(keys({ jumpHeld: true }), tv);
      if (pv.ysp < 0 && pv.layer === 1) switchedUp = true;
    }
    expect(switchedUp).toBe(true);
    expect(pv.layer).toBe(0); // ricadendo attraverso lo stesso switcher è tornato ad A

    // 4. Cambio incondizionato (mode: 'set'): funziona anche da fermo / in caduta pura
    const ts = flatTerrain(20, 20, 16);
    ts.addPlaneSwitcher({
      x: 6 * TILE_SIZE,
      y: 10 * TILE_SIZE,
      w: 48,
      h: 48,
      targetLayerRight: 1,
      targetLayerLeft: 0,
      mode: 'set',
    });
    const ps = new Player(7 * TILE_SIZE, 9 * TILE_SIZE);
    ps.grounded = false;
    for (let f = 0; f < 25; f++) ps.step(keys(), ts);
    expect(ps.layer).toBe(1);
  });

  it('clearLoops e stampLoop conservano strati A/B e switcher manuali anche dove si sovrappongono al loop', () => {
    const t = flatTerrain(60, 40, 30);
    t.setTile(5, 25, TILE.GRASS_FLAT, 'planeA');
    t.setTile(6, 25, TILE.DIRT_FULL, 'planeB');
    t.setTile(7, 25, TILE.GRASS_FLAT, 'fg');
    // Tile manuale proprio dentro l'area che il loop di centro 30 toccherebbe su planeA
    t.setTile(30, 16, TILE.CHECKERED_WALL, 'planeA');
    t.addPlaneSwitcher({ x: 80, y: 360, w: 16, h: 64, targetLayerRight: 1, targetLayerLeft: 0 });

    t.stampLoop(30, 30, 8);
    expect(t.switchers.length).toBe(4); // 1 manuale + 3 del loop
    expect(t.getLayerTileId(30, 16, 'planeA')).toBe(TILE.CHECKERED_WALL);
    expect(t.isLoopOwned(30, 16, 'planeA')).toBe(false);

    t.clearLoops();
    expect(t.switchers.length).toBe(1);
    expect(t.getLayerTileId(5, 25, 'planeA')).toBe(TILE.GRASS_FLAT);
    expect(t.getLayerTileId(6, 25, 'planeB')).toBe(TILE.DIRT_FULL);
    expect(t.getLayerTileId(7, 25, 'fg')).toBe(TILE.GRASS_FLAT);
    expect(t.getLayerTileId(30, 16, 'planeA')).toBe(TILE.CHECKERED_WALL);
    // Le tile del loop non sovrapposte invece sono state ripulite
    expect(t.getLayerTileId(37, 25, 'planeA')).toBe(TILE.EMPTY);
  });
});

describe('Formato SonicLevelJSON, validazione e ridimensionamento con tile custom e strati A/B', () => {
  it('round-trip completo (JSON, sanitize, #level= e resize) di tile custom, lrb_only, curve, strati A/B, switcher e loop di raggio 6', async () => {
    const t = flatTerrain(80, 44, 30);
    // 1. Tile custom lrb_only (anche capovolta!)
    const halfMask = new Uint8Array(256);
    for (let y = 0; y < 16; y++) for (let x = 8; x < 16; x++) halfMask[y * 16 + x] = 1;
    const customLrb = t.registry.registerCustomTile(halfMask, 64, 'checkered_wall', false, false, 'lrb_only');
    t.setTile(10, 26, customLrb, 'solid');
    t.setTile(12, 26, flipTileId(customLrb, true, true), 'solid');

    // 2. Rampa di lancio sul terreno solido + quarter-pipe su planeB
    t.stampLaunchRamp(16, 30, 4, 2, 'right');
    t.stampQuarterPipe(24, 30, 48, 'right', { target: 'planeB', hasGrassTop: true });
    t.setTile(8, 25, TILE.GRASS_FLAT, 'planeA');
    t.setTile(9, 25, TILE.DIRT_FULL, 'fg');
    t.addPlaneSwitcher({
      x: 20 * TILE_SIZE,
      y: 26 * TILE_SIZE,
      w: 16,
      h: 64,
      targetLayerRight: 1,
      targetLayerLeft: 0,
      axis: 'y',
      targetLayerDown: 0,
      targetLayerUp: 1,
      groundedOnly: true,
    });

    // 3. Loop piccolo di raggio 6
    const loops = [{ centerTx: 55, bottomFloorTy: 30, radiusTiles: 6 }];
    t.stampLoop(55, 30, 6);

    const level = wrapLevel(t, loops);
    const json1 = serializeLevel(level);
    expect(json1.customTiles?.length).toBeGreaterThan(0);
    expect(json1.planeARuns?.length).toBeGreaterThan(0);
    expect(json1.planeBRuns?.length).toBeGreaterThan(0);
    expect(json1.fgRuns?.length).toBeGreaterThan(0);
    expect(json1.switchers).toHaveLength(1);
    expect(json1.loops[0].radiusTiles).toBe(6);

    // Sanitize lascia tutto intatto
    const clean = sanitizeLevelJSON(json1);
    expect(clean).not.toBeNull();
    const restored = deserializeLevel(clean!);
    expect(restored.terrain.switchers).toHaveLength(4); // 3 del loop + 1 manuale, mai duplicati!
    expect(restored.terrain.getManualSwitchers()).toHaveLength(1);
    expect(restored.terrain.getTileDefAt(10, 26, 0).kind).toBe('lrb_only');
    expect(restored.terrain.getTileDefAt(12, 26, 0).kind).toBe('lrb_only');
    expect(restored.terrain.getTileDefAt(12, 26, 0).angle).toBe(192); // (128 + 64) & 255
    expect(restored.terrain.getLayerTileId(8, 25, 'planeA')).toBe(TILE.GRASS_FLAT);
    expect(restored.terrain.getLayerTileId(9, 25, 'fg')).toBe(TILE.DIRT_FULL);
    expect(restored.terrain.getTileDefAt(26, 29, 1).kind).toBe('solid'); // quarter-pipe su planeB

    // Secondo round-trip identico (idempotente)
    const json2 = serializeLevel(restored);
    expect(json2.customTiles).toEqual(json1.customTiles);
    expect(json2.switchers).toEqual(json1.switchers);
    expect(json2.planeARuns).toEqual(json1.planeARuns);
    expect(json2.planeBRuns).toEqual(json1.planeBRuns);
    expect(json2.fgRuns).toEqual(json1.fgRuns);

    // Share code #level=
    const code = await encodeLevelToShareCode(json1);
    const fromLinkJson = await decodeLevelFromShareCode(code);
    expect(fromLinkJson).not.toBeNull();
    const fromLink = deserializeLevel(fromLinkJson!);
    expect(fromLink.loops![0].radiusTiles).toBe(6);
    expect(fromLink.terrain.getTileDefAt(10, 26, 0).kind).toBe('lrb_only');
    expect(fromLink.terrain.getManualSwitchers()).toHaveLength(1);

    // Ridimensionamento mappa conserva tile custom, strati manuali e switcher dentro i limiti
    const resized = resizeLevelWidth(restored, 120);
    expect(resized.terrain.getTileDefAt(10, 26, 0).kind).toBe('lrb_only');
    expect(resized.terrain.getLayerTileId(8, 25, 'planeA')).toBe(TILE.GRASS_FLAT);
    expect(resized.terrain.getManualSwitchers()).toHaveLength(1);
    expect(resized.terrain.switchers).toHaveLength(4);
  });

  it('i livelli esistenti della campagna non emettono campi opzionali vuoti', () => {
    const act1 = buildEmeraldCoastAct1();
    const json = serializeLevel(act1);
    expect(json.customTiles).toBeUndefined();
    expect(json.planeARuns).toBeUndefined();
    expect(json.planeBRuns).toBeUndefined();
    expect(json.fgRuns).toBeUndefined();
    expect(json.switchers).toBeUndefined();
  });

  it('sanitizeLevelJSON scarta campi malformati e limita raggi, tile custom e switcher', () => {
    const base = serializeLevel(wrapLevel(flatTerrain(60, 40, 30)));
    expect(sanitizeLevelJSON({ ...base, customTiles: 'bad' })).toBeNull();
    expect(sanitizeLevelJSON({ ...base, switchers: 'bad' })).toBeNull();
    expect(sanitizeLevelJSON({ ...base, planeARuns: [[1.5, 2]] })).toBeNull();

    const fullHex = 'f'.repeat(64);
    const cleaned = sanitizeLevelJSON({
      ...base,
      loops: [
        { centerTx: 30, bottomFloorTy: 30, radiusTiles: 1 },
        { centerTx: 40, bottomFloorTy: 30, radiusTiles: 99 },
      ],
      customTiles: [
        { id: 5, angle: 0, mask: fullHex }, // id builtin: scartata
        { id: 40, angle: 32, mask: 'not-hex' }, // maschera invalida: scartata
        { id: 40, angle: 32, mask: fullHex, kind: 'lrb_only' }, // valida
        { id: 40, angle: 64, mask: fullHex }, // duplicata: scartata
      ],
      switchers: [
        { x: 100, y: 200, w: 1, h: 99999, targetLayerRight: 1, targetLayerLeft: 0 },
        { x: 'bad', y: 200, w: 16, h: 64, targetLayerRight: 0, targetLayerLeft: 0 },
      ],
    })!;

    expect(cleaned.loops.map((l) => l.radiusTiles)).toEqual([LOOP_RADIUS_MIN, LOOP_RADIUS_MAX]);
    expect(cleaned.customTiles).toEqual([{ id: 40, angle: 32, mask: fullHex, kind: 'lrb_only' }]);
    expect(cleaned.switchers).toHaveLength(1);
    expect(cleaned.switchers![0].w).toBe(LEVEL_LIMITS.switcherSize[0]);
    expect(cleaned.switchers![0].h).toBe(LEVEL_LIMITS.switcherSize[1]);
    expect(LEVEL_LIMITS.loopRadius).toEqual([LOOP_RADIUS_MIN, LOOP_RADIUS_MAX]);
    expect(TILE_BASE_MASK).toBe(0x3fff);
  });

  it('un JSON con tile custom all\'id massimo (16383) più un loop carica senza errori e riusa gli id liberi', () => {
    const base = serializeLevel(wrapLevel(flatTerrain(80, 44, 30)));
    const fullHex = 'f'.repeat(64);
    const cleaned = sanitizeLevelJSON({
      ...base,
      customTiles: [{ id: TILE_BASE_MASK, angle: 0, mask: fullHex, kind: 'lrb_only', flagged: true }],
      loops: [{ centerTx: 45, bottomFloorTy: 30, radiusTiles: 8 }],
    });
    expect(cleaned).not.toBeNull();
    const level = deserializeLevel(cleaned!);
    expect(level.terrain.registry.get(TILE_BASE_MASK).kind).toBe('lrb_only');
    expect(level.terrain.switchers).toHaveLength(3);
  });
});
