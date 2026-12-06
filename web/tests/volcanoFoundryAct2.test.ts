import { describe, expect, it } from 'vitest';
import { PHYS, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import { CharacterId, InputState, Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { applyInspectorField, bossFloorY, describeSelection, placeBoss } from '../src/game/editorOps';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import {
  FOUNDRY2_FLOOR_TY,
  FOUNDRY2_LAVA_TY,
  FOUNDRY2_SHAFT,
  buildVolcanoFoundryAct2,
} from '../src/game/levelVolcanoFoundryAct2';
import { LAVA_SINK_SPEED, LevelObjects, VULCAN_HEAD_BOTTOM, VULCAN_HEAD_W } from '../src/game/objects';

const T = TILE_SIZE;

function freshState(rings = 20) {
  return { score: 0, rings, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
}

function standOn(p: Player, surfaceY: number): void {
  p.y = surfaceY - p.heightRadius;
  p.ysp = 0;
  p.grounded = true;
}

/** First tile of the column that is real ground (one-way ledges don't count); -1 = bottomless pit. */
function groundTy(terrain: TerrainMap, tx: number): number {
  for (let ty = 0; ty < terrain.height; ty++) {
    const id = terrain.solid[ty * terrain.width + tx];
    if (id !== TILE.EMPTY && id !== TILE.PLATFORM_GRASS) return ty;
  }
  return -1;
}

const NO_INPUT: InputState = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };

/**
 * Real physics: stand on `from`, run towards `to`, jump at the edge holding jump and the direction,
 * and report whether the hero ends up standing on `to`.
 */
function jumpsOnto(
  terrain: TerrainMap,
  char: CharacterId,
  from: { tx0: number; tx1: number; ty: number },
  to: { tx0: number; tx1: number; ty: number }
): boolean {
  const dir = (to.tx0 + to.tx1) / 2 >= (from.tx0 + from.tx1) / 2 ? 1 : -1;
  // Start a few pixels clear of the shaft walls, where the wall push would keep a real player anyway
  const startX = dir > 0 ? from.tx0 * T + 14 : from.tx1 * T + 2;
  const edgeX = dir > 0 ? from.tx1 * T + 4 : from.tx0 * T + 12;
  const p = new Player(startX, from.ty * T - PHYS.STAND_HEIGHT_RADIUS, char);
  p.grounded = true;
  const centerX = ((to.tx0 + to.tx1 + 1) / 2) * T;
  let jumped = false;
  for (let f = 0; f < 240; f++) {
    const atEdge = dir > 0 ? p.x >= edgeX : p.x <= edgeX;
    const press = !jumped && p.grounded && atEdge;
    if (press) jumped = true;
    // On the ground run towards the edge; in the air steer onto the middle of the target like a player would
    const steer = !jumped ? dir : p.x < centerX - 6 ? 1 : p.x > centerX + 6 ? -1 : 0;
    p.step(
      { ...NO_INPUT, left: steer < 0, right: steer > 0, jumpPressed: press, jumpHeld: jumped },
      terrain
    );
    const feet = p.y + p.heightRadius;
    const tx = Math.floor(p.x / T);
    if (jumped && p.grounded && Math.abs(feet - to.ty * T) < 2 && tx >= to.tx0 - 1 && tx <= to.tx1 + 1) return true;
  }
  return false;
}

describe('Zone 3 Act 2 — Volcano Foundry Act 2 layout', () => {
  it('builds the furnace heart: Act 2, cavern theme, rising lava and the Vulcan arena', () => {
    const lvl = buildVolcanoFoundryAct2();
    expect(lvl.biome).toBe('foundry');
    expect(lvl.zoneName).toBe('VOLCANO FOUNDRY');
    expect(lvl.actNumber).toBe(2);
    expect(lvl.theme).toBe('sunset');
    expect(lvl.objects.lavaLevelY).toBe(FOUNDRY2_LAVA_TY * T);

    const lr = lvl.objects.lavaRise!;
    expect(lr).not.toBeNull();
    expect(lr.baseY).toBe(FOUNDRY2_LAVA_TY * T);
    expect(lr.topY).toBe(FOUNDRY2_SHAFT.lavaTopTy * T);
    expect(lr.triggerX).toBeLessThan(lr.stopX);
    expect(lr.state).toBe('idle');

    const b = lvl.objects.boss!;
    expect(b.kind).toBe('eggmobile_hammer');
    expect(b.name).toBe('EGGMOBILE VULCAN');
    expect(b.arenaMaxX - b.arenaMinX).toBe(SCREEN_WIDTH);
    expect(bossFloorY(b)).toBe(FOUNDRY2_FLOOR_TY * T);
    expect(lvl.objects.capsule).not.toBeNull();
    expect(lvl.objects.giantRings.length).toBe(1);

    const spawnTx = Math.floor(lvl.spawnX / T);
    expect(groundTy(lvl.terrain, spawnTx)).toBe(Math.floor((lvl.spawnY + 22) / T));
  });

  it('never digs a pit deeper than a jump: every magma pit is flanked by floors 6 tiles above the lava', () => {
    const { terrain } = buildVolcanoFoundryAct2();
    let pits = 0;
    for (let tx = 0; tx < terrain.width; tx++) {
      if (groundTy(terrain, tx) !== -1) continue;
      pits++;
      let l = tx;
      while (l >= 0 && groundTy(terrain, l) === -1) l--;
      let r = tx;
      while (r < terrain.width && groundTy(terrain, r) === -1) r++;
      expect(groundTy(terrain, l)).toBeGreaterThanOrEqual(FOUNDRY2_LAVA_TY - 6);
      expect(groundTy(terrain, r)).toBeGreaterThanOrEqual(FOUNDRY2_LAVA_TY - 6);
    }
    expect(pits).toBeGreaterThan(0);
    // After the escape shaft there is no pit at all: the draining lava can't catch anyone
    for (let tx = FOUNDRY2_SHAFT.rightTx + 1; tx < terrain.width; tx++) {
      expect(groundTy(terrain, tx)).not.toBe(-1);
    }
  });

  it('leads into the shaft through a tunnel tall enough to run through', () => {
    const { terrain } = buildVolcanoFoundryAct2();
    for (let tx = 141; tx <= 148; tx++) {
      for (let ty = FOUNDRY2_FLOOR_TY - 4; ty < FOUNDRY2_FLOOR_TY; ty++) {
        expect(terrain.solid[ty * terrain.width + tx]).toBe(TILE.EMPTY);
      }
      expect(terrain.solid[(FOUNDRY2_FLOOR_TY - 5) * terrain.width + tx]).not.toBe(TILE.EMPTY);
    }
    const p = new Player(132 * T, FOUNDRY2_FLOOR_TY * T - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.grounded = true;
    for (let f = 0; f < 300 && p.x < FOUNDRY2_SHAFT.triggerTx * T + 8; f++) p.step({ ...NO_INPUT, right: true }, terrain);
    expect(p.x).toBeGreaterThan(FOUNDRY2_SHAFT.triggerTx * T);
    expect(p.dead).toBe(false);
  });

  it('the lava stops below the last two ledges, so a careful climber is always safe at the top', () => {
    const ledges = FOUNDRY2_SHAFT.ledges;
    expect(FOUNDRY2_SHAFT.lavaTopTy).toBeGreaterThan(ledges[ledges.length - 2].ty);
    expect(FOUNDRY2_SHAFT.lavaTopTy).toBeGreaterThan(ledges[ledges.length - 1].ty);
    expect(FOUNDRY2_SHAFT.stopTx).toBeGreaterThan(FOUNDRY2_SHAFT.rightTx);
  });

  for (const char of ['sonic', 'knuckles'] as CharacterId[]) {
    it(`${char}: every ledge of the escape shaft and the exit plateau can be reached with a plain jump`, () => {
      const { terrain } = buildVolcanoFoundryAct2();
      const S = FOUNDRY2_SHAFT;
      const route = [
        { tx0: S.leftTx, tx1: S.leftTx + 5, ty: FOUNDRY2_FLOOR_TY },
        ...S.ledges,
        { tx0: S.rightTx + 1, tx1: S.rightTx + 8, ty: S.exitTy },
      ];
      for (let i = 0; i < route.length - 1; i++) {
        expect(jumpsOnto(terrain, char, route[i], route[i + 1]), `step ${i} → ${i + 1}`).toBe(true);
      }
    });
  }
});

describe('Zone 3 Act 2 — LA LAVA SALE!', () => {
  function riser() {
    const objs = new LevelObjects();
    objs.lavaLevelY = 30 * T;
    objs.setLavaRise(200, 600, 10 * T, 1, 10);
    const t = new TerrainMap(60, 40);
    const p = new Player(100, 40, 'sonic');
    standOn(p, 60);
    return { objs, t, p, state: freshState() };
  }

  it('rumbles when the hero enters, climbs to its top, holds, drains once he escapes, and resets', () => {
    const { objs, t, p, state } = riser();
    const lr = objs.lavaRise!;
    objs.update(p, t, state);
    expect(lr.state).toBe('idle');
    expect(objs.lavaLevelY).toBe(30 * T);

    p.x = 250;
    objs.update(p, t, state);
    expect(lr.state).toBe('rumble');
    expect(objs.events).toContain('lava_rumble');
    for (let i = 0; i < 10; i++) objs.update(p, t, state);
    expect(lr.state).toBe('rising');
    objs.update(p, t, state);
    expect(objs.lavaLevelY).toBe(30 * T - 1);

    for (let i = 0; i < 600; i++) objs.update(p, t, state);
    expect(objs.lavaLevelY).toBe(10 * T);
    expect(lr.state).toBe('rising');

    p.x = 650;
    objs.update(p, t, state);
    expect(lr.state).toBe('sinking');
    const y0 = objs.lavaLevelY!;
    objs.update(p, t, state);
    expect(objs.lavaLevelY).toBe(y0 + LAVA_SINK_SPEED);
    for (let i = 0; i < 400; i++) objs.update(p, t, state);
    expect(lr.state).toBe('done');
    expect(objs.lavaLevelY).toBe(30 * T);

    // Back past the trigger: an escaped shaft never floods again...
    p.x = 250;
    objs.update(p, t, state);
    expect(lr.state).toBe('done');
    // ...until a respawn resets it
    objs.resetLavaRise();
    expect(lr.state).toBe('idle');
    expect(objs.lavaLevelY).toBe(30 * T);
  });

  it('the climbing lava burns a hero it reaches, but carries a Flame Shield hero upwards', () => {
    const { objs, t, state } = riser();
    const lr = objs.lavaRise!;
    lr.state = 'rising';
    const p = new Player(300, 0, 'sonic');
    standOn(p, 28 * T);
    let burned = false;
    for (let i = 0; i < 80 && !burned; i++) {
      objs.update(p, t, state);
      burned = p.hurt;
    }
    expect(burned).toBe(true);
    expect(state.rings).toBe(0);
    expect(p.ysp).toBe(-7.5);

    const { objs: objs2, t: t2 } = riser();
    objs2.lavaRise!.state = 'rising';
    const safe = freshState(7);
    const rider = new Player(300, 0, 'sonic');
    rider.shield = 'flame';
    standOn(rider, 28 * T);
    for (let i = 0; i < 120; i++) objs2.update(rider, t2, safe);
    expect(rider.hurt).toBe(false);
    expect(safe.rings).toBe(7);
    expect(rider.y + rider.heightRadius).toBeCloseTo(objs2.lavaLevelY!, 5);
    expect(rider.y + rider.heightRadius).toBeLessThan(28 * T);
  });

  it('round-trips the rising lava through SonicLevelJSON and always saves the resting level', () => {
    const lvl = buildVolcanoFoundryAct2();
    const lr = lvl.objects.lavaRise!;
    // Caught mid-escape
    lr.state = 'rising';
    lvl.objects.lavaLevelY = 30 * T;
    const json = serializeLevel(lvl);
    expect(json.lavaLevelY).toBe(FOUNDRY2_LAVA_TY * T);
    const rt = deserializeLevel(JSON.parse(JSON.stringify(json)));
    expect(rt.objects.lavaLevelY).toBe(FOUNDRY2_LAVA_TY * T);
    expect(rt.objects.lavaRise).toMatchObject({
      triggerX: lr.triggerX,
      stopX: lr.stopX,
      topY: lr.topY,
      speed: lr.speed,
      rumbleFrames: lr.rumbleFrames,
      baseY: FOUNDRY2_LAVA_TY * T,
      state: 'idle',
    });
    expect(rt.objects.boss?.kind).toBe('eggmobile_hammer');
    expect(rt.objects.boss?.hammerState).toBe('patrol');

    // Old levels stay static
    const blank = deserializeLevel(serializeLevel(createBlankCustomLevel()));
    expect(blank.objects.lavaRise).toBeNull();
  });

  it('exposes the rising lava in the level Inspector and keeps it consistent with the lava height', () => {
    const lvl = buildVolcanoFoundryAct2();
    const keys = describeSelection(lvl, null)!.fields.map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(['lavaTy', 'lavaRiseTopTy', 'lavaRiseSpeed']));
    expect(applyInspectorField(lvl, null, 'lavaRiseTopTy', 25)).toBe(true);
    expect(lvl.objects.lavaRise!.topY).toBe(25 * T);
    expect(applyInspectorField(lvl, null, 'lavaRiseSpeed', 9)).toBe(true);
    expect(lvl.objects.lavaRise!.speed).toBe(2);
    expect(applyInspectorField(lvl, null, 'lavaTy', 24)).toBe(true);
    expect(lvl.objects.lavaRise!.baseY).toBe(24 * T);
    expect(lvl.objects.lavaRise!.topY).toBeLessThan(24 * T);
  });
});

describe('Zone 3 Act 2 — EGGMOBILE VULCAN', () => {
  function wakeVulcan() {
    const lvl = buildVolcanoFoundryAct2();
    const b = lvl.objects.boss!;
    const floorY = bossFloorY(b);
    const state = freshState(50);
    const p = new Player(b.triggerX + 12, floorY - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.grounded = true;
    for (let i = 0; i < 200 && b.state !== 'active'; i++) lvl.objects.update(p, lvl.terrain, state);
    return { lvl, b, floorY, state, p };
  }

  it('aims at the hero, slams the hammer into the floor and sends two shockwaves along it', () => {
    const { lvl, b, floorY, state, p } = wakeVulcan();
    expect(b.state).toBe('active');
    expect(b.hammerState).toBe('patrol');

    const heroX = b.homeX - 60;
    let aimedAt: number | undefined;
    let slammed = false;
    for (let i = 0; i < 400 && b.hammerState !== 'stuck'; i++) {
      p.x = heroX;
      p.y = floorY - PHYS.STAND_HEIGHT_RADIUS;
      p.hurt = false;
      p.invulnTimer = 999;
      lvl.objects.update(p, lvl.terrain, state);
      if (b.hammerState === 'aim' && aimedAt === undefined) aimedAt = b.hammerX;
      if (lvl.objects.events.includes('boss_slam')) slammed = true;
    }
    expect(aimedAt).toBe(heroX);
    expect(b.hammerState).toBe('stuck');
    expect(slammed).toBe(true);
    expect(b.x).toBeCloseTo(heroX, 5);
    expect(b.y).toBe(floorY - VULCAN_HEAD_BOTTOM);
    const waves = lvl.objects.projectiles.filter((pr) => pr.fireball && pr.bounceFloor);
    expect(waves.length).toBe(2);
    expect(Math.sign(waves[0].vx)).not.toBe(Math.sign(waves[1].vx));
  });

  it('the falling hammer crushes a hero under it, but standing next to the wedged hammer is safe', () => {
    const { lvl, b, floorY, state } = wakeVulcan();
    lvl.objects.projectiles.length = 0;
    b.hammerState = 'slam';
    b.hammerTimer = 0;
    b.x = b.homeX;
    b.y = b.homeY;
    const under = new Player(b.x, floorY - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    standOn(under, floorY);
    for (let i = 0; i < 30 && !under.hurt; i++) lvl.objects.update(under, lvl.terrain, state);
    expect(under.hurt).toBe(true);

    const { lvl: lvl2, b: b2, floorY: floor2, state: state2 } = wakeVulcan();
    lvl2.objects.projectiles.length = 0;
    b2.hammerState = 'stuck';
    b2.hammerTimer = 60;
    b2.x = b2.homeX;
    b2.y = floor2 - VULCAN_HEAD_BOTTOM;
    const beside = new Player(b2.x + VULCAN_HEAD_W / 2 + PHYS.STAND_WIDTH_RADIUS + 4, 0, 'sonic');
    standOn(beside, floor2);
    for (let i = 0; i < 20; i++) lvl2.objects.update(beside, lvl2.terrain, state2);
    expect(beside.hurt).toBe(false);
    expect(state2.rings).toBe(50);
  });

  it('in phase 2 each slam also shakes two rocks loose from the ceiling, which shatter on the floor', () => {
    const { lvl, b, floorY, state, p } = wakeVulcan();
    lvl.objects.projectiles.length = 0;
    b.hp = 4;
    b.hammerState = 'slam';
    b.hammerTimer = 0;
    b.y = floorY - VULCAN_HEAD_BOTTOM - 20;
    p.x = b.homeX + 150;
    for (let i = 0; i < 10 && b.hammerState === 'slam'; i++) {
      p.invulnTimer = 999;
      lvl.objects.update(p, lvl.terrain, state);
    }
    expect(b.hammerState).toBe('stuck');
    expect(b.enraged).toBe(true);
    expect(lvl.objects.projectiles.filter((pr) => pr.debris).length).toBe(2);
    let shattered = false;
    for (let i = 0; i < 180 && lvl.objects.projectiles.some((pr) => pr.debris); i++) {
      p.invulnTimer = 999;
      lvl.objects.update(p, lvl.terrain, state);
      if (lvl.objects.events.includes('break_ledge')) shattered = true;
    }
    expect(lvl.objects.projectiles.some((pr) => pr.debris)).toBe(false);
    expect(shattered).toBe(true);
  });

  it('takes 8 hits on the hull and then opens the way to the capsule', () => {
    const { lvl, b, floorY, state, p } = wakeVulcan();
    for (let hit = 0; hit < 8; hit++) {
      b.hurtTimer = 0;
      b.hammerState = 'stuck';
      b.hammerTimer = 60;
      b.y = floorY - VULCAN_HEAD_BOTTOM;
      p.x = b.x - 24;
      p.y = b.y;
      p.hurt = false;
      p.jumping = true;
      p.rolling = true;
      lvl.objects.update(p, lvl.terrain, state);
    }
    expect(b.hp).toBe(0);
    expect(b.state).toBe('dying');
    for (let i = 0; i < 200 && b.state !== 'defeated'; i++) lvl.objects.update(p, lvl.terrain, state);
    expect(b.state).toBe('defeated');
  });

  it('can be placed from the editor with its preset', () => {
    const level = createBlankCustomLevel();
    const floorY = 26 * T;
    const b = placeBoss(level, 'eggmobile_hammer', 150 * T, floorY);
    expect(b.name).toBe('EGGMOBILE VULCAN');
    expect(b.maxHp).toBe(8);
    expect(bossFloorY(b)).toBe(floorY);
    expect(b.hammerState).toBe('patrol');
  });
});
