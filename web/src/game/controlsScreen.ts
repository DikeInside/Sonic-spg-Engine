/**
 * Schermata TASTI (dalle Opzioni): si sceglie un'azione, si preme Invio e poi il tasto nuovo. Due pagine, che si
 * cambiano con sinistra e destra: i tasti dell'eroe e quelli di Tails per chi gioca in due sulla stessa tastiera.
 * Qui c'è solo la logica pura; il disegno è in gfx/controlsArt.ts e il collegamento in main.ts.
 */
import {
  ACTION_LABELS,
  BINDABLE_ACTIONS,
  BindableAction,
  DEFAULT_BINDINGS,
  DEFAULT_PLAYER2_KEYS,
  KeyBindings,
  PLAYER2_ACTIONS,
  Player2Action,
  Player2Keys,
  cloneBindings,
  clonePlayer2Keys,
  heroActionWithoutKeys,
  keyLabel,
  rebind,
  rebindPlayer2,
} from './accessibility';

export const CONTROLS_ROWS = [...BINDABLE_ACTIONS, 'reset', 'back'] as const;
export type ControlsRow = (typeof CONTROLS_ROWS)[number];
/** La pagina di Tails: accende la tastiera in due e sceglie i suoi tasti. */
export const PLAYER2_ROWS = ['enabled', ...PLAYER2_ACTIONS, 'reset', 'back'] as const;
export type Player2Row = (typeof PLAYER2_ROWS)[number];

export type ControlsPage = 'hero' | 'tails';

/** Le righe della pagina (sono 8 in tutte e due). */
export function controlsRows(page: ControlsPage): readonly (ControlsRow | Player2Row)[] {
  return page === 'hero' ? CONTROLS_ROWS : PLAYER2_ROWS;
}

/** Posizione delle righe e delle due linguette (coordinate dello schermo di gioco). */
export const CONTROLS_LAYOUT = { top: 65, step: 16, left: 46, right: 378, tabTop: 35, tabH: 13 } as const;

export interface ControlsState {
  page: ControlsPage;
  selectedIndex: number;
  /** Azione (dell'eroe o di Tails, secondo la pagina) che aspetta il tasto nuovo, o null. */
  capturing: BindableAction | null;
  /** Riga di avviso sotto l'elenco (solo caratteri del font piccolo). */
  message: string;
  messageTone: 'ok' | 'warn';
  messageTimer: number;
}

export function createControlsState(): ControlsState {
  return { page: 'hero', selectedIndex: 0, capturing: null, message: '', messageTone: 'ok', messageTimer: 0 };
}

/** Riga sotto un tocco a quota `py`, o -1. */
export function controlsRowAt(px: number, py: number): number {
  if (px < CONTROLS_LAYOUT.left || px > CONTROLS_LAYOUT.right) return -1;
  const i = Math.floor((py - CONTROLS_LAYOUT.top + 10) / CONTROLS_LAYOUT.step);
  return i >= 0 && i < CONTROLS_ROWS.length ? i : -1;
}

/** Linguetta sotto un tocco, o null. */
export function controlsTabAt(px: number, py: number): ControlsPage | null {
  const L = CONTROLS_LAYOUT;
  if (px < L.left || px > L.right || py < L.tabTop - 2 || py >= L.tabTop + L.tabH) return null;
  return px < (L.left + L.right) / 2 ? 'hero' : 'tails';
}

