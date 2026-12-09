/**
 * Accessibilità: tasti rimappabili e opzione «riduci lampi e scossoni».
 *
 * - Ogni azione ha una lista di tasti (codici `KeyboardEvent.code`). Rimappare mette il tasto scelto
 *   al primo posto e lo toglie dalle altre azioni; i tasti di prima restano come alternativa.
 * - Alcuni tasti sono riservati (F1, F2, R, M, F, L, T, B, Invio, Esc, Tab…): fanno già altro nel gioco.
 *   Anche Ctrl e Alt: con le lettere fanno partire le scorciatoie del browser (Ctrl+W chiude la scheda).
 *   Invio ed Esc funzionano sempre nei menu (conferma e indietro/pausa), qualunque sia la mappatura.
 * - «Riduci lampi e scossoni»: niente tremolio della camera, dissolvenze nere invece che bianche,
 *   lampeggi veloci (boss colpito, eroe invulnerabile, raggi) sostituiti da colori fissi.
 *   Se il giocatore non l'ha mai scelto, segue l'impostazione del sistema (prefers-reduced-motion).
 */

export const BINDABLE_ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'pause'] as const;
export type BindableAction = (typeof BINDABLE_ACTIONS)[number];
export type KeyBindings = Record<BindableAction, string[]>;

export const DEFAULT_BINDINGS: Readonly<KeyBindings> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ', 'KeyX', 'KeyK', 'KeyJ'],
  pause: ['KeyP'],
};

/** Nomi delle azioni nel menu TASTI. */
export const ACTION_LABELS: Readonly<Record<BindableAction, string>> = {
  left: 'SINISTRA',
  right: 'DESTRA',
  up: 'SU',
  down: 'GIU',
  jump: 'SALTO',
  pause: 'PAUSA',
};

/**
 * Tasti che fanno già altro (editor, debug, respawn, muto, schermo intero, menu, Boss Rush) o che
 * insieme ad altri tasti aprono le scorciatoie del browser: non si assegnano.
 */
export const RESERVED_CODES: ReadonlySet<string> = new Set([
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'KeyR', 'KeyM', 'KeyF', 'KeyL', 'KeyT', 'KeyB', 'Tab', 'Enter', 'NumpadEnter', 'Escape',
  'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ContextMenu', 'CapsLock',
]);

/** Tasti massimi per azione (il primo è quello scelto, gli altri restano come alternativa). */
export const MAX_KEYS_PER_ACTION = 6;

const STORAGE_KEY = 'sonic-spg-keys-v1';
const CODE_RE = /^[A-Za-z][A-Za-z0-9]{0,23}$/;

export function cloneBindings(b: Readonly<KeyBindings>): KeyBindings {
  return Object.fromEntries(BINDABLE_ACTIONS.map((a) => [a, [...b[a]]])) as KeyBindings;
}

