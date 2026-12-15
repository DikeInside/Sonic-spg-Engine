import { describe, expect, it } from 'vitest';
import { PHYS, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TailsSidekick } from '../src/engine/sidekick';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { baseBiome, nextBiome, parseBiome } from '../src/game/biome';
import {
  applyInspectorField,
  bossFloorY,
  deleteSelection,
  describeSelection,
  pickObjectAt,
  placeBoss,
} from '../src/game/editorOps';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { FOUNDRY_LAVA_TY, buildVolcanoFoundryAct1 } from '../src/game/levelVolcanoFoundry';
import { LevelObjects, flameJetPhase } from '../src/game/objects';
import { freshState } from './kit';

const FLOOR_Y = 26 * 16; // createBlankCustomLevel() ground surface


/** Empty 60×40 map: only the objects under test matter. */
function emptyTerrain(): TerrainMap {
  return new TerrainMap(60, 40);
}

function standOn(p: Player, surfaceY: number): void {
  p.y = surfaceY - p.heightRadius;
  p.ysp = 0;
  p.grounded = true;
}

describe('Zone 3 — Volcano Foundry Act 1 layout', () => {
  it('builds the foundry biome with lava, conveyors, flame jets and the Inferno arena', () => {
    const lvl = buildVolcanoFoundryAct1();
    expect(lvl.biome).toBe('foundry');
    expect(lvl.zoneName).toBe('VOLCANO FOUNDRY');
    expect(lvl.objects.lavaLevelY).toBe(FOUNDRY_LAVA_TY * TILE_SIZE);
    expect(lvl.objects.conveyors.length).toBeGreaterThanOrEqual(4);
    expect(lvl.objects.flameJets.length).toBeGreaterThanOrEqual(4);

    const b = lvl.objects.boss!;
    expect(b.kind).toBe('eggmobile_flame');
    expect(b.name).toBe('EGGMOBILE INFERNO');
    expect(b.arenaMaxX - b.arenaMinX).toBe(SCREEN_WIDTH);
    expect(b.triggerX).toBe(b.arenaMinX + 56);
    expect(lvl.objects.capsule).not.toBeNull();

    // Spawn stands on solid steel, well away from the boss trigger
    const spawnTx = Math.floor(lvl.spawnX / TILE_SIZE);
    const feetTy = Math.floor((lvl.spawnY + 22) / TILE_SIZE);
    expect(lvl.terrain.solid[feetTy * lvl.terrain.width + spawnTx]).not.toBe(TILE.EMPTY);
    expect(lvl.spawnX).toBeLessThan(b.triggerX - SCREEN_WIDTH);

    // Every floor column sits above the lava surface
    for (let tx = 0; tx < lvl.terrain.width; tx++) {
      let top = -1;
      for (let ty = 0; ty < lvl.terrain.height; ty++) {
        if (lvl.terrain.solid[ty * lvl.terrain.width + tx] !== TILE.EMPTY) {
          top = ty;
          break;
        }
      }
      if (top >= 0) expect(top).toBeLessThan(FOUNDRY_LAVA_TY);
    }
  });

  it('round-trips biome, lava, conveyors, flame jets and the Inferno boss through SonicLevelJSON', () => {
    const lvl = buildVolcanoFoundryAct1();
    const json = serializeLevel(lvl);
    expect(json.biome).toBe('foundry');
    const rt = deserializeLevel(JSON.parse(JSON.stringify(json)));
    expect(rt.biome).toBe('foundry');
    expect(rt.objects.lavaLevelY).toBe(lvl.objects.lavaLevelY);
    expect(rt.objects.conveyors.map((c) => [c.x, c.y, c.width, c.speed])).toEqual(
      lvl.objects.conveyors.map((c) => [c.x, c.y, c.width, c.speed])
    );
    expect(rt.objects.flameJets.map((f) => [f.x, f.y, f.period, f.activeFrames, f.height, f.timer])).toEqual(
      lvl.objects.flameJets.map((f) => [f.x, f.y, f.period, f.activeFrames, f.height, f.timer])
    );
    expect(rt.objects.boss?.kind).toBe('eggmobile_flame');
    expect(rt.objects.scenery.some((s) => s.kind === 'lavafall')).toBe(true);
    expect(rt.objects.scenery.some((s) => s.kind === 'foundry_stack')).toBe(true);
  });

  it('keeps old levels valid: unknown biomes look like emerald and lava stays off', () => {
    // Milestone 8, punto 13: un id con la forma di un plugin di bioma si conserva, ma senza plugin si disegna come Emerald
    expect(parseBiome('volcano')).toBe('volcano');
    expect(baseBiome('volcano')).toBe('emerald');
    expect(parseBiome('Volcano Zone!')).toBe('emerald');
    expect(parseBiome('foundry')).toBe('foundry');
    expect(nextBiome('emerald')).toBe('ruins');
    expect(nextBiome('ruins')).toBe('foundry');
    expect(nextBiome('foundry')).toBe('ice');
    expect(nextBiome('fortress')).toBe('emerald');

    const blank = createBlankCustomLevel();
    const rt = deserializeLevel(serializeLevel(blank));
    expect(rt.objects.lavaLevelY).toBeNull();
    expect(rt.objects.conveyors).toEqual([]);
    expect(rt.objects.flameJets).toEqual([]);
  });
});

