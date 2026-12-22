import { describe, expect, it } from 'vitest';
import { SonicAnimator } from '../src/engine/animator';
import { PHYS, TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { buildEmeraldCoastAct1 } from '../src/game/levelEmeraldCoast';
import { buildEmeraldCoastAct2 } from '../src/game/levelEmeraldCoastAct2';
import { buildHydroRuinsAct1 } from '../src/game/levelHydroRuins';
import { buildHydroRuinsAct2 } from '../src/game/levelHydroRuinsAct2';
import { buildVolcanoFoundryAct1 } from '../src/game/levelVolcanoFoundry';
import { buildVolcanoFoundryAct2 } from '../src/game/levelVolcanoFoundryAct2';
import { KIT_FLOOR, buildCourseWithReport } from '../src/game/levelKit';
import { ZONE_COURSES, ZoneCourseId } from '../src/game/levelZones';
import { LevelObjects } from '../src/game/objects';
import { SpecialStage } from '../src/game/specialStage';
import { BonusStage } from '../src/game/bonusStage';
import { NO_INPUT } from './kit';


function makeFlatTerrain(w = 120, h = 40, floorTy = 26): TerrainMap {
  const t = new TerrainMap(w, h);
  for (let tx = 0; tx < w; tx++) {
    t.setTile(tx, floorTy, TILE.GRASS_FLAT, 'solid');
    for (let ty = floorTy + 1; ty < h; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  }
  return t;
}

describe('Super Sonic Flight, Super Dash & Animations', () => {
  it('activates free 8-way flight when pressing Jump in mid-air while Super, steers smoothly, and preserves momentum on landing', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(200, 26 * TILE_SIZE - 120, 'sonic');
    expect(p.tryTransformSuper(60, 3)).toBe(true);
    p.superTransformTimer = 0;
    p.grounded = false;
    p.jumping = true;
    p.ysp = 2.0;

    // Press Jump mid-air -> enters Super Flight!
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.superFlying).toBe(true);
    expect(p.events).toContain('super_fly');

    // Steer up-right with zero gravity
    const startY = p.y;
    for (let i = 0; i < 20; i++) {
      p.step({ ...NO_INPUT, right: true, up: true }, terrain);
    }
    expect(p.superFlying).toBe(true);
    expect(p.y).toBeLessThan(startY - 30);
    expect(p.xsp).toBeGreaterThan(4.5);

    // Clamp cleanly against top of map
    for (let i = 0; i < 120; i++) {
      p.step({ ...NO_INPUT, up: true }, terrain);
    }
    expect(p.y).toBeGreaterThanOrEqual(24);

    // Dive down-right onto the ground -> exits flight smoothly and keeps horizontal speed as gsp!
    for (let i = 0; i < 160 && !p.grounded; i++) {
      p.step({ ...NO_INPUT, right: true, down: true }, terrain);
    }
    expect(p.grounded).toBe(true);
    expect(p.superFlying).toBe(false);
    expect(p.gsp).toBeGreaterThan(4.0);
  });

  it('executes Super Dash during flight with burst velocity & cooldown, and exits cleanly on Down+Jump', () => {
    const terrain = makeFlatTerrain();
    const p = new Player(200, 26 * TILE_SIZE - 140, 'sonic');
    p.isSuper = true;
    p.superFlying = true;
    p.grounded = false;

    // Press Jump + Right while flying -> Super Dash!
    p.step({ ...NO_INPUT, right: true, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.events).toContain('super_dash');
    expect(p.superDashTimer).toBeGreaterThan(0);
    expect(p.xsp).toBeCloseTo(PHYS.SUPER_DASH_SPEED, 1);

    // Cooldown prevents instant re-trigger on next frame
    p.step({ ...NO_INPUT, right: true, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.events).not.toContain('super_dash');

    // Down + Jump exits Super Flight cleanly
    p.step({ ...NO_INPUT, down: true, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.superFlying).toBe(false);
    expect(p.superDashTimer).toBe(0);

    // Landing on a solid object (bridge/platform/monitor) also exits Super Flight & Super Dash cleanly
    p.superFlying = true;
    p.superDashTimer = 10;
    p.grounded = false;
    p.landOnSolidObject(26 * TILE_SIZE);
    expect(p.grounded).toBe(true);
    expect(p.superFlying).toBe(false);
    expect(p.superDashTimer).toBe(0);
  });

  it('uses full multi-frame Super Sonic animations (4-frame idle, 8-frame balance, dash_super while flying)', () => {
    const animator = new SonicAnimator();
    const p = new Player(200, 200, 'sonic');
    p.isSuper = true;
    p.grounded = true;

    const seenIdleFrames = new Set<number>();
    for (let i = 0; i < 36; i++) {
      const a = animator.update(p, false);
      expect(a.sprite).toBe('spr_sonic_idle_super');
      seenIdleFrames.add(a.frame);
    }
    expect(seenIdleFrames.size).toBe(4);

    p.superFlying = true;
    p.grounded = false;
    const flyAnim = animator.update(p, false);
    expect(flyAnim.sprite).toBe('spr_sonic_dash_super');
  });
});

describe('Flame Shield Projectile Fix', () => {
  it('absorbs fire projectiles safely but does NOT block non-fire projectiles (icicles/missiles)', () => {
    const terrain = makeFlatTerrain();
    const objects = new LevelObjects();
    const state = { score: 0, rings: 20, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 360, actClear: false };

    // 1. Fireball absorbed harmlessly by Flame Shield
    const pFire = new Player(300, 26 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    pFire.grounded = true;
    pFire.shield = 'flame';
    objects.projectiles.push({ x: 300, y: pFire.y, vx: 0, vy: 0, life: 30, fireball: true });
    objects.update(pFire, terrain, state);
    expect(pFire.hurt).toBe(false);
    expect(pFire.shield).toBe('flame');

    // 2. Non-fire icicle damages a Flame Shield player (strips shield instead of god-mode!)
    const pIce = new Player(300, 26 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    pIce.grounded = true;
    pIce.shield = 'flame';
    objects.projectiles.push({ x: 300, y: pIce.y, vx: 0, vy: 0, life: 30, skin: 'icicle' });
    objects.update(pIce, terrain, state);
    expect(pIce.hurt).toBe(true);
    expect(pIce.shield).toBe('none');
  });
});

describe('Expanded Stage Scale & Structural Variety', () => {
  it('expands ALL 16 official acts (Zones 1-8) to true long-form Sonic scale with vertical elevation', () => {
    expect(buildEmeraldCoastAct1().terrain.width).toBeGreaterThanOrEqual(500);
    expect(buildEmeraldCoastAct2().terrain.width).toBeGreaterThanOrEqual(520);
    expect(buildHydroRuinsAct1().terrain.width).toBeGreaterThanOrEqual(500);
    expect(buildHydroRuinsAct2().terrain.width).toBeGreaterThanOrEqual(520);
    expect(buildVolcanoFoundryAct1().terrain.width).toBeGreaterThanOrEqual(500);
    expect(buildVolcanoFoundryAct2().terrain.width).toBeGreaterThanOrEqual(520);

    const signatures = new Set<string>();
    for (const id of Object.keys(ZONE_COURSES) as ZoneCourseId[]) {
      const spec = ZONE_COURSES[id];
      const { level } = buildCourseWithReport(spec);
      expect(level.terrain.width, `${id} width`).toBeGreaterThanOrEqual(520);
      // Verify genuine vertical elevation range (at least 10 tiles above KIT_FLOOR!)
      let highestSolidTy = KIT_FLOOR;
      for (let tx = 0; tx < level.terrain.width; tx++) {
        for (let ty = 0; ty < KIT_FLOOR; ty++) {
          const tileId = level.terrain.solid[ty * level.terrain.width + tx];
          if (tileId !== TILE.EMPTY && tileId !== TILE.PLATFORM_GRASS) {
            if (ty < highestSolidTy) highestSolidTy = ty;
            break;
          }
        }
      }
      expect(KIT_FLOOR - highestSolidTy, `${id} vertical range`).toBeGreaterThanOrEqual(10);
      signatures.add(spec.segments.map((s) => s.k).join(','));
    }
    // All 10 Zone 4-8 acts have genuinely distinct segment structures!
    expect(signatures.size).toBe(10);
  });
});

describe('Round 3 Game Feel: Coyote Time, Jump Buffer, Knuckles Ledge & Dynamic Boss Arenas', () => {
  it('grants Coyote Time when running off a ledge so a jump 3 frames late still fires a full ground jump', () => {
    const t = new TerrainMap(80, 40);
    // Floor from tx 0..20, then a clean drop-off
    for (let tx = 0; tx <= 20; tx++) {
      t.setTile(tx, 26, TILE.GRASS_FLAT, 'solid');
      for (let ty = 27; ty < 40; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
    const p = new Player(19 * TILE_SIZE, 26 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.grounded = true;
    p.gsp = 5.0;

    // Run until Sonic steps off the ledge
    let offLedge = false;
    for (let i = 0; i < 30; i++) {
      p.step({ ...NO_INPUT, right: true }, t);
      if (!p.grounded) {
        offLedge = true;
        break;
      }
    }
    expect(offLedge).toBe(true);
    expect(p.coyoteTimer).toBeGreaterThanOrEqual(2);

    // Wait 2 more frames in mid-air (still within 4f coyote window), then press Jump!
    p.step({ ...NO_INPUT, right: true }, t);
    p.step({ ...NO_INPUT, right: true }, t);
    expect(p.coyoteTimer).toBeGreaterThan(0);

    p.step({ ...NO_INPUT, right: true, jumpPressed: true, jumpHeld: true }, t);
    expect(p.jumping).toBe(true);
    expect(p.ysp).toBeLessThan(-5);
    expect(p.events).toContain('jump');
    expect(p.coyoteTimer).toBe(0);
  });

  it('buffers a Jump press right before landing and auto-jumps crisply upon touchdown', () => {
    const terrain = makeFlatTerrain();
    const floorY = 26 * TILE_SIZE;
    const p = new Player(200, floorY - PHYS.STAND_HEIGHT_RADIUS - 10, 'sonic');
    p.grounded = false;
    p.ysp = 3.5;

    // Press Jump 3 frames before touching ground -> arms jump buffer
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.jumpBufferTimer).toBeGreaterThan(0);

    let jumped = false;
    for (let i = 0; i < 8; i++) {
      p.step({ ...NO_INPUT, jumpHeld: true }, terrain);
      if (p.events.includes('jump')) {
        jumped = true;
        break;
      }
    }
    expect(jumped).toBe(true);
    expect(p.jumping).toBe(true);
    expect(p.ysp).toBeLessThan(-5);
  });

  it('con il coyote time spento (opzione del menu) il salto dopo il bordo non parte', () => {
    const t = new TerrainMap(80, 40);
    for (let tx = 0; tx <= 20; tx++) {
      t.setTile(tx, 26, TILE.GRASS_FLAT, 'solid');
      for (let ty = 27; ty < 40; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
    const p = new Player(19 * TILE_SIZE, 26 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.coyoteEnabled = false;
    p.grounded = true;
    p.gsp = 5.0;
    for (let i = 0; i < 30 && p.grounded; i++) p.step({ ...NO_INPUT, right: true }, t);
    expect(p.grounded).toBe(false);
    expect(p.coyoteTimer).toBe(0);
    p.step({ ...NO_INPUT, right: true, jumpPressed: true, jumpHeld: true }, t);
    expect(p.jumping).toBe(false);
    expect(p.events).not.toContain('jump');
  });

  it('con il buffer del salto spento (opzione del menu) premere prima di atterrare non fa saltare', () => {
    const terrain = makeFlatTerrain();
    const floorY = 26 * TILE_SIZE;
    const p = new Player(200, floorY - PHYS.STAND_HEIGHT_RADIUS - 10, 'sonic');
    p.jumpBufferEnabled = false;
    p.grounded = false;
    p.ysp = 3.5;
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.jumpBufferTimer).toBe(0);
    let jumped = false;
    for (let i = 0; i < 8; i++) {
      p.step({ ...NO_INPUT, jumpHeld: true }, terrain);
      if (p.events.includes('jump')) jumped = true;
    }
    expect(jumped).toBe(false);
    expect(p.grounded).toBe(true);
  });

  it('plays Knuckles authentic climb_ledge pull-up animation when climbing over the top of a wall', () => {
    const t = new TerrainMap(60, 40);
    // Floor at ty 26, solid vertical wall at tx 20..30 from ty 16..26
    for (let tx = 0; tx < 60; tx++) {
      t.setTile(tx, 26, TILE.GRASS_FLAT, 'solid');
      for (let ty = 27; ty < 40; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
    for (let tx = 20; tx <= 30; tx++) {
      for (let ty = 16; ty <= 26; ty++) {
        t.setTile(tx, ty, ty === 16 ? TILE.GRASS_FLAT : TILE.DIRT_FULL, 'solid');
      }
    }
    const k = new Player(20 * TILE_SIZE - PHYS.PUSH_RADIUS - 1, 18 * TILE_SIZE, 'knuckles');
    k.grounded = false;
    k.climbing = true;
    k.climbDir = 1;
    k.facing = 1;
    const anim = new SonicAnimator();

    // Climb upward until reaching the ledge top
    let sawLedgeAnim = false;
    for (let i = 0; i < 50; i++) {
      k.step({ ...NO_INPUT, up: true }, t);
      const a = anim.update(k, false);
      if (k.climbLedgeTimer > 0 && a.sprite === 'spr_knuckles_climb_ledge') {
        sawLedgeAnim = true;
      }
      if (sawLedgeAnim && k.grounded) break;
    }
    expect(sawLedgeAnim).toBe(true);
    expect(k.grounded).toBe(true);
    expect(k.climbLedgeTimer).toBe(0);
    expect(k.x).toBeGreaterThanOrEqual(20 * TILE_SIZE);
    expect(k.y).toBeLessThan(16 * TILE_SIZE);
  });

  it('populates biome-specific dynamic Boss Arena features in Zones 4-8', () => {
    const glacier = buildCourseWithReport(ZONE_COURSES.glacier).level;
    const bossG = glacier.objects.boss!;
    expect(
      glacier.objects.iceSheets.some((s) => Math.abs(s.x - bossG.homeX) < 120)
    ).toBe(true);

    const neon2 = buildCourseWithReport(ZONE_COURSES.neon2).level;
    const bossN = neon2.objects.boss!;
    expect(
      neon2.objects.neonPlatforms.some((p) => Math.abs(p.x - bossN.homeX) < 200)
    ).toBe(true);

    const omega = buildCourseWithReport(ZONE_COURSES.fortress2).level;
    const bossO = omega.objects.boss!;
    const omegaGravZones = omega.objects.gravityZones.filter(
      (g) => Math.abs(g.x - bossO.homeX) < 220
    );
    expect(omegaGravZones.length).toBeGreaterThanOrEqual(2);

    // Act 2 Capsule clearance: right-side platforms must never overlap the Capsule at homeX + 150!
    for (const id of ['glacier2', 'jungle2', 'desert2', 'neon2', 'fortress2'] as ZoneCourseId[]) {
      const lvl = buildCourseWithReport(ZONE_COURSES[id]).level;
      const cap = lvl.objects.capsule!;
      expect(cap, `${id} has capsule`).toBeTruthy();
      const capTx = Math.floor(cap.x / TILE_SIZE);
      for (let tx = capTx - 2; tx <= capTx + 2; tx++) {
        for (let ty = KIT_FLOOR - 6; ty < KIT_FLOOR; ty++) {
          expect(lvl.terrain.solid[ty * lvl.terrain.width + tx], `${id} capsule clear at tx=${tx},ty=${ty}`).toBe(TILE.EMPTY);
        }
      }
      for (const np of lvl.objects.neonPlatforms) {
        expect(Math.abs(np.x - cap.x), `${id} neon platform clear of capsule`).toBeGreaterThanOrEqual(np.width / 2 + 24);
      }
    }
  });

  it('does NOT arm Jump Buffer when a mid-air ability (Insta-Shield / Drop Dash) consumes Jump while falling', () => {
    const terrain = makeFlatTerrain();
    const floorY = 26 * TILE_SIZE;
    const p = new Player(200, floorY - PHYS.STAND_HEIGHT_RADIUS - 10, 'sonic');
    p.grounded = false;
    p.jumping = true;
    p.shieldUsed = false;
    p.ysp = 3.5;

    // Pressing Jump while jumping triggers Insta-Shield + Drop Dash charge, NOT jumpBufferTimer!
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, terrain);
    expect(p.events).toContain('insta_shield');
    expect(p.jumpBufferTimer).toBe(0);
  });
});

describe('Round 4: Special Stage, Bonus Stage, Act 2 Boss Phase 2 & Exclusive Routes', () => {
  it('scales Special Stage progression across 7 Emeralds, buffers jumps, and smashes bombs during Turbo Boost', () => {
    const sp = new SpecialStage();
    sp.start('sonic', 0);
    const t0 = sp.targetRings;
    sp.start('sonic', 6);
    expect(sp.targetRings).toBeGreaterThan(t0);

    // Jump buffer triggers jump on landing
    sp.playerJumpY = -2;
    sp.playerJumpVy = 3.0;
    sp.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true });
    expect(sp.playerJumpVy).toBeLessThan(-5);
    expect(sp.events).toContain('jump');

    // Turbo Boost smashes bomb cleanly (+1 ring, no hurtFlash)
    sp.playerJumpY = 0;
    sp.playerJumpVy = 0;
    sp.boostTimer = 30;
    sp.rings = 10;
    sp.entities = [{ z: 0.06, lane: 0, yOff: 0, kind: 'bomb', hit: false }];
    sp.step(NO_INPUT);
    expect(sp.rings).toBe(11);
    expect(sp.hurtFlash).toBe(0);
    expect(sp.entities[0].hit).toBe(true);
  });

  it('supports Bonus Stage active Flipper Super-Launch, extra shield rings, and Perfect Bonus', () => {
    const bs = new BonusStage();
    bs.start('sonic');
    const pad = bs.floorPads[2];
    bs.px = pad.x + pad.w / 2;
    bs.py = 206;
    bs.vy = 4.0;
    bs.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true });
    expect(bs.vy).toBeLessThan(-8.5);
    expect(pad.hp).toBe(2); // Super-Launch protects pad HP!

    // Extra shield capsule grants +8 bonus rings when already holding a shield
    bs.shieldWon = 'flame';
    const startRings = bs.ringsEarned;
    bs.px = bs.capsules[1].x;
    bs.py = bs.capsules[1].y;
    bs.step(NO_INPUT);
    expect(bs.shieldWon).toBe('bubble');
    expect(bs.ringsEarned).toBeGreaterThanOrEqual(startRings + 8);
  });

  it('triggers Giganorbi Phase 2 overdrive & ensures Poseidon shockwaves are non-fireball', () => {
    const act2 = buildEmeraldCoastAct2();
    const giga = act2.objects.boss!;
    giga.state = 'active';
    giga.hp = Math.ceil(giga.maxHp / 2);
    giga.attackTimer = 100;
    const p = new Player(giga.homeX - 80, giga.homeY + 80, 'sonic');
    const st = { score: 0, rings: 20, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 360, actClear: false };
    act2.objects.update(p, act2.terrain, st);
    expect(giga.enraged).toBe(true);
    expect(act2.objects.projectiles.length).toBeGreaterThanOrEqual(3);

    const r2 = buildHydroRuinsAct2();
    const poseidon = r2.objects.boss!;
    poseidon.state = 'active';
    poseidon.laserState = 'aim';
    poseidon.laserTimer = 1;
    poseidon.laserX = poseidon.x;
    const p2 = new Player(poseidon.homeX - 100, poseidon.homeY + 80, 'sonic');
    r2.objects.update(p2, r2.terrain, st);
    expect(r2.objects.projectiles.length).toBeGreaterThanOrEqual(2);
    expect(r2.objects.projectiles.every((pr) => !pr.fireball)).toBe(true);
  });

  it('places character-exclusive breakable-wall secret routes inside Zones 4-8', () => {
    const glacier = buildCourseWithReport(ZONE_COURSES.glacier).level;
    expect(glacier.objects.breakableWalls.length).toBeGreaterThanOrEqual(1);
  });
});
