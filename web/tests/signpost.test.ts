import { describe, expect, it } from 'vitest';
import { Player, type CharacterId } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { LevelObjects, SIGNPOST_HIT_SCORE, SIGNPOST_PANEL_RISE, SIGNPOST_SCORED_HITS } from '../src/game/objects';
import { NO_INPUT, frame, freshState } from './kit';

const T = 16;
const FLOOR = 12;
const GROUND = FLOOR * T;

/** Un'arena piatta (x 300..660) con il cartello che comincia a cadere sopra x 480, come dopo il boss. */
function arena(hero: CharacterId = 'sonic', heroX = 470) {
  const terrain = new TerrainMap(60, 24);
  for (let x = 0; x < 60; x++) {
    terrain.setTile(x, FLOOR, TILE.GRASS_FLAT, 'solid');
    for (let y = FLOOR + 1; y < 24; y++) terrain.setTile(x, y, TILE.DIRT_FULL, 'solid');
  }
  const objects = new LevelObjects();
  objects.signpost = {
    x: 480, y: GROUND - 140, groundY: GROUND, falling: true, vy: 1.5, vx: 0, hidden: false,
    triggered: false, spinTimer: 110, minX: 300, maxX: 660, hits: 0, hitCooldown: 0,
  };
  const level = { name: 'prova', zoneName: 'PROVA', actNumber: 1 as const, terrain, objects, spawnX: 64, spawnY: 160 };
  const p = new Player(heroX, GROUND - 20, hero);
  const state = freshState(0, 64, 160);
  return { level, p, state, sg: objects.signpost };
}

/** Fotogrammi finché il cartello tocca terra; `jumpAt` decide se saltare in quel fotogramma. */
function untilLanded(run: ReturnType<typeof arena>, jumpAt: (f: number) => boolean, max = 900) {
  const { level, p, state, sg } = run;
  let f = 0;
  let held = 0;
  for (; f < max && sg.falling; f++) {
    const press = p.grounded && jumpAt(f);
    if (press) held = 20;
    frame(level, p, { ...NO_INPUT, jumpPressed: press, jumpHeld: held-- > 0 }, state);
  }
  return f;
}

describe('Il cartello che cade dopo il boss', () => {
  it('senza colpi cade dritto e, toccata terra, chiude l\'Act', () => {
    const run = arena();
    const f = untilLanded(run, () => false);
    expect(run.sg.falling).toBe(false);
    expect(run.sg.x).toBe(480);
    expect(run.sg.y).toBe(GROUND);
    expect(run.sg.hits).toBe(0);
    expect(run.state.actClear).toBe(true);
    expect(f).toBeLessThan(60);
  });

  for (const hero of ['sonic', 'tails', 'knuckles'] as const) {
    it(`${hero}: saltandoci sotto lo si fa saltare, verso il lato opposto, con ${SIGNPOST_HIT_SCORE} punti per colpo; atterra più tardi e chiude l'Act`, () => {
      const plain = untilLanded(arena(hero), () => false);
      const run = arena(hero);
      // Salta quando il cartello è a portata di un salto pieno
      const f = untilLanded(run, () => run.p.y - (run.sg.y - SIGNPOST_PANEL_RISE) < 96);
      expect(run.sg.hits, hero).toBeGreaterThanOrEqual(1);
      expect(run.state.score, hero).toBeGreaterThanOrEqual(SIGNPOST_HIT_SCORE * Math.min(run.sg.hits!, SIGNPOST_SCORED_HITS));
      expect(run.sg.x, 'colpito da sinistra va a destra').toBeGreaterThan(480);
      expect(f, hero).toBeGreaterThan(plain + 30);
      expect(run.state.actClear).toBe(true);
    });
  }

  it('colpito di continuo resta nell\'arena, rimbalzando sui bordi; i punti si fermano a 10 colpi; lasciato stare, atterra', () => {
    const { level, p, state, sg } = arena();
    let touched = false;
    for (let f = 0; f < 900; f++) {
      // Un eroe in volo sempre a sinistra del cartello, alla sua altezza, che corre verso destra
      p.grounded = false;
      p.x = sg.x - 12;
      p.y = sg.y - SIGNPOST_PANEL_RISE;
      p.xsp = 6;
      p.ysp = 0;
      level.objects.update(p, level.terrain, state);
      expect(sg.x).toBeGreaterThanOrEqual(sg.minX!);
      expect(sg.x).toBeLessThanOrEqual(sg.maxX!);
      if (sg.x === sg.maxX) touched = true;
    }
    expect(sg.falling).toBe(true);
    expect(sg.hits!).toBeGreaterThan(SIGNPOST_SCORED_HITS);
    expect(state.score).toBe(SIGNPOST_HIT_SCORE * SIGNPOST_SCORED_HITS);
    expect(touched, 'spinto verso destra arriva al bordo').toBe(true);
    p.x = 100;
    p.y = GROUND - 20;
    for (let f = 0; f < 300 && sg.falling; f++) level.objects.update(p, level.terrain, state);
    expect(sg.falling).toBe(false);
    expect(state.actClear).toBe(true);
  });
});
