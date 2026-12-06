import { describe, expect, it } from 'vitest';
import { SCREEN_WIDTH } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import {
  applyInspectorField,
  bossFloorY,
  deleteSelection,
  describeSelection,
  pickObjectAt,
  placeBoss,
  placeCapsule,
  removeBoss,
  removeCapsule,
  setBossEnding,
} from '../src/game/editorOps';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import {
  MAX_LEVEL_SLOTS,
  SLOTS_STORAGE_KEY,
  StorageLike,
  deleteLevelSlot,
  listLevelSlots,
  loadLevelSlot,
  saveLevelSlot,
} from '../src/game/levelSlots';

const FLOOR_Y = 26 * 16; // createBlankCustomLevel() ground surface

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

function freshState() {
  return { score: 0, rings: 20, lives: 3, nextLifeRings: 100, respawnX: 64, respawnY: 390, actClear: false };
}

describe('Level Editor v3 — Boss & Animal Capsule placement', () => {
  it('places a boss with an exact 1-screen arena, trigger line and hidden signpost ending', () => {
    const level = createBlankCustomLevel();
    const b = placeBoss(level, 'eggmobile', 150 * 16, FLOOR_Y);

    expect(b.kind).toBe('eggmobile');
    expect(b.name).toBe('EGGMOBILE WRECKER');
    expect(b.maxHp).toBe(6);
    expect(b.arenaMaxX - b.arenaMinX).toBe(SCREEN_WIDTH);
    expect(b.homeX).toBe(b.arenaMinX + SCREEN_WIDTH / 2);
    expect(b.triggerX).toBe(b.arenaMinX + 56);
    expect(bossFloorY(b)).toBe(FLOOR_Y);
    expect(b.state).toBe('sleeping');
    expect(b.dropSignpostOnDefeat).toBe(true);

    const sg = level.objects.signpost!;
    expect(sg.hidden).toBe(true);
    expect(sg.groundY).toBe(FLOOR_Y);
    expect(sg.x).toBeGreaterThanOrEqual(b.arenaMinX + 80);
    expect(sg.x).toBeLessThanOrEqual(b.arenaMaxX - 80);
  });

  it('clamps the arena inside the map at both edges and keeps a single boss', () => {
    const level = createBlankCustomLevel();
    const left = placeBoss(level, 'giganorbi', 10, FLOOR_Y);
    expect(left.arenaMinX).toBe(0);
    const right = placeBoss(level, 'eggmobile_laser', level.terrain.pixelWidth - 5, FLOOR_Y);
    expect(right.arenaMaxX).toBe(level.terrain.pixelWidth);
    expect(level.objects.boss).toBe(right);
    expect(right.kind).toBe('eggmobile_laser');
  });

  it('switches endings: capsule replaces the hidden signpost, removing it falls back to the signpost', () => {
    const level = createBlankCustomLevel();
    const b = placeBoss(level, 'eggmobile', 150 * 16, FLOOR_Y);

    placeCapsule(level, b.arenaMaxX - 60, FLOOR_Y);
    expect(b.dropSignpostOnDefeat).toBe(false);
    expect(level.objects.signpost).toBeNull();
    expect(level.objects.capsule?.y).toBe(FLOOR_Y);

    removeCapsule(level);
    expect(level.objects.capsule).toBeNull();
    expect(b.dropSignpostOnDefeat).toBe(true);
    expect(level.objects.signpost?.hidden).toBe(true);

    setBossEnding(level, 'capsule');
    expect(level.objects.capsule).not.toBeNull();
    expect(level.objects.capsule!.x).toBeLessThanOrEqual(b.arenaMaxX);
    expect(level.objects.signpost).toBeNull();

    // A boss placed when a capsule already exists keeps the capsule ending
    const again = placeBoss(level, 'giganorbi', 120 * 16, FLOOR_Y);
    expect(again.dropSignpostOnDefeat).toBe(false);

    // Removing the boss with a signpost ending reveals the signpost on the ground
    setBossEnding(level, 'signpost');
    removeBoss(level);
    expect(level.objects.boss).toBeNull();
    expect(level.objects.signpost?.hidden).toBe(false);
    expect(level.objects.signpost?.y).toBe(FLOOR_Y);
  });

  it('round-trips boss, ending and capsule through SonicLevelJSON', () => {
    const level = createBlankCustomLevel();
    placeBoss(level, 'eggmobile_laser', 140 * 16, FLOOR_Y);
    setBossEnding(level, 'capsule');
    applyInspectorField(level, { type: 'boss', index: 0 }, 'bossHp', 11);
    applyInspectorField(level, { type: 'boss', index: 0 }, 'bossName', 'mega poseidon');

    const rt = deserializeLevel(serializeLevel(level));
    expect(rt.objects.boss?.kind).toBe('eggmobile_laser');
    expect(rt.objects.boss?.maxHp).toBe(11);
    expect(rt.objects.boss?.name).toBe('MEGA POSEIDON');
    expect(rt.objects.boss?.dropSignpostOnDefeat).toBe(false);
    expect(rt.objects.capsule).not.toBeNull();
    expect(rt.objects.boss?.arenaMaxX! - rt.objects.boss?.arenaMinX!).toBe(SCREEN_WIDTH);
  });

  it('keeps an in-arena capsule locked during the boss fight and opens it after the defeat', () => {
    const level = createBlankCustomLevel();
    const b = placeBoss(level, 'giganorbi', 150 * 16, FLOOR_Y);
    setBossEnding(level, 'capsule');
    const cap = level.objects.capsule!;
    expect(cap.x).toBeGreaterThan(b.triggerX);
    expect(cap.x).toBeLessThan(b.arenaMaxX);

    const state = freshState();
    b.state = 'active';
    const p = new Player(cap.x, cap.y - 84, 'sonic');
    p.ysp = 3.0;
    p.jumping = true;
    level.objects.update(p, level.terrain, state);
    expect(cap.opened).toBe(false);
    expect(state.actClear).toBe(false);

    b.state = 'defeated';
    const p2 = new Player(cap.x, cap.y - 84, 'sonic');
    p2.ysp = 3.0;
    p2.jumping = true;
    level.objects.update(p2, level.terrain, state);
    expect(cap.opened).toBe(true);
    expect(state.actClear).toBe(true);
  });

  it('plays an editor-placed boss: wakes at the trigger line, is defeated and drops the signpost', () => {
    const level = createBlankCustomLevel();
    placeBoss(level, 'eggmobile', 150 * 16, FLOOR_Y);
    applyInspectorField(level, { type: 'boss', index: 0 }, 'bossHp', 2);
    const play = deserializeLevel(serializeLevel(level));
    const boss = play.objects.boss!;
    const state = freshState();
    const p = new Player(boss.triggerX + 12, FLOOR_Y - 20, 'sonic');

    for (let i = 0; i < 120 && boss.state !== 'active'; i++) play.objects.update(p, play.terrain, state);
    expect(boss.state).toBe('active');

    for (let hit = 0; hit < 2; hit++) {
      boss.hurtTimer = 0;
      p.x = boss.x;
      p.y = boss.y;
      p.jumping = true;
      p.rolling = true;
      play.objects.update(p, play.terrain, state);
    }
    expect(boss.state).toBe('dying');
    for (let i = 0; i < 120 && boss.state !== 'defeated'; i++) play.objects.update(p, play.terrain, state);
    expect(boss.state).toBe('defeated');
    expect(play.objects.signpost?.hidden).toBe(false);
  });
});

