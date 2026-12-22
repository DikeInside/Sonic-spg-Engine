import { describe, expect, it } from 'vitest';
import { PHYS, TILE_SIZE } from '../src/engine/constants';
import { CharacterId, InputState, Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { applyInspectorField, bossFloorY, describeSelection, placeBoss } from '../src/game/editorOps';
import { LevelData } from '../src/game/levelEmeraldCoast';
import { CourseReport, KIT_FLOOR, KIT_HIGH, KIT_LOW, SetPiece, buildCourseWithReport } from '../src/game/levelKit';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { ZONE_COURSES, ZoneCourseId } from '../src/game/levelZones';
import {
  BossObj,
  LevelObjects,
  QUICKSAND_DEATH_DEPTH,
  QUICKSAND_PIT_DEPTH,
  flameJetPhase,
  neonPlatformState,
} from '../src/game/objects';
import { STAGES, buildStage, stageInfo } from '../src/game/stages';
import { NO_INPUT, frame, freshState as kitState, runBot } from './kit';
import { OMEGA_PALETTES, OMEGA_SPRITES } from '../src/gfx/omegaBossArt';
import { spriteProblems } from '../src/gfx/pixelSprite';
import {
  PHARAOH_PILLAR_ACTIVE,
  ZONE_BOSS_INFO,
  ZONE_BOSS_KINDS,
  ZoneBossKind,
  frostOffsets,
  pharaohWind,
  zoneBossFloorY,
} from '../src/game/zoneBosses';

const T = TILE_SIZE;
const FLOOR_Y = KIT_FLOOR * T;
const COURSE_IDS = Object.keys(ZONE_COURSES) as ZoneCourseId[];

/** Gimmick set pieces of each zone (biome → pieces that showcase it). */
const ZONE_PIECES: Record<string, SetPiece[]> = {
  ice: ['ice_runway', 'ice_steps'],
  jungle: ['vine_gap', 'vine_chain'],
  desert: ['sand_pit', 'sand_steps'],
  neon: ['neon_bridge', 'neon_tower'],
  fortress: ['grav_wall', 'grav_gap', 'laser_hall'],
};

/** Stato di partenza dei test delle Zone: rinascita in (64, 600). */
const freshState = (rings = 20) => kitState(rings, 64, 600);

function standOn(p: Player, surfaceY: number): void {
  p.y = surfaceY - p.heightRadius;
  p.ysp = 0;
  p.grounded = true;
}

function course(id: ZoneCourseId): { lvl: LevelData; report: CourseReport } {
  const { level, report } = buildCourseWithReport(ZONE_COURSES[id]);
  return { lvl: level, report };
}

function pieceOf(report: CourseReport, piece: SetPiece): { tx0: number; tx1: number } {
  const p = report.pieces.find((q) => q.piece === piece);
  if (!p) throw new Error(`missing piece ${piece}`);
  return p;
}

/** First tile of the column that is real ground (one-way ledges don't count); -1 = bottomless pit. */
function groundTy(terrain: TerrainMap, tx: number): number {
  for (let ty = 0; ty < terrain.height; ty++) {
    const id = terrain.solid[ty * terrain.width + tx];
    if (id !== TILE.EMPTY && id !== TILE.PLATFORM_GRASS) return ty;
  }
  return -1;
}


/**
 * Real physics + objects: stand on `from`, run towards `to`, jump at the edge holding jump and the direction,
 * steer onto the target and report whether the hero ends up standing on it (terrain or solid object).
 */
function jumpsOnto(
  lvl: LevelData,
  char: CharacterId,
  from: { x0: number; x1: number; y: number },
  to: { x0: number; x1: number; y: number }
): boolean {
  const dir = (to.x0 + to.x1) / 2 >= (from.x0 + from.x1) / 2 ? 1 : -1;
  const startX = dir > 0 ? from.x0 + 6 : from.x1 - 6;
  const edgeX = dir > 0 ? from.x1 - 8 : from.x0 + 8;
  const p = new Player(startX, from.y - PHYS.STAND_HEIGHT_RADIUS, char);
  p.grounded = true;
  const state = freshState();
  const centerX = (to.x0 + to.x1) / 2;
  let jumped = false;
  for (let f = 0; f < 300; f++) {
    const atEdge = dir > 0 ? p.x >= edgeX : p.x <= edgeX;
    const press = !jumped && p.grounded && atEdge;
    if (press) jumped = true;
    // In the air: "arrive" on the middle of the target, braking in time like a player would
    const dx = centerX - p.x;
    const want = Math.sign(dx) * Math.min(6, Math.sqrt(2 * 0.09375 * Math.abs(dx)));
    const steer = !jumped ? dir : p.xsp < want - 0.1 ? 1 : p.xsp > want + 0.1 ? -1 : 0;
    frame(lvl, p, { ...NO_INPUT, left: steer < 0, right: steer > 0, jumpPressed: press, jumpHeld: jumped }, state);
    if (p.dead) return false;
    const feet = p.y + p.heightRadius;
    if (jumped && p.grounded && Math.abs(feet - to.y) < 2 && p.x >= to.x0 - 4 && p.x <= to.x1 + 4) return true;
  }
  return false;
}

/**
 * The shared test player (`runBot` in kit.ts), invulnerable, on the real campaign act with its Zone Badniks and their
 * ledges (campaignBadniks.ts) and without classic enemies (this checks the level geometry). It counts as arrived only
 * without deaths and without jumps forward.
 */
function runToBoss(id: ZoneCourseId, char: CharacterId, maxFrames = 14000): { reached: boolean; frames: number; x: number; y: number } {
  const lvl = buildStage(id);
  lvl.objects.enemies.length = 0;
  // Come il vecchio bot delle Zone: ritenta senza saltare avanti, e i monitor li rompe con lo spindash (Knuckles in
  // Neon Metropolis Act 1 e Orbital Fortress Act 2 risale certe conche solo con le scarpe veloci del monitor)
  const bot = runBot(lvl, { character: char, invulnerable: true, maxFrames, maxDeaths: 0, warpAfter: Infinity, jumpMonitors: false });
  const p = bot.sim.player;
  return { reached: bot.reached && bot.deaths === 0 && bot.warps === 0, frames: bot.frames, x: p.x, y: p.y };
}

// ---------------------------------------------------------------------------
// Registration and layout
// ---------------------------------------------------------------------------

describe('Zones 4–8 — campaign registration', () => {
  it('registers Zones 4–8 with their own biome, two acts, Data Select cards and music', () => {
    const zones = STAGES.filter((s) => s.zoneNumber >= 4);
    expect(zones.map((s) => s.id)).toEqual(COURSE_IDS);
    const biomes = new Set(STAGES.filter((s) => s.zoneNumber < 4).map((s) => s.biome));
    for (const s of zones) {
      const spec = ZONE_COURSES[s.id as ZoneCourseId];
      expect(s.zone).toBe(spec.zoneName);
      expect(s.act).toBe(spec.act);
      expect(s.biome).toBe(spec.biome);
      expect(biomes.has(s.biome)).toBe(false);
      expect(s.boss).toBe(ZONE_BOSS_INFO[spec.boss].name);
      expect(s.music).toBe(s.id);
      // The Data Select card prints at most 10 characters on the title row and 11 on the subtitle row
      expect(s.card.title.length).toBeLessThanOrEqual(10);
      expect(s.card.sub.length).toBeLessThanOrEqual(11);
      expect(s.card.accent).toMatch(/^#[0-9a-f]{6}$/);
    }
    // Each zone has its own boss for each act: ten different bosses
    expect(new Set(zones.map((s) => ZONE_COURSES[s.id as ZoneCourseId].boss)).size).toBe(10);
    expect(new Set(zones.map((s) => ZONE_COURSES[s.id as ZoneCourseId].boss))).toEqual(new Set(ZONE_BOSS_KINDS));
  });

  it('builds every act from the stage table with its name, act number and biome', () => {
    for (const id of COURSE_IDS) {
      const info = stageInfo(id);
      const lvl = buildStage(id);
      expect(lvl.zoneName).toBe(info.zone);
      expect(lvl.actNumber).toBe(info.act);
      expect(lvl.biome).toBe(info.biome);
      expect(lvl.objects.boss?.kind).toBe(ZONE_COURSES[id].boss);
    }
  });
});

describe.each(COURSE_IDS)('Zone course %s — layout', (id) => {
  const spec = ZONE_COURSES[id];

  it('has two 360° loops, one Giant Ring on the high route, three checkpoints and the zone gimmick', () => {
    const { lvl, report } = course(id);
    expect(report.loops.length).toBe(2);
    expect(lvl.loops?.length).toBe(2);
    expect(lvl.objects.giantRings.length).toBe(1);
    expect(lvl.objects.giantRings[0].y).toBeLessThan(KIT_HIGH * T);
    expect(report.checkpoints.length).toBeGreaterThanOrEqual(3);
    expect(report.splits.length).toBeGreaterThanOrEqual(1);
    const pieces = report.pieces.map((p) => p.piece);
    expect(pieces.length).toBeGreaterThanOrEqual(2);
    for (const p of pieces) expect(ZONE_PIECES[spec.biome]).toContain(p);
    const o = lvl.objects;
    if (spec.biome === 'ice') expect(o.iceSheets.length).toBeGreaterThan(0);
    if (spec.biome === 'jungle') expect(o.vines.length).toBeGreaterThan(0);
    if (spec.biome === 'desert') expect(o.quicksands.length).toBeGreaterThan(0);
    if (spec.biome === 'neon') expect(o.neonPlatforms.length).toBeGreaterThan(0);
    if (spec.biome === 'fortress') {
      expect(o.gravityZones.length).toBeGreaterThan(0);
      expect(o.flameJets.filter((fj) => fj.laser).length).toBeGreaterThan(0);
    }
  });

  it('has no bottomless pit: every column has ground, at most a valley or a sand pit below the road', () => {
    const { lvl } = course(id);
    const deepest = KIT_LOW + QUICKSAND_PIT_DEPTH / T;
    for (let tx = 0; tx < lvl.terrain.width; tx++) {
      const g = groundTy(lvl.terrain, tx);
      expect(g, `column ${tx}`).toBeGreaterThan(0);
      expect(g, `column ${tx}`).toBeLessThanOrEqual(deepest);
    }
  });

  it('ends in a one-screen boss arena: signpost after Act 1, Animal Capsule after Act 2', () => {
    const { lvl, report } = course(id);
    const b = lvl.objects.boss!;
    expect(b.kind).toBe(spec.boss);
    expect(b.name).toBe(ZONE_BOSS_INFO[spec.boss].name);
    expect(b.hp).toBe(ZONE_BOSS_INFO[spec.boss].hp);
    expect(b.maxHp).toBe(ZONE_BOSS_INFO[spec.boss].hp);
    expect(b.homeX).toBe(report.bossTx * T);
    expect(zoneBossFloorY(b)).toBe(FLOOR_Y);
    expect(bossFloorY(b)).toBe(FLOOR_Y);
    expect(b.arenaMaxX - b.arenaMinX).toBeLessThanOrEqual(424);
    expect(b.arenaMaxX).toBeLessThanOrEqual(lvl.terrain.width * T);
    // The arena floor is flat ground
    for (let x = b.arenaMinX; x < b.arenaMaxX; x += T) expect(groundTy(lvl.terrain, Math.floor(x / T))).toBe(KIT_FLOOR);
    if (spec.act === 1) {
      expect(b.dropSignpostOnDefeat).toBe(true);
      expect(lvl.objects.capsule).toBeNull();
    } else {
      expect(b.dropSignpostOnDefeat).toBe(false);
      const c = lvl.objects.capsule!;
      expect(c.x).toBeGreaterThan(b.arenaMinX);
      expect(c.x).toBeLessThan(b.arenaMaxX);
    }
  });

  it('round-trips through SonicLevelJSON with all the zone gimmicks', () => {
    const { lvl } = course(id);
    const json = serializeLevel(lvl);
    const back = deserializeLevel(JSON.parse(JSON.stringify(json)));
    expect(serializeLevel(back)).toEqual(json);
    const o = lvl.objects;
    const o2 = back.objects;
    expect(o2.iceSheets).toEqual(o.iceSheets);
    expect(o2.quicksands.map((q) => [q.x, q.y, q.width])).toEqual(o.quicksands.map((q) => [q.x, q.y, q.width]));
    expect(o2.vines.map((v) => [v.pivotX, v.pivotY, v.length, v.maxAngle, v.speed])).toEqual(
      o.vines.map((v) => [v.pivotX, v.pivotY, v.length, v.maxAngle, v.speed])
    );
    expect(o2.neonPlatforms.map((n) => [n.x, n.y, n.width, n.period, n.onFrames, n.timer])).toEqual(
      o.neonPlatforms.map((n) => [n.x, n.y, n.width, n.period, n.onFrames, n.timer])
    );
    expect(o2.gravityZones).toEqual(o.gravityZones);
    expect(o2.flameJets.map((fj) => Boolean(fj.laser))).toEqual(o.flameJets.map((fj) => Boolean(fj.laser)));
    expect(back.biome).toBe(lvl.biome);
    expect(o2.boss?.kind).toBe(spec.boss);
    expect(o2.boss?.zState).toBeDefined();
  });

  it.each(['sonic', 'knuckles'] as CharacterId[])('%s: holding right (with a spindash or a jump when stuck) reaches the boss', (char) => {
    const r = runToBoss(id, char);
    expect(r, `stopped at x=${Math.round(r.x)} y=${Math.round(r.y)}`).toMatchObject({ reached: true });
  });
});

// ---------------------------------------------------------------------------
// Zone gimmicks
// ---------------------------------------------------------------------------

describe('Zone 4 Frost Glacier — ice', () => {
  /** Speed left after coasting (or braking) for `frames` frames from top speed at tile `tx`. */
  function coast(tx: number, frames: number, brake: boolean): { gsp: number; onIce: boolean } {
    const { lvl } = course('glacier');
    lvl.objects.enemies.length = 0;
    const p = new Player(tx * T + 8, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    standOn(p, FLOOR_Y);
    p.gsp = 6;
    p.xsp = 6;
    let onIce = false;
    for (let f = 0; f < frames; f++) {
      frame(lvl, p, { ...NO_INPUT, left: brake });
      if (p.iceTimer > 0) onIce = true;
    }
    return { gsp: p.gsp, onIce };
  }

  it('an ice sheet keeps the hero sliding: friction and braking are much weaker on it', () => {
    const { report } = course('glacier');
    const ice = pieceOf(report, 'ice_runway');
    const plain = coast(30, 50, false);
    const slide = coast(ice.tx0 + 3, 50, false);
    expect(plain.onIce).toBe(false);
    expect(slide.onIce).toBe(true);
    expect(slide.gsp).toBeGreaterThan(plain.gsp + 1.8);
    // Braking: 12 frames stop the hero on the ground, not on ice
    const brakeGround = coast(30, 12, true);
    const brakeIce = coast(ice.tx0 + 3, 12, true);
    expect(brakeGround.gsp).toBeLessThanOrEqual(0.5);
    expect(brakeIce.gsp).toBeGreaterThan(3.5);
  });

  it.each(['sonic', 'knuckles'] as CharacterId[])('%s: every icy step of the ice staircase is a plain jump', (char) => {
    const { lvl, report } = course('glacier');
    lvl.objects.enemies.length = 0;
    const a = pieceOf(report, 'ice_steps').tx0;
    const steps = [
      { x0: (a + 4) * T, x1: (a + 10) * T, y: (KIT_FLOOR - 3) * T },
      { x0: (a + 11) * T, x1: (a + 17) * T, y: (KIT_FLOOR - 6) * T },
      { x0: (a + 18) * T, x1: (a + 24) * T, y: (KIT_FLOOR - 9) * T },
    ];
    expect(jumpsOnto(lvl, char, { x0: a * T, x1: (a + 3) * T, y: FLOOR_Y }, steps[0])).toBe(true);
    expect(jumpsOnto(lvl, char, steps[0], steps[1])).toBe(true);
    expect(jumpsOnto(lvl, char, steps[1], steps[2])).toBe(true);
  });
});

describe('Zone 5 Verdant Jungle — vines', () => {
  it('a hero in mid-air grabs a vine, rides its swing and jumps off with its momentum', () => {
    const { lvl } = course('jungle');
    const v = lvl.objects.vines[0];
    const p = new Player(v.x, v.y + 16, 'sonic');
    p.grounded = false;
    p.ysp = 1;
    frame(lvl, p, NO_INPUT);
    expect(p.vineHold).not.toBeNull();
    const xs: number[] = [];
    for (let f = 0; f < 40; f++) {
      frame(lvl, p, NO_INPUT);
      xs.push(p.x);
      expect(p.x).toBeCloseTo(v.x, 5);
      expect(p.y).toBeCloseTo(v.y + 16, 5);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(20);
    // Wait for a forward swing, then jump off
    for (let f = 0; f < 200 && !(p.vineHold && p.vineHold.vx > 1); f++) frame(lvl, p, NO_INPUT);
    frame(lvl, p, { ...NO_INPUT, jumpPressed: true, jumpHeld: true });
    expect(p.vineHold).toBeNull();
    expect(p.xsp).toBeGreaterThan(1.4);
    expect(p.ysp).toBeLessThanOrEqual(-5.2);
    // The cooldown keeps him from grabbing the same vine again at once
    frame(lvl, p, { ...NO_INPUT, jumpHeld: true });
    expect(p.vineHold).toBeNull();
  });

  it.each([
    ['jungle', 'vine_gap', 12],
    ['jungle', 'vine_chain', 20],
  ] as Array<[ZoneCourseId, SetPiece, number]>)('%s %s: with the right timing the vines carry the hero over the gap', (id, piece, gap) => {
    const { lvl, report } = course(id);
    lvl.objects.enemies.length = 0;
    const a = pieceOf(report, piece).tx0;
    const vines = lvl.objects.vines.filter((v) => v.pivotX > a * T && v.pivotX < (a + 2 + gap) * T);
    const phases = vines.map((v) => v.phase);
    const farX = (a + 2 + gap) * T;
    let successes = 0;
    let tries = 0;
    for (let delay = 0; delay < 180; delay += 3) {
      tries++;
      vines.forEach((v, i) => {
        v.phase = phases[i] + delay * v.speed;
        LevelObjects.placeVine(v);
      });
      const p = new Player((a + 1) * T + 6, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
      p.grounded = true;
      const state = freshState();
      let grabbed = 0;
      let wasOn = false;
      let ok = false;
      for (let f = 0; f < 700; f++) {
        const on = Boolean(p.vineHold);
        if (on && !wasOn) grabbed++;
        wasOn = on;
        const input: InputState =
          f === 0
            ? { ...NO_INPUT, jumpPressed: true, jumpHeld: true, right: true }
            : on
              ? { ...NO_INPUT, jumpPressed: p.vineHold!.vx > 2.4, jumpHeld: true }
              : { ...NO_INPUT, right: grabbed > 0 || p.x < (a + 3) * T, jumpHeld: true };
        frame(lvl, p, input, state);
        const feet = p.y + p.heightRadius;
        if (p.dead || feet > FLOOR_Y + 8) break;
        if (p.grounded && f > 2 && Math.abs(feet - FLOOR_Y) < 2) {
          ok = p.x >= farX && grabbed >= 1;
          break;
        }
      }
      if (ok) successes++;
    }
    expect(successes).toBeGreaterThan(0);
    // Not a frame-perfect trick: a good share of the timings work
    expect(successes / tries).toBeGreaterThan(0.25);
  });
});

describe('Zone 6 Mirage Desert — quicksand', () => {
  function onSand(rings = 20) {
    const { lvl, report } = course('desert');
    lvl.objects.enemies.length = 0;
    const a = pieceOf(report, 'sand_pit').tx0;
    const qs = lvl.objects.quicksands.find((q) => Math.abs(q.x - (a + 7) * T) < T)!;
    const p = new Player(qs.x, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    standOn(p, FLOOR_Y);
    return { lvl, qs, p, state: freshState(rings), a };
  }

  it('sinks a hero standing still and swallows him at the death depth', () => {
    const { lvl, qs, p, state } = onSand();
    let f = 0;
    for (; f < 400 && !p.dead; f++) frame(lvl, p, NO_INPUT, state);
    expect(p.dead).toBe(true);
    expect(qs.sink).toBeGreaterThanOrEqual(QUICKSAND_DEATH_DEPTH);
    // Slowly enough to react: more than two seconds
    expect(f).toBeGreaterThan(120);
  });

  it('slows the hero to a crawl, but walking keeps him afloat and the sand recovers behind him', () => {
    const { lvl, qs, p, state } = onSand();
    p.x = qs.x - qs.width / 2 + 6;
    let maxSpeed = 0;
    let f = 0;
    for (; f < 400 && p.x < qs.x + qs.width / 2 + 24; f++) {
      frame(lvl, p, { ...NO_INPUT, right: true }, state);
      if (p.quicksandTimer > 0) maxSpeed = Math.max(maxSpeed, Math.abs(p.gsp));
    }
    expect(p.dead).toBe(false);
    expect(maxSpeed).toBeGreaterThan(1.5);
    expect(maxSpeed).toBeLessThanOrEqual(2.4);
    expect(p.x).toBeGreaterThan(qs.x + qs.width / 2);
    expect(Math.abs(p.y + p.heightRadius - FLOOR_Y)).toBeLessThan(2);
    for (let i = 0; i < 60; i++) frame(lvl, p, NO_INPUT, state);
    expect(qs.sink).toBe(0);
  });

  it('a weakened jump still gets a half-sunk hero out', () => {
    const { lvl, qs, p, state } = onSand();
    for (let f = 0; f < 70; f++) frame(lvl, p, NO_INPUT, state);
    expect(qs.sink).toBeGreaterThan(15);
    expect(p.dead).toBe(false);
    frame(lvl, p, { ...NO_INPUT, right: true, jumpPressed: true, jumpHeld: true }, state);
    let landed = false;
    for (let f = 0; f < 240 && !p.dead; f++) {
      frame(lvl, p, { ...NO_INPUT, right: true, jumpHeld: true }, state);
      if (p.grounded && p.quicksandTimer === 0 && Math.abs(p.y + p.heightRadius - FLOOR_Y) < 2 && p.x > qs.x + qs.width / 2) {
        landed = true;
        break;
      }
    }
    expect(landed).toBe(true);
  });

  it('an invincible hero only sinks ankle-deep', () => {
    const { lvl, qs, p, state } = onSand();
    p.invincibilityTimer = 600;
    for (let f = 0; f < 300; f++) frame(lvl, p, NO_INPUT, state);
    expect(p.dead).toBe(false);
    expect(qs.sink).toBeLessThanOrEqual(8);
  });

  it('the quicksand pools sit in pits deep enough to swallow, never in bottomless ones', () => {
    for (const id of ['desert', 'desert2'] as ZoneCourseId[]) {
      const { lvl } = course(id);
      for (const qs of lvl.objects.quicksands) {
        const tx0 = Math.ceil((qs.x - qs.width / 2) / T);
        const tx1 = Math.floor((qs.x + qs.width / 2) / T) - 1;
        for (let tx = tx0; tx <= tx1; tx++) expect(groundTy(lvl.terrain, tx) * T).toBe(qs.y + QUICKSAND_PIT_DEPTH);
        // Solid banks on both sides at the sand surface
        expect(groundTy(lvl.terrain, tx0 - 1) * T).toBe(qs.y);
        expect(groundTy(lvl.terrain, tx1 + 1) * T).toBe(qs.y);
      }
    }
  });
});

describe('Zone 7 Neon Metropolis — neon platforms', () => {
  it('a neon platform is solid while lit (and while flickering), the hero falls through when it is off', () => {
    const { lvl } = course('neon');
    lvl.objects.enemies.length = 0;
    const np = lvl.objects.neonPlatforms[0];
    np.timer = 0;
    const p = new Player(np.x, np.y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    standOn(p, np.y);
    const states = new Set<string>();
    for (let f = 0; f < np.onFrames - 1; f++) {
      frame(lvl, p, NO_INPUT);
      states.add(neonPlatformState(np));
      expect(p.y + p.heightRadius).toBeCloseTo(np.y, 3);
    }
    expect(states).toEqual(new Set(['on', 'warning']));
    for (let f = 0; f < 20; f++) frame(lvl, p, NO_INPUT);
    expect(neonPlatformState(np)).toBe('off');
    expect(p.y + p.heightRadius).toBeGreaterThan(np.y + 20);
  });

  it.each(['sonic', 'knuckles'] as CharacterId[])('%s: the neon tower pads lead up to the invincibility ledge', (char) => {
    const { lvl, report } = course('neon');
    lvl.objects.enemies.length = 0;
    for (const np of lvl.objects.neonPlatforms) {
      np.period = 100000;
      np.onFrames = 99999;
      np.timer = 0;
    }
    const a = pieceOf(report, 'neon_tower').tx0;
    const pad = (px: number, ty: number) => ({ x0: (px + 2) * T - 32, x1: (px + 2) * T + 32, y: ty * T });
    const pads = [pad(a + 5, KIT_FLOOR - 4), pad(a + 11, KIT_FLOOR - 8), pad(a + 5, KIT_FLOOR - 12)];
    expect(jumpsOnto(lvl, char, { x0: a * T, x1: (a + 4) * T, y: FLOOR_Y }, pads[0])).toBe(true);
    expect(jumpsOnto(lvl, char, pads[0], pads[1])).toBe(true);
    expect(jumpsOnto(lvl, char, pads[1], pads[2])).toBe(true);
    expect(jumpsOnto(lvl, char, pads[2], { x0: (a + 12) * T, x1: (a + 23) * T, y: (KIT_FLOOR - 15) * T })).toBe(true);
  });
});

describe('Zone 8 Orbital Fortress — anti-gravity and lasers', () => {
  it('inside an anti-gravity field gravity is scaled and a jump goes far higher', () => {
    const { lvl } = course('fortress');
    lvl.objects.enemies.length = 0;
    const gz = lvl.objects.gravityZones[0];
    const apex = (x: number): { rise: number; scale: number } => {
      const p = new Player(x, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
      standOn(p, FLOOR_Y);
      frame(lvl, p, NO_INPUT);
      const scale = p.gravityScale;
      frame(lvl, p, { ...NO_INPUT, jumpPressed: true, jumpHeld: true });
      let top = p.y;
      for (let f = 0; f < 200 && !p.grounded; f++) {
        frame(lvl, p, { ...NO_INPUT, jumpHeld: true });
        top = Math.min(top, p.y);
      }
      return { rise: FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS - top, scale };
    };
    const normal = apex(20 * T);
    const floaty = apex(gz.x - gz.width / 2 + 24);
    expect(normal.scale).toBe(1);
    expect(floaty.scale).toBe(gz.scale);
    expect(floaty.rise).toBeGreaterThan(normal.rise * 2);
  });

  it.each(['sonic', 'knuckles'] as CharacterId[])('%s: the tall wall is cleared only thanks to low gravity', (char) => {
    const { lvl, report } = course('fortress');
    lvl.objects.enemies.length = 0;
    const a = pieceOf(report, 'grav_wall').tx0;
    const from = { x0: (a + 4) * T, x1: (a + 12) * T - 4, y: FLOOR_Y };
    const top = { x0: (a + 12) * T, x1: (a + 18) * T, y: (KIT_FLOOR - 10) * T };
    expect(jumpsOnto(lvl, char, from, top)).toBe(true);
    lvl.objects.gravityZones.length = 0;
    expect(jumpsOnto(lvl, char, from, top)).toBe(false);
  });

  it.each(['sonic', 'knuckles'] as CharacterId[])('%s: a running jump in low gravity clears the long gap', (char) => {
    const { lvl, report } = course('fortress');
    lvl.objects.enemies.length = 0;
    const a = pieceOf(report, 'grav_gap').tx0;
    expect(jumpsOnto(lvl, char, { x0: (a - 12) * T, x1: (a + 2) * T, y: FLOOR_Y }, { x0: (a + 21) * T, x1: (a + 30) * T, y: FLOOR_Y })).toBe(
      true
    );
  });

  it('a laser gate burns through the Flame Shield, a flame jet does not', () => {
    const lvl = createBlankCustomLevel();
    const floorY = 26 * T;
    lvl.objects.flameJets.length = 0;
    lvl.objects.addLaserGate(40 * T, floorY, 150, 54, 96, 100);
    lvl.objects.addFlameJet(80 * T, floorY, 150, 54, 96, 100);
    for (const [x, expectHurt] of [
      [40 * T, true],
      [80 * T, false],
    ] as Array<[number, boolean]>) {
      lvl.objects.flameJets.forEach((fj) => (fj.timer = 100));
      const p = new Player(x, floorY - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
      standOn(p, floorY);
      p.shield = 'flame';
      lvl.objects.update(p, lvl.terrain, freshState());
      expect(flameJetPhase(lvl.objects.flameJets[0])).toBe('active');
      expect(p.hurt).toBe(expectHurt);
    }
  });

  it('a hero who waits for each laser to switch off crosses the laser hall unhurt', () => {
    for (const id of ['fortress', 'fortress2'] as ZoneCourseId[]) {
      const { lvl, report } = course(id);
      lvl.objects.enemies.length = 0;
      const hall = pieceOf(report, 'laser_hall');
      const gates = lvl.objects.flameJets
        .filter((fj) => fj.laser && fj.x > hall.tx0 * T && fj.x < (hall.tx1 + 1) * T)
        .sort((g1, g2) => g1.x - g2.x);
      expect(gates.length).toBe(4);
      // Start past the Bubble monitor at the entrance (solid until it is broken)
      const p = new Player((hall.tx0 + 5) * T, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
      standOn(p, FLOOR_Y);
      const state = freshState(20);
      let f = 0;
      for (; f < 2400 && p.x < (hall.tx1 + 1) * T; f++) {
        // Wait on a line 44 px before each gate; leave it only right after the beam has switched off,
        // and once past the line never stop under the beam
        const next = gates.find((g) => g.x + 20 > p.x);
        let go = true;
        if (next) {
          const waitX = next.x - 44;
          if (p.x >= waitX - 30 && p.x <= waitX) go = flameJetPhase(next) === 'idle' && next.timer < 30;
        }
        const input = go ? { ...NO_INPUT, right: p.gsp < 3 } : { ...NO_INPUT, left: p.gsp > 0.3 };
        frame(lvl, p, input, state);
        expect(p.hurt, `${id}: hurt at x=${Math.round(p.x)} frame ${f}`).toBe(false);
      }
      expect(p.x).toBeGreaterThanOrEqual((hall.tx1 + 1) * T);
      expect(state.rings).toBeGreaterThanOrEqual(20);
    }
  });
});

// ---------------------------------------------------------------------------
// Bosses
// ---------------------------------------------------------------------------

const BOSS_COURSE = Object.fromEntries(COURSE_IDS.map((id) => [ZONE_COURSES[id].boss, id])) as Record<ZoneBossKind, ZoneCourseId>;

function wakeBoss(kind: ZoneBossKind) {
  const id = BOSS_COURSE[kind];
  const { lvl } = course(id);
  lvl.objects.enemies.length = 0;
  const b = lvl.objects.boss!;
  const state = freshState(50);
  const p = new Player(b.triggerX + 2, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
  standOn(p, FLOOR_Y);
  for (let i = 0; i < 300 && b.state !== 'active'; i++) {
    p.invulnTimer = 999;
    lvl.objects.update(p, lvl.terrain, state);
  }
  return { lvl, b, p, state, id };
}

const ATTACK_EVENTS = new Set(['projectile', 'boss_slam', 'dash_pad', 'bumper', 'laser_beam']);

/** Attack events plus new projectiles over `frames` frames, with an untouchable hero parked at `heroX`. */
function attackCount(lvl: LevelData, b: BossObj, p: Player, state: ReturnType<typeof freshState>, frames: number, heroX: number): number {
  let n = 0;
  for (let i = 0; i < frames; i++) {
    p.x = heroX;
    standOn(p, FLOOR_Y);
    p.hurt = false;
    p.invulnTimer = 999;
    const before = lvl.objects.projectiles.length;
    lvl.objects.update(p, lvl.terrain, state);
    n += lvl.objects.events.filter((e) => ATTACK_EVENTS.has(e)).length;
    n += Math.max(0, lvl.objects.projectiles.length - before);
    expect(b.x).toBeGreaterThanOrEqual(b.arenaMinX);
    expect(b.x).toBeLessThanOrEqual(b.arenaMaxX);
    expect(b.y).toBeLessThanOrEqual(FLOOR_Y + 40);
  }
  return n;
}

describe.each(ZONE_BOSS_KINDS)('Zone boss %s', (kind) => {
  it('wakes in its arena and attacks, staying inside the screen', () => {
    const { lvl, b, p, state } = wakeBoss(kind);
    expect(b.state).toBe('active');
    expect(b.enraged).toBe(false);
    expect(attackCount(lvl, b, p, state, 600, b.arenaMinX + 40)).toBeGreaterThan(2);
    expect(b.hp).toBe(b.maxHp);
  });

  it('enters Phase 2 at half health and attacks harder', () => {
    const { lvl, b, p, state } = wakeBoss(kind);
    const half = Math.ceil(b.maxHp / 2);
    b.hp = half + 1;
    lvl.objects.update(p, lvl.terrain, state);
    expect(b.enraged).toBe(false);
    const calm = attackCount(lvl, b, p, state, 900, b.arenaMinX + 40);

    const again = wakeBoss(kind);
    again.b.hp = half;
    again.lvl.objects.update(again.p, again.lvl.terrain, again.state);
    expect(again.b.enraged).toBe(true);
    const angry = attackCount(again.lvl, again.b, again.p, again.state, 900, again.b.arenaMinX + 40);
    expect(angry).toBeGreaterThan(calm);
  });

  it('hurts a hero who touches it without attacking', () => {
    const { lvl, b, p, state } = wakeBoss(kind);
    if (kind === 'eggmobile_drill') {
      b.zState = 'hover';
      b.y = b.homeY;
    }
    p.invulnTimer = 0;
    p.hurt = false;
    p.grounded = false;
    p.jumping = false;
    p.rolling = false;
    p.x = b.x;
    p.y = b.y + 4;
    lvl.objects.update(p, lvl.terrain, state);
    expect(p.hurt).toBe(true);
    expect(b.hp).toBe(b.maxHp);
  });

  it('with the Insta-Shield the hull is hit up to 13 px higher in a ball (24 − 11, SPG), not 16 (Milestone 9, point 1.5)', () => {
    const hullH = kind === 'eggmobile_pinball' ? 28 : kind === 'eggmobile_omega' ? 26 : 22;
    const bound = hullH + 14 + 13;
    for (const off of [-2, 2]) {
      const { lvl, b, p, state } = wakeBoss(kind);
      if (kind === 'eggmobile_drill') {
        b.zState = 'hover';
        b.y = b.homeY;
      }
      b.hurtTimer = 0;
      p.x = b.x;
      p.y = b.y - bound - off;
      p.hurt = false;
      p.invulnTimer = 0;
      p.grounded = false;
      p.jumping = true;
      p.rolling = true;
      p.widthRadius = 7;
      p.heightRadius = 14;
      p.instaShieldTimer = 10;
      lvl.objects.update(p, lvl.terrain, state);
      // The boss may move in this frame: the hit follows its new place
      const dy = Math.abs(p.y - b.y);
      expect(b.hp < b.maxHp, `offset ${off}, dy ${dy}`).toBe(dy < bound);
      expect(p.hurt).toBe(false);
    }
  });

  it('takes its hits on the hull, explodes and ends the act', () => {
    const { lvl, b, p, state, id } = wakeBoss(kind);
    for (let hit = 0; hit < b.maxHp; hit++) {
      b.hurtTimer = 0;
      if (kind === 'eggmobile_drill') {
        b.zState = 'hover';
        b.y = b.homeY;
      }
      p.x = b.x - 20;
      p.y = b.y + 8;
      p.hurt = false;
      p.grounded = false;
      p.jumping = true;
      p.rolling = true;
      lvl.objects.update(p, lvl.terrain, state);
      expect(b.hp, `hit ${hit + 1}`).toBe(b.maxHp - hit - 1);
    }
    expect(b.state).toBe('dying');
    expect(state.score).toBeGreaterThanOrEqual(1000);
    for (let i = 0; i < 300 && b.state !== 'defeated'; i++) lvl.objects.update(p, lvl.terrain, state);
    expect(b.state).toBe('defeated');
    if (ZONE_COURSES[id].act === 1) expect(lvl.objects.signpost).not.toBeNull();
    else expect(lvl.objects.capsule).not.toBeNull();
  });

  it('can be placed from the editor with its preset', () => {
    const level = createBlankCustomLevel();
    const floorY = 26 * T;
    const b = placeBoss(level, kind, 150 * T, floorY);
    expect(b.name).toBe(ZONE_BOSS_INFO[kind].name);
    expect(b.maxHp).toBe(ZONE_BOSS_INFO[kind].hp);
    expect(bossFloorY(b)).toBe(floorY);
    expect(zoneBossFloorY(b)).toBe(floorY);
    const model = describeSelection(level, { type: 'boss', index: 0 });
    expect(model).not.toBeNull();
    // A saved custom level keeps the boss and its Phase 2 setup
    const back = deserializeLevel(JSON.parse(JSON.stringify(serializeLevel(level))));
    expect(back.objects.boss?.kind).toBe(kind);
    expect(back.objects.boss?.maxHp).toBe(ZONE_BOSS_INFO[kind].hp);
  });
});

describe('Zone bosses — signature attacks', () => {
  it('Frost drops one telegraphed icicle, three in Phase 2', () => {
    expect(frostOffsets(false)).toEqual([0]);
    expect(frostOffsets(true).length).toBe(3);
    for (const enraged of [false, true]) {
      const { lvl, b, p, state } = wakeBoss('eggmobile_frost');
      if (enraged) b.hp = Math.ceil(b.maxHp / 2);
      lvl.objects.projectiles.length = 0;
      let icicles = 0;
      for (let i = 0; i < 400 && icicles === 0; i++) {
        p.invulnTimer = 999;
        lvl.objects.update(p, lvl.terrain, state);
        icicles = lvl.objects.projectiles.filter((pr) => pr.skin === 'icicle').length;
      }
      expect(icicles).toBe(enraged ? 3 : 1);
    }
  });

  it('Drill cannot be hit while it tunnels under the sand', () => {
    const { lvl, b, p, state } = wakeBoss('eggmobile_drill');
    b.zState = 'tunnel';
    b.zTimer = 40;
    b.y = zoneBossFloorY(b) + 36;
    p.x = b.x;
    p.y = b.y - 30;
    p.jumping = true;
    p.rolling = true;
    p.invulnTimer = 999;
    lvl.objects.update(p, lvl.terrain, state);
    expect(b.hp).toBe(b.maxHp);
  });

  it('Pharaoh raises sand geysers under the hero and, in Phase 2, a sandstorm pushes him', () => {
    const { lvl, b, p, state } = wakeBoss('eggmobile_pharaoh');
    expect(pharaohWind(b)).toBe(0);
    b.zState = 'pillar';
    b.zTimer = PHARAOH_PILLAR_ACTIVE;
    b.aimX = p.x;
    p.invulnTimer = 0;
    lvl.objects.update(p, lvl.terrain, state);
    expect(p.hurt).toBe(true);

    const again = wakeBoss('eggmobile_pharaoh');
    again.b.hp = Math.ceil(again.b.maxHp / 2);
    const x0 = again.p.x;
    for (let i = 0; i < 20; i++) {
      again.p.invulnTimer = 999;
      standOn(again.p, FLOOR_Y);
      again.lvl.objects.update(again.p, again.lvl.terrain, again.state);
    }
    expect(pharaohWind(again.b)).not.toBe(0);
    expect(Math.abs(again.p.x - x0)).toBeGreaterThan(5);
  });

  it('Omega fires one laser column, two in Phase 2', () => {
    for (const enraged of [false, true]) {
      const { lvl, b, p, state } = wakeBoss('eggmobile_omega');
      if (enraged) b.hp = Math.ceil(b.maxHp / 2);
      let lasers = 0;
      for (let i = 0; i < 400 && b.zState !== 'laser'; i++) {
        p.invulnTimer = 999;
        lvl.objects.update(p, lvl.terrain, state);
      }
      expect(b.zState).toBe('laser');
      lasers = [b.aimX, b.aimX2].filter((x) => x !== undefined).length;
      expect(lasers).toBe(enraged ? 2 : 1);
    }
  });

  it('il boss finale ha un disegno suo: sprite regolari, poche tinte, cresta e mascella simmetriche, ali più larghe dello scafo', () => {
    const keys = Object.keys(OMEGA_PALETTES.base).sort();
    for (const [name, pal] of Object.entries(OMEGA_PALETTES)) {
      expect(Object.keys(pal).sort(), name).toEqual(keys);
      expect(new Set(Object.values(pal)).size, name).toBeLessThanOrEqual(12);
    }
    for (const s of OMEGA_SPRITES) {
      expect(spriteProblems(s.rows, OMEGA_PALETTES.base), s.name).toEqual([]);
      expect(s.rows.join('').replace(/[.K]/g, '').length, s.name).toBeGreaterThan(100);
    }
    const sym = (rows: readonly string[]) => rows.every((r) => r === [...r].reverse().join(''));
    const byName = Object.fromEntries(OMEGA_SPRITES.map((s) => [s.name, s.rows]));
    expect(sym(byName.cresta)).toBe(true);
    expect(sym(byName.mascella)).toBe(true);
    // Cresta e ali escono dai fianchi della navicella (88 px)
    expect(byName.cresta[0].length).toBeGreaterThan(88);
    expect(byName.ala[0].length * 2).toBeGreaterThan(88);
  });

  it('Mantis skims the floor low enough that it must be jumped', () => {
    const { lvl, b, p, state } = wakeBoss('eggmobile_mantis');
    let dashY: number | undefined;
    for (let i = 0; i < 600 && dashY === undefined; i++) {
      p.invulnTimer = 999;
      lvl.objects.update(p, lvl.terrain, state);
      if (b.zState === 'dash') dashY = b.y;
    }
    expect(dashY).toBeDefined();
    // The hull (22 px half-height) reaches a standing hero's head
    expect(dashY! + 22).toBeGreaterThan(FLOOR_Y - 2 * PHYS.STAND_HEIGHT_RADIUS);
  });
});

describe('Editor — Zone 4–8 gimmicks in the Inspector', () => {
  it('edits ice, vines, quicksand, neon, anti-gravity and laser gates, with clamped values', () => {
    const lvl = buildStage('glacier');
    expect(describeSelection(lvl, { type: 'iceSheet', index: 0 })!.fields.map((f) => f.key)).toEqual(['iceWidth']);
    expect(applyInspectorField(lvl, { type: 'iceSheet', index: 0 }, 'iceWidth', 9999)).toBe(true);
    expect(lvl.objects.iceSheets[0].width).toBe(1024);

    const jungle = buildStage('jungle');
    const vineSel = { type: 'vine' as const, index: 0 };
    expect(describeSelection(jungle, vineSel)!.fields.map((f) => f.key)).toEqual(['vineLength', 'vineAngle', 'vineSpeed']);
    expect(applyInspectorField(jungle, vineSel, 'vineLength', 120)).toBe(true);
    expect(applyInspectorField(jungle, vineSel, 'vineAngle', 45)).toBe(true);
    const v = jungle.objects.vines[0];
    expect(v.length).toBe(120);
    expect(v.maxAngle).toBeCloseTo(Math.PI / 4, 3);
    expect(Math.hypot(v.x - v.pivotX, v.y - v.pivotY)).toBeCloseTo(120, 3);

    const desert = buildStage('desert');
    expect(applyInspectorField(desert, { type: 'quicksand', index: 0 }, 'sandWidth', 20)).toBe(true);
    expect(desert.objects.quicksands[0].width).toBe(48);

    const neon = buildStage('neon');
    const nSel = { type: 'neon' as const, index: 0 };
    expect(describeSelection(neon, nSel)!.fields.map((f) => f.key)).toEqual(['neonWidth', 'neonPeriod', 'neonOn', 'neonOffset']);
    expect(applyInspectorField(neon, nSel, 'neonPeriod', 90)).toBe(true);
    expect(neon.objects.neonPlatforms[0].onFrames).toBeLessThanOrEqual(70);

    const fortress = buildStage('fortress');
    const gSel = { type: 'gravity' as const, index: 0 };
    expect(applyInspectorField(fortress, gSel, 'gravScale', 60)).toBe(true);
    expect(fortress.objects.gravityZones[0].scale).toBeCloseTo(0.6, 5);
    const laserIdx = fortress.objects.flameJets.findIndex((fj) => fj.laser);
    const jSel = { type: 'flameJet' as const, index: laserIdx };
    expect(describeSelection(fortress, jSel)!.title).toBe('BARRIERA LASER');
    expect(applyInspectorField(fortress, jSel, 'jetKind', 'fire')).toBe(true);
    expect(fortress.objects.flameJets[laserIdx].laser).toBeUndefined();
    expect(applyInspectorField(fortress, jSel, 'jetKind', 'laser')).toBe(true);
    expect(fortress.objects.flameJets[laserIdx].laser).toBe(true);
  });
});

describe('Menus with 16 acts', () => {
  it('Data Select: Tab walks the zones 2→8 and back, Up/Down switches act inside the zone', async () => {
    const { nextZonePick, otherActPick, zonePickStages } = await import('../src/game/stages');
    expect(zonePickStages().length).toBe(14);
    let id = zonePickStages()[0];
    const seen: number[] = [];
    for (let i = 0; i < 7; i++) {
      seen.push(stageInfo(id).zoneNumber);
      id = nextZonePick(id);
    }
    expect(seen).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(stageInfo(id).zoneNumber).toBe(2);
    // The act is kept when moving to another zone
    expect(nextZonePick('glacier2')).toBe('jungle2');
    expect(otherActPick('desert')).toBe('desert2');
    expect(otherActPick('desert2')).toBe('desert');
  });

  it('Level Select: the list scrolls so the highlighted act is always on screen', async () => {
    const { LEVEL_SELECT_ROWS } = await import('../src/game/stages');
    const { LEVEL_SELECT_VISIBLE, fitLevelSelectScroll, levelSelectRowY } = await import('../src/gfx/renderer');
    expect(LEVEL_SELECT_ROWS.length).toBeGreaterThan(LEVEL_SELECT_VISIBLE);
    let scroll = 0;
    // Down through every row and back up again
    const order = [...LEVEL_SELECT_ROWS.keys(), ...[...LEVEL_SELECT_ROWS.keys()].reverse()];
    for (const i of order) {
      scroll = fitLevelSelectScroll(i, scroll);
      const y = levelSelectRowY(i, scroll);
      expect(y, `row ${i}`).not.toBeNull();
      expect(y!).toBeGreaterThanOrEqual(52);
      expect(y!).toBeLessThan(240);
    }
    // Rows never overlap: visible rows are at distinct heights
    for (let s = 0; s <= 12; s++) {
      const ys = LEVEL_SELECT_ROWS.map((_, i) => levelSelectRowY(i, s)).filter((y): y is number => y !== null);
      expect(new Set(ys).size).toBe(ys.length);
    }
  });
});
