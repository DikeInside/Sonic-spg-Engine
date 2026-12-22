/**
 * Sound Check: schermata delle Opzioni per ascoltare una per una tutte le
 * musiche e tutti gli effetti del gioco. Qui c'è solo la logica pura
 * (elenchi, nomi, navigazione, scorrimento); il disegno è in
 * gfx/soundCheckArt.ts e il collegamento in main.ts.
 */
import type { MusicTrack } from './audio';
import { STAGES } from './stages';

export type SoundCheckTab = 'music' | 'sfx';

export interface SoundCheckEntry {
  /** Chiave usata da SoundManager (traccia o effetto). */
  id: string;
  /** Nome leggibile, solo caratteri del font piccolo (A-Z 0-9 spazio * . : ! - +). */
  label: string;
}

export interface SoundCheckState {
  tab: SoundCheckTab;
  index: Record<SoundCheckTab, number>;
  scroll: Record<SoundCheckTab, number>;
  /** Ultimo effetto fatto suonare e quando (tick), per l'evidenziazione. */
  lastSfx: string | null;
  lastSfxTick: number;
}

/** Righe dell'elenco visibili insieme. */
export const SOUND_CHECK_VISIBLE = 10;

const SPECIAL_TRACK_LABELS: Record<string, string> = {
  title: 'SCHERMATA DEL TITOLO',
  select: 'DATA SELECT E MENU',
  boss: 'BOSS',
  special: 'SPECIAL STAGE',
  bonus: 'BONUS STAGE',
  super: 'SUPER SONIC',
  invincibility: 'INVINCIBILITA',
  drowning: 'ANNEGAMENTO',
  act_clear: 'FINE ATTO',
  game_over: 'GAME OVER',
  emerald: 'SMERALDO',
};

export function createSoundCheckState(): SoundCheckState {
  return { tab: 'music', index: { music: 0, sfx: 0 }, scroll: { music: 0, sfx: 0 }, lastSfx: null, lastSfxTick: -999 };
}