describe('Level Editor v3 — Object Inspector', () => {
  it('shows level name & zone when nothing is selected, and sanitises them', () => {
    const level = createBlankCustomLevel();
    const model = describeSelection(level, null)!;
    expect(model.title).toBe('LIVELLO');
    expect(model.fields.map((f) => f.key)).toEqual(['levelName', 'zoneName']);

    expect(applyInspectorField(level, null, 'levelName', '  neon   casino act 1  ')).toBe(true);
    expect(level.name).toBe('NEON CASINO ACT 1');
    applyInspectorField(level, null, 'levelName', '   ');
    expect(level.name).toBe('NEON CASINO ACT 1');
    expect(serializeLevel(level).name).toBe('NEON CASINO ACT 1');
  });

  it('picks objects under the cursor and edits springs, dash pads, bridges, swings and enemies', () => {
    const level = createBlankCustomLevel();
    const o = level.objects;
    o.springs.push({ x: 400, y: FLOOR_Y, dir: 'up', color: 'red', animTimer: 0 });
    o.dashPads.push({ x: 600, y: FLOOR_Y, dir: 1, cooldown: 0 });
    o.addBridge(800, 300, 12);
    o.addSwingingPlatform(1200, 200, 5, 1.0, 0.032, 0);
    o.enemies.push({ x: 1500, y: 300, startX: 1500, startY: 300, vx: -1, patrolRange: 48, kind: 'motobug', alive: true, phase: 0 });

    const spring = pickObjectAt(level, 400, FLOOR_Y - 10)!;
    expect(spring).toEqual({ type: 'spring', index: 0 });
    expect(applyInspectorField(level, spring, 'springDir', 'right')).toBe(true);
    expect(applyInspectorField(level, spring, 'springColor', 'yellow')).toBe(true);
    expect(o.springs[0]).toMatchObject({ dir: 'right', color: 'yellow' });
    expect(applyInspectorField(level, spring, 'springDir', 'down')).toBe(false);

    const pad = pickObjectAt(level, 600, FLOOR_Y - 6)!;
    applyInspectorField(level, pad, 'dashDir', '-1');
    expect(o.dashPads[0].dir).toBe(-1);

    const bridge = pickObjectAt(level, 850, 302)!;
    expect(bridge.type).toBe('bridge');
    applyInspectorField(level, bridge, 'bridgeLogs', 40);
    expect(o.bridges[0].logCount).toBe(24);
    expect(o.bridges[0].logOffsets.length).toBe(24);

    const swing = pickObjectAt(level, 1200, 260)!;
    expect(swing.type).toBe('swing');
    applyInspectorField(level, swing, 'swingLinks', 7);
    expect(o.swingingPlatforms[0].chainLinks).toBe(7);
    expect(o.swingingPlatforms[0].y).toBeCloseTo(200 + 7 * 16, 5);

    const enemy = pickObjectAt(level, 1500, 300)!;
    applyInspectorField(level, enemy, 'enemyPatrol', 96);
    applyInspectorField(level, enemy, 'enemyDir', '1');
    expect(o.enemies[0].patrolRange).toBe(96);
    expect(o.enemies[0].vx).toBe(1);
    expect(applyInspectorField(level, enemy, 'enemyPatrol', 'abc')).toBe(false);

    const rt = deserializeLevel(serializeLevel(level));
    expect(rt.objects.springs[0]).toMatchObject({ dir: 'right', color: 'yellow' });
    expect(rt.objects.bridges[0].logCount).toBe(24);
    expect(rt.objects.swingingPlatforms[0].chainLinks).toBe(7);
    expect(rt.objects.enemies[0].patrolRange).toBe(96);

    expect(deleteSelection(level, spring)).toBe(true);
    expect(o.springs.length).toBe(0);
  });

  it('edits moving platforms and boss type while keeping the arena floor', () => {
    const level = createBlankCustomLevel();
    level.objects.movingPlatforms.push({ x: 500, y: 250, baseX: 500, baseY: 250, ampX: 64, ampY: 0, speed: 0.02, phase: 0 });
    const mp = { type: 'moving' as const, index: 0 };
    applyInspectorField(level, mp, 'moveAmpY', 80);
    applyInspectorField(level, mp, 'moveSpeed', 1);
    expect(level.objects.movingPlatforms[0]).toMatchObject({ ampY: 80, speed: 0.08 });

    const b = placeBoss(level, 'eggmobile', 150 * 16, FLOOR_Y);
    const sel = { type: 'boss' as const, index: 0 };
    expect(describeSelection(level, sel)!.fields.some((f) => f.key === 'bossChain')).toBe(true);
    applyInspectorField(level, sel, 'bossKind', 'giganorbi');
    expect(b.kind).toBe('giganorbi');
    expect(bossFloorY(b)).toBe(FLOOR_Y);
    expect(describeSelection(level, sel)!.fields.some((f) => f.key === 'bossSpikes')).toBe(true);
    expect(level.objects.signpost?.hidden).toBe(true);
    expect(applyInspectorField(level, sel, 'bossKind', 'dragon')).toBe(false);
  });
});

