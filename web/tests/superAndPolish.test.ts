import { describe, expect, it } from 'vitest';
import { SonicAnimator } from '../src/engine/animator';
import { PHYS, TILE_SIZE } from '../src/engine/constants';
import { InputState, Player } from '../src/engine/player';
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

const NO_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
};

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
