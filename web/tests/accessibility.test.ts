/// <reference types="vite/client" />
import { afterEach, describe, expect, it } from 'vitest';
import {
  BINDABLE_ACTIONS,
  DEFAULT_BINDINGS,
  RESERVED_CODES,
  accessibility,
  bindingSummary,
  cloneBindings,
  keyHintText,
  keyLabel,
  loadBindings,
  rebind,
  sanitizeBindings,
  saveBindings,
  blinkOn,
  hitFlashOn,
  strobeOn,
} from '../src/game/accessibility';
import { InputManager } from '../src/game/input';
import {
  CONTROLS_LAYOUT,
  CONTROLS_ROWS,
  activateControlsRow,
  captureControlsKey,
  controlsRowAt,
  createControlsState,
  moveControls,
  tickControls,
} from '../src/game/controlsScreen';
import { Camera } from '../src/engine/camera';

/** Tutti i tasti usati, per controllare che nessuno serva a due azioni. */
function allCodes(b: Record<string, string[]>): string[] {
  return Object.values(b).flat();
}

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

afterEach(() => {
  accessibility.reduceFlashes = false;
});

describe('Tasti predefiniti', () => {
  it('ogni azione ha almeno un tasto, nessun tasto serve a due azioni, nessuno è riservato', () => {
    for (const a of BINDABLE_ACTIONS) expect(DEFAULT_BINDINGS[a].length).toBeGreaterThan(0);
    const codes = allCodes(DEFAULT_BINDINGS);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(RESERVED_CODES.has(c), c).toBe(false);
  });

  it('i comandi di prima restano: frecce, WASD, Spazio/Z/X/K/J per saltare, P per la pausa', () => {
    expect(DEFAULT_BINDINGS.left).toEqual(['ArrowLeft', 'KeyA']);
    expect(DEFAULT_BINDINGS.jump).toEqual(['Space', 'KeyZ', 'KeyX', 'KeyK', 'KeyJ']);
    expect(DEFAULT_BINDINGS.pause).toEqual(['KeyP']);
    // Esc e Invio non si rimappano: restano sempre pausa/indietro e conferma.
    expect(RESERVED_CODES.has('Escape')).toBe(true);
    expect(RESERVED_CODES.has('Enter')).toBe(true);
  });
});