describe('Level Editor v3 — multiple save slots', () => {
  it('saves, overwrites, loads and deletes slots, newest first', () => {
    const storage = memoryStorage();
    const a = createBlankCustomLevel();
    a.name = 'PRIMO';
    const b = createBlankCustomLevel();
    b.name = 'SECONDO';

    const r1 = saveLevelSlot(a, 'data:image/png;base64,AAAA', null, storage, 1000);
    const r2 = saveLevelSlot(b, '', null, storage, 2000);
    expect(r1.ok && r1.created).toBe(true);
    expect(r2.ok && r2.created).toBe(true);
    expect(listLevelSlots(storage).map((s) => s.name)).toEqual(['SECONDO', 'PRIMO']);

    if (!r1.ok) throw new Error('save failed');
    a.name = 'PRIMO V2';
    const r3 = saveLevelSlot(a, '', r1.slot.id, storage, 3000);
    expect(r3.ok && !r3.created).toBe(true);
    const slots = listLevelSlots(storage);
    expect(slots.length).toBe(2);
    expect(slots[0].name).toBe('PRIMO V2');

    expect(loadLevelSlot(r1.slot.id, storage)?.name).toBe('PRIMO V2');
    expect(deleteLevelSlot(r1.slot.id, storage)).toBe(true);
    expect(listLevelSlots(storage).map((s) => s.name)).toEqual(['SECONDO']);
    expect(loadLevelSlot(r1.slot.id, storage)).toBeNull();
  });

  it(`refuses a new slot beyond ${MAX_LEVEL_SLOTS} but still overwrites, and ignores corrupt data`, () => {
    const storage = memoryStorage();
    const lvl = createBlankCustomLevel();
    for (let i = 0; i < MAX_LEVEL_SLOTS; i++) {
      expect(saveLevelSlot(lvl, '', null, storage, 100 + i).ok).toBe(true);
    }
    const full = saveLevelSlot(lvl, '', null, storage, 999);
    expect(full).toEqual({ ok: false, reason: 'full' });
    const someId = listLevelSlots(storage)[3].id;
    expect(saveLevelSlot(lvl, '', someId, storage, 1000).ok).toBe(true);

    const quota: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(saveLevelSlot(lvl, '', null, quota)).toEqual({ ok: false, reason: 'quota' });

    storage.setItem(SLOTS_STORAGE_KEY, '{not json');
    expect(listLevelSlots(storage)).toEqual([]);
    storage.setItem(SLOTS_STORAGE_KEY, JSON.stringify([{ id: 'x' }, 42]));
    expect(listLevelSlots(storage)).toEqual([]);
    expect(saveLevelSlot(lvl, '', null, null)).toEqual({ ok: false, reason: 'unavailable' });
  });
});
