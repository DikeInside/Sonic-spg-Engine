import { describe, expect, it } from 'vitest';
import { Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import {
  CAPSULE_ANIMAL_WAVES,
  CAPSULE_BREAK_FRAME,
  CAPSULE_SHARD_FRAMES,
  CAPSULE_SHARDS,
  capsuleShake,
  capsuleShardPose,
} from '../src/game/capsuleBreak';
import { LevelObjects } from '../src/game/objects';
import { NO_INPUT, frame, freshState } from './kit';

const T = 16;
const FLOOR = 12;

/** Un pavimento piatto con la capsula a x 480; l'eroe cade sul pulsante. */
function capsuleLevel() {
  const terrain = new TerrainMap(60, 24);
  for (let x = 0; x < 60; x++) {
    terrain.setTile(x, FLOOR, TILE.GRASS_FLAT, 'solid');
    for (let y = FLOOR + 1; y < 24; y++) terrain.setTile(x, y, TILE.DIRT_FULL, 'solid');
  }
  const objects = new LevelObjects();
  objects.capsule = { x: 480, y: FLOOR * T, opened: false, openTimer: 0 };
  const level = { name: 'prova', zoneName: 'PROVA', actNumber: 2 as const, terrain, objects, spawnX: 64, spawnY: 160 };
  const p = new Player(480, FLOOR * T - 64 - 12 - 30, 'sonic');
  const state = freshState(0, 64, 160);
  return { level, p, state, cap: objects.capsule };
}

/**
 * Gioca finché la capsula si apre, poi finché il suo tempo arriva a `until` (gli scoppi fermano il gioco per qualche
 * fotogramma); registra gli animali per fotogramma della capsula.
 */
function pressAndWatch(until: number) {
  const run = capsuleLevel();
  const { level, p, state, cap } = run;
  for (let f = 0; f < 120 && !cap.opened; f++) frame(level, p, NO_INPUT, state);
  const critters = new Map<number, number>();
  critters.set(cap.openTimer, level.objects.critters.length);
  for (let f = 0; f < 3 * until && cap.openTimer < until; f++) {
    frame(level, p, NO_INPUT, state);
    critters.set(cap.openTimer, level.objects.critters.length);
  }
  return { ...run, critters };
}

describe('La capsula degli animali si rompe', () => {
  it('premendo il pulsante trema, poi si spacca: nessun animale prima, poi 12 in tre ondate, che saltano fuori dalla capsula', () => {
    const { cap, state, critters, level } = pressAndWatch(CAPSULE_BREAK_FRAME + 20);
    expect(cap.opened).toBe(true);
    expect(state.actClear).toBe(true);
    for (const [t, n] of critters) if (t < CAPSULE_BREAK_FRAME) expect(n, `fotogramma ${t}`).toBe(0);
    let total = 0;
    for (const w of CAPSULE_ANIMAL_WAVES) {
      total += w.count;
      expect(critters.get(w.t), `ondata del fotogramma ${w.t}`).toBe(total);
    }
    expect(total).toBe(12);
    // Le ondate partono dalla capsula e saltano (gli ultimi animali sono appena usciti)
    const last = level.objects.critters.slice(-CAPSULE_ANIMAL_WAVES[2].count);
    for (const c of last) {
      expect(Math.abs(c.x - cap.x)).toBeLessThan(40);
      expect(c.y).toBeLessThan(cap.y - 8);
    }
  });

  it('la rottura è la stessa a ogni partita', () => {
    const a = pressAndWatch(CAPSULE_BREAK_FRAME + 30).level.objects.critters;
    const b = pressAndWatch(CAPSULE_BREAK_FRAME + 30).level.objects.critters;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('i pezzi partono da dove erano, volano via dal centro da entrambi i lati, girano a quarti di giro e in 80 fotogrammi sono usciti dallo schermo', () => {
    expect(CAPSULE_SHARDS.some((s) => s.vx < 0) && CAPSULE_SHARDS.some((s) => s.vx > 0)).toBe(true);
    for (const s of CAPSULE_SHARDS) {
      const at = (t: number) => capsuleShardPose(s, t);
      expect(at(-1)).toBeNull();
      expect(at(0)).toEqual({ x: Math.round(s.x0), y: Math.round(s.y0), quarterTurns: 0 });
      const d0 = Math.hypot(s.x0, s.y0 + 40);
      const p10 = at(10)!;
      expect(Math.hypot(p10.x, p10.y + 40), s.sprite).toBeGreaterThan(d0);
      expect(p10.y, 'nei primi fotogrammi i pezzi salgono').toBeLessThan(s.y0);
      for (let t = 0; t <= CAPSULE_SHARD_FRAMES; t++) {
        const q = at(t);
        if (q) expect(Number.isInteger(q.quarterTurns) && Number.isInteger(q.x) && Number.isInteger(q.y)).toBe(true);
      }
      expect(at(CAPSULE_SHARD_FRAMES), 'fuori dallo schermo').toBeNull();
    }
  });

  it('trema solo tra la pressione e la rottura, un pixel per lato', () => {
    expect(capsuleShake(0)).toBe(0);
    const shakes = new Set<number>();
    for (let t = 1; t < CAPSULE_BREAK_FRAME; t++) shakes.add(capsuleShake(t));
    expect([...shakes].sort()).toEqual([-1, 1]);
    for (let t = CAPSULE_BREAK_FRAME; t < CAPSULE_BREAK_FRAME + 60; t++) expect(capsuleShake(t)).toBe(0);
  });
});
