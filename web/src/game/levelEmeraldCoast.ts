import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { BiomeId } from './biome';
import { LevelObjects } from './objects';

export interface LoopPlacement {
  centerTx: number;
  bottomFloorTy: number;
  radiusTiles: number;
}

export interface LevelData {
  name: string;
  zoneName: string;
  actNumber: 1 | 2;
  biome?: BiomeId;
  theme?: 'morning' | 'sunset';
  /** Optional underwater surface Y in world pixels (triggers authentic Mega Drive underwater physics!) */
  waterLevelY?: number;
  terrain: TerrainMap;
  objects: LevelObjects;
  loops?: LoopPlacement[];
  spawnX: number;
  spawnY: number;
}

/**
 * Builds "Emerald Coast Act 1" — Authentic multi-tier Sonic 3 & Knuckles coastal stage!
 * - True High / Mid / Low vertical branching routes with real risk-reward
 * - Rolling 26°/45° hills, 2 grand 224px 360° loops, S-Tube speed tunnel
 * - Collapsing Ledges, Swinging Pendulum Platforms, Sagging Log Bridges
 * - Lush Palm Trees, Animated Waterfalls, Crabmeat / MotoBug / BuzzBomber / Chopper badniks
 * - Scarce, meaningful Monitors (only 4 total, hidden on upper routes / behind breakable walls!)
 * - 2 Hidden Giant Rings for Special Stage Chaos Emeralds -> Giganorbi Mini-Boss + Signpost!
 */
