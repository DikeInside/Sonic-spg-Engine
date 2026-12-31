import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE as T } from '../src/engine/constants';
import { Player, type CharacterId, type InputState } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { StageSim } from '../src/game/stageSim';
import { buildStage } from '../src/game/stages';
import { NO_INPUT } from './kit';

beforeAll(() => registerBuiltinPlugins());

/** Partenza al bivio sul JSON del gioco. Dopo la partenza si usano solo i comandi del giocatore. */
function specialRoute(id: 'glacier' | 'glacier2' | 'jungle' | 'jungle2', hero: CharacterId, x: number, floor: number) {
  const level = buildStage(id);
  const player = new Player(x * T, floor * T - 20, hero);
  const sim = new StageSim({ level, player });
  const objects = level.objects;
  expect(objects.giantRings).toHaveLength(1);
  const ring = objects.giantRings[0];

  function play(controls: (frame: number) => Partial<InputState>) {
    let launches = 0;
    for (let frame = 0; frame < 1000 && !player.dead && !ring.collected; frame++) {
      const input = { ...NO_INPUT, ...controls(frame) };
      // Tails è più basso e con un saltino raggiunge il centro dell'anello.
      if (hero === 'tails' && player.grounded && Math.abs(player.x - ring.x) < 22 && Math.abs(player.y - ring.y) < 40) {
        input.jumpPressed = input.jumpHeld = true;
      }
      const previousYsp = player.ysp;
      sim.step(input);
      if (previousYsp >= 0 && player.ysp < -8) launches++;
    }
    expect(player.dead).toBe(false);
    expect(ring.collected, `${id} ${hero} a (${Math.round(player.x / T)}, ${Math.round(player.y / T)})`).toBe(true);
    expect(sim.cues).toContainEqual({ kind: 'warp', to: 'special' });
    return launches;
  }
  return { player, objects, play };
}

describe.each(['sonic', 'tails', 'knuckles'] as const)('Anelli giganti di Glacier e Jungle con %s', (hero) => {
  it.each([
    { id: 'glacier', x: 700, floor: 30, direction: 'right' },
    { id: 'jungle', x: 466, floor: 21, direction: 'left' },
  ] as const)('$id — si lascia cedere il ponte e si percorre la strada intermedia', ({ id, x, floor, direction }) => {
    const { objects, play } = specialRoute(id, hero, x, floor);
    const bridge = objects.collapsingLedges.find((b) => b.y === floor * T && Math.abs(b.x - x * T) < b.width / 2);
    expect(bridge?.style).toBe('planks');
    play((frame) => ({ [direction]: frame >= 115 }));
    expect(bridge?.planks.some((p) => p.state === 'collapsed')).toBe(true);
  });

  it('glacier2 — dalla molla nel lago si risale a sinistra sul balcone nascosto', () => {
    const { play } = specialRoute('glacier2', hero, 522, 74);
    expect(play((frame) => ({ left: frame >= 7 }))).toBe(1);
  });

  it('jungle2 — tre rimbalzi, pulsante a destra e ritorno oltre la porta a sinistra', () => {
    const { player, objects, play } = specialRoute('jungle2', hero, 620, 74);
    let onBridge = false;
    let returning = false;
    const launches = play((frame) => {
      if (player.grounded && player.y < 45 * T) onBridge = true;
      if (player.x > 647 * T) returning = true;
      return {
        jumpPressed: frame === 5,
        jumpHeld: frame >= 5 && frame < 30,
        right: onBridge && !returning,
        left: returning,
      };
    });
    expect(launches).toBe(3);
    const button = objects.pluginGimmicks.find((g) => g.kind === 'switch' && g.config.channel === 2);
    expect(button?.inst?.data.on).toBe(true);
  });
});
