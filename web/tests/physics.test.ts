import { describe, expect, it } from 'vitest';
import { Camera } from '../src/engine/camera';
import { CollisionMode, PHYS, SCREEN_WIDTH } from '../src/engine/constants';
import { SonicAnimator } from '../src/engine/animator';
import { InputState, Player } from '../src/engine/player';
import { TailsSidekick } from '../src/engine/sidekick';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { validateEditorPlacement } from '../src/game/editor';
import { BonusStage } from '../src/game/bonusStage';
import { buildEmeraldCoastAct1 } from '../src/game/levelEmeraldCoast';
import { buildEmeraldCoastAct2 } from '../src/game/levelEmeraldCoastAct2';
import { buildHydroRuinsAct1 } from '../src/game/levelHydroRuins';
import { buildHydroRuinsAct2 } from '../src/game/levelHydroRuinsAct2';
import { BONUS_PORTAL_RINGS, BONUS_PORTAL_RISE, LevelObjects } from '../src/game/objects';
import { deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import {
  applyBoxFill,
  decodeLevelFromShareCode,
  encodeLevelToShareCode,
  resizeLevelWidth,
} from '../src/game/levelShare';
import { SpecialStage } from '../src/game/specialStage';
import { NO_INPUT, frame, freshState } from './kit';


function makeFlatTerrain(w = 60, h = 20): TerrainMap {
  const t = new TerrainMap(w, h);
  for (let x = 0; x < w; x++) {
    t.setTile(x, 12, TILE.GRASS_FLAT, 'solid');
    for (let y = 13; y < h; y++) t.setTile(x, y, TILE.DIRT_FULL, 'solid');
  }
  return t;
}

describe('1:1 Sonic 3 & Knuckles SPG Physics', () => {
  it('accelerates at exact Mega Drive ACC (0.046875) up to TOP (6.0)', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(48, 12 * 16 - 20);
    // Land on ground
    for (let i = 0; i < 10; i++) p.step(NO_INPUT, terrain);
    expect(p.grounded).toBe(true);

    p.step({ ...NO_INPUT, right: true }, terrain);
    expect(p.gsp).toBeCloseTo(PHYS.ACC, 6);

    for (let i = 0; i < 200; i++) p.step({ ...NO_INPUT, right: true }, terrain);
    expect(p.gsp).toBeCloseTo(PHYS.TOP, 6);
  });

  it('executes Sonic 3&K Spindash with exact rev & release velocity', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(48, 12 * 16 - 20);
    for (let i = 0; i < 10; i++) p.step(NO_INPUT, terrain);

    // Crouch + press jump to start spindash
    p.step({ ...NO_INPUT, down: true, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p.spindashing).toBe(true);

    // Rev 4 times -> rev reaches max 8.0
    for (let i = 0; i < 4; i++) {
      p.step({ ...NO_INPUT, down: true, jumpHeld: true, jumpPressed: true }, terrain);
    }
    expect(p.spindashRev).toBeGreaterThan(7);
    expect(p.spindashRev).toBeLessThan(8);

    // Rilascio: 8 + ⌊carica⌋ / 2 = 11,5 (SPG), meno un fotogramma di attrito in palla
    p.step(NO_INPUT, terrain);
    expect(p.spindashing).toBe(false);
    expect(p.rolling).toBe(true);
    expect(p.gsp).toBeCloseTo(11.5 - PHYS.ROLL_FRC, 5);
  });

  it('supports Sonic 3&K Insta-Shield and all 3 Elemental Shield air actions', () => {
    const terrain = makeFlatTerrain();

    // 1. Insta-Shield (no elemental shield)
    const p1 = new Player(64, 12 * 16 - 20);
    for (let i = 0; i < 10; i++) p1.step(NO_INPUT, terrain);
    p1.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p1.jumping).toBe(true);
    p1.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p1.instaShieldTimer).toBe(PHYS.INSTA_SHIELD_FRAMES);

    // 2. Flame Shield Air Dash
    const p2 = new Player(64, 12 * 16 - 20);
    p2.shield = 'flame';
    for (let i = 0; i < 10; i++) p2.step(NO_INPUT, terrain);
    p2.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    p2.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p2.xsp).toBeCloseTo(PHYS.FLAME_DASH_SPEED, 2);

    // 3. Bubble Shield Drop & Bounce
    const p3 = new Player(64, 12 * 16 - 20);
    p3.shield = 'bubble';
    for (let i = 0; i < 10; i++) p3.step(NO_INPUT, terrain);
    p3.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    for (let i = 0; i < 8; i++) p3.step({ ...NO_INPUT, jumpHeld: true }, terrain);
    p3.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p3.bubbleDropping).toBe(true);
    let bounced = false;
    for (let i = 0; i < 30; i++) {
      p3.step(NO_INPUT, terrain);
      if (p3.ysp < -6) {
        bounced = true;
        break;
      }
    }
    expect(bounced).toBe(true);

    // 4. Lightning Shield Double Jump
    const p4 = new Player(64, 12 * 16 - 20);
    p4.shield = 'lightning';
    for (let i = 0; i < 10; i++) p4.step(NO_INPUT, terrain);
    p4.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    for (let i = 0; i < 20; i++) p4.step(NO_INPUT, terrain);
    p4.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p4.ysp).toBeLessThan(-4.5);
  });

  it('completes a full 360-degree vertical loop in Emerald Coast Act 1', () => {
    const level = buildEmeraldCoastAct1();
    // Place Sonic on the runway right before Loop #1 (14 tiles before its center)
    const loop = level.loops![0];
    const p = new Player((loop.centerTx - 14) * 16, loop.bottomFloorTy * 16 - 20);
    for (let i = 0; i < 10; i++) p.step(NO_INPUT, level.terrain);
    expect(p.grounded).toBe(true);

    // Give Sonic spindash speed entering the grand 224px loop
    p.gsp = 13.0;

    const seenModes = new Set<CollisionMode>();
    let sawLayerB = false;

    for (let frame = 0; frame < 220; frame++) {
      p.step({ ...NO_INPUT, right: true }, level.terrain);
      seenModes.add(p.mode);
      if (p.layer === 1) sawLayerB = true;
    }

    // Must have traversed all 4 gravity modes around the 360° loop!
    expect(seenModes.has(CollisionMode.FLOOR)).toBe(true);
    expect(seenModes.has(CollisionMode.RIGHT_WALL)).toBe(true);
    expect(seenModes.has(CollisionMode.CEILING)).toBe(true);
    expect(seenModes.has(CollisionMode.LEFT_WALL)).toBe(true);
    // Must have switched to Plane B at the apex and exited cleanly past the loop!
    expect(sawLayerB).toBe(true);
    expect(p.x).toBeGreaterThan((loop.centerTx + 12) * 16);
  });

  it('treats rocks as solid obstacles and breaks monitors cleanly when rolling/jumping', () => {
    // Le rocce stanno in Act 2; il monitor dello scudo elettrico in Act 1
    const rockLevel = buildEmeraldCoastAct2();
    const level = buildEmeraldCoastAct1();
    const state = { score: 0, rings: 0, respawnX: 64, respawnY: 390, actClear: false };

    // 1. Solid rock stops Sonic walking into it from the left
    const rock = rockLevel.objects.rocks[0];
    const p1 = new Player(rock.x - 35, rock.y - 20);
    for (let i = 0; i < 60; i++) {
      p1.step({ ...NO_INPUT, right: true }, rockLevel.terrain);
      rockLevel.objects.update(p1, rockLevel.terrain, state);
    }
    expect(p1.x).toBeLessThan(rock.x);
    expect(p1.pushing).toBe(true);

    // 2. Jumping straight down onto a Lightning Shield monitor from above ALWAYS smashes it (never lands harmlessly on top!)
    const m0 = level.objects.monitors.find((m) => m.kind === 'lightning')!;
    const pJump = new Player(m0.x, m0.y - 30 - 24);
    pJump.jumping = true;
    pJump.rolling = true;
    pJump.grounded = false;
    pJump.ysp = 2.0;
    for (let i = 0; i < 20 && !m0.broken; i++) {
      pJump.step(NO_INPUT, level.terrain);
      level.objects.update(pJump, level.terrain, state);
    }
    expect(m0.broken).toBe(true);
    expect(pJump.shield).toBe('lightning');
    expect(pJump.ysp).toBeLessThan(0); // bounces upward off smashed monitor!
  });

  it('never falls through solid ground when dropping fast onto the loop exit shoulder', () => {
    // Partendo col fianco dentro la faccia esterna del loop: il muro lo spinge fuori e l'eroe resta sopra il pavimento,
    // mai dentro il terreno. Che poi scenda dalla spalla lo controlla drops.test.ts.
    const level = buildEmeraldCoastAct1();
    const loop = level.loops![0];
    const floorY = loop.bottomFloorTy * 16;
    const t = level.terrain;
    const inside = (x: number, y: number, layer: 0 | 1) => {
      const tx = Math.floor(x / 16);
      const ty = Math.floor(y / 16);
      const d = t.getTileDefAt(tx, ty, layer);
      return d.kind === 'solid' && d.mask[(Math.floor(y) - ty * 16) * 16 + (Math.floor(x) - tx * 16)] === 1;
    };
    const p = new Player(loop.centerTx * 16 + 145, floorY - 156);
    p.ysp = 12;
    p.grounded = false;
    p.layer = 0;

    // Il pavimento del loop vale finché l'eroe è sulla spalla: oltre, la strada dell'Act può scendere
    const shoulderEnd = loop.centerTx * 16 + loop.radiusTiles * 16 + 120;
    for (let i = 0; i < 60; i++) {
      p.step(NO_INPUT, level.terrain);
      expect(inside(p.x, p.y, p.layer), `fotogramma ${i}`).toBe(false);
      if (p.x < shoulderEnd) expect(p.y + p.heightRadius).toBeLessThanOrEqual(floorY);
    }
  });

  it('treats spike sides as solid safe walls and only damages when landing on the top tips', () => {
    const level = buildEmeraldCoastAct2();
    const state = { score: 0, rings: 0, respawnX: 64, respawnY: 390, actClear: false };
    const sp = level.objects.spikes[0];

    // 1. Walking horizontally into the SIDE of spikes stops Sonic cleanly with ZERO damage!
    const pSide = new Player(sp.x - 36, sp.y - 20);
    for (let i = 0; i < 40; i++) {
      pSide.step({ ...NO_INPUT, right: true }, level.terrain);
      level.objects.update(pSide, level.terrain, state);
    }
    expect(pSide.dead).toBe(false);
    expect(pSide.hurt).toBe(false);
    expect(pSide.pushing).toBe(true);
    expect(pSide.x).toBeLessThan(sp.x);

    // 2. Dropping onto the TOP TIPS of spikes with 0 rings triggers authentic Sonic 3 death sequence!
    const pTop = new Player(sp.x, sp.y - 32 - 18);
    pTop.ysp = 2.0;
    pTop.shield = 'none';
    level.objects.update(pTop, level.terrain, state);
    expect(pTop.dead).toBe(true);
    expect(pTop.ysp).toBe(-7.0);
    expect(pTop.events).toContain('death');
  });

  it('physically sags the log bridge under Sonic weight and holds Sonic cleanly', () => {
    const level = buildEmeraldCoastAct1();
    // Solo il ponte: niente pesci che saltano dalla pozza
    level.objects.enemies.length = 0;
    const state = { score: 0, rings: 0, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    const bridge = level.objects.bridges[0];
    const midX = bridge.x + (bridge.logCount * 16) / 2;
    const p = new Player(midX, bridge.y - 24);
    for (let i = 0; i < 30; i++) {
      p.step(NO_INPUT, level.terrain);
      level.objects.update(p, level.terrain, state);
    }
    expect(p.grounded).toBe(true);
    // Middle log must visibly dip downward (> 10px) under Sonic's weight!
    expect(bridge.logOffsets[Math.floor(bridge.logCount / 2)]).toBeGreaterThan(10);
  });

  it('blocks walking at breakable wall, shatters on fast roll, and spawns critters/1UP', () => {
    const level = buildEmeraldCoastAct2();
    const state = { score: 0, rings: 99, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    const wall = level.objects.breakableWalls[0];

    // 1. Walking into breakable wall stops Sonic
    const pWalk = new Player(wall.x - 36, wall.y - 20);
    for (let i = 0; i < 40; i++) {
      pWalk.step({ ...NO_INPUT, right: true }, level.terrain);
      level.objects.update(pWalk, level.terrain, state);
    }
    expect(wall.broken).toBe(false);
    expect(pWalk.x).toBeLessThan(wall.x);

    // 2. Fast roll smashes right through the breakable wall!
    const pRoll = new Player(wall.x - 40, wall.y - 20);
    for (let i = 0; i < 4; i++) pRoll.step(NO_INPUT, level.terrain);
    pRoll.gsp = 9.0;
    pRoll.rolling = true;
    let sawWallBreak = false;
    for (let i = 0; i < 15; i++) {
      pRoll.step(NO_INPUT, level.terrain);
      level.objects.update(pRoll, level.terrain, state);
      if (level.objects.events.includes('wall_break')) sawWallBreak = true;
    }
    expect(wall.broken).toBe(true);
    expect(sawWallBreak).toBe(true);

    // 3. Collecting rings past 100 awards 1UP!
    const freshState = { score: 0, rings: 99, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    const r = level.objects.rings[0];
    const pRing = new Player(r.x, r.y);
    level.objects.update(pRing, level.terrain, freshState);
    expect(freshState.rings).toBe(100);
    expect(freshState.lives).toBe(4);
    expect(level.objects.events).toContain('extra_life');
  });

  it('detects edge balance when Sonic stands on the precipice of a ledge', () => {
    const terrain = makeFlatTerrain(20, 20);
    // Cut off terrain after tile x=10 so x=160 is a drop-off ledge
    for (let x = 10; x < 20; x++) {
      for (let y = 0; y < 20; y++) terrain.setTile(x, y, TILE.EMPTY, 'solid');
    }
    // Stand with center slightly past x=160 (right foot over air, left foot still on tile 9)
    const p = new Player(162, 12 * 16 - 20);
    for (let i = 0; i < 10; i++) p.step(NO_INPUT, terrain);
    expect(p.grounded).toBe(true);
    expect(p.balancing).toBeGreaterThan(0);
  });

  it('triggers Act 1 Giganorbi Mini-Boss, takes hits, and drops falling Signpost on defeat', () => {
    const level = buildEmeraldCoastAct1();
    const state = { score: 0, rings: 10, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    const boss = level.objects.boss!;
    expect(boss.state).toBe('sleeping');
    expect(level.objects.signpost!.hidden).toBe(true);

    // Cross boss triggerX
    const p = new Player(boss.triggerX + 10, level.objects.signpost!.groundY! - 20);
    level.objects.update(p, level.terrain, state);
    expect(level.objects.events).toContain('boss_start');
    expect(boss.state).toBe('intro');

    // Fast-forward intro until active
    for (let i = 0; i < 80 && boss.state === 'intro'; i++) {
      level.objects.update(p, level.terrain, state);
    }
    expect(boss.state).toBe('active');

    // Attack boss 6 times until defeated
    for (let hit = 0; hit < 6; hit++) {
      boss.hurtTimer = 0;
      p.x = boss.x;
      p.y = boss.y - 10;
      p.jumping = true;
      p.rolling = true;
      level.objects.update(p, level.terrain, state);
    }
    expect(boss.state).toBe('dying');

    // Finish death chain explosion -> Signpost drops from the sky!
    for (let i = 0; i < 100; i++) {
      level.objects.update(p, level.terrain, state);
    }
    expect(boss.state).toBe('defeated');
    expect(level.objects.signpost!.hidden).toBe(false);
  });

  it('builds Emerald Coast Act 2 with working 360 loop and Animal Capsule critter fountain', () => {
    const level = buildEmeraldCoastAct2();
    const state = { score: 0, rings: 10, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 320, actClear: false };

    // 1. Traverse Act 2 Loop #1 cleanly
    const pLoop = new Player(30 * 16, 26 * 16 - 20);
    for (let i = 0; i < 10; i++) pLoop.step(NO_INPUT, level.terrain);
    pLoop.gsp = 13.0;
    const modes = new Set<CollisionMode>();
    for (let i = 0; i < 220; i++) {
      pLoop.step({ ...NO_INPUT, right: true }, level.terrain);
      modes.add(pLoop.mode);
    }
    expect(modes.has(CollisionMode.CEILING)).toBe(true);
    expect(pLoop.x).toBeGreaterThan(58 * 16);

    // 2. Jump onto Act 2 Animal Capsule button -> opens capsule, clears Act 2; it breaks and unleashes 12 critters
    const cap = level.objects.capsule!;
    const pCap = new Player(cap.x, cap.y - 84);
    pCap.ysp = 3.0;
    pCap.jumping = true;
    level.objects.update(pCap, level.terrain, state);
    expect(cap.opened).toBe(true);
    expect(state.actClear).toBe(true);
    for (let i = 0; i < 50; i++) level.objects.update(pCap, level.terrain, state);
    expect(level.objects.critters.length).toBeGreaterThanOrEqual(12);
  });

  it('never gets stuck in hurt state when hit with Speed Shoes and landing on a solid object (bridge/platform)', () => {
    const level = buildEmeraldCoastAct1();
    const state = { score: 0, rings: 10, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    const bridge = level.objects.bridges[0];
    const midX = bridge.x + (bridge.logCount * 16) / 2;

    const p = new Player(midX, bridge.y - 30);
    p.speedShoesTimer = 600;
    p.applyHurt(midX + 16);
    expect(p.hurt).toBe(true);

    // Let Sonic arc downward and land directly onto the sagging log bridge!
    for (let i = 0; i < 60; i++) {
      p.step(NO_INPUT, level.terrain);
      level.objects.update(p, level.terrain, state);
    }
    expect(p.grounded).toBe(true);
    expect(p.hurt).toBe(false);
    expect(p.invulnTimer).toBeGreaterThan(0);

    // Verify Sonic can immediately run again!
    for (let i = 0; i < 15; i++) {
      p.step({ ...NO_INPUT, right: true }, level.terrain);
      level.objects.update(p, level.terrain, state);
    }
    expect(p.gsp).toBeGreaterThan(0.5);
  });

  it('traverses a 360-degree loop cleanly even at Speed Shoes top speed (gsp = 15.0)', () => {
    const level = buildEmeraldCoastAct1();
    const loop = level.loops![0];
    const p = new Player((loop.centerTx - 14) * 16, loop.bottomFloorTy * 16 - 20);
    for (let i = 0; i < 10; i++) p.step(NO_INPUT, level.terrain);
    p.speedShoesTimer = 900;
    p.gsp = 15.0;

    const seenModes = new Set<CollisionMode>();
    let sawLayerB = false;
    for (let f = 0; f < 220; f++) {
      p.step({ ...NO_INPUT, right: true }, level.terrain);
      seenModes.add(p.mode);
      if (p.layer === 1) sawLayerB = true;
    }
    expect(seenModes.has(CollisionMode.RIGHT_WALL)).toBe(true);
    expect(seenModes.has(CollisionMode.CEILING)).toBe(true);
    expect(seenModes.has(CollisionMode.LEFT_WALL)).toBe(true);
    expect(sawLayerB).toBe(true);
    expect(p.x).toBeGreaterThan((loop.centerTx + 12) * 16);
  });

  it('supports 1:1 Tails Helicopter Flight (mid-air lift, 8s stamina fatigue, and landing)', () => {
    const terrain = makeFlatTerrain();
    const tails = new Player(64, 12 * 16 - 20, 'tails');
    for (let i = 0; i < 10; i++) tails.step(NO_INPUT, terrain);
    expect(tails.grounded).toBe(true);

    // Jump, then press jump again mid-air to engage helicopter flight!
    tails.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    for (let i = 0; i < 10; i++) tails.step(NO_INPUT, terrain);
    const yBeforeFly = tails.y;
    tails.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    expect(tails.flying).toBe(true);

    // Repeatedly pump jump to gain altitude!
    for (let i = 0; i < 20; i++) {
      tails.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: i % 4 === 0 }, terrain);
    }
    expect(tails.y).toBeLessThan(yBeforeFly - 10);

    // Exhaust 8s stamina -> enters flyTired state!
    tails.flyTimer = 1;
    tails.step(NO_INPUT, terrain);
    expect(tails.flyTired).toBe(true);
  });

  it('supports 1:1 Knuckles Glide, Wall Grab/Climb, and passive Breakable Wall smashing', () => {
    const level = buildEmeraldCoastAct2();
    const state = { score: 0, rings: 0, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };

    // 1. Knuckles passive breakable-wall smash without spindashing!
    const wall = level.objects.breakableWalls[0];
    const knux = new Player(wall.x - 36, wall.y - 20, 'knuckles');
    for (let i = 0; i < 35; i++) {
      knux.step({ ...NO_INPUT, right: true }, level.terrain);
      level.objects.update(knux, level.terrain, state);
    }
    expect(wall.broken).toBe(true);

    // 2. Knuckles Glide + Wall Grab + Climb on a vertical wall!
    const climbTerrain = makeFlatTerrain(30, 20);
    // Build a tall vertical wall at tx = 14 (x = 224)
    for (let y = 4; y <= 12; y++) {
      climbTerrain.setTile(14, y, TILE.DIRT_FULL, 'solid');
    }
    const k2 = new Player(80, 12 * 16 - 20, 'knuckles');
    for (let i = 0; i < 8; i++) k2.step(NO_INPUT, climbTerrain);
    // Jump and initiate glide toward the wall
    k2.step({ ...NO_INPUT, right: true, jumpHeld: true, jumpPressed: true }, climbTerrain);
    for (let i = 0; i < 6; i++) k2.step({ ...NO_INPUT, right: true, jumpHeld: true }, climbTerrain);
    k2.step({ ...NO_INPUT, right: true, jumpHeld: true, jumpPressed: true }, climbTerrain);
    expect(k2.gliding).toBe(true);

    let grabbed = false;
    for (let i = 0; i < 60; i++) {
      k2.step({ ...NO_INPUT, right: true, jumpHeld: true }, climbTerrain);
      if (k2.climbing) {
        grabbed = true;
        break;
      }
    }
    expect(grabbed).toBe(true);

    // Climb upward along the wall!
    const yOnGrab = k2.y;
    for (let i = 0; i < 15; i++) {
      k2.step({ ...NO_INPUT, up: true }, climbTerrain);
    }
    expect(k2.y).toBeLessThan(yOnGrab - 10);
  });

  it('round-trips Act 1 & Act 2 cleanly through the portable SonicLevelJSON serializer', () => {
    const act2 = buildEmeraldCoastAct2();
    const json = serializeLevel(act2);
    expect(json.version).toBe(1);
    expect(json.theme).toBe('sunset');
    expect(json.loops.length).toBe(2);

    const restored = deserializeLevel(json);
    expect(restored.name).toBe(act2.name);
    expect(restored.theme).toBe('sunset');
    expect(restored.terrain.width).toBe(act2.terrain.width);
    expect(restored.terrain.switchers.length).toBe(act2.terrain.switchers.length);
    expect(restored.objects.rings.length).toBe(act2.objects.rings.length);
    expect(restored.objects.bridges.length).toBe(act2.objects.bridges.length);
    expect(restored.objects.boss?.maxHp).toBe(8);
    expect(restored.objects.capsule?.x).toBe(act2.objects.capsule?.x);
    expect(restored.waterLevelY).toBe(act2.waterLevelY);
    expect(restored.objects.collapsingLedges.length).toBe(act2.objects.collapsingLedges.length);
    expect(restored.objects.swingingPlatforms.length).toBe(act2.objects.swingingPlatforms.length);
    expect(restored.objects.giantRings.length).toBe(act2.objects.giantRings.length);
  });

  it('stands smoothly on top of rocks with zero 2-frame micro-bounce', () => {
    const level = buildEmeraldCoastAct2();
    const state = { score: 0, rings: 0, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    const rock = level.objects.rocks[0];
    const p = new Player(rock.x, rock.y - 28 - 22);
    // Drop onto top of rock
    for (let i = 0; i < 12; i++) {
      p.step(NO_INPUT, level.terrain);
      level.objects.update(p, level.terrain, state);
    }
    expect(p.grounded).toBe(true);
    // Must stay continuously grounded for 30 straight frames without flickering airborne!
    for (let i = 0; i < 30; i++) {
      p.step(NO_INPUT, level.terrain);
      level.objects.update(p, level.terrain, state);
      expect(p.grounded).toBe(true);
      expect(p.ysp).toBe(0);
    }
  });

  it('executes Sonic Mania Drop Dash on landing after holding jump in mid-air', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(64, 12 * 16 - 20);
    p.dropDashEnabled = true;
    for (let i = 0; i < 8; i++) p.step(NO_INPUT, terrain);

    // Jump
    p.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    for (let i = 0; i < 4; i++) p.step({ ...NO_INPUT, jumpHeld: true }, terrain);
    // Release jump 1 frame, then press & hold jump again to charge Drop Dash
    p.step(NO_INPUT, terrain);
    p.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: true }, terrain);
    let sawDropDash = false;
    for (let i = 0; i < 65; i++) {
      p.step({ ...NO_INPUT, jumpHeld: true }, terrain);
      if (p.events.includes('drop_dash')) {
        sawDropDash = true;
        break;
      }
    }
    expect(sawDropDash).toBe(true);
    expect(p.rolling).toBe(true);
    expect(p.gsp).toBeGreaterThanOrEqual(PHYS.DROP_DASH_SPEED - 0.1);
  });

  it('applies authentic underwater gravity, air countdown, and breathing bubble refill in Act 2 lagoon', () => {
    const act2 = buildEmeraldCoastAct2();
    expect(act2.waterLevelY).toBeDefined();
    const p = new Player(100 * 16, act2.waterLevelY! + 40);
    p.updateWater(act2.waterLevelY);
    expect(p.underwater).toBe(true);
    expect(p.events).toContain('splash');

    const beforeAir = p.airTimer;
    p.updateWater(act2.waterLevelY);
    expect(p.airTimer).toBe(beforeAir - 1);

    p.breatheAirBubble();
    expect(p.airTimer).toBe(PHYS.UNDERWATER_AIR_FRAMES);
    expect(p.events).toContain('breathe');
  });

  it('supports Collapsing Ledges, Swinging Platforms, Super Sonic, Tails Sidekick, and Editor anti-burial guard', () => {
    const act1 = buildEmeraldCoastAct1();
    const state = { score: 0, rings: 55, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };

    // 1. Collapsing Ledge crumbles after stepping on it
    const ledge = act1.objects.collapsingLedges[0];
    const pLedge = new Player(ledge.x, ledge.y - 22);
    for (let i = 0; i < 36; i++) {
      pLedge.step(NO_INPUT, act1.terrain);
      act1.objects.update(pLedge, act1.terrain, state);
    }
    expect(ledge.state).toBe('collapsed');

    // 2. Super Sonic transformation with 3 Emeralds + 50+ Rings!
    const floorY = act1.spawnY + 22;
    const floorTy = floorY / 16;
    const pSup = new Player(64, floorY - 20, 'sonic');
    expect(pSup.tryTransformSuper(55, 3)).toBe(true);
    expect(pSup.isSuper).toBe(true);
    expect(pSup.applyHurt(80)).toBe(false);

    // 3. Tails AI Sidekick rescues via flight when separated!
    const sk = new TailsSidekick(64, floorY - 20);
    const farLeader = new Player(600, floorY - 20, 'sonic');
    sk.step(farLeader, NO_INPUT, act1.terrain, false);
    expect(sk.player.flying).toBe(true);

    // 4. Editor Anti-Burial Guard blocks placing Monitor inside solid dirt & auto-snaps above ground!
    const buried = validateEditorPlacement(act1, 'monitor', 5, floorTy + 2); // solid underground dirt!
    expect(buried.valid).toBe(false);
    const hovered = validateEditorPlacement(act1, 'monitor', 5, floorTy - 3); // 2 tiles above the grass
    expect(hovered.valid).toBe(true);
    expect(hovered.snapped).toBe(true);
    expect(hovered.ty).toBe(floorTy - 1);
  });

  it('executes Sonic CD / Mania Super Peel-Out (hold UP + Jump 30f -> release UP launches at 12.0 px/f upright)', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(100, 12 * 16 - 20, 'sonic');
    for (let i = 0; i < 6; i++) p.step(NO_INPUT, terrain);
    expect(p.grounded).toBe(true);

    // Start Peel-Out: hold UP + tap Jump
    p.step({ ...NO_INPUT, up: true, jumpHeld: true, jumpPressed: true }, terrain);
    expect(p.peelOutCharging).toBe(true);
    expect(p.grounded).toBe(true);
    expect(p.jumping).toBe(false);

    // Hold UP for 30 frames to fully charge
    for (let i = 0; i < PHYS.PEEL_OUT_CHARGE_FRAMES; i++) {
      p.step({ ...NO_INPUT, up: true }, terrain);
    }
    expect(p.peelOutCharge).toBe(PHYS.PEEL_OUT_CHARGE_FRAMES);

    // Release UP -> upright burst at 12.0 px/f!
    p.step(NO_INPUT, terrain);
    expect(p.peelOutCharging).toBe(false);
    expect(p.rolling).toBe(false);
    expect(p.gsp).toBeGreaterThanOrEqual(PHYS.PEEL_OUT_SPEED - 0.15);
  });

  it('supports Tails Co-op Flight Carry (UP+Jump mid-air grabs Tails, steers upward, DOWN+Jump releases)', () => {
    const terrain = makeFlatTerrain(80, 24);
    const sonic = new Player(200, 12 * 16 - 60, 'sonic');
    sonic.grounded = false;
    sonic.ysp = -2;
    const sk = new TailsSidekick(200, 12 * 16 - 80);

    // Engage Co-op Carry mid-air!
    sk.step(sonic, { ...NO_INPUT, up: true, jumpPressed: true, jumpHeld: true }, terrain, false);
    expect(sk.carryingLeader).toBe(true);
    expect(sonic.carriedByTails).toBe(true);

    const startY = sonic.y;
    const startX = sonic.x;
    for (let i = 0; i < 20; i++) {
      const inp: InputState = { ...NO_INPUT, right: true, jumpPressed: i % 5 === 0, jumpHeld: i % 5 === 0 };
      sonic.step(inp, terrain);
      sk.step(sonic, inp, terrain, false);
    }
    expect(sonic.x).toBeGreaterThan(startX + 15);
    expect(sonic.y).toBeLessThan(startY - 10);

    // Detach cleanly with DOWN + Jump
    const releaseInp: InputState = { ...NO_INPUT, down: true, jumpPressed: true, jumpHeld: true };
    sk.step(sonic, releaseInp, terrain, false);
    expect(sk.carryingLeader).toBe(false);
    expect(sonic.carriedByTails).toBe(false);
    expect(sonic.jumping).toBe(true);
  });

  it('runs Multi-Phase Eggmobile Wrecking-Ball Boss (Phase 1 swing -> Phase 2 enraged -> defeat & Signpost)', () => {
    const act1 = buildEmeraldCoastAct1();
    const boss = act1.objects.boss!;
    expect(boss.kind).toBe('eggmobile');

    const p = new Player(boss.triggerX + 12, act1.objects.signpost!.groundY! - 20, 'sonic');
    const state = { score: 0, rings: 20, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };

    // Trigger intro & wait until active
    for (let i = 0; i < 90; i++) {
      act1.objects.update(p, act1.terrain, state);
      if (boss.state === 'active') break;
    }
    expect(boss.state).toBe('active');
    expect(boss.enraged).toBe(false);

    // Advance phase so wrecking ball swings
    for (let i = 0; i < 25; i++) act1.objects.update(p, act1.terrain, state);
    expect(Math.abs(boss.ballAngle ?? 0)).toBeGreaterThan(0.05);

    // Strike boss 3 times -> enters Phase 2 enraged (hp <= 3)!
    for (let hit = 0; hit < 3; hit++) {
      boss.hurtTimer = 0;
      p.x = boss.x;
      p.y = boss.y;
      p.jumping = true;
      p.rolling = true;
      act1.objects.update(p, act1.terrain, state);
    }
    act1.objects.update(p, act1.terrain, state);
    expect(boss.hp).toBe(3);
    expect(boss.enraged).toBe(true);

    // 3 more hits -> dying -> defeated + falling Signpost revealed!
    for (let hit = 0; hit < 3; hit++) {
      boss.hurtTimer = 0;
      p.x = boss.x;
      p.y = boss.y;
      p.jumping = true;
      p.rolling = true;
      act1.objects.update(p, act1.terrain, state);
    }
    expect(boss.state).toBe('dying');
    for (let i = 0; i < 100; i++) act1.objects.update(p, act1.terrain, state);
    expect(boss.state).toBe('defeated');
    expect(act1.objects.signpost?.hidden).toBe(false);
  });

  it('builds Zone 2 Hydro Ruins cleanly with biome ruins, underwater cistern, 360° stone loop & Eggmobile Mk.II', () => {
    const ruins = buildHydroRuinsAct1();
    expect(ruins.biome).toBe('ruins');
    expect(ruins.waterLevelY).toBeDefined();
    expect(ruins.objects.boss?.kind).toBe('eggmobile');
    expect(ruins.objects.signpost).not.toBeNull();

    // Verify 360° stone loop #1 traversal
    const loop1 = ruins.loops![0];
    const p = new Player((loop1.centerTx - 12) * 16, loop1.bottomFloorTy * 16 - 20, 'sonic');
    p.grounded = true;
    p.gsp = 11.5;
    let reachedCeiling = false;
    for (let i = 0; i < 120; i++) {
      p.step({ ...NO_INPUT, right: true }, ruins.terrain);
      if (p.mode === CollisionMode.CEILING) reachedCeiling = true;
    }
    expect(reachedCeiling).toBe(true);
    expect(p.x).toBeGreaterThan((loop1.centerTx + 6) * 16);

    // Serialize/deserialize preserves biome='ruins' and boss.kind='eggmobile'
    const rt = deserializeLevel(serializeLevel(ruins));
    expect(rt.biome).toBe('ruins');
    expect(rt.objects.boss?.kind).toBe('eggmobile');
    expect(rt.objects.boss?.chainLinks).toBe(5);
  });

  it('encodes/decodes URL share links, applies Box Fill, and resizes map width non-destructively', async () => {
    const ruins = buildHydroRuinsAct1();
    const code = await encodeLevelToShareCode(serializeLevel(ruins));
    expect(code.length).toBeGreaterThan(20);
    const decoded = await decodeLevelFromShareCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded!.biome).toBe('ruins');
    expect(decoded!.zoneName).toBe('HYDRO RUINS');

    // Box Fill & Box Erase
    const filled = applyBoxFill(ruins, 4, 18, 7, 20, false);
    expect(filled).toBe(12);
    expect(ruins.terrain.solid[18 * ruins.terrain.width + 5]).toBe(TILE.GRASS_FLAT);
    expect(ruins.terrain.solid[19 * ruins.terrain.width + 5]).toBe(TILE.DIRT_FULL);
    const erased = applyBoxFill(ruins, 4, 18, 7, 20, true);
    expect(erased).toBe(12);
    expect(ruins.terrain.solid[18 * ruins.terrain.width + 5]).toBe(TILE.EMPTY);

    // Non-destructive resize 340 -> 260 -> 340
    const shrunk = resizeLevelWidth(ruins, 260);
    expect(shrunk.terrain.width).toBe(260);
    expect(shrunk.biome).toBe('ruins');
    const expanded = resizeLevelWidth(shrunk, 340);
    expect(expanded.terrain.width).toBe(340);
    expect(expanded.terrain.solid[26 * expanded.terrain.width + 320]).toBe(TILE.GRASS_FLAT);
  });

  it('plays authentic underwater breathe animation (30f gulp pause) and enforces max 1 Giant Ring per level + Special Stage waves', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(100, 12 * 16 - 40, 'sonic');
    const anim = new SonicAnimator();
    p.underwater = true;
    p.jumping = true;
    p.rolling = true;
    p.breatheAirBubble();
    expect(p.breatheTimer).toBe(30);
    expect(p.jumping).toBe(false);
    expect(p.rolling).toBe(false);
    const frame = anim.update(p, false);
    expect(frame.sprite).toBe('spr_sonic_breathe');

    const yBefore = p.y;
    p.step(NO_INPUT, terrain);
    expect(p.y).toBe(yBefore); // suspended cleanly while taking a breath!
    expect(p.breatheTimer).toBe(29);

    // Every built-in stage has at most 1 secret Giant Ring!
    expect(buildEmeraldCoastAct1().objects.giantRings.length).toBe(1);
    expect(buildEmeraldCoastAct2().objects.giantRings.length).toBe(1);
    expect(buildHydroRuinsAct1().objects.giantRings.length).toBe(1);

    // Special Stage: balanced 38s duration, 35 target rings, escalating Mach waves!
    const ss = new SpecialStage();
    ss.start('sonic', 0);
    expect(ss.targetRings).toBe(35);
    expect(ss.timeFrames).toBe(38 * 60);
    expect(ss.machLevel).toBe(1);
    for (let i = 0; i < 45; i++) ss.step(NO_INPUT);
    expect(ss.entities.length).toBeGreaterThan(0);
  });

  it('uses authentic Sonic grab & Tails fly_carry sprites during Co-op Carry and locks Boss Camera strictly to 1 screen', () => {
    const terrain = makeFlatTerrain(80, 24);
    const sonic = new Player(200, 12 * 16 - 60, 'sonic');
    sonic.grounded = false;
    sonic.ysp = -2;
    const sk = new TailsSidekick(200, 12 * 16 - 80);
    const sonicAnim = new SonicAnimator();

    sk.step(sonic, { ...NO_INPUT, up: true, jumpPressed: true, jumpHeld: true }, terrain, false);
    expect(sk.carryingLeader).toBe(true);
    expect(sk.currentAnim.sprite).toBe('spr_tails_fly_carry');
    expect(sonicAnim.update(sonic, false).sprite).toBe('spr_sonic_grab');

    // Verify all 4 Boss Arenas are locked to exact 1-screen SCREEN_WIDTH (424px)!
    for (const lvl of [buildEmeraldCoastAct1(), buildEmeraldCoastAct2(), buildHydroRuinsAct1(), buildHydroRuinsAct2()]) {
      const b = lvl.objects.boss!;
      expect(b.arenaMaxX - b.arenaMinX).toBe(SCREEN_WIDTH);

      const cam = new Camera();
      const p = new Player(b.triggerX, b.homeY + 100, 'sonic');
      cam.snapTo(p, lvl.terrain.pixelWidth, lvl.terrain.pixelHeight);
      cam.lockArena(b.arenaMinX, b.arenaMaxX, Math.max(0, b.homeY - 76));

      // Glide into locked arena and verify camera NEVER drifts left or right when Sonic runs edge-to-edge!
      for (let i = 0; i < 90; i++) {
        p.x = i < 45 ? b.arenaMinX + 12 : b.arenaMaxX - 12;
        p.gsp = i < 45 ? -6 : 6;
        cam.update(p, lvl.terrain.pixelWidth, lvl.terrain.pixelHeight);
      }
      expect(cam.x).toBe(b.arenaMinX);
      expect(cam.y).toBe(Math.max(0, b.homeY - 76));
    }
  });

  it('runs all 4 new Badniks (Coconuts, Newtron, Sol orbiting fireballs, Masher water leap)', () => {
    const terrain = makeFlatTerrain(120, 32);
    const objs = new LevelObjects();
    const state = { score: 0, rings: 20, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 160, actClear: false };

    objs.enemies.push(
      { x: 200, y: 120, startX: 200, startY: 120, vx: 0, vy: 0.75, patrolRange: 24, kind: 'coconuts', alive: true, phase: 0 },
      { x: 320, y: 170, startX: 320, startY: 170, vx: 0, patrolRange: 0, kind: 'newtron', alive: true, phase: 0, cloakAlpha: 0.25 },
      { x: 480, y: 150, startX: 480, startY: 150, vx: -0.9, patrolRange: 40, kind: 'sol', alive: true, phase: 0 },
      { x: 640, y: 200, startX: 640, startY: 200, vx: 0, vy: -6.8, patrolRange: 0, kind: 'masher', alive: true, phase: 0 }
    );

    // Near Coconuts -> throws arcing coconut (and Masher splashes water surface!)
    const p1 = new Player(140, 140, 'sonic');
    let sawCoconut = false;
    let sawMasherSplash = false;
    for (let i = 0; i < 30; i++) {
      objs.update(p1, terrain, state, 175);
      if (objs.projectiles.some((pr) => pr.coconut)) sawCoconut = true;
      if (objs.particles.some((pt) => pt.sprite === 'spr_water_splash')) sawMasherSplash = true;
    }
    expect(sawCoconut).toBe(true);
    expect(sawMasherSplash).toBe(true);

    // Near Newtron -> decloaks & fires plasmaBolt
    const p2 = new Player(260, 170, 'sonic');
    let sawPlasma = false;
    for (let i = 0; i < 45; i++) {
      objs.update(p2, terrain, state, 175);
      if (objs.projectiles.some((pr) => pr.plasmaBolt)) sawPlasma = true;
    }
    expect(sawPlasma).toBe(true);

    // Sol orbits 4 fireballs around its body and hurts unprotected Sonic on contact
    state.rings = 20;
    const sol = objs.enemies[2];
    const pSol = new Player(sol.x + 26, sol.y, 'sonic');
    let hurtBySol = false;
    for (let i = 0; i < 40; i++) {
      const ang = (sol.phase + 0.08) * 1.15;
      pSol.x = sol.x + Math.cos(ang) * 26;
      pSol.y = sol.y + Math.sin(ang) * 26;
      objs.update(pSol, terrain, state, 175);
      if (pSol.hurt) {
        hurtBySol = true;
        break;
      }
    }
    expect(hurtBySol).toBe(true);
  });

  it('bounces radially off Pinball Bumpers, pushes Pushable Blocks, and round-trips both in SonicLevelJSON', () => {
    const terrain = makeFlatTerrain(80, 24);
    const objs = new LevelObjects();
    const state = { score: 0, rings: 10, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 160, actClear: false };

    // 1. Pinball Bumper radial bounce
    objs.addBumper(140, 120);
    const pBump = new Player(125, 120, 'sonic');
    objs.update(pBump, terrain, state);
    expect(objs.events).toContain('bumper');
    expect(state.score).toBe(10);
    expect(pBump.xsp).toBeLessThan(-5.0);
    // Knuckles che cade da una planata lasciata, respinto da un bumper, non atterra più fermo
    const kBump = new Player(125, 120, 'knuckles');
    kBump.grounded = false;
    kBump.glideFalling = true;
    objs.bumpers[0].hitTimer = 0;
    objs.update(kBump, terrain, state);
    expect(kBump.glideFalling).toBe(false);

    // 2. Pushable Block slides right when pushing (pushInputDir = 1) and STOPS IMMEDIATELY on release (pushInputDir = 0)!
    objs.addPushBlock(240, 12 * 16);
    const pPush = new Player(208, 12 * 16 - 20, 'sonic');
    for (let i = 0; i < 4; i++) pPush.step(NO_INPUT, terrain);
    const startBlockX = objs.pushBlocks[0].x;
    let sawPushEvent = false;
    for (let i = 0; i < 36; i++) {
      pPush.step({ ...NO_INPUT, right: true }, terrain);
      objs.update(pPush, terrain, state, undefined, undefined, 1);
      if (objs.events.includes('push')) sawPushEvent = true;
    }
    expect(objs.pushBlocks[0].x).toBeGreaterThan(startBlockX + 8);
    expect(sawPushEvent).toBe(true);

    // Release keys -> zero perpetual motion!
    const xAfterRelease = objs.pushBlocks[0].x;
    for (let i = 0; i < 20; i++) {
      pPush.step(NO_INPUT, terrain);
      objs.update(pPush, terrain, state, undefined, undefined, 0);
    }
    expect(objs.pushBlocks[0].x).toBe(xAfterRelease);

    // 3. Round-trip persistence in SonicLevelJSON
    const ruins2 = buildHydroRuinsAct2();
    const rt = deserializeLevel(serializeLevel(ruins2));
    expect(rt.objects.bumpers.length).toBe(ruins2.objects.bumpers.length);
    expect(rt.objects.pushBlocks.length).toBe(ruins2.objects.pushBlocks.length);
    expect(rt.objects.boss?.kind).toBe('eggmobile_laser');
  });

  it('portale del bonus: con meno di 50 anelli non compare; chi salta accanto al palo ci entra (anche Knuckles), chi corre e salta passando dal palo no', () => {
    const level = (rings: number) => {
      const objects = new LevelObjects();
      objects.checkpoints.push({ x: 480, y: 12 * 16, activated: false });
      return {
        level: { name: 'prova', zoneName: 'PROVA', actNumber: 1 as const, terrain: makeFlatTerrain(60, 24), objects, spawnX: 64, spawnY: 160 },
        state: freshState(rings, 64, 160),
      };
    };
    // Sotto la soglia: il segnapunti si accende, il portale no
    {
      const { level: lv, state } = level(BONUS_PORTAL_RINGS - 1);
      const p = new Player(480, 12 * 16 - 20, 'sonic');
      frame(lv, p, NO_INPUT, state);
      expect(lv.objects.checkpoints[0].activated).toBe(true);
      expect(lv.objects.checkpoints[0].bonusPortalTimer ?? 0).toBe(0);
    }
    // Fermi accanto al palo, un salto pieno: ci si entra con ogni eroe
    for (const hero of ['sonic', 'tails', 'knuckles'] as const) {
      const { level: lv, state } = level(BONUS_PORTAL_RINGS);
      const p = new Player(480, 12 * 16 - 20, hero);
      for (let f = 0; f < 10; f++) frame(lv, p, NO_INPUT, state);
      for (let f = 0; f < 60 && !lv.objects.checkpoints[0].bonusUsed; f++) {
        frame(lv, p, { ...NO_INPUT, jumpPressed: f === 0, jumpHeld: true }, state);
      }
      expect(lv.objects.checkpoints[0].bonusUsed, hero).toBe(true);
    }
    // Di corsa a 6 px/f con un salto pieno, da 20 tile prima del palo a 3 dopo: entra solo chi stacca a ridosso del palo
    const entered: number[] = [];
    for (let off = -320; off <= 48; off += 8) {
      const { level: lv, state } = level(BONUS_PORTAL_RINGS);
      const p = new Player(480 - 400, 12 * 16 - 20, 'sonic');
      frame(lv, p, NO_INPUT, state);
      p.gsp = p.xsp = 6;
      let jumped = -1;
      for (let f = 0; f < 160 && !lv.objects.checkpoints[0].bonusUsed; f++) {
        const jump = jumped < 0 && p.grounded && p.x >= 480 + off;
        if (jump) jumped = f;
        frame(lv, p, { ...NO_INPUT, right: true, jumpPressed: jump, jumpHeld: jumped >= 0 && f - jumped < 40 }, state);
      }
      if (lv.objects.checkpoints[0].bonusUsed) entered.push(off);
    }
    expect(entered.every((off) => off >= -48 && off <= 0), `stacchi che entrano: ${entered}`).toBe(true);
  });

  it('opens Starpost Bonus Portal with 50+ rings and plays the Pinball Bonus Stage cleanly', () => {
    const terrain = makeFlatTerrain(60, 24);
    const objs = new LevelObjects();
    objs.checkpoints.push({ x: 160, y: 12 * 16, activated: false });
    const state = { score: 0, rings: 50, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 160, actClear: false };

    const p = new Player(160, 12 * 16 - 20, 'sonic');
    objs.update(p, terrain, state);
    expect(objs.checkpoints[0].activated).toBe(true);
    expect(objs.checkpoints[0].bonusPortalTimer).toBe(420);

    // Leap into the spinning star portal above the Starpost -> emits bonus_warp!
    p.grounded = false;
    p.y = 12 * 16 - BONUS_PORTAL_RISE;
    objs.update(p, terrain, state);
    expect(objs.events).toContain('bonus_warp');
    expect(objs.checkpoints[0].bonusUsed).toBe(true);

    // Run Pinball BonusStage: collects rings, bounces bumpers, finishes cleanly on timer expiry
    const bs = new BonusStage();
    bs.start('sonic');
    expect(bs.bumpers.length).toBe(8);
    expect(bs.rings.length).toBe(24);
    expect(bs.capsules.length).toBe(3);
    bs.px = bs.rings[0].x;
    bs.py = bs.rings[0].y;
    bs.step(NO_INPUT);
    expect(bs.ringsEarned).toBeGreaterThanOrEqual(1);
    bs.timerFrames = 0;
    for (let i = 0; i < 70; i++) bs.step(NO_INPUT);
    expect(bs.done).toBe(true);
    expect(bs.result?.ringsEarned).toBeGreaterThanOrEqual(1);
  });

  it('supports Hydrocity Water Skimming over open water (not dry stone) and builds Hydro Ruins Act 2 + Eggmobile Poseidon', () => {
    const ruins2 = buildHydroRuinsAct2();
    expect(ruins2.biome).toBe('ruins');
    expect(ruins2.actNumber).toBe(2);
    expect(ruins2.waterLevelY).toBe(30 * 16);
    expect(ruins2.objects.giantRings.length).toBe(1);
    expect(ruins2.objects.capsule).not.toBeNull();

    // 1. Water Skimming: high-speed run over open water basin (tx 34, floor is submerged at ty=37) skims on surface!
    const pSkim = new Player(34 * 16, 30 * 16 - 19, 'sonic');
    pSkim.grounded = false;
    pSkim.xsp = 10.5;
    pSkim.gsp = 10.5;
    pSkim.ysp = 0.2;
    pSkim.updateWater(ruins2.waterLevelY, ruins2.terrain);
    expect(pSkim.skimmingWater).toBe(true);
    expect(pSkim.underwater).toBe(false);
    expect(pSkim.events).toContain('water_trail');

    // Dry stone pier at tx 55 AND elevated dry stone ramps (tx 24, tx 230) must NEVER trigger water skimming!
    for (const dryTx of [24, 55, 230]) {
      pSkim.x = dryTx * 16 + 8;
      pSkim.y = 30 * 16 - 26;
      pSkim.grounded = true;
      pSkim.gsp = 13.0;
      pSkim.updateWater(ruins2.waterLevelY, ruins2.terrain);
      expect(pSkim.skimmingWater).toBe(false);
    }

    // Hydro Ruins Act 1 uphill ramp (tx 237..245) has continuous slope with zero 16px wall!
    const ruins1 = buildHydroRuinsAct1();
    const pRamp = new Player(234 * 16, 27 * 16 - 20, 'sonic');
    pRamp.grounded = true;
    pRamp.gsp = 7.0;
    let minRampY = pRamp.y;
    for (let i = 0; i < 60; i++) {
      pRamp.step({ ...NO_INPUT, right: true }, ruins1.terrain);
      if (pRamp.y < minRampY) minRampY = pRamp.y;
    }
    expect(pRamp.x).toBeGreaterThan(246 * 16);
    expect(minRampY).toBeLessThan(23 * 16);

    // 2. Verify 360° Stone Loop #1 traversal in Hydro Ruins Act 2
    const loop1 = ruins2.loops![0];
    const pLoop = new Player((loop1.centerTx - 12) * 16, loop1.bottomFloorTy * 16 - 20, 'sonic');
    pLoop.grounded = true;
    pLoop.gsp = 11.5;
    let reachedCeiling = false;
    for (let i = 0; i < 120; i++) {
      pLoop.step({ ...NO_INPUT, right: true }, ruins2.terrain);
      if (pLoop.mode === CollisionMode.CEILING) reachedCeiling = true;
    }
    expect(reachedCeiling).toBe(true);

    // 3. Eggmobile Poseidon Laser Boss: reachable by Knuckles (JMP=6.0) during aim/beam + floor-bouncing shockwaves!
    const boss = ruins2.objects.boss!;
    expect(boss.kind).toBe('eggmobile_laser');
    const pBoss = new Player(boss.triggerX + 12, 27 * 16 - 20, 'knuckles');
    const state = { score: 0, rings: 20, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
    let sawAim = false;
    let sawBeam = false;
    let sawLaserEvent = false;
    for (let i = 0; i < 260; i++) {
      ruins2.objects.update(pBoss, ruins2.terrain, state, ruins2.waterLevelY);
      if (boss.laserState === 'aim') sawAim = true;
      if (boss.laserState === 'beam') sawBeam = true;
      if (ruins2.objects.events.includes('laser_beam')) sawLaserEvent = true;
    }
    expect(sawAim).toBe(true);
    expect(sawBeam).toBe(true);
    expect(sawLaserEvent).toBe(true);
    const shockwaves = ruins2.objects.projectiles.filter((pr) => pr.bounceFloor && (pr.skin === 'neon' || pr.fireball));
    expect(shockwaves.length).toBeGreaterThan(0);
    // Advance shockwaves 40 frames and confirm they bounce along the arena floor (never sink underground below y=434!)
    for (let i = 0; i < 40; i++) {
      ruins2.objects.update(pBoss, ruins2.terrain, state, ruins2.waterLevelY);
      for (const sw of ruins2.objects.projectiles.filter((pr) => pr.bounceFloor)) {
        expect(sw.y).toBeLessThanOrEqual(27 * 16 + 2);
      }
    }

    // Verify Knuckles normal single jump (JMP=6.0) hits Poseidon during aim/beam cleanly!
    boss.state = 'active';
    boss.laserState = 'aim';
    boss.laserTimer = 24;
    boss.hurtTimer = 0;
    boss.x = boss.homeX;
    boss.laserX = boss.homeX;
    boss.y = boss.homeY - 4;
    const hpBefore = boss.hp;
    const knux = new Player(boss.x, 27 * 16 - 20, 'knuckles');
    for (let i = 0; i < 4; i++) knux.step(NO_INPUT, ruins2.terrain);
    knux.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, ruins2.terrain);
    for (let i = 0; i < 36; i++) {
      knux.step({ ...NO_INPUT, jumpHeld: true }, ruins2.terrain);
      ruins2.objects.update(knux, ruins2.terrain, state, ruins2.waterLevelY);
      if (boss.hp < hpBefore) break;
    }
    expect(boss.hp).toBe(hpBefore - 1);
  });
});
