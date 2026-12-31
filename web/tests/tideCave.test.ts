import { beforeAll, describe, expect, it } from 'vitest';
import { PHYS, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE as T } from '../src/engine/constants';
import type { CharacterId } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { playtestStartLevel } from '../src/game/editor';
import { StageSim } from '../src/game/stageSim';
import { buildStage } from '../src/game/stages';
import { NO_INPUT } from './kit';

beforeAll(() => registerBuiltinPlugins());

/** La copia del livello parte dal primo segnapunti come con F7, ma senza anelli
 * né protezione. Da qui in avanti solo direzione, salto e attesa, anche in acqua. */
function bay(character: CharacterId) {
  const start = playtestStartLevel(buildStage('act1'), 380, 52, true);
  if ('error' in start) throw Error(start.error);
  const { level } = start;
  const { checkpoints, collapsingLedges, giantRings } = level.objects;
  expect(level.spawnX).toBe(320 * T);
  expect(checkpoints[1].x).toBe(564 * T);
  expect(giantRings).toHaveLength(1);
  expect(giantRings[0]).toMatchObject({ x: 457 * T, y: 18 * T });
  const pier = collapsingLedges.find(b => b.x === 415 * T && b.y === 66 * T)!;
  const sim = StageSim.start(level, { character, rings: 0 });
  const { player: p, camera } = sim;
  const seen = {
    kite: false, planks: false, dryRoom: false, balcony: false, overlook: false,
    west: Infinity, air: PHYS.UNDERWATER_AIR_FRAMES as number,
  };
  let held = false;
  function play(frames: number, direction: 'left' | 'right' | 'stop', jump = false) {
    for (let i = 0; i < frames && !giantRings[0].collected && !checkpoints[1].activated; i++) {
      sim.step({ ...NO_INPUT, left: direction === 'left', right: direction === 'right',
        jumpHeld: jump, jumpPressed: jump && !held });
      held = jump;
      const x = p.x / T, feet = (p.y + p.heightRadius) / T;
      if (p.dead || p.hurt || p.x < camera.x || p.x >= camera.x + SCREEN_WIDTH ||
          p.y < camera.y || p.y >= camera.y + SCREEN_HEIGHT) {
        throw Error(`${character} a (${x}, ${feet}) morto=${p.dead} ferito=${p.hurt} camera=(${camera.x}, ${camera.y})`);
      }
      seen.kite ||= p.objectHang && x < 355;
      if (p.underwater) {
        seen.west = Math.min(seen.west, x);
        seen.air = Math.min(seen.air, p.airTimer);
        seen.planks ||= x >= 406 && x < 424 && pier.planks.some(b => b.state === 'collapsed');
      }
      if (p.grounded) {
        seen.dryRoom ||= x < 360 && feet === 68 && !p.underwater;
        seen.balcony ||= x > 390 && x < 416 && feet === 42;
        seen.overlook ||= x > 390 && x < 405 && feet === 31;
      }
    }
  }

  function descend() {
    play(320, 'right');
    play(15, 'left');
    play(95, 'stop');
    expect(seen.planks && p.underwater).toBe(true);
    expect(p.x / T).toBeGreaterThan(406);
    expect(p.x / T).toBeLessThan(421);
  }
  function reachWindow() {
    descend();
    play(500, 'left');
    expect(seen.west).toBeLessThan(352);
    expect(seen.dryRoom).toBe(true);
    play(20, 'right');
    play(25, 'right', true);
  }
  function finish(middle = false) {
    for (let i = 0; i < 1450 && !checkpoints[1].activated && !giantRings[0].collected; i++) {
      // Sulla via intermedia la scia di anelli disegna il salto sopra il Motobug.
      play(1, 'right', middle && p.x >= 430 * T && p.x < 439 * T);
    }
    expect(seen.kite).toBe(true);
    expect(checkpoints[1].activated).toBe(true);
    expect(giantRings[0].collected).toBe(false);
    expect(seen.air).toBeGreaterThan(0);
    expect(p.underwater).toBe(false);
  }
  function special() {
    for (let i = 0; i < 500 && !giantRings[0].collected; i++) {
      play(1, 'right', p.x >= 455 * T);
    }
    expect(seen.overlook).toBe(true);
    expect(giantRings[0].collected).toBe(true);
    expect(sim.cues).toContainEqual({ kind: 'warp', to: 'special' });
  }
  return { play, descend, reachWindow, finish, special, seen, p };
}

