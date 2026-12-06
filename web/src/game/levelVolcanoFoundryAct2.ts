import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { EnemyObj, LevelObjects, MonitorKind } from './objects';

/** Resting lava surface of Act 2 (pits are never deeper than a jump: lower floors sit at ty 44). */
export const FOUNDRY2_LAVA_TY = 50;
/** Floor of the lower foundry, of the shaft bottom and of the boss arena. */
export const FOUNDRY2_FLOOR_TY = 44;

/** The escape shaft: interior columns, the one-way ledges inside it and the exit plateau. */
export const FOUNDRY2_SHAFT = {
  leftTx: 149,
  rightTx: 164,
  /** Lava starts rumbling once the hero passes this column (just past the tunnel). */
  triggerTx: 151,
  /** ...and sinks back once the hero reaches the exit plateau here. */
  stopTx: 167,
  /** Highest lava surface: one tile under the last-but-one ledge. */
  lavaTopTy: 21,
  exitTy: 12,
  ledges: [
    { tx0: 158, tx1: 163, ty: 40 },
    { tx0: 149, tx1: 154, ty: 36 },
    { tx0: 158, tx1: 164, ty: 32 },
    { tx0: 149, tx1: 154, ty: 28 },
    { tx0: 157, tx1: 162, ty: 24 },
    { tx0: 150, tx1: 155, ty: 20 },
    { tx0: 158, tx1: 164, ty: 16 },
  ],
} as const;

/**
 * Builds Zone 3 Act 2: "VOLCANO FOUNDRY ACT 2" — the furnace heart of the volcano.
 * - Lower foundry right above the magma: conveyor bridge, flame-jet corridor, Loop #1,
 *   a pit of moving steel platforms with a high catwalk shortcut
 * - "LA LAVA SALE!": past a low tunnel the ground rumbles and the lava climbs the escape
 *   shaft behind the hero; seven one-way ledges lead up to the exit plateau, then it drains
 * - Exit plateau (flame jets, secret spring ledge with the Giant Ring, treadmill booster),
 *   a long fast descent with Loop #2
 * - Finale: "EGGMOBILE VULCAN" — forge hammer that slams the floor, shockwave fireballs,
 *   ceiling rocks in phase 2 — 1-screen 424px arena lock, then the Animal Capsule
 */