/** Riduce un testo ai caratteri che il font piccolo sa disegnare. */
export function fontSafe(text: string): string {
  return text
    .toUpperCase()
    .replace(/_/g, ' ')
    .replace(/[^A-Z0-9 *.:!+-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nome leggibile di una traccia: le zone che la usano, oppure il suo ruolo. */
export function musicLabel(track: string): string {
  const special = SPECIAL_TRACK_LABELS[track];
  if (special) return special;
  const stages = STAGES.filter((s) => s.music === track);
  if (stages.length === 0) return fontSafe(track);
  const zone = stages[0].zone;
  const acts = stages.filter((s) => s.zone === zone).map((s) => s.act);
  return fontSafe(`${zone} ${acts.join('-')}`);
}

/** Nome leggibile di un effetto: la sua chiave, senza trattini bassi. */
export function sfxLabel(key: string): string {
  return fontSafe(key);
}

export function buildMusicEntries(files: Readonly<Record<string, string>>): SoundCheckEntry[] {
  return Object.keys(files).map((id) => ({ id, label: musicLabel(id) }));
}

export function buildSfxEntries(files: Readonly<Record<string, string>>): SoundCheckEntry[] {
  return Object.keys(files)
    .map((id) => ({ id, label: sfxLabel(id) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Scorrimento che tiene visibile la riga selezionata. */
export function fitSoundCheckScroll(index: number, scroll: number, total: number, visible = SOUND_CHECK_VISIBLE): number {
  let s = scroll;
  if (index < s) s = index;
  if (index >= s + visible) s = index - visible + 1;
  return Math.max(0, Math.min(Math.max(0, total - visible), s));
}

/** Su/giù nell'elenco della scheda attiva, con ritorno all'inizio. */
export function moveSoundCheck(state: SoundCheckState, total: number, dir: 1 | -1): void {
  if (total <= 0) return;
  const t = state.tab;
  state.index[t] = (state.index[t] + dir + total) % total;
  state.scroll[t] = fitSoundCheckScroll(state.index[t], state.scroll[t], total);
}

/** Scorre di una pagina intera; la riga scelta resta dentro la parte visibile. */
export function pageSoundCheck(state: SoundCheckState, total: number, dir: 1 | -1): void {
  if (total <= 0) return;
  const t = state.tab;
  const maxScroll = Math.max(0, total - SOUND_CHECK_VISIBLE);
  state.scroll[t] = Math.max(0, Math.min(maxScroll, state.scroll[t] + dir * SOUND_CHECK_VISIBLE));
  const first = state.scroll[t];
  const last = Math.min(total - 1, first + SOUND_CHECK_VISIBLE - 1);
  state.index[t] = Math.max(first, Math.min(last, state.index[t] + dir * SOUND_CHECK_VISIBLE));
}

export function switchSoundCheckTab(state: SoundCheckState): void {
  state.tab = state.tab === 'music' ? 'sfx' : 'music';
}

/** Durata in `M:SS` (o `0.4S` sotto il secondo). */
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--';
  if (seconds < 1) return `${seconds.toFixed(1)}S`;
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Taglia un testo lungo con `..` per farlo stare in `maxChars` caratteri. */
export function clipText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(1, maxChars - 2))}..`;
}

/** Divide un testo in al massimo due righe da `maxChars`, andando a capo tra le parole. */
export function wrapTwoLines(text: string, maxChars: number): [string, string] {
  if (text.length <= maxChars) return [text, ''];
  let cut = text.lastIndexOf(' ', maxChars);
  if (cut <= 0) cut = maxChars;
  const first = text.slice(0, cut).trimEnd();
  return [first, clipText(text.slice(cut).trim(), maxChars)];
}

// --- Geometria condivisa da disegno e tocco (coordinate dello schermo 424x240) ---

export const SOUND_CHECK_LAYOUT = {
  list: { x: 10, y: 38, w: 262, h: 180 },
  tabs: [
    { tab: 'music' as SoundCheckTab, x: 16, y: 42, w: 122, h: 14 },
    { tab: 'sfx' as SoundCheckTab, x: 144, y: 42, w: 122, h: 14 },
  ],
  firstRowY: 67,
  rowStep: 15,
  /** Colonna di scorrimento: freccia su, barra, freccia giù. Tocco = una pagina. */
  scrollbar: { x: 258, y: 57, w: 12, h: 150 },
  panel: { x: 280, y: 38, w: 134, h: 180 },
  back: { x: 290, y: 196, w: 114, h: 15 },
};

export type SoundCheckHit =
  | { kind: 'tab'; tab: SoundCheckTab }
  | { kind: 'row'; index: number }
  | { kind: 'page'; dir: 1 | -1 }
  | { kind: 'back' }
  | null;

const inside = (px: number, py: number, r: { x: number; y: number; w: number; h: number }) =>
  px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;

/** Cursore della barra di scorrimento (coordinate dello schermo), null se tutto l'elenco è visibile. */
export function scrollThumb(total: number, scroll: number): { y: number; h: number } | null {
  if (total <= SOUND_CHECK_VISIBLE) return null;
  const S = SOUND_CHECK_LAYOUT.scrollbar;
  const trackY = S.y + 8;
  const trackH = S.h - 16;
  const h = Math.max(8, Math.round((trackH * SOUND_CHECK_VISIBLE) / total));
  const maxScroll = total - SOUND_CHECK_VISIBLE;
  const y = trackY + Math.round(((trackH - h) * Math.min(scroll, maxScroll)) / maxScroll);
  return { y, h };
}

/** Cosa c'è sotto un tocco/clic in (px, py). */
export function hitSoundCheck(state: SoundCheckState, total: number, px: number, py: number): SoundCheckHit {
  const L = SOUND_CHECK_LAYOUT;
  for (const t of L.tabs) if (inside(px, py, t)) return { kind: 'tab', tab: t.tab };
  if (inside(px, py, L.back)) return { kind: 'back' };
  if (inside(px, py, L.scrollbar)) {
    const thumb = scrollThumb(total, state.scroll[state.tab]);
    if (!thumb) return null;
    return { kind: 'page', dir: py < thumb.y + thumb.h / 2 ? -1 : 1 };
  }
  if (px >= L.list.x && px < L.scrollbar.x) {
    const row = Math.floor((py - (L.firstRowY - 11)) / L.rowStep);
    if (row >= 0 && row < SOUND_CHECK_VISIBLE) {
      const index = state.scroll[state.tab] + row;
      if (index < total) return { kind: 'row', index };
    }
  }
  return null;
}

// --- Collegamento con l'audio (interfaccia minima, per poterlo provare nei test) ---

export interface SoundCheckAudio {
  getTrack(): MusicTrack;
  playMusic(track: MusicTrack, restartIfSame?: boolean): void;
  stopMusic(clearPending?: boolean): void;
  play(name: string): void;
}

/** Musica da far partire allo sblocco dell'audio mentre si è nel Sound Check: nessuna, decide l'utente. */
export const SOUND_CHECK_UNLOCK_TRACK: MusicTrack = 'none';

/**
 * Enter o tocco sulla voce scelta: una traccia parte da capo (o si ferma se
 * stava già suonando), un effetto suona e la sua riga si illumina.
 */
export function playSoundCheckEntry(
  state: SoundCheckState,
  music: readonly SoundCheckEntry[],
  sfx: readonly SoundCheckEntry[],
  audio: SoundCheckAudio,
  tick: number,
): void {
  if (state.tab === 'music') {
    const e = music[state.index.music];
    if (!e) return;
    if (audio.getTrack() === e.id) audio.stopMusic(true);
    else audio.playMusic(e.id as MusicTrack, true);
  } else {
    const e = sfx[state.index.sfx];
    if (!e) return;
    audio.play(e.id);
    state.lastSfx = e.id;
    state.lastSfxTick = tick;
  }
}

/**
 * Uscita dal Sound Check: torna sempre la musica dei menu, anche dopo FERMA.
 * La traccia di prova si ferma subito: se la musica dei menu non è più in memoria
 * va riscaricata, e nel frattempo non deve continuare la prova.
 */
export function exitSoundCheck(audio: SoundCheckAudio): void {
  if (audio.getTrack() !== 'select') audio.stopMusic(true);
  audio.playMusic('select');
}
