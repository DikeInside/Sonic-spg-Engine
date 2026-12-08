import { SCREEN_WIDTH } from '../engine/constants';
import { MusicTrack, ONE_SHOT_TRACKS } from '../game/audio';
import {
  SOUND_CHECK_LAYOUT as L,
  SOUND_CHECK_VISIBLE,
  SoundCheckEntry,
  SoundCheckState,
  clipText,
  formatDuration,
  scrollThumb,
  wrapTwoLines,
} from '../game/soundCheck';
import { SpriteAtlas } from './pixelAtlas';

/** Tutto ciò che il disegno del Sound Check deve sapere, già letto dal SoundManager. */
export interface SoundCheckView {
  state: SoundCheckState;
  music: SoundCheckEntry[];
  sfx: SoundCheckEntry[];
  /** Traccia in riproduzione, null se c'è silenzio. */
  playingTrack: string | null;
  trackStatus: (id: string) => 'ready' | 'loading' | 'none';
  trackDuration: (id: string) => number | null;
  sfxDuration: (id: string) => number | null;
  /** Spettro dell'uscita audio, 0–255 per colonna. */
  levels: Uint8Array;
  audioActive: boolean;
  muted: boolean;
}

const YELLOW = '#ffd820';
const PALE = '#d0e2ff';
const DIM = '#7890c0';
const GREEN = '#80ff98';

function frame(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }): void {
  ctx.fillStyle = 'rgba(6, 14, 42, 0.92)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 2;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
}

/** Piccolo triangolo pieno, in pixel. */
function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, up: boolean, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const w = up ? 1 + i * 2 : 7 - i * 2;
    ctx.fillRect(x - Math.floor(w / 2), y + i, w, 1);
  }
}

/** Tre barrette che saltano: la traccia sta suonando. */
function playingBars(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  ctx.fillStyle = GREEN;
  for (let b = 0; b < 3; b++) {
    const h = 2 + ((Math.floor(tick / 4) + b * 3) % 5);
    ctx.fillRect(x + b * 3, y + 7 - h, 2, h);
  }
}

function drawTabs(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, view: SoundCheckView): void {
  for (const t of L.tabs) {
    const active = view.state.tab === t.tab;
    ctx.fillStyle = active ? '#2858c8' : '#0c1c4c';
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeStyle = active ? YELLOW : '#304888';
    ctx.lineWidth = 1;
    ctx.strokeRect(t.x + 0.5, t.y + 0.5, t.w - 1, t.h - 1);
    const count = t.tab === 'music' ? view.music.length : view.sfx.length;
    const label = `${t.tab === 'music' ? 'MUSICA' : 'EFFETTI'} ${count}`;
    atlas.drawSmallText(ctx, label, t.x + t.w / 2, t.y + 4, active ? YELLOW : DIM, 'center');
  }
}

function drawList(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number, view: SoundCheckView): void {
  const { state } = view;
  const entries = state.tab === 'music' ? view.music : view.sfx;
  const selected = state.index[state.tab];
  const scroll = state.scroll[state.tab];
  const ringFrame = Math.floor(tick / 6) % 4;
  for (let row = 0; row < SOUND_CHECK_VISIBLE; row++) {
    const i = scroll + row;
    const e = entries[i];
    if (!e) break;
    const y = L.firstRowY + row * L.rowStep;
    const active = i === selected;
    const justPlayed = state.tab === 'sfx' && state.lastSfx === e.id && tick - state.lastSfxTick < 18;
    if (active || justPlayed) {
      ctx.fillStyle = justPlayed ? 'rgba(80, 230, 140, 0.30)' : 'rgba(40, 100, 230, 0.40)';
      ctx.fillRect(L.list.x + 4, y - 9, L.scrollbar.x - L.list.x - 6, 14);
    }
    if (active) atlas.draw(ctx, 'spr_ring', ringFrame, L.list.x + 13, y - 3);
    atlas.drawSmallText(ctx, clipText(e.label, 26), L.list.x + 24, y - 6, active ? YELLOW : PALE, 'left');

    const rightX = L.scrollbar.x - 16;
    if (state.tab === 'music') {
      const status = view.playingTrack === e.id ? 'playing' : view.trackStatus(e.id);
      if (status === 'playing') {
        playingBars(ctx, rightX, y - 8, tick);
      } else if (status === 'loading') {
        if (Math.floor(tick / 10) % 2 === 0) atlas.drawSmallText(ctx, '..', rightX + 7, y - 6, YELLOW, 'right');
      } else if (status === 'ready') {
        ctx.fillStyle = '#40d0ff';
        ctx.fillRect(rightX + 3, y - 4, 3, 3);
      }
    }
  }

  // Colonna di scorrimento: freccia su, barra, freccia giù (al tocco: una pagina).
  const S = L.scrollbar;
  const total = entries.length;
  const thumb = scrollThumb(total, scroll);
  const ax = S.x + Math.floor(S.w / 2);
  ctx.fillStyle = '#182858';
  ctx.fillRect(ax - 1, S.y + 8, 3, S.h - 16);
  if (thumb) {
    ctx.fillStyle = YELLOW;
    ctx.fillRect(ax - 1, thumb.y, 3, thumb.h);
    arrow(ctx, ax, S.y + 1, true, scroll > 0 ? YELLOW : '#304888');
    arrow(ctx, ax, S.y + S.h - 5, false, scroll + SOUND_CHECK_VISIBLE < total ? YELLOW : '#304888');
  }
}