export function buildVolcanoFoundryAct2(): LevelData {
  const W = 540; // 8640 px wide — expanded furnace heart!
  const H = 60; // 960 px tall
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();
  const T = TILE_SIZE;
  const FLOOR = FOUNDRY2_FLOOR_TY;

  const fillColumn = (tx: number, topTy: number, topTile: number = TILE.GRASS_FLAT) => {
    if (tx < 0 || tx >= W) return;
    terrain.setTile(tx, topTy, topTile, 'solid');
    for (let ty = topTy + 1; ty < H; ty++) {
      terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
  };
  const fillFlat = (startTx: number, endTx: number, surfaceTy: number) => {
    for (let tx = startTx; tx <= endTx; tx++) fillColumn(tx, surfaceTy, TILE.GRASS_FLAT);
  };
  const ledge = (tx0: number, tx1: number, ty: number) => {
    for (let tx = tx0; tx <= tx1; tx++) terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
  };
  const enemy = (kind: EnemyObj['kind'], x: number, y: number, vx: number, patrolRange: number) => {
    objects.enemies.push({ x, y, startX: x, startY: y, vx, patrolRange, kind, alive: true, phase: 0 });
  };
  const monitor = (tx: number, floorTy: number, kind: MonitorKind) => {
    objects.monitors.push({ x: tx * T + 8, y: floorTy * T, kind, broken: false });
  };
  const stack = (tx: number, floorTy: number) => {
    objects.scenery.push({ x: tx * T + 8, y: floorTy * T, kind: 'foundry_stack' });
  };
  const slopeDown45 = (fromTx: number, fromTy: number, toTy: number): number => {
    let tx = fromTx;
    for (let ty = fromTy; ty < toTy; ty++) fillColumn(tx++, ty, TILE.SLOPE_45_DOWN);
    return tx;
  };
  const slopeDown26 = (fromTx: number, fromTy: number, toTy: number): number => {
    let tx = fromTx;
    for (let ty = fromTy; ty < toTy; ty++) {
      fillColumn(tx++, ty, TILE.SLOPE_26_DOWN_A);
      fillColumn(tx++, ty, TILE.SLOPE_26_DOWN_B);
    }
    return tx;
  };

  objects.lavaLevelY = FOUNDRY2_LAVA_TY * T;

  // =========================================================================
  // SECTION 1: Into the furnace heart (tx 0..30) — the seamless Act 1 run lands here
  // =========================================================================
  fillFlat(0, 30, FLOOR);
  stack(4, FLOOR);
  stack(27, FLOOR);
  objects.addRingLine(160, FLOOR * T - 24, 6, 22, 0);
  enemy('motobug', 17 * T, FLOOR * T - 14, -0.9, 44);
  monitor(23, FLOOR, 'ring');

  // =========================================================================
  // SECTION 2: Conveyor bridge over the first magma pit (pit tx 31..42)
  // =========================================================================
  objects.addConveyor(592, FLOOR * T, 192, 2);
  objects.scenery.push({ x: 37 * T, y: 30 * T, kind: 'lavafall' });
  objects.addRingArc(592, FLOOR * T - 30, 48, -Math.PI * 0.85, -Math.PI * 0.15, 6);

  // =========================================================================
  // SECTION 3: Flame-jet corridor + first Starpost (tx 43..74)
  // =========================================================================
  fillFlat(43, 74, FLOOR);
  objects.checkpoints.push({ x: 46 * T, y: FLOOR * T, activated: false });
  monitor(50, FLOOR, 'flame');
  objects.addFlameJet(55 * T + 8, FLOOR * T, 140, 50, 88, 0);
  objects.addFlameJet(61 * T + 8, FLOOR * T, 140, 50, 88, 46);
  objects.addFlameJet(67 * T + 8, FLOOR * T, 140, 50, 88, 92);
  for (const jtx of [55, 61, 67]) objects.addRingLine(jtx * T - 14, FLOOR * T - 50, 3, 14, 0);
  enemy('crabmeat', 72 * T, FLOOR * T - 15, -0.7, 32);

  // =========================================================================
  // SECTION 4: Dash pad into Loop #1, spring to the high catwalk (tx 75..112)
  // =========================================================================
  fillFlat(75, 112, FLOOR);
  stack(77, FLOOR);
  objects.dashPads.push({ x: 80 * T, y: FLOOR * T, dir: 1, cooldown: 0 });
  const loop1Tx = 94;
  terrain.stampLoop(loop1Tx, FLOOR, 8);
  objects.addRingArc(loop1Tx * T, FLOOR * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  objects.springs.push({ x: 108 * T + 8, y: FLOOR * T, dir: 'up', color: 'yellow', animTimer: 0 });

  // =========================================================================
  // SECTION 5: Pit of moving steel (pit tx 113..130) + high catwalk shortcut
  // =========================================================================
  objects.movingPlatforms.push({
    x: 117 * T,
    y: 42 * T,
    baseX: 117 * T,
    baseY: 42 * T,
    ampX: 36,
    ampY: 0,
    speed: 0.03,
    phase: 0,
  });
  objects.addSwingingPlatform(122 * T, 33 * T, 5, 0.9, 0.032, 0);
  objects.movingPlatforms.push({
    x: 127 * T,
    y: 41 * T,
    baseX: 127 * T,
    baseY: 41 * T,
    ampX: 0,
    ampY: 28,
    speed: 0.035,
    phase: Math.PI / 2,
  });
  objects.addRingArc(122 * T, 37 * T, 44, -Math.PI * 0.85, -Math.PI * 0.15, 7);
  objects.scenery.push({ x: 121 * T, y: 22 * T, kind: 'lavafall' });
  // High catwalk (yellow spring at tx 108): above the swing's reach, no lava under the route
  ledge(110, 118, 32);
  ledge(125, 133, 31);
  objects.addRingLine(111 * T, 32 * T - 24, 6, 20, 0);
  monitor(131, 31, 'lightning');

  // =========================================================================
  // SECTION 6: Last stop before the shaft: Starpost, refuel, low tunnel (tx 131..148)
  // =========================================================================
  fillFlat(131, 148, FLOOR);
  objects.checkpoints.push({ x: 134 * T, y: FLOOR * T, activated: false });
  monitor(137, FLOOR, 'ring');
  monitor(139, FLOOR, 'ring');
  objects.addRingLine(142 * T, FLOOR * T - 20, 5, 22, 0);
  // Thick furnace wall over a 4-tile-high tunnel (ty 40..43) leading into the shaft
  for (let tx = 141; tx <= 148; tx++) {
    terrain.setTile(tx, 8, TILE.GRASS_FLAT, 'solid');
    for (let ty = 9; ty <= 39; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  }

  // =========================================================================
  // SECTION 7: "LA LAVA SALE!" — the escape shaft (interior tx 149..164)
  // =========================================================================
  const S = FOUNDRY2_SHAFT;
  fillFlat(S.leftTx, S.rightTx, FLOOR);
  for (const l of S.ledges) {
    ledge(l.tx0, l.tx1, l.ty);
    objects.addRingLine(((l.tx0 + l.tx1) / 2) * T - 22, l.ty * T - 22, 3, 22, 0);
  }
  monitor(151, 28, 'ring');
  objects.setLavaRise(S.triggerTx * T, S.stopTx * T, S.lavaTopTy * T, 0.7, 70);

  // =========================================================================
  // SECTION 8: Exit plateau (tx 165..212, ty 12): flame jets, secret ledge, treadmill
  // =========================================================================
  fillFlat(S.rightTx + 1, 212, S.exitTy);
  objects.checkpoints.push({ x: 170 * T, y: S.exitTy * T, activated: false });
  stack(174, S.exitTy);
  objects.addFlameJet(179 * T + 8, S.exitTy * T, 130, 46, 80, 0);
  objects.addFlameJet(185 * T + 8, S.exitTy * T, 130, 46, 80, 65);
  objects.addRingLine(176 * T, S.exitTy * T - 24, 12, 20, 0);
  // Secret: yellow spring to a high ledge with the act's Giant Ring
  objects.springs.push({ x: 190 * T + 8, y: S.exitTy * T, dir: 'up', color: 'yellow', animTimer: 0 });
  ledge(188, 198, 5);
  monitor(191, 5, 'lightning');
  objects.giantRings.push({ x: 196 * T, y: 5 * T - 34, collected: false, flashTimer: 0 });
  objects.addConveyor(204 * T, S.exitTy * T, 192, 3);
  objects.addRingLine(199 * T, S.exitTy * T - 24, 8, 22, 0);
  enemy('newtron', 209 * T, S.exitTy * T - 19, 0, 0);
  objects.enemies[objects.enemies.length - 1].cloakAlpha = 0.25;
  objects.dashPads.push({ x: 211 * T, y: S.exitTy * T, dir: 1, cooldown: 0 });

  // =========================================================================
  // SECTION 9: The long descent (12 → 22 → 30 → 44) with Loop #2
  // =========================================================================
  let tx = slopeDown45(213, S.exitTy, 22); // tx 213..222
  fillFlat(tx, tx + 9, 22); // tx 223..232
  objects.dashPads.push({ x: (tx + 1) * T, y: 22 * T, dir: 1, cooldown: 0 });
  enemy('sol', (tx + 6) * T, 17 * T, -0.8, 40);
  objects.addRingLine((tx + 2) * T, 22 * T - 24, 6, 22, 0);
  tx = slopeDown26(tx + 10, 22, 30); // tx 233..248
  fillFlat(tx, tx + 27, 30); // tx 249..276
  const loop2Tx = tx + 13; // 262
  terrain.stampLoop(loop2Tx, 30, 8);
  objects.addRingArc(loop2Tx * T, 30 * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  stack(tx + 1, 30);
  tx = slopeDown45(tx + 28, 30, FLOOR); // tx 277..290

  // =========================================================================
  // SECTION 10: Pre-boss Magma Chasm, Conveyor Furnace & Express Tunnel (tx 291..486)
  // =========================================================================
  fillFlat(tx, 324, FLOOR);
  enemy('crabmeat', 296 * T, FLOOR * T - 15, -0.7, 36);
  objects.addFlameJet(300 * T + 8, FLOOR * T, 150, 54, 80, 0);
  objects.checkpoints.push({ x: 306 * T, y: FLOOR * T, activated: false });
  monitor(309, FLOOR, 'ring');
  monitor(311, FLOOR, 'flame');
  objects.addRingLine(302 * T, FLOOR * T - 24, 5, 22, 0);
  objects.springs.push({ x: 321 * T + 8, y: FLOOR * T, dir: 'up', color: 'yellow', animTimer: 0 });

  // Magma Chasm crossed by twin high-speed conveyors + swinging forge deck (tx 325..378)
  // Lower solid basalt valley beneath the chasm (so falling enters a thrilling lower furnace route, never an open pit!)
  fillFlat(325, 368, FLOOR + 5);
  let chTx = 369;
  for (let ty = FLOOR + 4; ty >= FLOOR; ty--) {
    fillColumn(chTx++, ty, TILE.SLOPE_26_UP_A);
    fillColumn(chTx++, ty, TILE.SLOPE_26_UP_B);
  }
  objects.addRingLine(332 * T, (FLOOR + 5) * T - 24, 7, 22, 0);
  objects.addFlameJet(346 * T + 8, (FLOOR + 5) * T, 140, 48, 72, 30);
  objects.addConveyor(334 * T, FLOOR * T, 160, 2.2);
  objects.scenery.push({ x: 344 * T, y: 24 * T, kind: 'lavafall' });
  objects.addSwingingPlatform(352 * T, (FLOOR - 7) * T, 4, 0.85, 0.032, 0);
  objects.addConveyor(364 * T, FLOOR * T, 144, -1.6);
  objects.addRingArc(352 * T, (FLOOR - 3) * T, 42, -Math.PI * 0.85, -Math.PI * 0.15, 5);
  // Overhead emergency furnace catwalk (reached via yellow spring at tx=321!)
  ledge(326, 344, FLOOR - 9);
  ledge(352, 370, FLOOR - 9);
  objects.addRingLine(328 * T, (FLOOR - 9) * T - 24, 6, 22, 0);
  monitor(360, FLOOR - 9, 'invincibility');

  // Sweeping 14° volcanic speed ridge & breakable basalt barricade (tx 379..486)
  fillFlat(379, 392, FLOOR);
  objects.dashPads.push({ x: 378 * T, y: FLOOR * T, dir: 1, cooldown: 0 });
  let vTx = 393;
  for (let ty = FLOOR - 1; ty >= FLOOR - 4; ty--) {
    fillColumn(vTx++, ty, TILE.SLOPE_14_UP_1);
    fillColumn(vTx++, ty, TILE.SLOPE_14_UP_2);
    fillColumn(vTx++, ty, TILE.SLOPE_14_UP_3);
    fillColumn(vTx++, ty, TILE.SLOPE_14_UP_4);
  }
  fillFlat(vTx, vTx + 10, FLOOR - 4);
  objects.breakableWalls.push({ x: (vTx + 4) * T, y: (FLOOR - 4) * T, broken: false });
  monitor(vTx + 7, FLOOR - 4, 'flame');
  vTx += 11;
  for (let ty = FLOOR - 4; ty < FLOOR; ty++) {
    fillColumn(vTx++, ty, TILE.SLOPE_14_DOWN_1);
    fillColumn(vTx++, ty, TILE.SLOPE_14_DOWN_2);
    fillColumn(vTx++, ty, TILE.SLOPE_14_DOWN_3);
    fillColumn(vTx++, ty, TILE.SLOPE_14_DOWN_4);
  }
  fillFlat(vTx, W - 1, FLOOR);
  objects.addFlameJet(456 * T + 8, FLOOR * T, 140, 50, 84, 0);
  objects.addFlameJet(464 * T + 8, FLOOR * T, 140, 50, 84, 70);
  objects.checkpoints.push({ x: 472 * T, y: FLOOR * T, activated: false });
  monitor(476, FLOOR, 'ring');
  monitor(479, FLOOR, 'flame');

  // =========================================================================
  // SECTION 11: FINALE — EGGMOBILE VULCAN (exact 1-screen 424px lock) + ANIMAL CAPSULE
  // =========================================================================
  const homeX = 510 * T;
  const arenaMinX = homeX - 212;
  const arenaMaxX = arenaMinX + 424;
  const arenaFloorY = FLOOR * T;
  objects.scenery.push({ x: arenaMinX + 26, y: arenaFloorY, kind: 'foundry_stack' });
  objects.scenery.push({ x: arenaMaxX - 26, y: arenaFloorY, kind: 'foundry_stack' });

  objects.boss = {
    name: 'EGGMOBILE VULCAN',
    kind: 'eggmobile_hammer',
    x: homeX,
    y: arenaFloorY - 112 - 82,
    homeX,
    homeY: arenaFloorY - 112,
    arenaMinX,
    arenaMaxX,
    triggerX: arenaMinX + 56,
    hp: 8,
    maxHp: 8,
    spikeCount: 0,
    spikeOrbitAngle: 0,
    hammerState: 'patrol',
    hammerTimer: 0,
    hammerX: homeX,
    facing: -1,
    enraged: false,
    phase: 0,
    state: 'sleeping',
    hurtTimer: 0,
    attackTimer: 0,
    diveTimer: 0,
    defeatTimer: 0,
    dropSignpostOnDefeat: false,
  };

  objects.capsule = {
    x: 532 * T,
    y: arenaFloorY,
    opened: false,
    openTimer: 0,
  };

  return {
    name: 'VOLCANO FOUNDRY ACT 2',
    zoneName: 'VOLCANO FOUNDRY',
    actNumber: 2,
    biome: 'foundry',
    theme: 'sunset',
    terrain,
    objects,
    loops: [
      { centerTx: loop1Tx, bottomFloorTy: FLOOR, radiusTiles: 8 },
      { centerTx: loop2Tx, bottomFloorTy: 30, radiusTiles: 8 },
    ],
    spawnX: 64,
    spawnY: FLOOR * T - 22,
  };
}
