import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { LevelObjects } from './objects';

/**
 * Builds Zone 2 Act 2: "HYDRO RUINS ACT 2" — Sunlit Flooded Aqueduct & Poseidon Sanctum!
 * - High-speed 24-tile Hydrocity-style Water Skimming basin right after opening Dash Pad
 * - True 3-Tier Sanctum:
 *     HIGH: Pinball Bumper Elevator -> Sol & Newtron Sky-Balconies -> Swinging Chandeliers -> Secret Giant Ring
 *     MID : Sagging Temple Bridge, Mashers, Pushable Temple Block Secret Vault & Pinball Boosters
 *     LOW : Deep Flooded Cistern (waterLevelY = 30*16) with Air Bubblers, Bubble Shield & Breakable Wall
 * - S-Tube Stone Aqueduct + Second Water-Skimming Sprint + 2 Grand 360° Stone Loops
 * - Campaign Climax: "EGGMOBILE POSEIDON" Plasma-Laser Boss (8 HP, exact 1-screen 424px lock!) + Animal Capsule!
 */
export function buildHydroRuinsAct2(): LevelData {
  const W = 540; // 8640 px wide — expanded Hydrocity water-skimming aqueduct!
  const H = 48;  // 768 px tall
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();

  const fillColumn = (tx: number, topTy: number, topTile: number = TILE.GRASS_FLAT) => {
    if (tx < 0 || tx >= W) return;
    terrain.setTile(tx, topTy, topTile, 'solid');
    for (let ty = topTy + 1; ty < H; ty++) {
      terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
  };

  const fillFlat = (startTx: number, endTx: number, surfaceTy: number) => {
    for (let tx = startTx; tx <= endTx; tx++) {
      fillColumn(tx, surfaceTy, TILE.GRASS_FLAT);
    }
  };

  // =========================================================================
  // SECTION 1: Sunlit Terrace -> Dash Pad -> 24-Tile WATER SKIMMING AQUEDUCT -> Loop #1 (tx 0..78)
  //   Water level sits at ty = 30 (y = 480px) across the whole act!
  // =========================================================================
  fillFlat(0, 16, 26);
  objects.scenery.push({ x: 96, y: 26 * 16, kind: 'ruins_pillar' });
  objects.scenery.push({ x: 216, y: 26 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(132, 26 * 16 - 24, 5, 22, 0);

  // Smooth 26° descent from ty=26 down to water-surface launch ramp at ty=30 (tx 17..24)
  let curTx = 17;
  let curTy = 26;
  for (let i = 0; i < 4; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_B);
    curTx++;
    curTy++;
  }
  // Water-edge launch pier (tx 25..28 at ty=30) with Dash Pad blasting Sonic across the water!
  fillFlat(25, 28, 30);
  objects.dashPads.push({ x: 26 * 16 + 8, y: 30 * 16, dir: 1, cooldown: 0 });

  // 24-TILE OPEN WATER SKIMMING BASIN (tx 29..52, floor submerged at ty=37, water surface at ty=30!)
  fillFlat(29, 52, 37);
  // Glittering ring line skimming right across the water surface!
  objects.addRingLine(30 * 16, 30 * 16 - 20, 10, 32, 0);
  // Underwater safety & exploration layer below the skimming basin
  objects.monitors.push({ x: 35 * 16, y: 37 * 16, kind: 'bubble', broken: false });
  objects.airBubblers.push({ x: 40 * 16, y: 37 * 16, timer: 20 });
  objects.enemies.push({
    x: 45 * 16,
    y: 37 * 16,
    startX: 45 * 16,
    startY: 37 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 0,
  });
  objects.springs.push({ x: 50 * 16, y: 37 * 16, dir: 'up', color: 'red', animTimer: 0 });

  // Dry landing runway after skimming basin + GRAND 360° STONE LOOP #1 (tx 53..82, ty=30)
  fillFlat(53, 82, 30);
  const loop1Tx = 66;
  terrain.stampLoop(loop1Tx, 30, 8);
  objects.addRingArc(loop1Tx * 16, 30 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  // Temple pillar cleanly framed AFTER Loop #1 (zero overlap with loop shoulder!)
  objects.scenery.push({ x: 80 * 16, y: 30 * 16, kind: 'ruins_pillar' });

  // Diagonal Red Spring + Pinball Bumper Elevator up to the High Tier!
  objects.springs.push({ x: 78 * 16, y: 30 * 16, dir: 'up_right', color: 'red', animTimer: 0 });
  objects.addBumper(82 * 16, 25 * 16);
  objects.addBumper(85 * 16, 21 * 16);
  objects.addBumper(82 * 16, 17 * 16);

  // =========================================================================
  // SECTION 2: 3-TIER SUNKEN SANCTUM + PUSH-BLOCK VAULT (tx 83..186)
  // =========================================================================

  // --- HIGH TIER SKY-AQUEDUCT (ty 13..16, tx 87..176) ---
  for (let tx = 87; tx <= 106; tx++) terrain.setTile(tx, 16, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 91 * 16, y: 16 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(89 * 16, 16 * 16 - 24, 5, 22, 0);
  objects.enemies.push({
    x: 99 * 16,
    y: 12 * 16,
    startX: 99 * 16,
    startY: 12 * 16,
    vx: -0.9,
    patrolRange: 44,
    kind: 'sol',
    alive: true,
    phase: 0,
  });

  for (let tx = 112; tx <= 128; tx++) terrain.setTile(tx, 14, TILE.PLATFORM_GRASS, 'solid');
  objects.enemies.push({
    x: 121 * 16,
    y: 14 * 16 - 19,
    startX: 121 * 16,
    startY: 14 * 16 - 19,
    vx: 0,
    patrolRange: 0,
    kind: 'newtron',
    alive: true,
    phase: 0,
    cloakAlpha: 0.25,
  });
  objects.addRingLine(114 * 16, 14 * 16 - 24, 4, 22, 0);

  // Twin Swinging Stone Chandeliers across the high chasm!
  objects.addSwingingPlatform(136 * 16, 7 * 16, 5, 1.0, 0.032, 0);
  objects.addSwingingPlatform(148 * 16, 7 * 16, 5, 1.0, 0.032, Math.PI);
  objects.addRingArc(142 * 16, 13 * 16, 36, -Math.PI * 0.8, -Math.PI * 0.2, 5);

  // High Secret Vault (max 1 Giant Ring in Act 2 + Lightning Shield!)
  for (let tx = 156; tx <= 174; tx++) terrain.setTile(tx, 13, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 159 * 16, y: 13 * 16, kind: 'ruins_pillar' });
  objects.monitors.push({ x: 162 * 16, y: 13 * 16, kind: 'lightning', broken: false });
  objects.giantRings.push({ x: 169 * 16, y: 13 * 16 - 34, collected: false, flashTimer: 0 });

  // --- MID TIER TEMPLE WALKWAY & PUSH-BLOCK PUZZLE (ty 27, tx 86..182) ---
  // Waterfall #1 pouring directly out beneath the ty=16 upper balcony!
  objects.scenery.push({ x: 96 * 16, y: 17 * 16, kind: 'waterfall' });
  objects.addBridge(87 * 16, 27 * 16, 14);
  objects.enemies.push({
    x: 94 * 16,
    y: 36 * 16,
    startX: 94 * 16,
    startY: 36 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 0.5,
  });

  // Pushable Temple Block Secret Vault Island (tx 101..134, ty=27)
  for (let tx = 101; tx <= 134; tx++) terrain.setTile(tx, 27, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 104 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.enemies.push({
    x: 108 * 16,
    y: 27 * 16 - 19,
    startX: 108 * 16,
    startY: 27 * 16 - 19,
    vx: 0,
    patrolRange: 0,
    kind: 'newtron',
    alive: true,
    phase: 0,
    cloakAlpha: 0.25,
  });
  // Pushable Temple Block to step up onto the elevated Flame Shield treasure ledge (ty=22)!
  objects.addPushBlock(115 * 16, 27 * 16);
  for (let tx = 122; tx <= 131; tx++) terrain.setTile(tx, 22, TILE.PLATFORM_GRASS, 'solid');
  objects.monitors.push({ x: 126 * 16, y: 22 * 16, kind: 'flame', broken: false });
  objects.addRingLine(123 * 16, 22 * 16 - 24, 4, 20, 0);

  // Moving Stone Elevator + Collapsing Ledge + Pinball Bumper Boosters!
  objects.movingPlatforms.push({
    x: 142 * 16,
    y: 26 * 16,
    baseX: 142 * 16,
    baseY: 26 * 16,
    ampX: 42,
    ampY: 0,
    speed: 0.032,
    phase: 0,
  });
  objects.addCollapsingLedge(154 * 16, 27 * 16, 64);
  // Waterfall #2 pouring from underneath the ty=13 upper vault!
  objects.scenery.push({ x: 165 * 16, y: 14 * 16, kind: 'waterfall' });
  objects.addBumper(163 * 16, 25 * 16);
  objects.addBumper(170 * 16, 23 * 16);
  for (let tx = 173; tx <= 185; tx++) terrain.setTile(tx, 27, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(175 * 16, 27 * 16 - 24, 5, 22, 0);

  // --- LOW DEEP FLOODED CISTERN (ty = 39, submerged below waterLevelY = 30*16!) ---
  fillFlat(83, 186, 39);
  objects.monitors.push({ x: 92 * 16, y: 39 * 16, kind: 'bubble', broken: false });
  objects.airBubblers.push({ x: 102 * 16, y: 39 * 16, timer: 10 });
  objects.airBubblers.push({ x: 134 * 16, y: 39 * 16, timer: 55 });
  objects.airBubblers.push({ x: 166 * 16, y: 39 * 16, timer: 95 });
  objects.addRingLine(106 * 16, 39 * 16 - 24, 6, 22, 0);
  objects.enemies.push({
    x: 118 * 16,
    y: 39 * 16,
    startX: 118 * 16,
    startY: 39 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 1.2,
  });
  objects.enemies.push({
    x: 146 * 16,
    y: 35 * 16,
    startX: 146 * 16,
    startY: 35 * 16,
    vx: -0.8,
    patrolRange: 44,
    kind: 'sol',
    alive: true,
    phase: 1,
  });
  objects.breakableWalls.push({ x: 156 * 16, y: 39 * 16, broken: false });
  objects.monitors.push({ x: 161 * 16, y: 39 * 16, kind: 'ring', broken: false });
  objects.springs.push({ x: 179 * 16, y: 39 * 16, dir: 'up', color: 'red', animTimer: 0 });
  objects.springs.push({ x: 183 * 16, y: 39 * 16, dir: 'up_right', color: 'red', animTimer: 0 });

  // =========================================================================
  // SECTION 3: Mid-Act Starpost + S-Tube + Water Skim Sprint #2 + Loop #2 (tx 187..304)
  // =========================================================================
  fillFlat(187, 227, 27);
  objects.checkpoints.push({ x: 194 * 16, y: 27 * 16, activated: false });
  objects.scenery.push({ x: 200 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(196 * 16, 27 * 16 - 24, 5, 22, 0);

  // Covered Stone S-Tube Aqueduct (tx 206..225)
  for (let tx = 206; tx <= 225; tx++) {
    terrain.setTile(tx, 21, TILE.GRASS_FLAT, 'solid');
    terrain.setTile(tx, 22, TILE.DIRT_FULL, 'solid');
  }
  objects.speedTubes.push({
    x: 215 * 16,
    y: 25 * 16,
    w: 20 * 16,
    h: 5 * 16,
    exitDir: 1,
    boostSpeed: 13.5,
  });
  objects.monitors.push({ x: 215 * 16, y: 21 * 16, kind: 'invincibility', broken: false });
  objects.addRingLine(208 * 16, 26 * 16 - 10, 7, 22, 0);

  // 45° drop to Water-Skim Sprint #2 (tx 228..230 -> ty=30)
  curTx = 228;
  curTy = 27;
  for (let i = 0; i < 3; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_45_DOWN);
    curTx++;
    curTy++;
  }
  fillFlat(231, 233, 30);
  objects.dashPads.push({ x: 232 * 16, y: 30 * 16, dir: 1, cooldown: 0 });

  // 16-tile Water Skimming Basin #2 (tx 234..249, floor at ty=36, water surface at ty=30)
  fillFlat(234, 249, 36);
  objects.addRingLine(235 * 16, 30 * 16 - 20, 7, 32, 0);
  objects.airBubblers.push({ x: 241 * 16, y: 36 * 16, timer: 40 });
  objects.springs.push({ x: 248 * 16, y: 36 * 16, dir: 'up', color: 'red', animTimer: 0 });

  // Climb back to ty=27 into Grand Loop #2 (tx 250..304)
  fillFlat(250, 253, 30);
  curTx = 254;
  curTy = 30;
  for (let i = 0; i < 3; i++) {
    curTy--;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_B);
    curTx++;
  }
  fillFlat(curTx, W - 1, 27); // tx 260..359 at ty=27

  objects.dashPads.push({ x: 263 * 16, y: 27 * 16, dir: 1, cooldown: 0 });
  const loop2Tx = 276;
  terrain.stampLoop(loop2Tx, 27, 8);
  objects.addRingArc(loop2Tx * 16, 27 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // Pre-boss gauntlet & ring refill
  objects.enemies.push({
    x: 292 * 16,
    y: 23 * 16,
    startX: 292 * 16,
    startY: 23 * 16,
    vx: -0.9,
    patrolRange: 44,
    kind: 'sol',
    alive: true,
    phase: 0,
  });
  objects.enemies.push({
    x: 300 * 16,
    y: 27 * 16 - 19,
    startX: 300 * 16,
    startY: 27 * 16 - 19,
    vx: 0,
    patrolRange: 0,
    kind: 'newtron',
    alive: true,
    phase: 0,
    cloakAlpha: 0.25,
  });
  objects.addRingLine(290 * 16, 27 * 16 - 24, 8, 22, 0);

  // =========================================================================
  // SECTION 3B: Poseidon's Grand Water-Skimming Speedway & Upper Colonnade (tx 308..480)
  // =========================================================================
  for (let tx = 308; tx <= 480; tx++) {
    for (let ty = 0; ty < H; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
  }
  objects.checkpoints.push({ x: 306 * 16, y: 27 * 16, activated: false });
  fillFlat(308, 320, 27);
  objects.springs.push({ x: 312 * 16, y: 27 * 16, dir: 'up_right', color: 'red', animTimer: 0 });
  objects.dashPads.push({ x: 316 * 16, y: 27 * 16, dir: 1, cooldown: 0 });
  // 26° plunge straight onto the open water surface (waterLevelY = ty 30 -> skim at top speed!)
  let wTx = 321;
  for (let ty = 27; ty < 30; ty++) {
    fillColumn(wTx++, ty, TILE.SLOPE_26_DOWN_A);
    fillColumn(wTx++, ty, TILE.SLOPE_26_DOWN_B);
  }
  fillFlat(wTx, wTx + 3, 30);
  objects.dashPads.push({ x: (wTx + 1) * 16, y: 30 * 16, dir: 1, cooldown: 0 });
  wTx += 4;
  // 68-tile Grand Hydrocity Open-Water Basin (tx 331..398, floor at ty=39, open water at ty=30)
  fillFlat(331, 398, 39);
  objects.addRingLine(334 * 16, 30 * 16 - 18, 12, 28, 0);
  objects.airBubblers.push({ x: 348 * 16, y: 39 * 16, timer: 0 });
  objects.airBubblers.push({ x: 376 * 16, y: 39 * 16, timer: 45 });
  objects.monitors.push({ x: 362 * 16, y: 39 * 16, kind: 'bubble', broken: false });
  objects.addRingLine(352 * 16, 39 * 16 - 24, 6, 22, 0);
  objects.springs.push({ x: 394 * 16, y: 39 * 16, dir: 'up', color: 'red', animTimer: 0 });
  objects.enemies.push({
    x: 358 * 16,
    y: 41 * 16,
    startX: 358 * 16,
    startY: 41 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 0,
  });

  // Elevated Temple Colonnade skyway above the basin (reached via red spring at tx=312!)
  for (let tx = 320; tx <= 338; tx++) terrain.setTile(tx, 17, TILE.PLATFORM_GRASS, 'solid');
  for (let tx = 346; tx <= 366; tx++) terrain.setTile(tx, 16, TILE.PLATFORM_GRASS, 'solid');
  for (let tx = 374; tx <= 394; tx++) terrain.setTile(tx, 17, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 328 * 16, y: 17 * 16, kind: 'ruins_pillar' });
  objects.scenery.push({ x: 356 * 16, y: 16 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(322 * 16, 17 * 16 - 24, 6, 22, 0);
  objects.monitors.push({ x: 356 * 16, y: 16 * 16, kind: 'lightning', broken: false });
  objects.enemies.push({
    x: 382 * 16,
    y: 13 * 16,
    startX: 382 * 16,
    startY: 13 * 16,
    vx: -0.9,
    patrolRange: 44,
    kind: 'sol',
    alive: true,
    phase: 0,
  });

  // 26° climb out of the basin (tx 399..422 -> back up to ty 27) + Bumper Temple Foyer
  let rTx = 399;
  for (let ty = 38; ty >= 27; ty--) {
    fillColumn(rTx++, ty, TILE.SLOPE_26_UP_A);
    fillColumn(rTx++, ty, TILE.SLOPE_26_UP_B);
  }
  fillFlat(rTx, W - 1, 27);
  objects.addBumper(442 * 16, 23 * 16);
  objects.addBumper(450 * 16, 20 * 16);
  objects.addBumper(458 * 16, 23 * 16);
  objects.addRingArc(450 * 16, 21 * 16, 44, -Math.PI * 0.9, -Math.PI * 0.1, 7);
  objects.scenery.push({ x: 472 * 16, y: 27 * 16, kind: 'ruins_pillar' });

  // =========================================================================
  // SECTION 4: CAMPAIGN CLIMAX — EGGMOBILE POSEIDON (exact 1-screen 424px lock!) + ANIMAL CAPSULE!
  // =========================================================================
  const homeX = 508 * 16;
  const arenaMinX = homeX - 212; // exact 424px SCREEN_WIDTH lock!
  const arenaMaxX = arenaMinX + 424;
  objects.scenery.push({ x: arenaMinX + 26, y: 27 * 16, kind: 'ruins_pillar' });
  objects.scenery.push({ x: arenaMaxX - 26, y: 27 * 16, kind: 'ruins_pillar' });

  objects.boss = {
    name: 'EGGMOBILE POSEIDON',
    kind: 'eggmobile_laser',
    x: homeX + 44,
    y: 27 * 16 - 204,
    homeX,
    homeY: 27 * 16 - 112,
    arenaMinX,
    arenaMaxX,
    triggerX: arenaMinX + 56,
    hp: 8,
    maxHp: 8,
    spikeCount: 0,
    spikeOrbitAngle: 0,
    laserState: 'sweep',
    laserTimer: 96,
    laserX: homeX,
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
    x: 530 * 16,
    y: 27 * 16,
    opened: false,
    openTimer: 0,
  };

  return {
    name: 'HYDRO RUINS ACT 2',
    zoneName: 'HYDRO RUINS',
    actNumber: 2,
    biome: 'ruins',
    theme: 'morning',
    waterLevelY: 30 * TILE_SIZE,
    terrain,
    objects,
    loops: [
      { centerTx: loop1Tx, bottomFloorTy: 30, radiusTiles: 8 },
      { centerTx: loop2Tx, bottomFloorTy: 27, radiusTiles: 8 },
    ],
    spawnX: 64,
    spawnY: 26 * TILE_SIZE - 22,
  };
}
