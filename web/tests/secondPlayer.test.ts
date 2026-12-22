import { afterEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { P2_IDLE_FRAMES, P2_OFFSCREEN_FRAMES, P2_OFFSCREEN_X, TailsSidekick } from '../src/engine/sidekick';
import { InputManager } from '../src/game/input';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import { LevelObjects } from '../src/game/objects';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;
const LEFT = { ...NO_INPUT, left: true };
const RIGHT = { ...NO_INPUT, right: true };
const UP = { ...NO_INPUT, up: true };
const JUMP = { ...NO_INPUT, jumpPressed: true, jumpHeld: true };

/** Eroe e Tails sul prato vuoto: Tails 28 px dietro l'eroe che guarda a destra, dove il computer lo tiene fermo. */
function duo(leaderX: number) {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  const y = FLOOR_Y - 20;
  const player = new Player(leaderX, y, 'sonic');
  const sidekick = new TailsSidekick(leaderX - 28 + 24, y);
  const sim = new StageSim({ level, player, sidekick, state: freshState(10, leaderX, y) });
  for (let f = 0; f < 10; f++) sim.step(NO_INPUT);
  expect(sidekick.player.grounded).toBe(true);
  return { sim, tails: sidekick };
}

describe('Tails guidato dal secondo giocatore (Milestone 9, punto 2.3)', () => {
  it('un comando dal secondo gamepad gli dà Tails, che lo guida subito, senza il ritardo e la rincorsa del computer', () => {
    const { sim, tails } = duo(1000);
    const x0 = tails.player.x;
    sim.step(NO_INPUT, false, NO_INPUT);
    expect(tails.playerTwo).toBe(false);
    expect(tails.player.secondPlayer).toBe(false);
    // Il computer lo terrebbe dietro l'eroe; il secondo giocatore lo porta a sinistra dal primo fotogramma
    sim.step(NO_INPUT, false, LEFT);
    expect(tails.playerTwo).toBe(true);
    expect(tails.player.secondPlayer).toBe(true);
    expect(tails.player.xsp).toBeLessThan(0);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT, false, LEFT);
    expect(tails.player.x).toBeLessThan(x0 - 15);
    // L'eroe è rimasto fermo
    expect(sim.player.x).toBe(1000);
  });

  it('dopo 10 secondi senza comandi lo riprende il computer, che lo riporta dietro all\'eroe', () => {
    const { sim, tails } = duo(1000);
    const home = tails.player.x;
    for (let f = 0; f < 60; f++) sim.step(NO_INPUT, false, LEFT);
    const away = tails.player.x;
    expect(away).toBeLessThan(home - 40);
    for (let f = 1; f < P2_IDLE_FRAMES; f++) sim.step(NO_INPUT, false, NO_INPUT);
    expect(tails.playerTwo).toBe(true);
    // Fermo, il secondo giocatore lo lascia dove l'ha portato
    expect(tails.player.x).toBeLessThan(home - 40);
    sim.step(NO_INPUT, false, NO_INPUT);
    expect(tails.playerTwo).toBe(false);
    expect(tails.player.secondPlayer).toBe(false);
    for (let f = 0; f < 120; f++) sim.step(NO_INPUT, false, NO_INPUT);
    expect(Math.abs(tails.player.x - home)).toBeLessThan(24);
  });

  it('va lontano quanto vuole; fuori dallo schermo dell\'eroe per 5 secondi, torna in volo accanto a lui', () => {
    const { sim, tails } = duo(800);
    const t = tails.player;
    let firstOff = -1;
    let rescueAt = -1;
    let farthest = 0;
    for (let f = 0; f < 900; f++) {
      const dx = t.x - sim.player.x;
      if (Math.abs(dx) > P2_OFFSCREEN_X && firstOff < 0) firstOff = f;
      // Corre a destra fin oltre 320 px, poi si ferma; dopo il ritorno non tocca più nulla
      sim.step(NO_INPUT, false, dx < 320 && rescueAt < 0 ? RIGHT : NO_INPUT);
      if (rescueAt < 0) farthest = Math.max(farthest, t.x - sim.player.x);
      if (t.flying && rescueAt < 0) rescueAt = f;
    }
    // Il computer lo riporterebbe indietro già a 235 px; il secondo giocatore resta lontano finché non passano 5 secondi
    expect(farthest).toBeGreaterThan(320);
    expect(firstOff).toBeGreaterThan(0);
    expect(rescueAt).toBe(firstOff + P2_OFFSCREEN_FRAMES - 1);
    expect(t.grounded).toBe(true);
    expect(Math.abs(t.x - sim.player.x)).toBeLessThan(40);
  });

  it('se porta l\'eroe guida lui il volo; Su + Salto dell\'eroe non lo chiama', () => {
    // Su + Salto in aria: col computer Tails arriva a prenderlo, col secondo giocatore no
    for (const p2 of [false, true]) {
      const { sim, tails } = duo(1000);
      const pad = p2 ? UP : undefined;
      sim.step(NO_INPUT, false, pad);
      sim.step(JUMP, false, pad);
      for (let f = 0; f < 5; f++) sim.step({ ...NO_INPUT, jumpHeld: true }, false, pad);
      sim.step({ ...NO_INPUT, up: true, jumpPressed: true, jumpHeld: true }, false, pad);
      expect(tails.carryingLeader).toBe(!p2);
    }

    // Tails in volo e l'eroe che gli arriva sotto i piedi: preso; l'eroe tiene sinistra, il secondo giocatore destra
    const { sim, tails } = duo(1000);
    const t = tails.player;
    sim.step(NO_INPUT, false, UP);
    t.x = 1000;
    t.y = FLOOR_Y - 140;
    t.grounded = false;
    t.flying = true;
    t.flyTimer = 480;
    t.xsp = 0;
    t.ysp = 0;
    sim.player.y = t.y + 40;
    sim.player.grounded = false;
    sim.player.ysp = 0;
    sim.step(LEFT, false, RIGHT);
    expect(tails.carryingLeader).toBe(true);
    for (let f = 0; f < 30; f++) sim.step(LEFT, false, RIGHT);
    expect(tails.carryingLeader).toBe(true);
    expect(t.x).toBeGreaterThan(1010);
    expect(sim.player.x).toBe(t.x);
  });

  it('i comandi del secondo gamepad sono bloccati quando lo sono quelli dell\'eroe (cartello del titolo)', () => {
    const { sim, tails } = duo(1000);
    sim.step(NO_INPUT, true, LEFT);
    expect(tails.playerTwo).toBe(false);
    sim.step(NO_INPUT, false, LEFT);
    expect(tails.playerTwo).toBe(true);
  });
});

