/**
 * Schermata TASTI (dalle Opzioni): si sceglie un'azione, si preme Invio e poi il tasto nuovo.
 * Qui c'è solo la logica pura; il disegno è in gfx/controlsArt.ts e il collegamento in main.ts.
 */
import {
  ACTION_LABELS,
  BINDABLE_ACTIONS,
  BindableAction,
  DEFAULT_BINDINGS,
  KeyBindings,
  cloneBindings,
  keyLabel,
  rebind,
} from './accessibility';

export const CONTROLS_ROWS = [...BINDABLE_ACTIONS, 'reset', 'back'] as const;
export type ControlsRow = (typeof CONTROLS_ROWS)[number];

/** Posizione delle righe (coordinate dello schermo di gioco). */
export const CONTROLS_LAYOUT = { top: 58, step: 16, left: 46, right: 378 } as const;

export interface ControlsState {
  selectedIndex: number;
  /** Azione che aspetta il tasto nuovo, o null. */
  capturing: BindableAction | null;
  /** Riga di avviso sotto l'elenco (solo caratteri del font piccolo). */
  message: string;
  messageTone: 'ok' | 'warn';
  messageTimer: number;
}

export function createControlsState(): ControlsState {
  return { selectedIndex: 0, capturing: null, message: '', messageTone: 'ok', messageTimer: 0 };
}

/** Riga sotto un tocco a quota `py`, o -1. */
export function controlsRowAt(px: number, py: number): number {
  if (px < CONTROLS_LAYOUT.left || px > CONTROLS_LAYOUT.right) return -1;
  const i = Math.floor((py - CONTROLS_LAYOUT.top + 10) / CONTROLS_LAYOUT.step);
  return i >= 0 && i < CONTROLS_ROWS.length ? i : -1;
}

function say(state: ControlsState, message: string, tone: 'ok' | 'warn'): void {
  state.message = message;
  state.messageTone = tone;
  state.messageTimer = 180;
}

/** Frecce su e giù nell'elenco (non mentre si aspetta un tasto). */
export function moveControls(state: ControlsState, dir: 1 | -1): void {
  if (state.capturing) return;
  const n = CONTROLS_ROWS.length;
  state.selectedIndex = (state.selectedIndex + dir + n) % n;
}

export type ControlsActivation = 'capture' | 'reset' | 'back';

/** Invio (o tocco sulla riga già scelta) sulla riga scelta. */
export function activateControlsRow(state: ControlsState): { kind: ControlsActivation; bindings?: KeyBindings } {
  const row = CONTROLS_ROWS[state.selectedIndex];
  if (row === 'back') return { kind: 'back' };
  if (row === 'reset') {
    say(state, 'TASTI PREDEFINITI RIPRISTINATI', 'ok');
    return { kind: 'reset', bindings: cloneBindings(DEFAULT_BINDINGS) };
  }
  state.capturing = row;
  state.message = '';
  state.messageTimer = 0;
  return { kind: 'capture' };
}

/**
 * Il tasto premuto mentre si aspettava: Esc annulla; un tasto riservato o l'ultimo tasto di un'altra
 * azione vengono rifiutati con un avviso. Ritorna i tasti nuovi, o null se non cambia niente.
 */
export function captureControlsKey(state: ControlsState, bindings: KeyBindings, code: string): KeyBindings | null {
  const action = state.capturing;
  if (!action) return null;
  state.capturing = null;
  if (code === 'Escape') {
    say(state, 'ANNULLATO', 'warn');
    return null;
  }
  const res = rebind(bindings, action, code);
  if (!res.ok) {
    if (res.reason === 'last-key' && res.action) {
      say(state, `${keyLabel(code)}: UNICO TASTO DI ${ACTION_LABELS[res.action]}`, 'warn');
    } else if (res.reason === 'reserved') {
      say(state, `${keyLabel(code)} SERVE GIA AD ALTRO NEL GIOCO`, 'warn');
    } else {
      say(state, 'TASTO NON VALIDO', 'warn');
    }
    return null;
  }
  say(
    state,
    res.movedFrom ? `TASTO ${keyLabel(code)} SPOSTATO DA ${ACTION_LABELS[res.movedFrom]} A ${ACTION_LABELS[action]}` : `${ACTION_LABELS[action]}: ${keyLabel(code)}`,
    'ok'
  );
  return res.bindings;
}

/** Un frame della schermata: fa scadere l'avviso. */
export function tickControls(state: ControlsState): void {
  if (state.messageTimer > 0) state.messageTimer--;
}
