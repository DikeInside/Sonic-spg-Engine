import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { LevelObjects } from './objects';

/**
 * Builds "Emerald Coast Act 2" — Golden Sunset 3-Tier Sonic 3&K Showcase with UNDERWATER LOWER LAGOON!
 * - Sunset cliff drop + S-Tube -> 16-bit Dash Pad -> Grand 360° Loop #1
 * - High Sunset Skyway (Swinging Pendulum Platforms, Collapsing Cliffs, Hidden Giant Ring #1)
 * - Mid Canyon (Twin Sagging Log Bridges, Animated Waterfalls, Crabmeats, Breakable Wall)
 * - Low Flooded Lagoon (waterLevelY = 33*16: authentic underwater gravity, Air Bubblers, Bubble Shield, Giant Ring #2!)
 * - Rollercoaster hills + Grand 360° Loop #2 -> Giganorbi Mk.II Boss -> Animal Capsule!
 */
export function buildEmeraldCoastAct2(): LevelData {
  const W = 360; // 5760 px wide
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
  // SECTION 1: Sunset Canyon Launch Cliff -> 45° Plunge -> Loop #1 (tx 0..64)
  // =========================================================================
  fillFlat(0, 14, 22);
  objects.scenery.push({ x: 92, y: 22 * 16, kind: 'palm' });
  objects.scenery.push({ x: 168, y: 22 * 16, kind: 'purple_flower' });
  objects.addRingLine(148, 22 * 16 - 24, 4, 22, 0);

  let curTx = 15;
  let curTy = 22;
  for (let i = 0; i < 4; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_45_DOWN);
    curTx++;
    curTy++;
  }
  fillFlat(curTx, 64, 26);
  objects.dashPads.push({ x: 25 * 16, y: 26 * 16, dir: 1, cooldown: 0 });
  objects.addRingLine(29 * 16, 26 * 16 - 24, 6, 22, 0);

  const loop1Tx = 46;
  terrain.stampLoop(loop1Tx, 26, 8);
  objects.addRingArc(loop1Tx * 16, 26 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // =========================================================================
  // SECTION 2: 3-TIER SUNSET SKYWAY / BRIDGES / FLOODED UNDERWATER LAGOON (tx 65..185)
  //   Water level sits at ty = 33 (y = 528px) across the lower lagoon!
  // =========================================================================
  fillFlat(65, 76, 26);
  objects.scenery.push({ x: 68 * 16, y: 26 * 16, kind: 'palm' });
  objects.enemies.push({
    x: 68 * 16,
    y: 26 * 16 - 72,
    startX: 68 * 16,
    startY: 26 * 16 - 72,
    vx: 0,
    vy: 0.75,
    patrolRange: 26,
    kind: 'coconuts',
    alive: true,
    phase: 0,
  });
  objects.springs.push({ x: 72 * 16, y: 26 * 16, dir: 'up_right', color: 'red', animTimer: 0 });

  // --- HIGH SUNSET SKYWAY (ty 12..18, tx 79..174) ---
  for (let tx = 79; tx <= 91; tx++) terrain.setTile(tx, 18, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(81 * 16, 18 * 16 - 24, 5, 22, 0);
  objects.springs.push({ x: 89 * 16, y: 18 * 16, dir: 'up_right', color: 'red', animTimer: 0 });

  for (let tx = 96; tx <= 108; tx++) terrain.setTile(tx, 12, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 100 * 16, y: 12 * 16, kind: 'palm' });
  objects.monitors.push({ x: 104 * 16, y: 12 * 16, kind: 'flame', broken: false });

  // Twin Swinging Pendulum Platforms + Collapsing Ledge across the upper skyway!
  objects.addSwingingPlatform(116 * 16, 6 * 16, 5, 1.0, 0.034, 0);
  objects.addSwingingPlatform(128 * 16, 6 * 16, 5, 1.0, 0.034, Math.PI);
  objects.addRingArc(122 * 16, 12 * 16, 36, -Math.PI * 0.8, -Math.PI * 0.2, 5);

  for (let tx = 136; tx <= 150; tx++) terrain.setTile(tx, 13, TILE.PLATFORM_GRASS, 'solid');
  objects.enemies.push({
    x: 142 * 16,
    y: 9 * 16,
    startX: 142 * 16,
    startY: 9 * 16,
    vx: -1.3,
    patrolRange: 48,
    kind: 'buzzbomber',
    alive: true,
    phase: 0,
  });
  objects.addCollapsingLedge(156 * 16, 13 * 16, 64);
  for (let tx = 162; tx <= 174; tx++) terrain.setTile(tx, 12, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(164 * 16, 12 * 16 - 24, 5, 22, 0);

  // --- MID BRIDGE CANYON (ty 26, tx 77..176) ---
  // Waterfall pours directly out from beneath the upper Mid-Skyway cliff (ty=18) into the lagoon!
  objects.scenery.push({ x: 85 * 16, y: 19 * 16, kind: 'waterfall' });
  objects.addBridge(77 * 16, 26 * 16, 14);
  objects.enemies.push({
    x: 84 * 16,
    y: 34 * 16,
    startX: 84 * 16,
    startY: 34 * 16,
    vx: 0,
    vy: -7.2,
    patrolRange: 0,
    kind: 'chopper',
    alive: true,
    phase: 0,
  });

  // Mid Island with Breakable Wall hiding Monitor #2 (Speed Shoes) + Newtron
  for (let tx = 91; tx <= 116; tx++) terrain.setTile(tx, 26, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 94 * 16, y: 26 * 16, kind: 'palm' });
  objects.enemies.push({
    x: 96 * 16,
    y: 26 * 16 - 19,
    startX: 96 * 16,
    startY: 26 * 16 - 19,
    vx: 0,
    patrolRange: 0,
    kind: 'newtron',
    alive: true,
    phase: 0,
    cloakAlpha: 0.25,
  });
  objects.breakableWalls.push({ x: 100 * 16, y: 26 * 16, broken: false });
  objects.monitors.push({ x: 105 * 16, y: 26 * 16, kind: 'shoes', broken: false });
  objects.enemies.push({
    x: 112 * 16,
    y: 26 * 16 - 15,
    startX: 112 * 16,
    startY: 26 * 16 - 15,
    vx: -0.8,
    patrolRange: 34,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });

  // Second Bridge + Moving Platform
  objects.addBridge(117 * 16, 26 * 16, 14);
  objects.scenery.push({ x: 143 * 16, y: 14 * 16, kind: 'waterfall' });
  objects.enemies.push({
    x: 124 * 16,
    y: 34 * 16,
    startX: 124 * 16,
    startY: 34 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'chopper',
    alive: true,
    phase: 1.0,
  });
  objects.movingPlatforms.push({
    x: 140 * 16,
    y: 26 * 16,
    baseX: 140 * 16,
    baseY: 26 * 16,
    ampX: 48,
    ampY: 0,
    speed: 0.036,
    phase: 0,
  });
  objects.addCollapsingLedge(154 * 16, 26 * 16, 64);
  objects.addCollapsingLedge(164 * 16, 26 * 16, 64);

  // --- LOW FLOODED SUNSET LAGOON (ty 39, UNDERWATER below waterLevelY = 33*16!) ---
  fillFlat(77, 184, 39);
  objects.airBubblers.push({ x: 92 * 16, y: 39 * 16, timer: 10 });
  objects.airBubblers.push({ x: 128 * 16, y: 39 * 16, timer: 55 });
  objects.airBubblers.push({ x: 162 * 16, y: 39 * 16, timer: 90 });

  // Underwater Bubble Shield Monitor #3 -> infinite underwater breathing!
  objects.monitors.push({ x: 99 * 16, y: 39 * 16, kind: 'bubble', broken: false });
  objects.addRingLine(104 * 16, 39 * 16 - 24, 6, 22, 0);
  objects.enemies.push({
    x: 110 * 16,
    y: 39 * 16,
    startX: 110 * 16,
    startY: 39 * 16,
    vx: 0,
    vy: -6.8,
    patrolRange: 0,
    kind: 'masher',
    alive: true,
    phase: 0.6,
  });
  objects.spikes.push({ x: 118 * 16, y: 39 * 16 });
  objects.enemies.push({
    x: 136 * 16,
    y: 39 * 16 - 15,
    startX: 136 * 16,
    startY: 39 * 16 - 15,
    vx: -0.6,
    patrolRange: 44,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });
  // Underwater Secret Breakable Wall guarding Hidden Giant Ring #2!
  objects.breakableWalls.push({ x: 148 * 16, y: 39 * 16, broken: false });
  objects.giantRings.push({ x: 155 * 16, y: 39 * 16 - 34, collected: false, flashTimer: 0 });
  // Red Vertical Spring blasts you out of the lagoon with big splash onto the dry cliff!
  objects.springs.push({ x: 178 * 16, y: 39 * 16, dir: 'up', color: 'red', animTimer: 0 });
  objects.addRingLine(178 * 16, 35 * 16, 5, 0, -24);

  // =========================================================================
  // SECTION 3: Dry Cliff Starpost, S-Tube Hills & Grand 360° Loop #2 (tx 185..296)
  // =========================================================================
  fillFlat(185, 206, 26);
  objects.scenery.push({ x: 188 * 16, y: 26 * 16, kind: 'palm' });
  objects.checkpoints.push({ x: 194 * 16, y: 26 * 16, activated: false });
  objects.rocks.push({ x: 201 * 16, y: 26 * 16 });

  curTx = 207;
  curTy = 26;
  for (let i = 0; i < 3; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_B);
    curTx++;
    curTy++;
  }
  fillFlat(curTx, curTx + 14, curTy); // tx 213..227 at ty=29
  objects.speedTubes.push({
    x: 218 * 16,
    y: 29 * 16 - 16,
    w: 96,
    h: 40,
    exitDir: 1,
    boostSpeed: 13.0,
  });
  for (let tx = 215; tx <= 225; tx++) {
    terrain.setTile(tx, 24, TILE.GRASS_FLAT, 'solid');
    terrain.setTile(tx, 25, TILE.DIRT_FULL, 'solid');
  }
  objects.addRingLine(215 * 16, 29 * 16 - 20, 7, 22, 0);

  curTx = 228;
  for (let i = 0; i < 3; i++) {
    curTy--;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_B);
    curTx++;
  }

  fillFlat(curTx, W - 1, 26);
  objects.dashPads.push({ x: 244 * 16, y: 26 * 16, dir: 1, cooldown: 0 });

  const loop2Tx = 262;
  terrain.stampLoop(loop2Tx, 26, 8);
  objects.addRingArc(loop2Tx * 16, 26 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // High Swinging Platform past Loop #2 holding Monitor #4 (Invincibility) + Pinball Bumper Launch!
  objects.addBumper(278 * 16, 22 * 16);
  objects.addBumper(282 * 16, 19 * 16);
  objects.addSwingingPlatform(286 * 16, 10 * 16, 4, 0.9, 0.036, 0.4);
  for (let tx = 290; tx <= 298; tx++) terrain.setTile(tx, 17, TILE.PLATFORM_GRASS, 'solid');
  objects.monitors.push({ x: 294 * 16, y: 17 * 16, kind: 'invincibility', broken: false });

  objects.addRingLine(280 * 16, 26 * 16 - 24, 8, 22, 0);
  objects.enemies.push({
    x: 286 * 16,
    y: 26 * 16 - 14,
    startX: 286 * 16,
    startY: 26 * 16 - 14,
    vx: -1.2,
    patrolRange: 44,
    kind: 'motobug',
    alive: true,
    phase: 0,
  });
  objects.enemies.push({
    x: 292 * 16,
    y: 20 * 16,
    startX: 292 * 16,
    startY: 20 * 16,
    vx: -1.3,
    patrolRange: 48,
    kind: 'buzzbomber',
    alive: true,
    phase: 1,
  });
  objects.scenery.push({ x: 300 * 16, y: 26 * 16, kind: 'palm' });
  objects.scenery.push({ x: 336 * 16, y: 26 * 16, kind: 'palm' });

  // =========================================================================
  // SECTION 4: Act 2 Boss Arena ("GIGANORBI MK.II", exact 1-screen 424px lock!) + ANIMAL CAPSULE!
  // =========================================================================
  const homeX = 316 * 16;
  const arenaMinX = homeX - 212; // exact 424px SCREEN_WIDTH lock!
  const arenaMaxX = arenaMinX + 424;
  objects.boss = {
    name: 'GIGANORBI MK.II',
    x: homeX + 48,
    y: 26 * 16 - 190,
    homeX,
    homeY: 26 * 16 - 108,
    arenaMinX,
    arenaMaxX,
    triggerX: arenaMinX + 56,
    hp: 8,
    maxHp: 8,
    spikeCount: 3,
    spikeOrbitAngle: 0,
    phase: 0,
    state: 'sleeping',
    hurtTimer: 0,
    attackTimer: 0,
    diveTimer: 0,
    defeatTimer: 0,
    dropSignpostOnDefeat: false,
  };

  objects.capsule = {
    x: 344 * 16,
    y: 26 * 16,
    opened: false,
    openTimer: 0,
  };

  return {
    name: 'EMERALD COAST ACT 2',
    zoneName: 'EMERALD COAST',
    actNumber: 2,
    theme: 'sunset',
    waterLevelY: 33 * TILE_SIZE,
    terrain,
    objects,
    loops: [
      { centerTx: loop1Tx, bottomFloorTy: 26, radiusTiles: 8 },
      { centerTx: loop2Tx, bottomFloorTy: 26, radiusTiles: 8 },
    ],
    spawnX: 64,
    spawnY: 22 * TILE_SIZE - 22,
  };
}