describe('Il secondo gamepad (InputManager)', () => {
  type Pad = { axes: number[]; buttons: Array<{ pressed: boolean }> };
  const pad = (axX: number, jump: boolean): Pad => ({
    axes: [axX, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 && jump })),
  });
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = 'window' in g;
  const oldWindow = g.window;
  afterEach(() => {
    if (hadWindow) g.window = oldWindow;
    else delete g.window;
    vi.unstubAllGlobals();
  });

  it('il primo gamepad collegato guida l\'eroe, il secondo Tails; con un solo gamepad il secondo giocatore non c\'è', () => {
    g.window = { addEventListener: () => {} };
    let pads: Array<Pad | null> = [null, pad(1, false), null, pad(-1, true)];
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    const input = new InputManager();
    const p1 = input.poll();
    expect(p1.right).toBe(true);
    expect(p1.left).toBe(false);
    expect(p1.jumpHeld).toBe(false);
    const p2 = input.pollPlayer2();
    expect(input.secondGamepadConnected).toBe(true);
    expect(p2.left).toBe(true);
    expect(p2.right).toBe(false);
    expect(p2.jumpPressed).toBe(true);
    // Il salto tenuto non è una nuova pressione
    expect(input.pollPlayer2().jumpPressed).toBe(false);
    expect(input.pollPlayer2().jumpHeld).toBe(true);
    pads = [pad(0, true), null];
    expect(input.poll().jumpHeld).toBe(true);
    const none = input.pollPlayer2();
    expect(input.secondGamepadConnected).toBe(false);
    expect(none.left || none.right || none.up || none.down || none.jumpHeld || none.jumpPressed).toBe(false);
  });
});