describe('Rimappare un tasto', () => {
  it('il tasto nuovo va per primo e i vecchi restano come alternativa', () => {
    const res = rebind(DEFAULT_BINDINGS, 'jump', 'KeyQ');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.bindings.jump[0]).toBe('KeyQ');
    expect(res.bindings.jump).toContain('Space');
    expect(res.movedFrom).toBeNull();
  });

  it('un tasto già usato passa alla nuova azione e sparisce dalla vecchia', () => {
    const res = rebind(DEFAULT_BINDINGS, 'jump', 'KeyA');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.movedFrom).toBe('left');
    expect(res.bindings.left).toEqual(['ArrowLeft']);
    expect(res.bindings.jump[0]).toBe('KeyA');
    const codes = allCodes(res.bindings);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('non si toglie l\'ultimo tasto a un\'azione (resterebbe impossibile da usare)', () => {
    const res = rebind(DEFAULT_BINDINGS, 'jump', 'KeyP');
    expect(res).toEqual({ ok: false, reason: 'last-key', action: 'pause' });
  });

  it('i tasti riservati e i codici strani vengono rifiutati', () => {
    expect(rebind(DEFAULT_BINDINGS, 'jump', 'F2')).toEqual({ ok: false, reason: 'reserved' });
    expect(rebind(DEFAULT_BINDINGS, 'jump', 'Escape')).toEqual({ ok: false, reason: 'reserved' });
    expect(rebind(DEFAULT_BINDINGS, 'jump', '')).toEqual({ ok: false, reason: 'invalid' });
    expect(rebind(DEFAULT_BINDINGS, 'jump', 'a b')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('riassegnare lo stesso tasto alla stessa azione lo porta solo in cima', () => {
    const res = rebind(DEFAULT_BINDINGS, 'jump', 'KeyJ');
    expect(res.ok && res.bindings.jump).toEqual(['KeyJ', 'Space', 'KeyZ', 'KeyX', 'KeyK']);
  });

  it('non cambia i tasti di partenza', () => {
    const before = JSON.stringify(DEFAULT_BINDINGS);
    rebind(DEFAULT_BINDINGS, 'left', 'KeyD');
    expect(JSON.stringify(DEFAULT_BINDINGS)).toBe(before);
  });
});

describe('Tasti salvati nel browser', () => {
  it('si salvano e si ricaricano; quelli predefiniti non occupano spazio', () => {
    const store = new MemoryStorage();
    saveBindings(DEFAULT_BINDINGS, store);
    expect(store.data.size).toBe(0);
    const res = rebind(DEFAULT_BINDINGS, 'jump', 'KeyQ');
    if (!res.ok) throw new Error('rebind');
    saveBindings(res.bindings, store);
    expect(loadBindings(store)).toEqual(res.bindings);
    saveBindings(cloneBindings(DEFAULT_BINDINGS), store);
    expect(store.data.size).toBe(0);
  });

  it('dati rovinati o scritti a mano tornano validi', () => {
    expect(sanitizeBindings(null)).toEqual(DEFAULT_BINDINGS);
    expect(sanitizeBindings('ciao')).toEqual(DEFAULT_BINDINGS);
    const fixed = sanitizeBindings({ jump: ['F1', 'Escape', 42, 'KeyQ', 'KeyQ'], left: [], pause: 'KeyP' });
    expect(fixed.jump).toEqual(['KeyQ']);
    expect(fixed.left).toEqual(DEFAULT_BINDINGS.left);
    expect(fixed.pause).toEqual(DEFAULT_BINDINGS.pause);
    const store = new MemoryStorage();
    store.setItem('sonic-spg-keys-v1', '{rotto');
    expect(loadBindings(store)).toEqual(DEFAULT_BINDINGS);
  });

  it('un tasto salvato su un\'azione non resta anche su quella predefinita', () => {
    // Il giocatore ha messo A sul salto: «sinistra» (non salvata) non deve tenere anche A.
    const fixed = sanitizeBindings({ jump: ['KeyA', 'Space'] });
    expect(fixed.left).toEqual(['ArrowLeft']);
    const codes = allCodes(fixed);
    expect(new Set(codes).size).toBe(codes.length);
    for (const a of BINDABLE_ACTIONS) expect(fixed[a].length, a).toBeGreaterThan(0);
  });

  it('lo stesso tasto in due azioni salvate resta solo nella prima', () => {
    const fixed = sanitizeBindings({ left: ['KeyQ'], right: ['KeyQ', 'KeyE'] });
    expect(fixed.left).toEqual(['KeyQ']);
    expect(fixed.right).toEqual(['KeyE']);
  });
});

describe('Nomi dei tasti nel menu', () => {
  it('usa solo caratteri del font piccolo', () => {
    for (const code of ['ArrowLeft', 'Space', 'KeyQ', 'Digit7', 'Numpad4', 'NumpadAdd', 'ShiftLeft', 'Semicolon', 'BracketLeft', 'Pause', 'MediaPlayPause']) {
      expect(keyLabel(code), code).toMatch(/^[A-Z0-9 ]{1,12}$/);
    }
    expect(keyLabel('KeyQ')).toBe('Q');
    expect(keyLabel('ArrowLeft')).toBe('FRECCIA SX');
    expect(bindingSummary(DEFAULT_BINDINGS.jump, 2)).toBe('SPAZIO / Z');
  });
});

describe('Suggerimenti sotto lo schermo', () => {
  it('con i tasti predefiniti restano le scritte di sempre', () => {
    expect(keyHintText(DEFAULT_BINDINGS)).toEqual({ move: 'Frecce/WASD', jump: 'Z/Spazio', pause: 'Esc/P' });
  });

  it('seguono i tasti rimappati', () => {
    const a = rebind(DEFAULT_BINDINGS, 'jump', 'KeyQ');
    if (!a.ok) throw new Error('rebind');
    const b = rebind(a.bindings, 'left', 'KeyJ');
    if (!b.ok) throw new Error('rebind');
    // J passa da Salto a Sinistra: il salto mostra Q e Spazio.
    expect(keyHintText(b.bindings)).toEqual({ move: 'J → ↑ ↓', jump: 'Q/Spazio', pause: 'Esc/P' });
  });
});

describe('Schermata TASTI', () => {
  it('Invio su un\'azione aspetta il tasto, poi lo assegna', () => {
    const st = createControlsState();
    st.selectedIndex = CONTROLS_ROWS.indexOf('jump');
    expect(activateControlsRow(st).kind).toBe('capture');
    expect(st.capturing).toBe('jump');
    // Mentre aspetta, le frecce non spostano la scelta.
    moveControls(st, 1);
    expect(st.selectedIndex).toBe(CONTROLS_ROWS.indexOf('jump'));
    const next = captureControlsKey(st, cloneBindings(DEFAULT_BINDINGS), 'KeyQ');
    expect(next?.jump[0]).toBe('KeyQ');
    expect(st.capturing).toBeNull();
    expect(st.message).toBe('SALTO: Q');
  });

  it('Esc annulla, un tasto riservato avvisa e non cambia niente', () => {
    const st = createControlsState();
    st.selectedIndex = 0;
    activateControlsRow(st);
    expect(captureControlsKey(st, cloneBindings(DEFAULT_BINDINGS), 'Escape')).toBeNull();
    expect(st.message).toBe('ANNULLATO');
    activateControlsRow(st);
    expect(captureControlsKey(st, cloneBindings(DEFAULT_BINDINGS), 'F1')).toBeNull();
    expect(st.messageTone).toBe('warn');
    expect(st.message).toContain('SERVE GIA');
    for (let i = 0; i < 200; i++) tickControls(st);
    expect(st.messageTimer).toBe(0);
  });

  it('spostare un tasto da un\'azione all\'altra lo dice', () => {
    const st = createControlsState();
    st.selectedIndex = CONTROLS_ROWS.indexOf('jump');
    activateControlsRow(st);
    captureControlsKey(st, cloneBindings(DEFAULT_BINDINGS), 'KeyA');
    expect(st.message).toBe('TASTO A SPOSTATO DA SINISTRA A SALTO');
  });

  it('ripristino e uscita', () => {
    const st = createControlsState();
    st.selectedIndex = CONTROLS_ROWS.indexOf('reset');
    const res = activateControlsRow(st);
    expect(res.kind).toBe('reset');
    expect(res.bindings).toEqual(DEFAULT_BINDINGS);
    st.selectedIndex = CONTROLS_ROWS.indexOf('back');
    expect(activateControlsRow(st).kind).toBe('back');
  });

  it('le frecce girano in tondo e il tocco sceglie la riga giusta', () => {
    const st = createControlsState();
    moveControls(st, -1);
    expect(st.selectedIndex).toBe(CONTROLS_ROWS.length - 1);
    CONTROLS_ROWS.forEach((_, i) => {
      expect(controlsRowAt(200, CONTROLS_LAYOUT.top + i * CONTROLS_LAYOUT.step - 3), String(i)).toBe(i);
    });
    expect(controlsRowAt(10, CONTROLS_LAYOUT.top)).toBe(-1);
    expect(controlsRowAt(200, 230)).toBe(-1);
  });
});

describe('Riduci lampi e scossoni', () => {
  it('i lampeggi diventano fissi', () => {
    const seq = (n: number) => Array.from({ length: n }, (_, t) => strobeOn(t));
    expect(new Set(seq(8)).size).toBe(2);
    accessibility.reduceFlashes = true;
    expect(seq(8).every(Boolean)).toBe(true);
  });

  it('la camera non trema più', () => {
    const cam = new Camera();
    cam.triggerShake(20);
    expect(cam.shakeTimer).toBe(20);
    const calm = new Camera();
    calm.shakeEnabled = false;
    calm.triggerShake(50);
    expect(calm.shakeTimer).toBe(0);
  });
});

const SOURCES = import.meta.glob(['../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (rel: string) => {
  const text = SOURCES[`../src/${rel}`];
  if (text === undefined) throw new Error(`sorgente mancante: ${rel}`);
  return text;
};

describe('Tasti riservati', () => {
  it('ogni scorciatoia fissa del gioco (main.ts e input.ts) è riservata e non si può assegnare', () => {
    const fixed = new Set<string>();
    for (const file of ['main.ts', 'game/input.ts']) {
      for (const m of read(file).matchAll(/'(Key[A-Z]|F\d{1,2}|Tab|Escape|Enter|NumpadEnter|Digit\d)'/g)) fixed.add(m[1]);
    }
    // Il Boss Rush della selezione livelli (B) c'era e non era riservato.
    expect(fixed.has('KeyB')).toBe(true);
    for (const code of fixed) {
      expect(RESERVED_CODES.has(code), code).toBe(true);
      expect(rebind(DEFAULT_BINDINGS, 'jump', code).ok, code).toBe(false);
    }
  });

  it('Ctrl e Alt non si assegnano: con le lettere aprono le scorciatoie del browser', () => {
    for (const code of ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight']) {
      expect(rebind(DEFAULT_BINDINGS, 'jump', code)).toEqual({ ok: false, reason: 'reserved' });
    }
  });

  it('i tasti salvati non mettono mai lo stesso tasto su due azioni, nemmeno quando i predefiniti sono presi', () => {
    const cases: unknown[] = [
      { jump: ['ArrowLeft', 'KeyA'] },
      { jump: ['ArrowLeft'], right: ['KeyA'] },
      { up: ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'], jump: ['ArrowUp', 'KeyW'] },
      { pause: ['ArrowDown'], down: ['KeyP', 'KeyS'] },
      // Il tasto salvato su SU è già di SALTO: SU torna ai suoi predefiniti, non tiene Spazio.
      { up: ['Space'], jump: ['Space'] },
    ];
    // Tutte le lettere libere già prese e P su SALTO: PAUSA deve ricevere comunque un tasto vero (cifra o segno).
    const letters = Array.from({ length: 26 }, (_, i) => `Key${String.fromCharCode(65 + i)}`).filter((c) => !RESERVED_CODES.has(c) && c !== 'KeyP');
    const allLettersTaken = { jump: ['KeyP'], left: letters.slice(0, 6), right: letters.slice(6, 12), up: letters.slice(12, 18), down: letters.slice(18) };
    expect(sanitizeBindings(allLettersTaken).pause).toEqual(['Digit0']);
    cases.push(allLettersTaken);
    // Più migliaia di salvataggi casuali scritti a mano (generatore fisso, sempre gli stessi).
    const POOL = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyZ', 'KeyX', 'KeyK', 'KeyJ', 'KeyP', 'KeyQ', 'KeyE', 'F1', 'KeyB', 'Escape', 'ShiftLeft'];
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let i = 0; i < 5000; i++) {
      const raw: Record<string, string[]> = {};
      for (const a of BINDABLE_ACTIONS) if (rnd(3)) raw[a] = Array.from({ length: rnd(5) }, () => POOL[rnd(POOL.length)]);
      cases.push(raw);
    }
    for (const raw of cases) {
      const b = sanitizeBindings(raw);
      const codes = allCodes(b);
      expect(new Set(codes).size, JSON.stringify(raw)).toBe(codes.length);
      for (const a of BINDABLE_ACTIONS) expect(b[a].length, `${a} in ${JSON.stringify(raw)}`).toBeGreaterThan(0);
      for (const c of codes) {
        expect(typeof c === 'string' && /^[A-Za-z][A-Za-z0-9]*$/.test(c), `${String(c)} in ${JSON.stringify(raw)}`).toBe(true);
        expect(RESERVED_CODES.has(c)).toBe(false);
      }
      // I suggerimenti sotto lo schermo si scrivono anche con questi tasti.
      expect(() => keyHintText(b)).not.toThrow();
    }
  });
});

describe('Cattura del tasto (InputManager)', () => {
  type Listener = (e: Record<string, unknown>) => void;
  const listeners: Record<string, Listener[]> = {};
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = 'window' in g;
  const oldWindow = g.window;
  const setup = () => {
    for (const k of Object.keys(listeners)) delete listeners[k];
    g.window = { addEventListener: (t: string, f: Listener) => (listeners[t] ??= []).push(f) };
    const input = new InputManager();
    return input;
  };
  const fire = (type: string, code: string, repeat = false) => {
    let prevented = false;
    for (const f of listeners[type] ?? []) {
      f({ code, key: code, repeat, target: null, ctrlKey: false, metaKey: false, altKey: false, preventDefault: () => (prevented = true) });
    }
    return prevented;
  };
  afterEach(() => {
    if (hadWindow) g.window = oldWindow;
    else delete g.window;
  });

  it('funziona anche dove `navigator` non esiste (Node 20, usato dalla CI)', () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    delete (globalThis as { navigator?: unknown }).navigator;
    try {
      expect(typeof navigator).toBe('undefined');
      const input = setup();
      fire('keydown', 'Space');
      expect(input.poll().jumpPressed).toBe(true);
    } finally {
      if (saved) Object.defineProperty(globalThis, 'navigator', saved);
    }
  });

  it('il tasto appena scelto, tenuto premuto, non arriva al gioco finché non si rilascia', () => {
    const input = setup();
    const got: string[] = [];
    input.captureNextKey((code) => got.push(code));
    fire('keydown', 'KeyQ');
    expect(got).toEqual(['KeyQ']);
    input.setBindings({ ...cloneBindings(DEFAULT_BINDINGS), jump: ['KeyQ'] });
    input.poll();
    // Ripetizioni automatiche del tasto ancora giù: niente salto, niente «Invio».
    expect(fire('keydown', 'KeyQ', true)).toBe(true);
    let inp = input.poll();
    expect(inp.jumpPressed || inp.startPressed || inp.jumpHeld).toBe(false);
    fire('keyup', 'KeyQ');
    input.poll();
    // Dopo il rilascio il tasto funziona normalmente.
    fire('keydown', 'KeyQ');
    inp = input.poll();
    expect(inp.jumpPressed).toBe(true);
  });

  it('Esc tenuto per annullare non fa uscire dalla schermata con la ripetizione', () => {
    const input = setup();
    input.captureNextKey(() => undefined);
    fire('keydown', 'Escape');
    input.poll();
    fire('keydown', 'Escape', true);
    expect(input.poll().pausePressed).toBe(false);
    fire('keyup', 'Escape');
    fire('keydown', 'Escape');
    expect(input.poll().pausePressed).toBe(true);
  });
});

/** Operando subito prima della posizione `end`: un gruppo fra parentesi (con la funzione davanti) o un nome. */
function operandBefore(line: string, end: number): string {
  let i = end - 1;
  while (i >= 0 && line[i] === ' ') i--;
  const stop = i + 1;
  if (line[i] === ')') {
    for (let depth = 0; i >= 0; i--) {
      if (line[i] === ')') depth++;
      else if (line[i] === '(' && --depth === 0) {
        i--;
        break;
      }
    }
  }
  while (i >= 0 && /[\w.]/.test(line[i])) i--;
  return line.slice(i + 1, stop);
}

/**
 * Cicli, in frame, delle alternanze nel tempo scritte in una riga: `X % m` confrontato con un numero
 * e `X & k` (k potenza di 2), dove X dipende da tick o da un timer. `>> n` e `/ d` dentro X allungano il ciclo.
 * I motivi nello spazio (righe, colonne) non contano.
 */
function timedCycles(line: string): number[] {
  const cycles: number[] = [];
  const slowdown = (operand: string) => {
    let f = 1;
    for (const m of operand.matchAll(/>>\s*(\d+)/g)) f *= 2 ** Number(m[1]);
    for (const m of operand.matchAll(/\/\s*(\d+)/g)) f *= Number(m[1]);
    return f;
  };
  const timed = (operand: string) => /tick|[tT]imer/.test(operand);
  for (const m of line.matchAll(/%\s*(\d+)\s*(?:===|!==|==|!=|<=|>=|<|>)\s*\d/g)) {
    const operand = operandBefore(line, m.index!);
    if (timed(operand)) cycles.push(Number(m[1]) * slowdown(operand));
  }
  // Un'alternanza messa in una variabile e confrontata più avanti: `const pulse = Math.floor(tick / 4) % 2;`.
  for (const m of line.matchAll(/%\s*2\s*;/g)) {
    const operand = operandBefore(line, m.index!);
    if (timed(operand)) cycles.push(2 * slowdown(operand));
  }
  for (const m of line.matchAll(/(?<![&])&\s*(\d+)(?![\d&])/g)) {
    const k = Number(m[1]);
    if (k < 1 || (k & (k - 1)) !== 0) continue;
    const operand = operandBefore(line, m.index!);
    if (timed(operand)) cycles.push(2 * k * slowdown(operand));
  }
  return cycles;
}

describe('Nessun lampeggio rapido sfugge all\'opzione', () => {
  it('la scansione riconosce le forme con cui si scrive un lampeggio', () => {
    expect(timedCycles('const on = tick % 6 < 3;')).toEqual([6]);
    expect(timedCycles("ctx.fillStyle = (k + (tick >> 1)) % 2 === 0 ? '#fff' : '#ff0';")).toEqual([4]);
    expect(timedCycles('const pulse = (tick >> 2) % 2 === 0;')).toEqual([8]);
    expect(timedCycles('const f = Math.floor(tick / 2) % 2 === 0;')).toEqual([4]);
    expect(timedCycles('const g = Math.floor(this.timer / 3) % 2 !== 0;')).toEqual([6]);
    expect(timedCycles("ctx.fillStyle = tick & 4 ? '#fff' : '#f00';")).toEqual([8]);
    expect(timedCycles('if ((tick >> 2) & 1) draw();')).toEqual([8]);
    expect(timedCycles('const on = (tick >> 4) % 5 !== 4;')).toEqual([80]);
    expect(timedCycles('const pulse = Math.floor(tick / 4) % 2;')).toEqual([8]);
    // Motivi nello spazio e condizioni logiche: niente.
    expect(timedCycles('if ((x + y) % 2 === 0) dot();')).toEqual([]);
    expect(timedCycles('if (a && tick > 3) go();')).toEqual([]);
  });

  it('blinkOn segue il ciclo e con l\'opzione resta acceso', () => {
    expect(Array.from({ length: 6 }, (_, t) => blinkOn(t, 6, 4))).toEqual([true, true, true, true, false, false]);
    accessibility.reduceFlashes = true;
    expect(Array.from({ length: 12 }, (_, t) => blinkOn(t, 6, 3)).every(Boolean)).toBe(true);
  });

  it('il boss colpito diventa bianco a intermittenza; con l\'opzione resta lo sprite normale', () => {
    expect(Array.from({ length: 8 }, (_, t) => hitFlashOn(10, t))).toEqual([true, true, false, false, true, true, false, false]);
    expect(Array.from({ length: 8 }, (_, t) => hitFlashOn(0, t)).some(Boolean)).toBe(false);
    accessibility.reduceFlashes = true;
    expect(Array.from({ length: 40 }, (_, t) => hitFlashOn(34 - t, t)).some(Boolean)).toBe(false);
  });

  it('i boss usano hitFlashOn, non un lampo che con l\'opzione resterebbe bianco fisso', () => {
    for (const file of ['gfx/renderer.ts', 'gfx/zoneBossArt.ts']) {
      const text = read(file);
      expect(text, file).toMatch(/hitFlashOn\(/);
      expect(text, file).not.toMatch(/hurtTimer > 0 && strobeOn/);
    }
  });

  it('nel disegno ogni alternanza più veloce di 3 volte al secondo passa da blinkOn/strobeOn', () => {
    const files = [
      ...Object.keys(SOURCES).filter((k) => k.startsWith('../src/gfx/')).map((k) => k.slice('../src/'.length)),
      'game/specialStage.ts',
      'game/bonusStage.ts',
    ];
    expect(files.length).toBeGreaterThan(10);
    // Non sono lampi: tremolio di 1 px, fiamme che si allungano, aloni che crescono di 1 px.
    // Le altre animazioni (battito d'ali, scie) sono segnate nel sorgente con «non è un lampo».
    const harmless = [/\? -?1 : -?1\b/, /flameLen/, /\? 2 : 1\b/, /\? 1 : 0\)/, /non è un lampo/];
    const offenders: string[] = [];
    for (const file of files) {
      read(file).split('\n').forEach((line: string, i: number) => {
        if (/blinkOn|strobeOn|reduceFlashes/.test(line) || harmless.some((r) => r.test(line))) return;
        // 60 frame al secondo: un ciclo più corto di 20 frame lampeggia più di 3 volte al secondo.
        if (timedCycles(line).some((c) => c < 20)) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