describe.each(['sonic', 'tails', 'knuckles'] as const)('Grotta delle maree con %s', (hero) => {
  it('attraversa di corsa il molo e resta all’asciutto', () => {
    const b = bay(hero);
    b.finish();
    expect(b.seen.west).toBe(Infinity);
    expect(b.seen.balcony).toBe(false);
  });

  it('recupera lo sgancio tardivo sulla balconata sotto il belvedere', () => {
    const b = bay(hero);
    b.play(203, 'right');
    b.play(20, 'right', true);
    b.finish(true);
    expect(b.seen.balcony).toBe(true);
    expect(b.seen.west).toBe(Infinity);
  });

  it('esce a destra da sotto le assi già crollate', () => {
    const b = bay(hero);
    b.descend();
    b.finish();
    expect(b.seen.west).toBeGreaterThan(406);
  });

  it('rinuncia sotto la secca e riparte da fermo verso il molo senza salti né Spin Dash', () => {
    const b = bay(hero);
    b.descend();
    b.play(152, 'left');
    b.play(50, 'stop');
    b.play(13, 'right'); // frena la corsa sul pendio
    b.play(55, 'stop');
    expect(b.p.xsp).toBe(0);
    expect(b.p.grounded).toBe(true);
    expect(b.seen.west).toBeLessThan(390);
    expect(b.seen.west).toBeGreaterThan(375);
    b.finish();
    expect(b.seen.dryRoom).toBe(false);
  });

  it('può anche passare sopra la secca e riprendere fiato nella sala centrale', () => {
    const b = bay(hero);
    b.descend();
    const feet = () => (b.p.y + b.p.heightRadius) / T;
    for (let i = 0; i < 200 && (b.p.x >= 399 * T || !b.p.grounded); i++) b.play(1, 'left');
    // Primo salto sul ripiano sommerso. Frenare per non volare oltre il bordo.
    for (let i = 0; i < 120 && !(b.p.grounded && feet() < 75); i++) {
      b.play(1, b.p.x < 395 * T ? 'right' : 'stop', i < 80);
    }
    expect(feet()).toBe(74);
    b.play(5, 'stop');
    for (let i = 0; i < 100 && b.p.x >= 390.5 * T; i++) b.play(1, 'left');
    for (let i = 0; i < 120 && !(b.p.grounded && feet() < 72); i++) {
      b.play(1, b.p.x > 382 * T ? 'left' : 'stop', i < 70);
    }
    expect(b.p.x / T).toBeGreaterThan(376);
    expect(b.p.x / T).toBeLessThan(387);
    expect(b.p.grounded && !b.p.underwater).toBe(true);
    expect(b.p.airTimer).toBe(PHYS.UNDERWATER_AIR_FRAMES);
  });

  it('scopre la finestra sul mare, prende lo scudo e riemerge sulla balconata', () => {
    const b = bay(hero);
    b.reachWindow();
    b.finish(true);
    expect(b.seen.balcony).toBe(true);
    expect(b.p.shield).toBe('bubble');
  });

  it('raggiunge lo Special Stage dal rombo di anelli in volo', () => {
    const b = bay(hero);
    b.play(168, 'right');
    b.play(24, 'right', true);
    b.special();
    expect(b.seen.west).toBe(Infinity);
  });

  it('frena nella corrente e sale dalle terrazze allo stesso anello gigante', () => {
    const b = bay(hero);
    b.reachWindow();
    b.play(55, 'right');
    b.play(22, 'left');
    b.play(80, 'stop');
    b.play(26, 'stop', true);
    b.play(32, 'stop');
    b.play(30, 'right', true);
    b.special();
    expect(b.p.shield).toBe('bubble');
  });
});