/** Cambia pagina (non mentre si aspetta un tasto); falso se è già quella. */
export function showControlsPage(state: ControlsState, page: ControlsPage): boolean {
  if (state.capturing || state.page === page) return false;
  state.page = page;
  state.selectedIndex = 0;
  state.message = '';
  state.messageTimer = 0;
  return true;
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
export function activateControlsRow(
  state: ControlsState,
  player2: Readonly<Player2Keys> = DEFAULT_PLAYER2_KEYS
): { kind: ControlsActivation; bindings?: KeyBindings; player2?: Player2Keys } {
  const row = CONTROLS_ROWS[state.selectedIndex];
  if (row === 'back') return { kind: 'back' };
  if (row === 'reset') {
    const bindings = cloneBindings(DEFAULT_BINDINGS);
    // I tasti di Tails scelti accanto ad altri dell'eroe possono urtare quelli di serie: allora tornano di serie anche loro
    if (player2.enabled && heroActionWithoutKeys(bindings, player2)) {
      say(state, 'TASTI DI SERIE, ANCHE QUELLI DI TAILS', 'ok');
      return { kind: 'reset', bindings, player2: { enabled: true, keys: { ...DEFAULT_PLAYER2_KEYS.keys } } };
    }
    say(state, 'TASTI PREDEFINITI RIPRISTINATI', 'ok');
    return { kind: 'reset', bindings };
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
export function captureControlsKey(
  state: ControlsState,
  bindings: KeyBindings,
  code: string,
  player2?: Readonly<Player2Keys>
): KeyBindings | null {
  const action = state.capturing;
  if (!action) return null;
  state.capturing = null;
  if (code === 'Escape') {
    say(state, 'ANNULLATO', 'warn');
    return null;
  }
  const res = rebind(bindings, action, code, player2);
  if (!res.ok) {
    if (res.reason === 'last-key' && res.action) {
      say(state, `${keyLabel(code)}: UNICO TASTO DI ${ACTION_LABELS[res.action]}`, 'warn');
    } else if (res.reason === 'player2-keys' && res.action) {
      say(state, `${ACTION_LABELS[res.action]}: RESTANO SOLO TASTI DI TAILS`, 'warn');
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

/** Accende o spegne la tastiera in due; se l'eroe resterebbe senza tasti lo dice e non cambia niente. */
export function togglePlayer2(state: ControlsState, player2: Readonly<Player2Keys>, hero: Readonly<KeyBindings>): Player2Keys | null {
  const next = clonePlayer2Keys(player2);
  next.enabled = !player2.enabled;
  const blocked = next.enabled ? heroActionWithoutKeys(hero, next) : null;
  if (blocked) {
    say(state, `EROE SENZA TASTI PER ${ACTION_LABELS[blocked]}: CAMBIANE UNO`, 'warn');
    return null;
  }
  say(state, next.enabled ? 'IN DUO TAILS USA QUESTI TASTI' : 'LA TASTIERA TORNA TUTTA ALL EROE', 'ok');
  return next;
}

export type Player2Activation = 'capture' | 'toggle' | 'reset' | 'back';

/** Invio (o tocco sulla riga già scelta) nella pagina di Tails; `player2` c'è se i suoi tasti cambiano. */
export function activatePlayer2Row(
  state: ControlsState,
  player2: Readonly<Player2Keys>,
  hero: Readonly<KeyBindings>
): { kind: Player2Activation; player2?: Player2Keys } {
  const row = PLAYER2_ROWS[state.selectedIndex];
  if (row === 'back') return { kind: 'back' };
  if (row === 'enabled') return { kind: 'toggle', player2: togglePlayer2(state, player2, hero) ?? undefined };
  if (row === 'reset') {
    const next: Player2Keys = { enabled: player2.enabled, keys: { ...DEFAULT_PLAYER2_KEYS.keys } };
    if (next.enabled && heroActionWithoutKeys(hero, next)) next.enabled = false;
    say(state, 'TASTI DI TAILS RIPRISTINATI', 'ok');
    return { kind: 'reset', player2: next };
  }
  state.capturing = row;
  state.message = '';
  state.messageTimer = 0;
  return { kind: 'capture' };
}

/** Come `captureControlsKey`, per un'azione di Tails. */
export function capturePlayer2Key(
  state: ControlsState,
  player2: Readonly<Player2Keys>,
  hero: Readonly<KeyBindings>,
  code: string
): Player2Keys | null {
  const action = state.capturing as Player2Action | null;
  if (!action) return null;
  state.capturing = null;
  if (code === 'Escape') {
    say(state, 'ANNULLATO', 'warn');
    return null;
  }
  const res = rebindPlayer2(player2, hero, action, code);
  if (!res.ok) {
    if (res.reason === 'hero-last-key' && res.action) {
      say(state, `${keyLabel(code)}: UNICO TASTO DELL EROE PER ${ACTION_LABELS[res.action]}`, 'warn');
    } else if (res.reason === 'reserved') {
      say(state, `${keyLabel(code)} SERVE GIA AD ALTRO NEL GIOCO`, 'warn');
    } else {
      say(state, 'TASTO NON VALIDO', 'warn');
    }
    return null;
  }
  say(
    state,
    res.swappedWith ? `${ACTION_LABELS[action]} E ${ACTION_LABELS[res.swappedWith]} SI SCAMBIANO IL TASTO` : `TAILS ${ACTION_LABELS[action]}: ${keyLabel(code)}`,
    'ok'
  );
  return res.player2;
}

/** Un frame della schermata: fa scadere l'avviso. */
export function tickControls(state: ControlsState): void {
  if (state.messageTimer > 0) state.messageTimer--;
}