describe('Zone 3 — gimmicks', () => {
  it('conveyor belts carry the rider in their direction', () => {
    const objs = new LevelObjects();
    objs.addConveyor(300, 200, 128, 2);
    objs.addConveyor(600, 200, 128, -1.5);
    const t = emptyTerrain();
    const state = freshState();

    const p = new Player(300, 0, 'sonic');
    standOn(p, 200);
    for (let i = 0; i < 10; i++) objs.update(p, t, state);
    expect(p.x).toBeCloseTo(320, 5);
    expect(p.y + p.heightRadius).toBeCloseTo(200, 5);

    const back = new Player(600, 0, 'sonic');
    standOn(back, 200);
    for (let i = 0; i < 10; i++) objs.update(back, t, state);
    expect(back.x).toBeCloseTo(585, 5);
  });

  it('flame jets cycle idle → warning → active and burn only during the active phase', () => {
    const objs = new LevelObjects();
    objs.addFlameJet(300, 200, 150, 54, 80, 0);
    const fj = objs.flameJets[0];
    expect(flameJetPhase(fj)).toBe('idle');
    fj.timer = 150 - 54 - 10;
    expect(flameJetPhase(fj)).toBe('warning');
    fj.timer = 150 - 54;
    expect(flameJetPhase(fj)).toBe('active');

    const t = emptyTerrain();
    // Idle: standing on the vent is safe
    fj.timer = 0;
    const state = freshState(10);
    const p = new Player(300, 0, 'sonic');
    standOn(p, 200);
    objs.update(p, t, state);
    expect(p.hurt).toBe(false);
    expect(state.rings).toBe(10);

    // Ignition (warning → active on this frame): the column burns and scatters the rings
    fj.timer = 150 - 54 - 1;
    objs.update(p, t, state);
    expect(flameJetPhase(fj)).toBe('active');
    expect(p.hurt).toBe(true);
    expect(state.rings).toBe(0);
    expect(objs.events).toContain('flame_jet');
  });

  it('a Flame Shield makes the hero immune to the jets', () => {
    const objs = new LevelObjects();
    objs.addFlameJet(300, 200, 150, 54, 80, 100);
    const state = freshState(10);
    const p = new Player(300, 0, 'sonic');
    p.shield = 'flame';
    standOn(p, 200);
    objs.update(p, emptyTerrain(), state);
    expect(p.hurt).toBe(false);
    expect(state.rings).toBe(10);
  });

  it('lava burns and bounces a hero with rings, kills one without, and holds a fireproof hero', () => {
    const lavaY = 30 * 16;
    const t = emptyTerrain();

    const objs = new LevelObjects();
    objs.lavaLevelY = lavaY;
    const state = freshState(15);
    const p = new Player(300, lavaY - PHYS.STAND_HEIGHT_RADIUS + 2, 'sonic');
    p.ysp = 4;
    objs.update(p, t, state);
    expect(p.dead).toBe(false);
    expect(state.rings).toBe(0);
    expect(p.ysp).toBe(-7.5);
    expect(p.y + p.heightRadius).toBeCloseTo(lavaY, 5);

    const objs2 = new LevelObjects();
    objs2.lavaLevelY = lavaY;
    const broke = freshState(0);
    const p2 = new Player(300, lavaY - PHYS.STAND_HEIGHT_RADIUS + 2, 'sonic');
    p2.ysp = 4;
    objs2.update(p2, t, broke);
    expect(p2.dead).toBe(true);

    const objs3 = new LevelObjects();
    objs3.lavaLevelY = lavaY;
    const safe = freshState(5);
    const p3 = new Player(300, lavaY - PHYS.STAND_HEIGHT_RADIUS + 2, 'sonic');
    p3.shield = 'flame';
    p3.ysp = 4;
    objs3.update(p3, t, safe);
    expect(p3.dead).toBe(false);
    expect(p3.hurt).toBe(false);
    expect(safe.rings).toBe(5);
    expect(p3.y + p3.heightRadius).toBeCloseTo(lavaY, 5);
    expect(p3.grounded).toBe(true);
  });

  it('CPU Tails never burns in lava and flies back to the leader instead of staying stuck in the pit', () => {
    const lvl = buildVolcanoFoundryAct1();
    const lavaY = lvl.objects.lavaLevelY!;
    // Sonic waits on the corridor past the first pit; Tails drops into the pit (tx 31..42)
    const sonic = new Player(46 * 16, 26 * 16 - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    sonic.grounded = true;
    const sk = new TailsSidekick(40 * 16, lavaY - 40);
    sk.player.ysp = 3;
    const state = freshState(10);
    const idle = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };

    let touchedLava = false;
    let flewBack = false;
    for (let i = 0; i < 240; i++) {
      sk.step(sonic, idle, lvl.terrain, false);
      lvl.objects.update(sonic, lvl.terrain, state, undefined, sk.player);
      if (sk.player.y + sk.player.heightRadius >= lavaY - 1) touchedLava = true;
      if (touchedLava && sk.player.flying) flewBack = true;
      expect(sk.player.dead).toBe(false);
    }
    expect(touchedLava).toBe(true);
    expect(flewBack).toBe(true);
    expect(sk.player.y).toBeLessThan(26 * 16);
    expect(Math.abs(sk.player.x - sonic.x)).toBeLessThan(64);
    expect(state.rings).toBe(10);
  });

  it('magma bombs split into two bouncing fireballs when they hit the lava', () => {
    const objs = new LevelObjects();
    objs.lavaLevelY = 30 * 16;
    objs.projectiles.push({ x: 300, y: 30 * 16 - 20, vx: 0, vy: 2, gravity: 0.16, life: 240, magmaBomb: true });
    const p = new Player(40, 100, 'sonic');
    const state = freshState();
    for (let i = 0; i < 12 && objs.projectiles.some((pr) => pr.magmaBomb); i++) objs.update(p, emptyTerrain(), state);
    expect(objs.projectiles.some((pr) => pr.magmaBomb)).toBe(false);
    const fireballs = objs.projectiles.filter((pr) => pr.fireball && pr.bounceFloor);
    expect(fireballs.length).toBe(2);
    expect(Math.sign(fireballs[0].vx)).not.toBe(Math.sign(fireballs[1].vx));
  });
});

