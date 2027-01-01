import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE as T } from '../src/engine/constants';
import type { CharacterId } from '../src/engine/player';
import { TILE } from '../src/engine/tiles';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { StageSim } from '../src/game/stageSim';
import { STAGES, buildStage, type BuiltInStageId } from '../src/game/stages';
import { NO_INPUT } from './kit';

// Chi si ferma a metà strada, o viene colpito, deve poter ripartire tenendo solo destra.
beforeAll(() => registerBuiltinPlugins());

const HEROES = ['sonic', 'tails', 'knuckles'] as const;

/** Prima superficie contando dal fondo della mappa: la strada bassa, o il fondale. */
function lowestFloor(level: LevelData, tx: number): number {
  let y = level.terrain.height * T - 1;
  while (y > 0 && level.terrain.isSolidPixel(tx * T + 8, y, 0)) y--;
  return y + 1;
}

/** Solo destra da un punto della strada bassa, senza nemici né monitor: fotogrammi per arrivare a `to`, null se non ci arriva. */
function holdRight(id: BuiltInStageId, hero: CharacterId, from: number, to: number, speed = 0, limit = 1800): number | null {
  const level = buildStage(id);
  const o = level.objects;
  o.enemies.length = o.pluginBadniks.length = o.monitors.length = 0;
  const sim = StageSim.start(level, { character: hero, rings: 0 });
  const p = sim.player;
  p.x = from * T;
  p.y = lowestFloor(level, from) - p.heightRadius - 1;
  p.xsp = p.gsp = speed;
  for (let f = 1; f <= limit; f++) {
    sim.step({ ...NO_INPUT, right: true });
    if (p.dead) return null;
    if (p.x > to * T) return f;
  }
  return null;
}

describe('Campagna: da fermi si riparte sempre', () => {
  it('nessuna passerella entra nella roccia (lì sotto ci si incastra)', () => {
    for (const { id } of STAGES) {
      const { terrain } = buildStage(id);
      for (let y = 2; y < terrain.height; y++) {
        for (let x = 0; x < terrain.width; x++) {
          if (terrain.getTileDefAt(x, y, 0).id !== TILE.PLATFORM_GRASS) continue;
          // Un filo d'erba può sporgere appena sopra le assi; una tile intera di roccia no.
          expect(terrain.getTileDefAt(x, y - 2, 0).kind, `${id} ${x},${y}`).not.toBe('solid');
        }
      }
    }
  });

  it.each(HEROES)('Emerald Coast 1, pontile dell’ultima salita: %s non si incastra nella collina', (hero) => {
    for (const speed of [0, 2, 8]) {
      for (const x of [872, 890, 904]) expect(holdRight('act1', hero, x, 932, speed), `da ${x} a ${speed} px/f`).not.toBeNull();
    }
  });

  it.each([['ruins', 61], ['ruins2', 60]] as const)('%s: da fermi sul fondo si torna su prima che finisca l’aria', (id, sea) => {
    const level = buildStage(id);
    for (let x = 6; x < level.terrain.width - 60; x += 8) {
      if (lowestFloor(level, x) < (sea + 2) * T) continue;
      expect(holdRight(id, 'sonic', x, x + 24), `da ${x}`).not.toBeNull();
    }
  });

  it.each([['ruins', 247, 296], ['ruins', 470, 497], ['ruins', 1016, 1053], ['ruins2', 505, 565]] as const)(
    '%s: la rampa sommersa %i–%i si risale in pochi secondi, anche da metà', (id, foot, top) => {
      for (const hero of HEROES) {
        for (const x of [foot - 4, (foot + top) >> 1]) {
          expect(holdRight(id, hero, x, top) ?? Infinity, `${hero} da ${x}`).toBeLessThan(360);
        }
      }
    });

  it.each([['neon', 1109], ['neon2', 263], ['neon2', 1058]] as const)('%s: la molla inclinata a %i lancia avanti chi arriva di corsa', (id, x) => {
    for (const hero of HEROES) {
      for (const speed of [0, 6, 12]) {
        expect(holdRight(id, hero, x - 15, x + 20, speed) ?? Infinity, `${hero} a ${speed} px/f`).toBeLessThan(420);
      }
    }
  });
});