function drawInfoPanel(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number, view: SoundCheckView): void {
  const P = L.panel;
  frame(ctx, P);
  const x = P.x + 7;
  const cx = P.x + P.w / 2;
  const { state } = view;
  const entries = state.tab === 'music' ? view.music : view.sfx;
  const e = entries[state.index[state.tab]];
  const maxChars = 17;

  atlas.drawSmallText(ctx, state.tab === 'music' ? 'TRACCIA' : 'EFFETTO', x, P.y + 6, DIM, 'left');
  if (e) {
    const [l1, l2] = wrapTwoLines(e.label, maxChars);
    atlas.drawSmallText(ctx, l1, x, P.y + 16, YELLOW, 'left');
    if (l2) atlas.drawSmallText(ctx, l2, x, P.y + 25, YELLOW, 'left');
    if (state.tab === 'music') {
      const st = view.trackStatus(e.id);
      const dur = view.trackDuration(e.id);
      const durText = st === 'ready' ? formatDuration(dur) : st === 'loading' ? 'CARICO..' : 'DA CARICARE';
      atlas.drawSmallText(ctx, `DURATA ${durText}`, x, P.y + 37, PALE, 'left');
      atlas.drawSmallText(ctx, ONE_SHOT_TRACKS.has(e.id as MusicTrack) ? 'SUONA UNA VOLTA' : 'IN LOOP', x, P.y + 47, PALE, 'left');
    } else {
      atlas.drawSmallText(ctx, `DURATA ${formatDuration(view.sfxDuration(e.id))}`, x, P.y + 37, PALE, 'left');
    }
  }

  // Cosa sta suonando adesso (nome su due righe, come sopra).
  ctx.fillStyle = '#3858a8';
  ctx.fillRect(P.x + 6, P.y + 59, P.w - 12, 1);
  atlas.drawSmallText(ctx, 'ORA SUONA', x, P.y + 64, DIM, 'left');
  const playing = view.playingTrack ? view.music.find((m) => m.id === view.playingTrack) : undefined;
  if (playing) {
    const [p1, p2] = wrapTwoLines(playing.label, maxChars);
    atlas.drawSmallText(ctx, p1, x, P.y + 74, GREEN, 'left');
    if (p2) atlas.drawSmallText(ctx, p2, x, P.y + 83, GREEN, 'left');
  } else {
    atlas.drawSmallText(ctx, 'SILENZIO', x, P.y + 74, PALE, 'left');
  }

  // Spettro dell'uscita: musica ed effetti insieme, colonne centrate nel riquadro.
  const bx = P.x + 8;
  const by = P.y + 96;
  const bw = P.w - 16;
  const bh = L.back.y - 5 - by;
  ctx.fillStyle = '#060c24';
  ctx.fillRect(bx, by, bw, bh);
  const cols = view.levels.length;
  const colW = Math.floor((bw - 4) / cols);
  const left = bx + Math.floor((bw - cols * colW) / 2) + 1;
  const maxSegs = Math.floor((bh - 4) / 4);
  for (let i = 0; i < cols; i++) {
    const segs = Math.round((view.levels[i] / 255) * maxSegs);
    for (let s = 0; s < maxSegs; s++) {
      const lit = s < segs;
      const hot = s >= maxSegs * 0.8;
      const warm = s >= maxSegs * 0.6;
      ctx.fillStyle = lit ? (hot ? '#ff5040' : warm ? YELLOW : GREEN) : hot ? '#2a1830' : warm ? '#262a30' : '#14284a';
      ctx.fillRect(left + i * colW, by + bh - 5 - s * 4, colW - 2, 3);
    }
  }
  if (!view.audioActive || view.muted) {
    ctx.fillStyle = 'rgba(6, 12, 36, 0.85)';
    ctx.fillRect(bx, by, bw, bh);
    const lines = view.muted ? ['AUDIO MUTO', 'PREMI M'] : ['AUDIO SPENTO', 'TOCCA O PREMI', 'UN TASTO'];
    lines.forEach((t, i) => atlas.drawSmallText(ctx, t, cx, by + bh / 2 - 14 + i * 11, Math.floor(tick / 20) % 2 ? YELLOW : PALE, 'center'));
  }

  // Pulsante per uscire (serve sul touch).
  const B = L.back;
  ctx.fillStyle = '#0c1c4c';
  ctx.fillRect(B.x, B.y, B.w, B.h);
  ctx.strokeStyle = '#304888';
  ctx.lineWidth = 1;
  ctx.strokeRect(B.x + 0.5, B.y + 0.5, B.w - 1, B.h - 1);
  atlas.drawSmallText(ctx, 'INDIETRO', B.x + B.w / 2, B.y + 4, PALE, 'center');
}

/** Pannelli del Sound Check (lo sfondo e il titolo li disegna il renderer). */
export function drawSoundCheck(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number, view: SoundCheckView): void {
  frame(ctx, L.list);
  drawTabs(ctx, atlas, view);
  drawList(ctx, atlas, tick, view);
  drawInfoPanel(ctx, atlas, tick, view);
  const hint1 = 'SU GIU O TOCCO: SCEGLI * SINISTRA DESTRA: CAMBI ELENCO';
  const hint2 = 'ENTER O SECONDO TOCCO: SUONI O FERMI * ESC O INDIETRO: ESCI';
  atlas.drawSmallText(ctx, hint1, SCREEN_WIDTH / 2, 222, '#a8c8f8', 'center');
  atlas.drawSmallText(ctx, hint2, SCREEN_WIDTH / 2, 231, '#a8c8f8', 'center');
}