describe('Zone 3 — EGGMOBILE INFERNO', () => {
  function wakeInferno() {
    const lvl = buildVolcanoFoundryAct1();
    const b = lvl.objects.boss!;
    const floorY = bossFloorY(b);
    const state = freshState(50);
    const p = new Player(b.triggerX + 12, floorY - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.grounded = true;
    for (let i = 0; i < 200 && b.state !== 'active'; i++) lvl.objects.update(p, lvl.terrain, state);
    return { lvl, b, floorY, state, p };
  }

  it('drops magma bombs while patrolling, then charges and sweeps the floor with fire', () => {
    const { lvl, b, floorY, state, p } = wakeInferno();
    expect(b.state).toBe('active');
    expect(b.flameState).toBe('patrol');

    // Keep the hero safely out of reach while watching the pattern
    let sawBomb = false;
    let sawCharge = false;
    for (let i = 0; i < 600 && b.flameState !== 'blast'; i++) {
      p.x = b.arenaMinX + 14;
      p.y = floorY - PHYS.STAND_HEIGHT_RADIUS;
      p.hurt = false;
      p.invulnTimer = 999;
      lvl.objects.update(p, lvl.terrain, state);
      if (lvl.objects.projectiles.some((pr) => pr.magmaBomb)) sawBomb = true;
      if (b.flameState === 'charge') sawCharge = true;
    }
    expect(sawBomb).toBe(true);
    expect(sawCharge).toBe(true);
    expect(b.flameState).toBe('blast');
    // Flamethrower height: low over the arena floor
    expect(b.y).toBeGreaterThan(floorY - 80);
  });

  it('the flamethrower hits a standing hero but a rolling hero passes under it', () => {
    const { lvl, b, floorY, state } = wakeInferno();
    lvl.objects.projectiles.length = 0;
    b.flameState = 'blast';
    b.flameTimer = 40;
    b.facing = -1;
    b.x = b.homeX;
    b.y = floorY - 58;

    const flameX = b.x - 34 - 50;
    const standing = new Player(flameX, floorY - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    standing.grounded = true;
    lvl.objects.update(standing, lvl.terrain, state);
    expect(standing.hurt).toBe(true);

    b.flameTimer = 40;
    b.x = b.homeX;
    b.y = floorY - 58;
    const roller = new Player(flameX, floorY - PHYS.ROLL_HEIGHT_RADIUS, 'sonic');
    roller.heightRadius = PHYS.ROLL_HEIGHT_RADIUS;
    roller.widthRadius = PHYS.ROLL_WIDTH_RADIUS;
    roller.rolling = true;
    roller.grounded = true;
    lvl.objects.update(roller, lvl.terrain, state);
    expect(roller.hurt).toBe(false);
  });

  it('takes 8 hits and then opens the way to the capsule', () => {
    const { lvl, b, state, p } = wakeInferno();
    for (let hit = 0; hit < 8; hit++) {
      b.hurtTimer = 0;
      b.flameState = 'patrol';
      p.x = b.x;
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
});

describe('Zone 3 — editor', () => {
  it('places the Inferno boss from the editor with its preset', () => {
    const level = createBlankCustomLevel();
    const b = placeBoss(level, 'eggmobile_flame', 150 * 16, FLOOR_Y);
    expect(b.name).toBe('EGGMOBILE INFERNO');
    expect(b.maxHp).toBe(8);
    expect(bossFloorY(b)).toBe(FLOOR_Y);
    expect(b.homeY).toBe(FLOOR_Y - 112);
  });

  it('picks and edits conveyors and flame jets in the Inspector', () => {
    const level = createBlankCustomLevel();
    const o = level.objects;
    o.addConveyor(400, 300, 128, 2);
    o.addFlameJet(800, FLOOR_Y);

    const cv = pickObjectAt(level, 400, 304)!;
    expect(cv).toEqual({ type: 'conveyor', index: 0 });
    expect(applyInspectorField(level, cv, 'conveyorWidth', 1000)).toBe(true);
    expect(o.conveyors[0].width).toBe(512);
    expect(applyInspectorField(level, cv, 'conveyorDir', '-1')).toBe(true);
    expect(o.conveyors[0].speed).toBeLessThan(0);
    expect(applyInspectorField(level, cv, 'conveyorSpeed', 3)).toBe(true);
    expect(o.conveyors[0].speed).toBe(-3);

    const fj = pickObjectAt(level, 800, FLOOR_Y - 20)!;
    expect(fj).toEqual({ type: 'flameJet', index: 0 });
    expect(describeSelection(level, fj)!.fields.map((f) => f.key)).toEqual(
      expect.arrayContaining(['jetHeight', 'jetPeriod', 'jetActive', 'jetOffset'])
    );
    applyInspectorField(level, fj, 'jetPeriod', 200);
    applyInspectorField(level, fj, 'jetActive', 500);
    expect(o.flameJets[0].period).toBe(200);
    expect(o.flameJets[0].activeFrames).toBeLessThanOrEqual(200 - 50);

    const rt = deserializeLevel(serializeLevel(level));
    expect(rt.objects.conveyors[0]).toMatchObject({ width: 512, speed: -3 });
    expect(rt.objects.flameJets[0].period).toBe(200);

    expect(deleteSelection(level, cv)).toBe(true);
    expect(o.conveyors.length).toBe(0);
  });

  it('shows the lava height in the level Inspector only when lava is on', () => {
    const level = createBlankCustomLevel();
    expect(describeSelection(level, null)!.fields.some((f) => f.key === 'lavaTy')).toBe(false);
    expect(applyInspectorField(level, null, 'lavaTy', 30)).toBe(false);

    level.objects.lavaLevelY = 34 * 16;
    const field = describeSelection(level, null)!.fields.find((f) => f.key === 'lavaTy')!;
    expect(field.value).toBe(34);
    expect(applyInspectorField(level, null, 'lavaTy', 31)).toBe(true);
    expect(level.objects.lavaLevelY).toBe(31 * 16);
    applyInspectorField(level, null, 'lavaTy', 999);
    expect(level.objects.lavaLevelY).toBe((level.terrain.height - 1) * 16);
  });
});
