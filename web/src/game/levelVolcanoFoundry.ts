import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { EnemyObj, LevelObjects, MonitorKind } from './objects';

/** Lava surface row for the whole act (pits between the steel floors drop into it). */
export const FOUNDRY_LAVA_TY = 34;

/**
 * Builds Zone 3: "VOLCANO FOUNDRY ACT 1" — a steelworks built inside an active volcano.
 * - Solid molten LAVA under every pit: it burns and bounces you out (Flame Shield walks on it)
 * - CONVEYOR BELTS over the lava (with and against you) and a floor treadmill booster
 * - FLAME JETS erupting from floor vents on a staggered rhythm
 * - Moving steel platforms, a swinging deck, two 360° loops and a high route with a hidden Giant Ring
 * - Finale: "EGGMOBILE INFERNO" (magma bombs that split into fireballs + low flamethrower sweeps),
 *   exact 1-screen 424px arena lock, then the Animal Capsule
 */
export function buildVolcanoFoundryAct1(): LevelData {
  const W = 520; // 8320 px wide — expanded molten steelworks!
  const H = 44; // 704 px tall
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();
  const T = TILE_SIZE;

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
  const enemy = (kind: EnemyObj['kind'], x: number, y: number, vx: number, patrolRange: number, vy?: number) => {
    objects.enemies.push({ x, y, startX: x, startY: y, vx, vy, patrolRange, kind, alive: true, phase: 0 });
  };
  const monitor = (tx: number, floorTy: number, kind: MonitorKind) => {
    objects.monitors.push({ x: tx * T + 8, y: floorTy * T, kind, broken: false });
  };
  const stack = (tx: number, floorTy: number) => {
    objects.scenery.push({ x: tx * T + 8, y: floorTy * T, kind: 'foundry_stack' });
  };

  objects.lavaLevelY = FOUNDRY_LAVA_TY * T;

  // =========================================================================
  // SECTION 1: Steelworks entrance (tx 0..30, floor ty 26)
  // =========================================================================
  fillFlat(0, 30, 26);
  stack(4, 26);
  stack(27, 26);
  objects.addRingLine(150, 26 * T - 24, 5, 22, 0);
  enemy('motobug', 15 * T, 26 * T - 14, -0.9, 44);
  monitor(22, 26, 'flame');

  // =========================================================================
  // SECTION 2: First lava pit crossed on a conveyor belt (pit tx 31..42)
  // =========================================================================
  objects.addConveyor(592, 26 * T, 128, 1.5);
  objects.scenery.push({ x: 37 * T, y: 13 * T, kind: 'lavafall' });
  objects.addRingArc(592, 26 * T - 30, 40, -Math.PI * 0.85, -Math.PI * 0.15, 5);

  // =========================================================================
  // SECTION 3: Flame-jet corridor (tx 43..70, floor ty 26)
  // =========================================================================
  fillFlat(43, 70, 26);
  stack(45, 26);
  objects.addFlameJet(49 * T + 8, 26 * T, 150, 54, 80, 0);
  objects.addFlameJet(55 * T + 8, 26 * T, 150, 54, 80, 50);
  objects.addFlameJet(61 * T + 8, 26 * T, 150, 54, 80, 100);
  for (const jtx of [49, 55, 61]) objects.addRingLine(jtx * T - 14, 26 * T - 48, 3, 14, 0);
  enemy('crabmeat', 66 * T, 26 * T - 15, -0.7, 40);

  // 26° descent to the lower foundry floor (tx 71..76 -> ty 29)
  let curTx = 71;
  let curTy = 26;
  for (let i = 0; i < 3; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_B);
    curTx++;
    curTy++;
  }

  // =========================================================================
  // SECTION 4: Dash pad into Loop #1 (tx 77..104, floor ty 29)
  // =========================================================================
  fillFlat(77, 104, 29);
  objects.dashPads.push({ x: 80 * T, y: 29 * T, dir: 1, cooldown: 0 });
  const loop1Tx = 92;
  terrain.stampLoop(loop1Tx, 29, 8);
  objects.addRingArc(loop1Tx * T, 29 * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  objects.springs.push({ x: 103 * T + 8, y: 29 * T, dir: 'up', color: 'yellow', animTimer: 0 });

  // =========================================================================
  // SECTION 5: Reverse conveyor over a wide lava pit (pit tx 105..120) + high catwalks
  // =========================================================================
  objects.addConveyor(1808, 29 * T, 192, -2);
  objects.addRingLine(1736, 29 * T - 24, 7, 24, 0);
  // High route (yellow spring at tx 103)
  for (let tx = 106; tx <= 112; tx++) terrain.setTile(tx, 20, TILE.PLATFORM_GRASS, 'solid');
  for (let tx = 116; tx <= 124; tx++) terrain.setTile(tx, 19, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(107 * T, 20 * T - 24, 5, 20, 0);
  monitor(120, 19, 'invincibility');

  // =========================================================================
  // SECTION 6: Starpost, breakable furnace wall and twin flame jets (tx 121..150, floor ty 29)
  // =========================================================================
  fillFlat(121, 150, 29);
  objects.checkpoints.push({ x: 126 * T, y: 29 * T, activated: false });
  stack(130, 29);
  objects.breakableWalls.push({ x: 134 * T + 8, y: 29 * T, broken: false });
  monitor(137, 29, 'shoes');
  enemy('motobug', 140 * T, 29 * T - 14, -1.0, 40);
  objects.addFlameJet(143 * T + 8, 29 * T, 140, 50, 88, 0);
  objects.addFlameJet(147 * T + 8, 29 * T, 140, 50, 88, 70);

  // =========================================================================
  // SECTION 7: Lava pit with moving steel platforms and a swinging deck (pit tx 151..172)
  // =========================================================================
  objects.movingPlatforms.push({
    x: 156 * T,
    y: 27 * T,
    baseX: 156 * T,
    baseY: 27 * T,
    ampX: 40,
    ampY: 0,
    speed: 0.03,
    phase: 0,
  });
  objects.addSwingingPlatform(162 * T, 18 * T, 5, 0.9, 0.032, 0);
  objects.movingPlatforms.push({
    x: 168 * T,
    y: 26 * T,
    baseX: 168 * T,
    baseY: 26 * T,
    ampX: 0,
    ampY: 32,
    speed: 0.035,
    phase: Math.PI / 2,
  });
  objects.addRingArc(162 * T, 22 * T, 48, -Math.PI * 0.85, -Math.PI * 0.15, 7);
  objects.scenery.push({ x: 165 * T, y: 9 * T, kind: 'lavafall' });

  // =========================================================================
  // SECTION 8: Treadmill booster and badnik line (tx 173..206, floor ty 27)
  // =========================================================================
  fillFlat(173, 206, 27);
  stack(175, 27);
  objects.addConveyor(184 * T + 8, 27 * T, 192, 3);
  objects.addRingLine(179 * T, 27 * T - 24, 8, 22, 0);
  objects.dashPads.push({ x: 193 * T, y: 27 * T, dir: 1, cooldown: 0 });
  enemy('newtron', 200 * T, 27 * T - 19, 0, 0);
  objects.enemies[objects.enemies.length - 1].cloakAlpha = 0.25;
  objects.spikes.push({ x: 204 * T + 8, y: 27 * T });

  // =========================================================================
  // SECTION 9: Conveyor staircase over the great lava lake (pit tx 207..232)
  // =========================================================================
  objects.addConveyor(211 * T, 25 * T, 96, 1.5);
  objects.addConveyor(219 * T, 23 * T, 96, 1.5);
  objects.addConveyor(227 * T, 25 * T, 96, -1.5);
  objects.addRingLine(209 * T, 25 * T - 24, 4, 18, 0);
  objects.addRingLine(217 * T, 23 * T - 24, 4, 18, 0);
  objects.addRingLine(225 * T, 25 * T - 24, 4, 18, 0);
  enemy('sol', 219 * T, 18 * T, -0.8, 40);
  objects.scenery.push({ x: 223 * T, y: 7 * T, kind: 'lavafall' });

  // =========================================================================
  // SECTION 10: Loop #2 and the last stretch (tx 233.., floor ty 27)
  // =========================================================================
  fillFlat(233, W - 1, 27);
  objects.dashPads.push({ x: 236 * T, y: 27 * T, dir: 1, cooldown: 0 });
  const loop2Tx = 248;
  terrain.stampLoop(loop2Tx, 27, 8);
  objects.addRingArc(loop2Tx * T, 27 * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // Pre-boss refuel + secret high vault with the act's Giant Ring
  objects.springs.push({ x: 262 * T + 8, y: 27 * T, dir: 'up', color: 'yellow', animTimer: 0 });
  for (let tx = 264; tx <= 273; tx++) terrain.setTile(tx, 17, TILE.PLATFORM_GRASS, 'solid');
  monitor(266, 17, 'lightning');
  objects.giantRings.push({ x: 271 * T, y: 17 * T - 34, collected: false, flashTimer: 0 });
  objects.checkpoints.push({ x: 268 * T, y: 27 * T, activated: false });
  stack(271, 27);
  monitor(275, 27, 'ring');
  monitor(278, 27, 'flame');
  enemy('crabmeat', 282 * T, 27 * T - 15, -0.7, 36);
  objects.addRingLine(270 * T, 27 * T - 24, 6, 22, 0);

  // =========================================================================
  // SECTION 10B: Molten Conveyor Gauntlet & Twin Slag Foundry (tx 286..466)
  // =========================================================================
  for (let tx = 286; tx <= 466; tx++) {
    for (let ty = 0; ty < H; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
  }
  fillFlat(286, 300, 27);
  stack(290, 27);
  objects.springs.push({ x: 298 * T + 8, y: 27 * T, dir: 'up', color: 'yellow', animTimer: 0 });
  // Wide molten slag pit (tx 301..348) crossed by opposing conveyors + moving steel deck!
  objects.addConveyor(309 * T, 27 * T, 144, 2.0);
  objects.scenery.push({ x: 316 * T, y: 12 * T, kind: 'lavafall' });
  objects.addConveyor(325 * T, 25 * T, 144, -1.8);
  objects.movingPlatforms.push({
    x: 340 * T,
    y: 27 * T,
    baseX: 340 * T,
    baseY: 27 * T,
    ampX: 48,
    ampY: 0,
    speed: 0.035,
    phase: 0,
  });
  objects.addRingArc(316 * T, 25 * T - 26, 40, -Math.PI * 0.85, -Math.PI * 0.15, 5);
  // Overhead steel gantry walkway (reached via yellow spring at tx=298!)
  for (let tx = 304; tx <= 318; tx++) terrain.setTile(tx, 17, TILE.PLATFORM_GRASS, 'solid');
  for (let tx = 326; tx <= 344; tx++) terrain.setTile(tx, 16, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(306 * T, 17 * T - 24, 5, 22, 0);
  monitor(336, 16, 'shoes');

  // Sweeping 14° steel-plate foundry hills & rhythmic flame-jet corridor (tx 349..466)
  fillFlat(349, 376, 27);
  stack(352, 27);
  objects.addFlameJet(357 * T + 8, 27 * T, 140, 48, 84, 0);
  objects.addFlameJet(364 * T + 8, 27 * T, 140, 48, 84, 46);
  objects.addFlameJet(371 * T + 8, 27 * T, 140, 48, 84, 92);
  objects.addRingLine(356 * T, 27 * T - 48, 6, 24, 0);
  objects.dashPads.push({ x: 374 * T, y: 27 * T, dir: 1, cooldown: 0 });

  let fTx = 377;
  for (let ty = 26; ty >= 23; ty--) {
    fillColumn(fTx++, ty, TILE.SLOPE_14_UP_1);
    fillColumn(fTx++, ty, TILE.SLOPE_14_UP_2);
    fillColumn(fTx++, ty, TILE.SLOPE_14_UP_3);
    fillColumn(fTx++, ty, TILE.SLOPE_14_UP_4);
  }
  fillFlat(fTx, fTx + 8, 23);
  objects.breakableWalls.push({ x: (fTx + 3) * T, y: 23 * T, broken: false });
  monitor(fTx + 6, 23, 'flame');
  fTx += 9;
  for (let ty = 23; ty < 27; ty++) {
    fillColumn(fTx++, ty, TILE.SLOPE_14_DOWN_1);
    fillColumn(fTx++, ty, TILE.SLOPE_14_DOWN_2);
    fillColumn(fTx++, ty, TILE.SLOPE_14_DOWN_3);
    fillColumn(fTx++, ty, TILE.SLOPE_14_DOWN_4);
  }
  fillFlat(fTx, W - 1, 27);
  objects.checkpoints.push({ x: 454 * T, y: 27 * T, activated: false });
  stack(458, 27);
  monitor(462, 27, 'ring');
  enemy('motobug', 446 * T, 27 * T - 14, -1.0, 40);

  // =========================================================================
  // SECTION 11: FINALE — EGGMOBILE INFERNO (exact 1-screen 424px lock) + ANIMAL CAPSULE
  // =========================================================================
  const homeX = 490 * T;
  const arenaMinX = homeX - 212;
  const arenaMaxX = arenaMinX + 424;
  const arenaFloorY = 27 * T;
  objects.scenery.push({ x: arenaMinX + 26, y: arenaFloorY, kind: 'foundry_stack' });
  objects.scenery.push({ x: arenaMaxX - 26, y: arenaFloorY, kind: 'foundry_stack' });

  objects.boss = {
    name: 'EGGMOBILE INFERNO',
    kind: 'eggmobile_flame',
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
    flameState: 'patrol',
    flameTimer: 0,
    bombCount: 0,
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
    x: 510 * T,
    y: arenaFloorY,
    opened: false,
    openTimer: 0,
  };

  return {
    name: 'VOLCANO FOUNDRY ACT 1',
    zoneName: 'VOLCANO FOUNDRY',
    actNumber: 1,
    biome: 'foundry',
    theme: 'morning',
    terrain,
    objects,
    loops: [
      { centerTx: loop1Tx, bottomFloorTy: 29, radiusTiles: 8 },
      { centerTx: loop2Tx, bottomFloorTy: 27, radiusTiles: 8 },
    ],
    spawnX: 64,
    spawnY: 26 * TILE_SIZE - 22,
  };
}
