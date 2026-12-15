import { afterEach, describe, expect, it } from 'vitest';
import { InputManager } from '../src/game/input';
import { KeyRepeat, MENU_REPEAT_DELAY, MENU_REPEAT_INTERVAL } from '../src/game/keyRepeat';

/** I fotogrammi (da 0) in cui il menu fa un passo, tenendo premuto per `frames` fotogrammi. */
function stepsWhileHeld(r: KeyRepeat, frames: number): number[] {
  const out: number[] = [];
  for (let f = 0; f < frames; f++) if (r.step(true)) out.push(f);
  return out;
}

describe('Ripetizione del tasto nei menu (Milestone 8, punto 14)', () => {
  it('scatta alla pressione, poi dopo un terzo di secondo ogni 6 fotogrammi', () => {
    expect(MENU_REPEAT_DELAY).toBe(20);
    expect(MENU_REPEAT_INTERVAL).toBe(6);
    expect(stepsWhileHeld(new KeyRepeat(), 40)).toEqual([0, 20, 26, 32, 38]);
  });

  it('un tocco breve fa un passo solo', () => {
    const r = new KeyRepeat();
    expect(stepsWhileHeld(r, 10)).toEqual([0]);
    expect(r.step(false)).toBe(false);
    expect(stepsWhileHeld(r, 1)).toEqual([0]);
  });

  it('lasciato e ripremuto, riparte da capo', () => {
    const r = new KeyRepeat(4, 2);
    expect(stepsWhileHeld(r, 9)).toEqual([0, 4, 6, 8]);
    r.step(false);
    expect(stepsWhileHeld(r, 5)).toEqual([0, 4]);
    r.reset();
    expect(stepsWhileHeld(r, 1)).toEqual([0]);
  });
});

describe('Frecce dei menu da InputManager', () => {
  type Listener = (e: Record<string, unknown>) => void;
  const listeners: Record<string, Listener[]> = {};
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = 'window' in g;
  const oldWindow = g.window;
  afterEach(() => {
    if (hadWindow) g.window = oldWindow;
    else delete g.window;
  });
  const fire = (type: string, code: string) => {
    for (const f of listeners[type] ?? []) {
      f({ code, key: code, repeat: false, target: null, ctrlKey: false, metaKey: false, altKey: false, preventDefault: () => {} });
    }
  };

  it('tenendo giù la freccia, il menu riceve un passo alla pressione e poi ogni 6 fotogrammi; il gioco una pressione sola', () => {
    for (const k of Object.keys(listeners)) delete listeners[k];
    g.window = { addEventListener: (t: string, f: Listener) => (listeners[t] ??= []).push(f) };
    const input = new InputManager();
    fire('keydown', 'ArrowDown');
    const repeats: number[] = [];
    const presses: number[] = [];
    for (let f = 0; f < 40; f++) {
      const s = input.poll();
      if (s.downRepeat) repeats.push(f);
      if (s.downPressed) presses.push(f);
      expect(s.upRepeat || s.leftRepeat || s.rightRepeat).toBe(false);
    }
    expect(repeats).toEqual([0, 20, 26, 32, 38]);
    expect(presses).toEqual([0]);
    fire('keyup', 'ArrowDown');
    expect(input.poll().downRepeat).toBe(false);
    fire('keydown', 'ArrowDown');
    expect(input.poll().downRepeat).toBe(true);
  });
});