/** Tasti salvati (anche scritti a mano o vecchi): solo codici validi, niente doppioni, mai un'azione senza tasti. */
export function sanitizeBindings(raw: unknown): KeyBindings {
  const out = cloneBindings(DEFAULT_BINDINGS);
  if (!raw || typeof raw !== 'object') return out;
  const seen = new Set<string>();
  // Azioni che hanno davvero ricevuto tasti salvati (non basta che la lista salvata esista).
  const saved = new Set<BindableAction>();
  for (const action of BINDABLE_ACTIONS) {
    const list = (raw as Record<string, unknown>)[action];
    if (!Array.isArray(list)) continue;
    const codes: string[] = [];
    for (const c of list) {
      if (typeof c !== 'string' || !CODE_RE.test(c) || RESERVED_CODES.has(c) || seen.has(c) || codes.includes(c)) continue;
      codes.push(c);
      if (codes.length >= MAX_KEYS_PER_ACTION) break;
    }
    if (codes.length > 0) {
      out[action] = codes;
      saved.add(action);
      for (const c of codes) seen.add(c);
    }
  }
  // Un predefinito rimasto in un'azione non salvata non deve duplicare un tasto già usato altrove.
  const usedElsewhere = (action: BindableAction, c: string) => BINDABLE_ACTIONS.some((o) => o !== action && out[o].includes(c));
  for (const action of BINDABLE_ACTIONS) {
    if (saved.has(action)) continue;
    const free = out[action].filter((c) => !usedElsewhere(action, c));
    if (free.length > 0) {
      out[action] = free;
      continue;
    }
    // Tutti i predefiniti sono già presi: se ne riprende uno da un'azione che ha altri tasti,
    // altrimenti si usa la prima lettera libera. Mai lo stesso tasto su due azioni.
    const steal = DEFAULT_BINDINGS[action].find((c) => BINDABLE_ACTIONS.every((o) => o === action || !out[o].includes(c) || out[o].length > 1));
    if (steal) {
      for (const o of BINDABLE_ACTIONS) if (o !== action) out[o] = out[o].filter((c) => c !== steal);
      out[action] = [steal];
    } else {
      // Lettere, poi cifre e segni: sono più dei tasti che le sei azioni possono tenere, quindi uno libero c'è sempre.
      const spare = [
        ...Array.from({ length: 26 }, (_, i) => `Key${String.fromCharCode(65 + i)}`),
        ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
        ...['Semicolon', 'Comma', 'Period', 'Slash', 'Quote', 'BracketLeft', 'BracketRight', 'Minus', 'Equal', 'Backquote'],
      ];
      out[action] = [spare.find((c) => !RESERVED_CODES.has(c) && !BINDABLE_ACTIONS.some((o) => out[o].includes(c)))!];
    }
  }
  return out;
}

export type RebindResult =
  | { ok: true; bindings: KeyBindings; movedFrom: BindableAction | null }
  | { ok: false; reason: 'reserved' | 'invalid' | 'last-key'; action?: BindableAction };

/** Assegna `code` ad `action`: lo mette per primo e lo toglie dall'azione che lo usava. */
export function rebind(current: Readonly<KeyBindings>, action: BindableAction, code: string): RebindResult {
  if (!CODE_RE.test(code)) return { ok: false, reason: 'invalid' };
  if (RESERVED_CODES.has(code)) return { ok: false, reason: 'reserved' };
  const next = cloneBindings(current);
  let movedFrom: BindableAction | null = null;
  for (const other of BINDABLE_ACTIONS) {
    if (other === action || !next[other].includes(code)) continue;
    // Togliere l'ultimo tasto a un'azione la renderebbe impossibile da usare.
    if (next[other].length <= 1) return { ok: false, reason: 'last-key', action: other };
    next[other] = next[other].filter((c) => c !== code);
    movedFrom = other;
  }
  next[action] = [code, ...next[action].filter((c) => c !== code)].slice(0, MAX_KEYS_PER_ACTION);
  return { ok: true, bindings: next, movedFrom };
}