export function buildEmeraldCoastAct1(): LevelData {
  const W = 340; // 5440 px wide
  const H = 44;  // 704 px tall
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
  // SECTION 1: Coastal Palm Runway & First Rollercoaster Valley (tx 0..54)
  // =========================================================================
  fillFlat(0, 22, 26);
  objects.scenery.push({ x: 88, y: 26 * 16, kind: 'palm' });
  objects.scenery.push({ x: 132, y: 26 * 16, kind: 'sunflower_ghz' });
  objects.scenery.push({ x: 248, y: 26 * 16, kind: 'palm' });
  objects.scenery.push({ x: 296, y: 26 * 16, kind: 'purple_flower' });
  objects.rocks.push({ x: 185, y: 26 * 16 });
  objects.addRingLine(160, 26 * 16 - 48, 5, 22, 0);

  // Sweeping 26° descent into Crabmeat & MotoBug coastal basin (tx 23..48)
  let curTx = 23;
  let curTy = 26;
  for (let i = 0; i < 3; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_DOWN_B);
    curTx++;
    curTy++;
  }
  fillFlat(curTx, curTx + 12, curTy); // tx 29..41 at ty=29
  objects.scenery.push({ x: 31 * 16, y: curTy * 16, kind: 'sunflower_ghz' });
  objects.scenery.push({ x: 39 * 16, y: curTy * 16, kind: 'palm' });
  objects.enemies.push({
    x: 39 * 16,
    y: curTy * 16 - 70,
    startX: 39 * 16,
    startY: curTy * 16 - 70,
    vx: 0,
    vy: 0.75,
    patrolRange: 26,
    kind: 'coconuts',
    alive: true,
    phase: 0,
  });
  objects.addRingLine(30 * 16, curTy * 16 - 24, 5, 22, 0);
  objects.enemies.push({
    x: 34 * 16,
    y: curTy * 16 - 14,
    startX: 34 * 16,
    startY: curTy * 16 - 14,
    vx: -0.9,
    patrolRange: 48,
    kind: 'motobug',
    alive: true,
    phase: 0,
  });
  objects.enemies.push({
    x: 39 * 16,
    y: curTy * 16 - 15,
    startX: 39 * 16,
    startY: curTy * 16 - 15,
    vx: -0.65,
    patrolRange: 36,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });

  // High shortcut floating canopy over the first valley (reachable via skilled jump or yellow spring!)
  objects.springs.push({ x: 22 * 16, y: 26 * 16, dir: 'up_right', color: 'yellow', animTimer: 0 });
  for (let tx = 28; tx <= 35; tx++) terrain.setTile(tx, 18, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingArc(31.5 * 16, 18 * 16 - 14, 34, -Math.PI * 0.85, -Math.PI * 0.15, 5);
  objects.addCollapsingLedge(40 * 16, 18 * 16, 64);

  curTx = 42;
  for (let i = 0; i < 3; i++) {
    curTy--;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_A);
    curTx++;
    fillColumn(curTx, curTy, TILE.SLOPE_26_UP_B);
    curTx++;
  }

  // =========================================================================
  // SECTION 2: Speed Runway & GRAND 360° LOOP #1 (tx 48..94, y=26)
  // =========================================================================
  fillFlat(curTx, 94, 26);
  objects.scenery.push({ x: 52 * 16, y: 26 * 16, kind: 'palm' });
  objects.scenery.push({ x: 56 * 16, y: 26 * 16, kind: 'purple_flower' });
  objects.addRingLine(56 * 16, 26 * 16 - 24, 5, 22, 0);

  const loop1CenterTx = 72;
  terrain.stampLoop(loop1CenterTx, 26, 8);
  objects.addRingArc(loop1CenterTx * 16, 26 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // Diagonal Red Spring after loop launches up to the High Canopy Skyway!
  objects.springs.push({ x: 90 * 16, y: 26 * 16, dir: 'up_right', color: 'red', animTimer: 0 });
  objects.addRingArc(94 * 16, 20 * 16, 46, -Math.PI * 0.85, -Math.PI * 0.2, 5);

  // =========================================================================
  // SECTION 3: TRUE 3-TIER EMERALD GORGE (tx 95..178)
  //   HIGH (ty=13..15): Swinging Platforms + Collapsing Ledges + Lightning Shield + Giant Ring #1!
  //   MID  (ty=25..26): Waterfalls + Sagging Log Bridge + Crabmeat + Breakable Wall (Flame Shield)
  //   LOW  (ty=35..36): Mossy Ravine + Spikes + Secret 10-Ring + Red Escape Spring!
  // =========================================================================

  // --- HIGH SKYWAY (tx 98..172, ty 13..16) ---
  for (let tx = 98; tx <= 112; tx++) terrain.setTile(tx, 16, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 102 * 16, y: 16 * 16, kind: 'palm' });
  objects.addRingLine(101 * 16, 16 * 16 - 24, 5, 22, 0);
  // Swinging Pendulum Platform #1 across the high chasm!
  objects.addSwingingPlatform(119 * 16, 9 * 16, 5, 1.0, 0.032, 0);
  objects.addRingArc(119 * 16, 15 * 16, 40, -Math.PI * 0.8, -Math.PI * 0.2, 5);

  // High Mid-Island with BuzzBomber + Monitor #1 (Lightning Shield)
  for (let tx = 126; tx <= 140; tx++) terrain.setTile(tx, 15, TILE.PLATFORM_GRASS, 'solid');
  objects.monitors.push({ x: 133 * 16, y: 15 * 16, kind: 'lightning', broken: false });
  objects.enemies.push({
    x: 134 * 16,
    y: 10 * 16,
    startX: 134 * 16,
    startY: 10 * 16,
    vx: -1.1,
    patrolRange: 48,
    kind: 'buzzbomber',
    alive: true,
    phase: 0,
  });

  // Collapsing Ledge bridge -> Upper skyway bonus rings!
  objects.addCollapsingLedge(146 * 16, 15 * 16, 64);
  for (let tx = 152; tx <= 166; tx++) terrain.setTile(tx, 13, TILE.PLATFORM_GRASS, 'solid');
  objects.addRingLine(155 * 16, 13 * 16 - 24, 5, 22, 0);
  objects.scenery.push({ x: 154 * 16, y: 13 * 16, kind: 'sunflower_ghz' });

  // --- MID ROUTE (tx 95..178, ty 26) ---
  // Waterfalls pour naturally out from underneath the upper floating cliff ledges (ty=16 & ty=15)!
  objects.scenery.push({ x: 105 * 16, y: 17 * 16, kind: 'waterfall' });
  objects.scenery.push({ x: 133 * 16, y: 16 * 16, kind: 'waterfall' });
  // Physical Sagging Log Bridge over Choppers (tx 95..110)
  objects.addBridge(95 * 16, 26 * 16, 16);
  objects.addRingArc(103 * 16, 26 * 16 - 22, 46, -Math.PI * 0.85, -Math.PI * 0.15, 6);
  objects.enemies.push({
    x: 100 * 16,
    y: 34 * 16,
    startX: 100 * 16,
    startY: 34 * 16,
    vx: 0,
    vy: -7.0,
    patrolRange: 0,
    kind: 'chopper',
    alive: true,
    phase: 0,
  });
  objects.enemies.push({
    x: 106 * 16,
    y: 34 * 16,
    startX: 106 * 16,
    startY: 34 * 16,
    vx: 0,
    vy: -4.4,
    patrolRange: 0,
    kind: 'chopper',
    alive: true,
    phase: 1.5,
  });

  // Mid Island (tx 111..140) with Breakable Wall guarding Monitor #2 (Flame Shield) + Camouflaging Newtron!
  for (let tx = 111; tx <= 140; tx++) terrain.setTile(tx, 26, TILE.PLATFORM_GRASS, 'solid');
  objects.scenery.push({ x: 115 * 16, y: 26 * 16, kind: 'palm' });
  objects.enemies.push({
    x: 118 * 16,
    y: 26 * 16 - 19,
    startX: 118 * 16,
    startY: 26 * 16 - 19,
    vx: 0,
    patrolRange: 0,
    kind: 'newtron',
    alive: true,
    phase: 0,
    cloakAlpha: 0.25,
  });
  objects.breakableWalls.push({ x: 122 * 16, y: 26 * 16, broken: false });
  objects.monitors.push({ x: 127 * 16, y: 26 * 16, kind: 'flame', broken: false });
  objects.enemies.push({
    x: 135 * 16,
    y: 26 * 16 - 15,
    startX: 135 * 16,
    startY: 26 * 16 - 15,
    vx: -0.7,
    patrolRange: 38,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });

  // Moving EHZ platform + Collapsing Ledge spanning back to main cliff
  objects.movingPlatforms.push({
    x: 147 * 16,
    y: 26 * 16,
    baseX: 147 * 16,
    baseY: 26 * 16,
    ampX: 40,
    ampY: 0,
    speed: 0.032,
    phase: 0,
  });
  objects.addCollapsingLedge(158 * 16, 26 * 16, 64);

  // --- LOW ROUTE (tx 95..174, ty 36) — Risky floor with Spikes, Crabmeat, 10-Ring Alcove & Escape Spring! ---
  fillFlat(95, 174, 36);
  objects.spikes.push({ x: 112 * 16, y: 36 * 16 });
  objects.addRingLine(116 * 16, 36 * 16 - 24, 5, 22, 0);
  objects.enemies.push({
    x: 126 * 16,
    y: 36 * 16 - 15,
    startX: 126 * 16,
    startY: 36 * 16 - 15,
    vx: -0.75,
    patrolRange: 44,
    kind: 'crabmeat',
    alive: true,
    phase: 1,
  });
  objects.breakableWalls.push({ x: 138 * 16, y: 36 * 16, broken: false });
  objects.monitors.push({ x: 143 * 16, y: 36 * 16, kind: 'ring', broken: false });
  objects.addPushBlock(149 * 16, 36 * 16);
  objects.spikes.push({ x: 154 * 16, y: 36 * 16 });
  // Pinball Bumper bounce pair + Red Vertical Spring rocketing from Low Route back up!
  objects.addBumper(162 * 16, 33 * 16);
  objects.addBumper(165 * 16, 30 * 16);
  objects.springs.push({ x: 168 * 16, y: 36 * 16, dir: 'up', color: 'red', animTimer: 0 });
  objects.addRingLine(168 * 16, 33 * 16, 4, 0, -24);

  // Rejoin cliff climb & Starpost Checkpoint (tx 175..196)
  fillFlat(175, 196, 26);
  objects.scenery.push({ x: 178 * 16, y: 26 * 16, kind: 'palm' });
  objects.checkpoints.push({ x: 183 * 16, y: 26 * 16, activated: false });
  objects.scenery.push({ x: 188 * 16, y: 26 * 16, kind: 'sunflower_ghz' });
  objects.rocks.push({ x: 192 * 16, y: 26 * 16 });

  // =========================================================================
  // SECTION 4: 45° Rollercoaster Plunge, S-Tube Tunnel & Collapsing Run (tx 197..236)
  // =========================================================================
  curTx = 197;
  curTy = 26;
  for (let i = 0; i < 4; i++) {
    fillColumn(curTx, curTy, TILE.SLOPE_45_DOWN);
    curTx++;
    curTy++;
  }
  fillFlat(curTx, curTx + 14, curTy); // tx 201..215 at ty=30
  // High-speed S-Tube boost tunnel through the valley floor!
  objects.speedTubes.push({
    x: 205 * 16,
    y: 30 * 16 - 16,
    w: 96,
    h: 40,
    exitDir: 1,
    boostSpeed: 12.5,
  });
  objects.addRingLine(202 * 16, 30 * 16 - 20, 7, 22, 0);
  // Roof arch visually framing the S-Tube!
  for (let tx = 202; tx <= 212; tx++) {
    terrain.setTile(tx, 25, TILE.GRASS_FLAT, 'solid');
    terrain.setTile(tx, 26, TILE.DIRT_FULL, 'solid');
  }
  objects.scenery.push({ x: 207 * 16, y: 25 * 16, kind: 'palm' });

  curTx = 216;
  for (let i = 0; i < 4; i++) {
    curTy--;
    fillColumn(curTx, curTy, TILE.SLOPE_45_UP);
    curTx++;
  }

  // =========================================================================
  // SECTION 5: 16-bit Dash Pad, Grand 360° Loop #2 & Secret Giant Ring #2 (tx 220..302)
  // =========================================================================
  fillFlat(curTx, W - 1, 26);
  objects.scenery.push({ x: 224 * 16, y: 26 * 16, kind: 'palm' });
  objects.enemies.push({
    x: 224 * 16,
    y: 26 * 16 - 72,
    startX: 224 * 16,
    startY: 26 * 16 - 72,
    vx: 0,
    vy: 0.75,
    patrolRange: 26,
    kind: 'coconuts',
    alive: true,
    phase: 1,
  });
  objects.dashPads.push({ x: 235 * 16, y: 26 * 16, dir: 1, cooldown: 0 });

  const loop2CenterTx = 252;
  terrain.stampLoop(loop2CenterTx, 26, 8);
  objects.addRingArc(loop2CenterTx * 16, 26 * 16 - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);

  // High secret ledge past Loop #2 with Swinging Platform -> Monitor #4 (Speed Shoes) & Giant Ring #2!
  objects.springs.push({ x: 270 * 16, y: 26 * 16, dir: 'up_right', color: 'red', animTimer: 0 });
  objects.addSwingingPlatform(278 * 16, 10 * 16, 4, 0.95, 0.035, 0.8);
  for (let tx = 283; tx <= 295; tx++) terrain.setTile(tx, 16, TILE.PLATFORM_GRASS, 'solid');
  objects.monitors.push({ x: 286 * 16, y: 16 * 16, kind: 'shoes', broken: false });
  objects.giantRings.push({ x: 292 * 16, y: 16 * 16 - 34, collected: false, flashTimer: 0 });

  // Final badnik combo leading into Boss Arena
  objects.enemies.push({
    x: 278 * 16,
    y: 26 * 16 - 14,
    startX: 278 * 16,
    startY: 26 * 16 - 14,
    vx: -1.1,
    patrolRange: 44,
    kind: 'motobug',
    alive: true,
    phase: 0,
  });
  objects.enemies.push({
    x: 288 * 16,
    y: 26 * 16 - 15,
    startX: 288 * 16,
    startY: 26 * 16 - 15,
    vx: -0.7,
    patrolRange: 36,
    kind: 'crabmeat',
    alive: true,
    phase: 0,
  });
  objects.enemies.push({
    x: 294 * 16,
    y: 20 * 16,
    startX: 294 * 16,
    startY: 20 * 16,
    vx: -1.2,
    patrolRange: 48,
    kind: 'buzzbomber',
    alive: true,
    phase: 2,
  });
  objects.addRingLine(276 * 16, 26 * 16 - 24, 8, 22, 0);
  objects.scenery.push({ x: 302 * 16, y: 26 * 16, kind: 'palm' });
  objects.scenery.push({ x: 312 * 16, y: 26 * 16, kind: 'purple_flower' });

  // =========================================================================
  // SECTION 6: Act 1 Eggmobile Wrecking-Ball Boss (exact 1-screen 424px locked arena!)
  // =========================================================================
  const homeX = 320 * 16;
  const arenaMinX = homeX - 212; // exact 424px SCREEN_WIDTH lock!
  const arenaMaxX = arenaMinX + 424;
  objects.boss = {
    name: 'EGGMOBILE WRECKER',
    kind: 'eggmobile',
    x: homeX + 48,
    y: 26 * 16 - 200,
    homeX,
    homeY: 26 * 16 - 118,
    arenaMinX,
    arenaMaxX,
    triggerX: arenaMinX + 56,
    hp: 6,
    maxHp: 6,
    spikeCount: 0,
    spikeOrbitAngle: 0,
    chainLinks: 4,
    ballAngle: 0,
    ballX: 324 * 16,
    ballY: 26 * 16 - 34,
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
    x: 323 * 16,
    y: 26 * 16 - 200,
    groundY: 26 * 16,
    vy: 0,
    falling: false,
    hidden: true,
    triggered: false,
    spinTimer: 0,
  };

  return {
    name: 'EMERALD COAST ACT 1',
    zoneName: 'EMERALD COAST',
    actNumber: 1,
    theme: 'morning',
    terrain,
    objects,
    loops: [
      { centerTx: loop1CenterTx, bottomFloorTy: 26, radiusTiles: 8 },
      { centerTx: loop2CenterTx, bottomFloorTy: 26, radiusTiles: 8 },
    ],
    spawnX: 64,
    spawnY: 26 * TILE_SIZE - 22,
  };
}
