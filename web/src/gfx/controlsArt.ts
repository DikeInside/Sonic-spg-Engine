import { SCREEN_WIDTH } from '../engine/constants';
import { ACTION_LABELS, KeyBindings, bindingSummary } from '../game/accessibility';
import { CONTROLS_LAYOUT as L, CONTROLS_ROWS, ControlsState } from '../game/controlsScreen';
import { SpriteAtlas } from './pixelAtlas';

const YELLOW = '#ffd820';
const PALE = '#d0e2ff';
const DIM = '#7890c0';
const GREEN = '#80ff98';
const ORANGE = '#ffa040';

/** Larghezza in pixel di una scritta col font piccolo (7 px per lettera, 5 per lo spazio). */
function smallTextWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += ch === ' ' ? 5 : 7;
  return text.length > 0 && !text.endsWith(' ') ? w - 1 : w;
}

/** Spazio per i tasti a destra del nome dell'azione più lungo («SINISTRA»). */
const VALUE_MAX_W = 200;

/** I primi due tasti dell'azione; se i nomi sono lunghi, solo il primo (la scritta non copre l'etichetta). */
function fitSummary(codes: readonly string[]): string {
  const two = bindingSummary(codes, 2);
  return smallTextWidth(two) <= VALUE_MAX_W ? two : bindingSummary(codes, 1);
}

/** Schermata TASTI: un'azione per riga, con i primi tasti assegnati. */
export function drawControls(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  tick: number,
  state: ControlsState,
  bindings: KeyBindings
): void {
  const cx = Math.floor(SCREEN_WIDTH / 2);
  const panelTop = L.top - 16;
  const panelH = CONTROLS_ROWS.length * L.step + 22;
  ctx.fillStyle = 'rgba(6, 14, 42, 0.92)';
  ctx.fillRect(L.left, panelTop, L.right - L.left, panelH);
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 2;
  ctx.strokeRect(L.left, panelTop, L.right - L.left, panelH);

  const ringFrame = Math.floor(tick / 6) % 4;
  CONTROLS_ROWS.forEach((row, i) => {
    const y = L.top + i * L.step;
    const active = i === state.selectedIndex;
    if (active) {
      ctx.fillStyle = state.capturing ? 'rgba(230, 140, 40, 0.32)' : 'rgba(40, 100, 230, 0.35)';
      ctx.fillRect(L.left + 6, y - 10, L.right - L.left - 12, 15);
      atlas.draw(ctx, 'spr_ring', ringFrame, L.left + 18, y - 3);
    }
    const labelColor = active ? YELLOW : PALE;
    if (row === 'reset') {
      atlas.drawSmallText(ctx, 'RIPRISTINA I TASTI PREDEFINITI', L.left + 34, y - 6, labelColor, 'left');
      return;
    }
    if (row === 'back') {
      atlas.drawSmallText(ctx, 'TORNA ALLE OPZIONI', L.left + 34, y - 6, labelColor, 'left');
      return;
    }
    atlas.drawSmallText(ctx, ACTION_LABELS[row], L.left + 34, y - 6, labelColor, 'left');
    const waiting = state.capturing === row;
    // Nessun lampeggio: mentre aspetta il tasto la riga resta arancione fissa.
    const value = waiting ? 'PREMI UN TASTO DELLA TASTIERA' : fitSummary(bindings[row]);
    atlas.drawSmallText(ctx, value, L.right - 12, y - 6, waiting ? ORANGE : active ? GREEN : '#a8c8f8', 'right');
  });

  const msgY = panelTop + panelH + 8;
  if (state.messageTimer > 0 && state.message) {
    atlas.drawSmallText(ctx, state.message, cx, msgY, state.messageTone === 'warn' ? ORANGE : GREEN, 'center');
  } else if (state.capturing) {
    atlas.drawSmallText(ctx, 'ESC O START DEL GAMEPAD ANNULLA', cx, msgY, DIM, 'center');
  }
  atlas.drawSmallText(ctx, 'SU/GIU SCEGLI * INVIO CAMBIA TASTO * ESC TORNA', cx, 222, '#a8c8f8', 'center');
  atlas.drawSmallText(ctx, 'INVIO ED ESC FUNZIONANO SEMPRE NEI MENU', cx, 231, DIM, 'center');
}
