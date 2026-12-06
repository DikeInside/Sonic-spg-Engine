import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { LevelObjects } from './objects';

/**
 * Builds Zone 2: "HYDRO RUINS ZONE ACT 1" — Ancient Flooded Jade Temple!
 * - Carved teal-jade stone masonry with golden temple cornice (biome: 'ruins')
 * - Authentic TSZ temple pillars, swinging stone chandeliers, sagging log bridges & breakable temple walls
 * - True 3-tier temple layout:
 *     HIGH: Temple Aqueduct Skyway (Tails Carry / Knuckles Climb shortcut + Hidden Giant Ring #1!)
 *     MID : Grand 360° Stone Loops, S-Tube Aqueduct, Dash Pads & Breakable Temple Vaults
 *     LOW : Flooded Temple Cistern (waterLevelY = 31*16) with Air Bubblers, Bubble Shield & Giant Ring #2!
 * - Climax: Multi-Phase "EGGMOBILE HYDRO-MK.II" Wrecking-Ball Boss (8 HP, 5-link chain) -> Falling Signpost -> Seamless Act 2!
 */
export function buildHydroRuinsAct1(): LevelData {
  const W = 520; // 8320 px wide — expanded flooded jade temple!
  const H = 46;  // 736 px tall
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
  // SECTION 1: Grand Jade Courtyard -> Temple Slope Descent -> Loop #1 (tx 0..68)
  // =========================================================================
  fillFlat(0, 18, 24);
  objects.scenery.push({ x: 108, y: 24 * 16, kind: 'ruins_pillar' });
  objects.scenery.push({ x: 244, y: 24 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(140, 24 * 16 - 24, 5, 22, 0);

  // High secret temple balcony right above start (reachable via Tails Carry or Knuckles Climb!)
  for (let tx = 8; tx <= 17; tx++) terrain.setTile(tx, 14, TILE.PLATFORM_GRASS, 'solid');
  objects.monitors.push({ x: 13 * 16, y: 14 * 16, kind: 'lightning', broken: false });
  objects.addRingLine(9 * 16, 14 * 16 - 24, 3, 20, 0);

  // Sweeping 26° descent into stone speedway (tx 19..24)
  let curTx = 19;
  let curTy = 24;
  for (let i = 0; i < 3; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_B);
    curTx++;
    curTy++;
  }
  fillFlat(curTx, 68, 27); // tx 25..68 at ty=27

  objects.dashPads.push({ x: 29 * 16, y: 27 * 16, dir: 1, cooldown: 0 });
  objects.addRingLine(32 * 16, 27 * 16 - 24, 6, 22, 0);
  objects.scenery.push({ x: 38 * 16, y: 27 * 16, kind: 'ruins_pillar' });

  // Grand 360° Stone Temple Loop #1 (center tx=52)
  const loop1Tx = 52;
  terrain.stampLoop(loop1Tx, 27, 8);
  objects.addRingArc(loop1Tx * 16, 27 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // =========================================================================
  // SECTION 2: 3-TIER FLOODED SANCTUARY (tx 69..188)
  //   Water level sits at ty = 31 (y = 496px) across the submerged cistern!
  // =========================================================================
  fillFlat(69, 78, 27);
  objects.scenery.push({ x: 72 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.springs.push({ x: 75 * 16, y: 27 * 16, dir: 'up_right', color: 'red', animTimer: 0 });

  // --- HIGH TEMPLE AQUEDUCT (ty 12..18, tx 81..176) ---
  for (let tx = 81; tx <= 95; tx++) terrain.setTile(tx, 18, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 86 * 16, y: 18 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(83 * 16, 18 * 16 - 24, 5, 22, 0);
  objects.springs.push({ x: 93 * 16, y: 18 * 16, dir: 'up_right', color: 'yellow', animTimer: 0 });

  for (let tx = 99; tx <= 111; tx++) terrain.setTile(tx, 12, TILE.PLATFORM_GRASS, 'solid');
  objects.enemies.push({
    x: 105 * 16,
    y: 12 * 16 - 15,
    startX: 105 * 16,
    startY: 12 * 16 - 15,
    vx: 0.7,
    patrolRange: 38,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });

  // Twin Swinging Temple Chandeliers!
  objects.addSwingingPlatform(119 * 16, 6 * 16, 5, 1.0, 0.032, 0);
  objects.addSwingingPlatform(131 * 16, 6 * 16, 5, 1.0, 0.032, Math.PI);
  objects.addRingArc(125 * 16, 12 * 16, 36, -Math.PI * 0.8, -Math.PI * 0.2, 5);

  for (let tx = 139; tx <= 152; tx++) terrain.setTile(tx, 13, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 145 * 16, y: 13 * 16, kind: 'ruins_pillar' });
  objects.addCollapsingLedge(158 * 16, 13 * 16, 64);

  // High Vault Platform with Hidden Giant Ring #1!
  for (let tx = 164; tx <= 176; tx++) terrain.setTile(tx, 12, TILE.PLATFORM_GRASS, 'solid');
  objects.giantRings.push({ x: 170 * 16, y: 12 * 16 - 34, collected: false, flashTimer: 0 });
  objects.addRingLine(165 * 16, 12 * 16 - 24, 3, 20, 0);
  // Hovering Sol badnik guarding the upper aqueduct approach
  objects.enemies.push({
    x: 147 * 16,
    y: 9 * 16,
    startX: 147 * 16,
    startY: 9 * 16,
    vx: -0.85,
    patrolRange: 40,
    kind: 'sol',
    alive: true,
    phase: 0,
  });

  // --- MID TEMPLE BRIDGES & BREAKABLE VAULT (ty 27, tx 79..176) ---
  // Stone-spout waterfall pouring directly out beneath the ty=18 aqueduct ledge!
  objects.scenery.push({ x: 89 * 16, y: 19 * 16, kind: 'waterfall' });
  objects.addBridge(79 * 16, 27 * 16, 14);
  objects.enemies.push({
    x: 86 * 16,
    y: 35 * 16,
    startX: 86 * 16,
    startY: 35 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 0,
  });

  // Mid Island with Breakable Temple Wall hiding Speed Shoes!
  for (let tx = 93; tx <= 118; tx++) terrain.setTile(tx, 27, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 96 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.breakableWalls.push({ x: 103 * 16, y: 27 * 16, broken: false });
  objects.monitors.push({ x: 108 * 16, y: 27 * 16, kind: 'shoes', broken: false });
  objects.enemies.push({
    x: 114 * 16,
    y: 27 * 16 - 14,
    startX: 114 * 16,
    startY: 27 * 16 - 14,
    vx: -1.1,
    patrolRange: 38,
    kind: 'motobug',
    alive: true,
    phase: 0,
  });

  // Collapsing Temple Span + Moving Stone Elevator
  objects.addCollapsingLedge(124 * 16, 27 * 16, 64);
  objects.movingPlatforms.push({
    x: 136 * 16,
    y: 25 * 16,
    baseX: 136 * 16,
    baseY: 25 * 16,
    ampX: 46,
    ampY: 0,
    speed: 0.032,
    phase: 0,
  });

  // Waterfall #2 pouring from under ty=13 upper ledge into cistern!
  objects.scenery.push({ x: 147 * 16, y: 14 * 16, kind: 'waterfall' });
  objects.addBridge(146 * 16, 27 * 16, 14);
  objects.enemies.push({
    x: 154 * 16,
    y: 20 * 16,
    startX: 154 * 16,
    startY: 20 * 16,
    vx: -1.3,
    patrolRange: 54,
    kind: 'buzzbomber',
    alive: true,
    phase: 1,
  });

  for (let tx = 160; tx <= 176; tx++) terrain.setTile(tx, 27, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(162 * 16, 27 * 16 - 24, 5, 22, 0);
  objects.addPushBlock(168 * 16, 27 * 16);
  objects.addBumper(174 * 16, 23 * 16);
  objects.addBumper(178 * 16, 20 * 16);

  // --- LOW FLOODED CISTERN (ty = 37, submerged below waterLevelY = 31*16!) ---
  fillFlat(79, 178, 37);
  objects.monitors.push({ x: 88 * 16, y: 37 * 16, kind: 'bubble', broken: false });
  objects.airBubblers.push({ x: 100 * 16, y: 37 * 16, timer: 10 });
  objects.airBubblers.push({ x: 126 * 16, y: 37 * 16, timer: 55 });
  objects.airBubblers.push({ x: 152 * 16, y: 37 * 16, timer: 95 });
  objects.addRingLine(104 * 16, 37 * 16 - 24, 6, 24, 0);
  objects.enemies.push({
    x: 118 * 16,
    y: 37 * 16 - 15,
    startX: 118 * 16,
    startY: 37 * 16 - 15,
    vx: 0.65,
    patrolRange: 44,
    kind: 'crabmeat',
    alive: true,
    phase: 1,
  });
  objects.spikes.push({ x: 134 * 16, y: 37 * 16 });
  objects.breakableWalls.push({ x: 144 * 16, y: 37 * 16, broken: false });
  objects.addRingLine(152 * 16, 37 * 16 - 24, 5, 22, 0);
  objects.springs.push({ x: 173 * 16, y: 37 * 16, dir: 'up', color: 'red', animTimer: 0 });
  objects.springs.push({ x: 176 * 16, y: 37 * 16, dir: 'up_right', color: 'red', animTimer: 0 });

  // =========================================================================
  // SECTION 3: Mid-Temple Starpost + High-Speed S-Tube Aqueduct (tx 179..236)
  // =========================================================================
  fillFlat(179, 236, 27);
  objects.checkpoints.push({ x: 184 * 16, y: 27 * 16, activated: false });
  objects.scenery.push({ x: 190 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(187 * 16, 27 * 16 - 24, 5, 22, 0);

  // Covered stone S-Tube speed tunnel!
  for (let tx = 197; tx <= 216; tx++) {
    terrain.setTile(tx, 21, TILE.GRASS_FLAT, 'solid');
    terrain.setTile(tx, 22, TILE.DIRT_FULL, 'solid');
  }
  objects.speedTubes.push({
    x: 206 * 16,
    y: 25 * 16,
    w: 20 * 16,
    h: 5 * 16,
    exitDir: 1,
    boostSpeed: 13.5,
  });
  objects.addRingLine(199 * 16, 26 * 16 - 10, 7, 24, 0);

  // Roof shortcut above S-Tube!
  objects.monitors.push({ x: 206 * 16, y: 21 * 16, kind: 'invincibility', broken: false });
  objects.scenery.push({ x: 222 * 16, y: 27 * 16, kind: 'ruins_pillar' });

  // =========================================================================
  // SECTION 4: Stone Rollercoaster & Grand Loop #2 (tx 237..296)
  // =========================================================================
  curTx = 237;
  curTy = 27;
  for (let i = 0; i < 4; i++) {
    curTy--;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_B);
    curTx++;
  }
  fillFlat(curTx, curTx + 4, curTy); // crest ty=23
  objects.addRingArc((curTx + 2) * 16, curTy * 16 - 26, 40, -Math.PI * 0.8, -Math.PI * 0.2, 5);
  curTx += 5;
  for (let i = 0; i < 4; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_45_DOWN);
    curTx++;
    curTy++;
  }
  fillFlat(curTx, 305, 27);
  objects.dashPads.push({ x: (curTx + 3) * 16, y: 27 * 16, dir: 1, cooldown: 0 });

  const loop2Tx = 272;
  terrain.stampLoop(loop2Tx, 27, 8);
  objects.addRingArc(loop2Tx * 16, 27 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  objects.scenery.push({ x: 288 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.addRingLine(284 * 16, 27 * 16 - 24, 6, 22, 0);

  // =========================================================================
  // SECTION 4B: Submerged Jade Aqueduct, Push-Block Crypt & Temple Waves (tx 306..468)
  // =========================================================================
  objects.checkpoints.push({ x: 298 * 16, y: 27 * 16, activated: false });
  objects.springs.push({ x: 302 * 16, y: 27 * 16, dir: 'up_right', color: 'red', animTimer: 0 });
  // Flooded lower aqueduct floor (waterLevelY = 31*16 -> submerged at ty=37 with Air Bubblers & Bubble Shield)
  fillFlat(306, 378, 37);
  objects.airBubblers.push({ x: 322 * 16, y: 37 * 16, timer: 0 });
  objects.airBubblers.push({ x: 356 * 16, y: 37 * 16, timer: 45 });
  objects.monitors.push({ x: 336 * 16, y: 37 * 16, kind: 'bubble', broken: false });
  objects.addRingLine(326 * 16, 37 * 16 - 24, 6, 22, 0);
  objects.springs.push({ x: 374 * 16, y: 37 * 16, dir: 'up', color: 'red', animTimer: 0 });

  // Mid temple bridge & swinging chandeliers across the flooded hall (ty=27)
  objects.addBridge(306 * 16, 27 * 16, 14);
  for (let tx = 320; tx <= 338; tx++) terrain.setTile(tx, 27, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 324 * 16, y: 27 * 16, kind: 'ruins_pillar' });
  objects.addPushBlock(328 * 16, 27 * 16);
  objects.monitors.push({ x: 334 * 16, y: 27 * 16, kind: 'ring', broken: false });
  objects.addSwingingPlatform(348 * 16, 18 * 16, 5, 0.9, 0.032, 0);
  objects.addSwingingPlatform(362 * 16, 18 * 16, 5, 0.9, 0.032, Math.PI);
  objects.enemies.push({
    x: 313 * 16,
    y: 35 * 16,
    startX: 313 * 16,
    startY: 35 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 0,
  });

  // High aqueduct skyway (reached via the opening red spring at tx=302!)
  for (let tx = 310; tx <= 326; tx++) terrain.setTile(tx, 17, TILE.PLATFORM_GRASS, 'solid');
  for (let tx = 334; tx <= 352; tx++) terrain.setTile(tx, 16, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(312 * 16, 17 * 16 - 24, 6, 20, 0);
  objects.monitors.push({ x: 344 * 16, y: 16 * 16, kind: 'shoes', broken: false });
  objects.scenery.push({ x: 340 * 16, y: 17 * 16, kind: 'waterfall' });

  // Sweeping 26° climb out of the flooded hall (tx 379..398 -> ty 27) + 14° temple wave crest!
  let hTx = 379;
  for (let ty = 36; ty >= 27; ty--) {
    fillColumn(hTx++, ty, TILE.SLOPE_26_UP_A);
    fillColumn(hTx++, ty, TILE.SLOPE_26_UP_B);
  }
  fillFlat(hTx, hTx + 8, 27);
  objects.dashPads.push({ x: (hTx + 2) * 16, y: 27 * 16, dir: 1, cooldown: 0 });
  hTx += 9;
  // 14° jade temple speed hill (tx 408..444)
  for (let ty = 26; ty >= 23; ty--) {
    fillColumn(hTx++, ty, TILE.SLOPE_14_UP_1);
    fillColumn(hTx++, ty, TILE.SLOPE_14_UP_2);
    fillColumn(hTx++, ty, TILE.SLOPE_14_UP_3);
    fillColumn(hTx++, ty, TILE.SLOPE_14_UP_4);
  }
  fillFlat(hTx, hTx + 6, 23);
  objects.scenery.push({ x: (hTx + 3) * 16, y: 23 * 16, kind: 'ruins_pillar' });
  objects.addRingArc((hTx + 3) * 16, 23 * 16 - 26, 36, -Math.PI * 0.85, -Math.PI * 0.15, 5);
  hTx += 7;
  for (let ty = 23; ty < 27; ty++) {
    fillColumn(hTx++, ty, TILE.SLOPE_14_DOWN_1);
    fillColumn(hTx++, ty, TILE.SLOPE_14_DOWN_2);
    fillColumn(hTx++, ty, TILE.SLOPE_14_DOWN_3);
    fillColumn(hTx++, ty, TILE.SLOPE_14_DOWN_4);
  }
  fillFlat(hTx, W - 1, 27);
  objects.enemies.push({
    x: 458 * 16,
    y: 27 * 16 - 15,
    startX: 458 * 16,
    startY: 27 * 16 - 15,
    vx: -0.7,
    patrolRange: 36,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });

  // =========================================================================
  // SECTION 5: Zone 2 Finale — EGGMOBILE HYDRO-MK.II (exact 1-screen 424px lock!) + Signpost!
  // =========================================================================
  const homeX = 492 * 16;
  const arenaMinX = homeX - 212; // exact 424px SCREEN_WIDTH lock!
  const arenaMaxX = arenaMinX + 424;
  objects.scenery.push({ x: arenaMinX + 26, y: 27 * 16, kind: 'ruins_pillar' });
  objects.scenery.push({ x: arenaMaxX - 26, y: 27 * 16, kind: 'ruins_pillar' });

  objects.boss = {
    name: 'EGGMOBILE HYDRO-MK.II',
    kind: 'eggmobile',
    x: homeX + 48,
    y: 27 * 16 - 210,
    homeX,
    homeY: 27 * 16 - 128,
    arenaMinX,
    arenaMaxX,
    triggerX: arenaMinX + 56,
    hp: 8,
    maxHp: 8,
    spikeCount: 0,
    spikeOrbitAngle: 0,
    chainLinks: 5,
    ballAngle: 0,
    ballX: homeX + 32,
    ballY: 27 * 16 - 28,
    facing: -1,
    enraged: false,
    phase: 0,
    state: 'sleeping',
    hurtTimer: 0,
    attackTimer: 0,
    diveTimer: 0,
    defeatTimer: 0,
    dropSignpostOnDefeat: true,
  };

  objects.signpost = {
    x: homeX + 40,
    y: 27 * 16 - 200,
    groundY: 27 * 16,
    vy: 0,
    falling: false,
    hidden: true,
    triggered: false,
    spinTimer: 0,
  };

  return {
    name: 'HYDRO RUINS ACT 1',
    zoneName: 'HYDRO RUINS',
    actNumber: 1,
    biome: 'ruins',
    theme: 'sunset',
    waterLevelY: 31 * TILE_SIZE,
    terrain,
    objects,
    loops: [
      { centerTx: loop1Tx, bottomFloorTy: 27, radiusTiles: 8 },
      { centerTx: loop2Tx, bottomFloorTy: 27, radiusTiles: 8 },
    ],
    spawnX: 64,
    spawnY: 24 * TILE_SIZE - 22,
  };
}