/** Nome breve del tasto, per il menu (solo lettere maiuscole, cifre e spazi). */
export function keyLabel(code: string): string {
  const named: Record<string, string> = {
    ArrowLeft: 'FRECCIA SX',
    ArrowRight: 'FRECCIA DX',
    ArrowUp: 'FRECCIA SU',
    ArrowDown: 'FRECCIA GIU',
    Space: 'SPAZIO',
    Backspace: 'BACKSPACE',
    ShiftLeft: 'SHIFT SX',
    ShiftRight: 'SHIFT DX',
    ControlLeft: 'CTRL SX',
    ControlRight: 'CTRL DX',
    AltLeft: 'ALT',
    AltRight: 'ALT GR',
    Comma: 'VIRGOLA',
    Period: 'PUNTO',
    Slash: 'BARRA',
    Semicolon: 'PUNTO E VIRG',
    Quote: 'APOSTROFO',
    BracketLeft: 'PARENTESI SX',
    BracketRight: 'PARENTESI DX',
    Minus: 'MENO',
    Equal: 'UGUALE',
    Backquote: 'ACCENTO',
    Backslash: 'BARRA INV',
    IntlBackslash: 'MINORE',
    Delete: 'CANC',
    Insert: 'INS',
    Home: 'HOME',
    End: 'FINE',
    PageUp: 'PAG SU',
    PageDown: 'PAG GIU',
  };
  if (named[code]) return named[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `NUM ${code.slice(6)}`;
  if (code.startsWith('Numpad')) return `NUM ${code.slice(6).toUpperCase()}`.slice(0, 12);
  return code.toUpperCase().slice(0, 12);
}

/** Nome di un tasto per le scritte HTML sotto lo schermo (frecce come simboli). */
export function hintKey(code: string): string {
  const arrows: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
  if (arrows[code]) return arrows[code];
  if (code === 'Space') return 'Spazio';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  const label = keyLabel(code);
  return label.charAt(0) + label.slice(1).toLowerCase();
}

/** Testi dei suggerimenti sotto lo schermo; con i tasti predefiniti restano quelli di sempre. */
export function keyHintText(b: Readonly<KeyBindings>): { move: string; jump: string; pause: string } {
  const same = (a: BindableAction) => b[a].join(',') === DEFAULT_BINDINGS[a].join(',');
  const moveDefault = same('left') && same('right') && same('up') && same('down');
  return {
    move: moveDefault ? 'Frecce/WASD' : (['left', 'right', 'up', 'down'] as const).map((a) => hintKey(b[a][0])).join(' '),
    jump: same('jump') ? 'Z/Spazio' : b.jump.slice(0, 2).map(hintKey).join('/'),
    pause: `Esc/${hintKey(b.pause[0])}`,
  };
}

/** I primi tasti di un'azione, per il menu. */
export function bindingSummary(codes: readonly string[], max = 2): string {
  return codes.slice(0, max).map(keyLabel).join(' / ');
}

export function loadBindings(storage: Pick<Storage, 'getItem'> | null = safeStorage()): KeyBindings {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? sanitizeBindings(JSON.parse(raw)) : cloneBindings(DEFAULT_BINDINGS);
  } catch {
    return cloneBindings(DEFAULT_BINDINGS);
  }
}

export function saveBindings(b: Readonly<KeyBindings>, storage: Pick<Storage, 'setItem' | 'removeItem'> | null = safeStorage()): void {
  try {
    const isDefault = BINDABLE_ACTIONS.every((a) => b[a].join(',') === DEFAULT_BINDINGS[a].join(','));
    if (isDefault) storage?.removeItem(STORAGE_KEY);
    else storage?.setItem(STORAGE_KEY, JSON.stringify(b));
  } catch {
    // Senza memoria del browser i tasti valgono solo per questa partita.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Riduci lampi e scossoni
// ---------------------------------------------------------------------------

/** Stato letto da camera e disegno (un solo valore per tutto il gioco). */
export const accessibility = { reduceFlashes: false };

/** Chiama `cb` quando cambia la preferenza «riduci movimento» del sistema (se il browser la segnala). */
export function onSystemReducedMotionChange(cb: () => void): void {
  try {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', cb);
  } catch {
    // Browser senza media query: vale la scelta fatta all'avvio.
  }
}

/** Preferenza del sistema operativo («riduci movimento»), se il browser la conosce. */
export function systemPrefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Lampeggio a due colori: normalmente alterna ogni `period` frame; con «riduci lampi» resta acceso
 * fisso (si vede lo stesso che l'effetto è attivo, ma senza sfarfallio).
 */
export function strobeOn(tick: number, period = 2): boolean {
  return accessibility.reduceFlashes || Math.floor(tick / period) % 2 === 0;
}

/**
 * Come `strobeOn`, con un ciclo di `cycle` frame di cui i primi `onFrames` accesi
 * (`blinkOn(tick, 6, 3)` vale `tick % 6 < 3`). Con «riduci lampi» resta acceso.
 */
export function blinkOn(tick: number, cycle: number, onFrames: number): boolean {
  return accessibility.reduceFlashes || ((tick % cycle) + cycle) % cycle < onFrames;
}

/**
 * Sagoma bianca di un boss appena colpito, ogni 2 frame. Al contrario di `strobeOn`, con
 * «riduci lampi» resta spenta: lo stato tranquillo è lo sprite normale, non il bianco pieno.
 */
export function hitFlashOn(hurtTimer: number, tick: number): boolean {
  return hurtTimer > 0 && !accessibility.reduceFlashes && Math.floor(tick / 2) % 2 === 0;
}
