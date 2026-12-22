import { afterEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { P2_IDLE_FRAMES, P2_OFFSCREEN_FRAMES, P2_OFFSCREEN_X, TailsSidekick } from '../src/engine/sidekick';
import {
  DEFAULT_BINDINGS,
  DEFAULT_PLAYER2_KEYS,
  Player2Keys,
  clonePlayer2Keys,
  heroActionWithoutKeys,
  loadPlayer2Keys,
  rebind,
  rebindPlayer2,
  sanitizePlayer2Keys,
  savePlayer2Keys,
} from '../src/game/accessibility';
import {
  CONTROLS_LAYOUT,
  PLAYER2_ROWS,
  activatePlayer2Row,
  capturePlayer2Key,
  controlsRows,
  controlsTabAt,
  createControlsState,
  showControlsPage,
} from '../src/game/controlsScreen';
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

describe('Il secondo giocatore sulla stessa tastiera', () => {
  type KeyListener = (e: unknown) => void;
  const listeners = new Map<string, KeyListener>();
  const press = (code: string, down = true) =>
    listeners.get(down ? 'keydown' : 'keyup')?.({ code, repeat: false, target: null, preventDefault: () => {} });
  const g = globalThis as { window?: unknown };
  const hadWindow = 'window' in g;
  const oldWindow = g.window;
  afterEach(() => {
    if (hadWindow) g.window = oldWindow;
    else delete g.window;
    vi.unstubAllGlobals();
    listeners.clear();
  });
  function keyboard(p2: Player2Keys): InputManager {
    g.window = { addEventListener: (type: string, cb: KeyListener) => listeners.set(type, cb) };
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const input = new InputManager();
    input.setPlayer2Keys(p2);
    return input;
  }
  const ON: Player2Keys = { ...clonePlayer2Keys(DEFAULT_PLAYER2_KEYS), enabled: true };

  it('di serie è spento: WASD muove l\'eroe anche in due e Tails non ha tasti', () => {
    const input = keyboard(DEFAULT_PLAYER2_KEYS);
    input.playingDuo = true;
    press('KeyD');
    press('KeyG');
    expect(input.poll().right).toBe(true);
    const p2 = input.pollPlayer2();
    expect(p2.right || p2.jumpHeld).toBe(false);
  });

  it('acceso, giocando in due: WASD e G sono di Tails, frecce e Spazio dell\'eroe, tutti insieme', () => {
    const input = keyboard(ON);
    input.playingDuo = true;
    press('KeyA');
    press('KeyG');
    press('ArrowRight');
    let p1 = input.poll();
    let p2 = input.pollPlayer2();
    expect([p1.left, p1.right, p1.jumpHeld]).toEqual([false, true, false]);
    expect([p2.left, p2.right, p2.jumpPressed]).toEqual([true, false, true]);
    // Il salto tenuto non è una nuova pressione; l'eroe salta per conto suo
    press('Space');
    p1 = input.poll();
    p2 = input.pollPlayer2();
    expect(p1.jumpPressed).toBe(true);
    expect([p2.jumpHeld, p2.jumpPressed]).toEqual([true, false]);
    press('KeyG', false);
    expect(input.pollPlayer2().jumpHeld).toBe(false);
  });

  it('nei menu, in pausa e da soli (`playingDuo` falso) WASD torna all\'eroe e Tails non riceve niente', () => {
    const input = keyboard(ON);
    press('KeyS');
    expect(input.poll().down).toBe(true);
    expect(input.pollPlayer2().down).toBe(false);
  });

  it('i tasti di Tails si cambiano, si scambiano fra loro e non tolgono all\'eroe l\'ultimo tasto di un\'azione', () => {
    const c = rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyV');
    expect(c.ok && c.player2.keys.jump).toBe('KeyV');
    const swap = rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyA');
    expect(swap.ok && [swap.player2.keys.jump, swap.player2.keys.left, swap.swappedWith]).toEqual(['KeyA', 'KeyG', 'left']);
    expect(rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyP')).toEqual({ ok: false, reason: 'hero-last-key', action: 'pause' });
    expect(rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyR')).toEqual({ ok: false, reason: 'reserved' });
    // Anche dall'altra parte: l'eroe con SU solo su W lascerebbe SU a Tails
    const hero = { ...DEFAULT_BINDINGS, up: ['KeyW'] };
    expect(heroActionWithoutKeys(hero, ON)).toBe('up');
    expect(rebind({ ...DEFAULT_BINDINGS, up: ['ArrowUp'] }, 'jump', 'ArrowUp').ok).toBe(false);
    expect(rebind({ ...DEFAULT_BINDINGS, up: ['ArrowUp', 'KeyW'] }, 'jump', 'ArrowUp', ON)).toEqual({ ok: false, reason: 'player2-keys', action: 'up' });
    expect(rebind({ ...DEFAULT_BINDINGS, up: ['ArrowUp', 'KeyW'] }, 'jump', 'ArrowUp', DEFAULT_PLAYER2_KEYS).ok).toBe(true);
  });

  it('si salva; dati guasti o doppi tornano ai tasti di serie, e senza tasti per l\'eroe si spegne', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    const custom = { enabled: true, keys: { ...ON.keys, jump: 'KeyV' } };
    savePlayer2Keys(custom, storage);
    expect(loadPlayer2Keys(DEFAULT_BINDINGS, storage)).toEqual(custom);
    expect(loadPlayer2Keys({ ...DEFAULT_BINDINGS, up: ['KeyW'] }, storage).enabled).toBe(false);
    savePlayer2Keys(DEFAULT_PLAYER2_KEYS, storage);
    expect(data.size).toBe(0);
    for (const bad of [null, 3, { enabled: 'sì' }, { enabled: true, keys: { ...ON.keys, up: 'KeyA' } }, { enabled: true, keys: { left: 'F1' } }]) {
      expect(sanitizePlayer2Keys(bad).keys).toEqual(DEFAULT_PLAYER2_KEYS.keys);
    }
    data.set('sonic-spg-keys2-v1', '{rotto');
    expect(loadPlayer2Keys(DEFAULT_BINDINGS, storage)).toEqual(DEFAULT_PLAYER2_KEYS);
  });

  it('la pagina di Tails nella schermata TASTI: si apre, accende, cambia un tasto e ripristina', () => {
    const st = createControlsState();
    expect(controlsTabAt(CONTROLS_LAYOUT.right - 20, CONTROLS_LAYOUT.tabTop + 4)).toBe('tails');
    expect(controlsTabAt(CONTROLS_LAYOUT.left + 20, CONTROLS_LAYOUT.tabTop + 4)).toBe('hero');
    expect(controlsTabAt(CONTROLS_LAYOUT.left + 20, CONTROLS_LAYOUT.top)).toBeNull();
    expect(showControlsPage(st, 'tails')).toBe(true);
    expect(showControlsPage(st, 'tails')).toBe(false);
    expect(controlsRows('tails')).toHaveLength(controlsRows('hero').length);
    const on = activatePlayer2Row(st, DEFAULT_PLAYER2_KEYS, DEFAULT_BINDINGS);
    expect(on.kind === 'toggle' && on.player2?.enabled).toBe(true);
    // Eroe con SU solo su W: accenderla lo lascerebbe senza SU
    expect(activatePlayer2Row(st, DEFAULT_PLAYER2_KEYS, { ...DEFAULT_BINDINGS, up: ['KeyW'] })).toEqual({ kind: 'toggle', player2: undefined });
    expect(st.messageTone).toBe('warn');
    st.selectedIndex = PLAYER2_ROWS.indexOf('jump');
    expect(activatePlayer2Row(st, ON, DEFAULT_BINDINGS).kind).toBe('capture');
    expect(showControlsPage(st, 'hero')).toBe(false);
    expect(capturePlayer2Key(st, ON, DEFAULT_BINDINGS, 'KeyV')?.keys.jump).toBe('KeyV');
    expect(st.capturing).toBeNull();
    st.selectedIndex = PLAYER2_ROWS.indexOf('reset');
    expect(activatePlayer2Row(st, { enabled: true, keys: { ...ON.keys, jump: 'KeyV' } }, DEFAULT_BINDINGS).player2).toEqual(ON);
    st.selectedIndex = PLAYER2_ROWS.indexOf('back');
    expect(activatePlayer2Row(st, ON, DEFAULT_BINDINGS).kind).toBe('back');
  });
});
