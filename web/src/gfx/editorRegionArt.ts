/**
 * Disegno dello strumento Selezione dell'Editor: riquadro che si sta tracciando,
 * zona scelta, anteprima della zona o dell'oggetto mentre si trascinano.
 * Coordinate del mondo convertite con la camera (camX, camY).
 */
import { TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import type { RegionClip, TileRect } from '../game/editorRegion';

const FONT = 'bold 8px "Courier New", monospace';

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
  ctx.font = FONT;
  const w = Math.ceil(ctx.measureText(text).width) + 6;
  ctx.fillStyle = 'rgba(6, 12, 28, 0.88)';
  ctx.fillRect(x, y - 9, w, 11);
  ctx.fillStyle = color;
  ctx.fillText(text, x + 3, y);
}

/** Riquadro in tracciamento (dall'angolo di partenza al tile sotto il puntatore). */
export function drawMarquee(ctx: CanvasRenderingContext2D, r: TileRect, camX: number, camY: number): void {
  const x = r.tx * TILE_SIZE - camX;
  const y = r.ty * TILE_SIZE - camY;
  const w = r.w * TILE_SIZE;
  const h = r.h * TILE_SIZE;
  ctx.save();
  ctx.fillStyle = 'rgba(64, 200, 255, 0.16)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#40c8ff';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 2]);
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
  label(ctx, `${r.w}×${r.h}`, x + 2, y + 11, '#40c8ff');
}

/** Zona scelta: bordo tratteggiato che scorre ("formiche in marcia") e misura. */
export function drawRegionFrame(
  ctx: CanvasRenderingContext2D,
  r: TileRect,
  camX: number,
  camY: number,
  tick: number,
  hint: string,
): void {
  const x = r.tx * TILE_SIZE - camX;
  const y = r.ty * TILE_SIZE - camY;
  const w = r.w * TILE_SIZE;
  const h = r.h * TILE_SIZE;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 216, 32, 0.08)';
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#081820';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.strokeStyle = '#ffd820';
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -Math.floor(tick / 3) % 8;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
  label(ctx, `${r.w}×${r.h}${hint ? ` ${hint}` : ''}`, x + 2, y - 3 < 12 ? y + h + 11 : y - 3, '#ffd820');
}

/**
 * Anteprima di una copia (zona da spostare o da incollare) con l'angolo in (tx, ty):
 * tile pieni semitrasparenti, oggetti come puntini, loop come cerchi.
 */
export function drawClipGhost(
  ctx: CanvasRenderingContext2D,
  clip: RegionClip,
  tx: number,
  ty: number,
  camX: number,
  camY: number,
  xKeys: ReadonlyMap<string, { xKey: string; yKey: string | null }>,
  fieldHeight: number,
): void {
  const ox = tx * TILE_SIZE - camX;
  const oy = ty * TILE_SIZE - camY;
  ctx.save();
  const drawLayer = (grid: readonly number[] | undefined, color: string) => {
    if (!grid) return;
    ctx.fillStyle = color;
    for (let y = 0; y < clip.h; y++) {
      for (let x = 0; x < clip.w; x++) {
        if (grid[y * clip.w + x] !== TILE.EMPTY) {
          ctx.fillRect(ox + x * TILE_SIZE, oy + y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }
  };
  drawLayer(clip.solid, 'rgba(255, 236, 140, 0.42)');
  drawLayer(clip.planeA, 'rgba(64, 208, 255, 0.38)');
  drawLayer(clip.planeB, 'rgba(196, 132, 255, 0.38)');
  drawLayer(clip.fg, 'rgba(96, 240, 160, 0.32)');
  if (clip.switchers && clip.switchers.length > 0) {
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    for (const sw of clip.switchers) {
      ctx.strokeRect(ox + Math.round(sw.x) + 0.5, oy + Math.round(sw.y) + 0.5, Math.max(2, sw.w - 1), Math.max(2, sw.h - 1));
    }
    ctx.setLineDash([]);
  }
  for (const [list, items] of Object.entries(clip.objects)) {
    const meta = xKeys.get(list);
    if (!meta) continue;
    // Anelli in oro, nemici in rosso, il resto in bianco: si riconosce cosa si sta spostando.
    ctx.fillStyle = list === 'rings' ? '#ffd820' : list === 'enemies' || list === 'pluginBadniks' ? '#ff6070' : '#ffffff';
    for (const o of items) {
      const px = ox + Math.round(o[meta.xKey] as number);
      if (meta.yKey) {
        const py = oy + Math.round(o[meta.yKey] as number);
        ctx.fillRect(px - 2, py - 2, 4, 4);
      } else {
        ctx.fillRect(px, oy, 1, Math.min(fieldHeight, clip.h * TILE_SIZE));
      }
    }
  }
  ctx.strokeStyle = '#ffd820';
  for (const l of clip.loops) {
    // Stessa geometria di TerrainMap.stampLoop: centro sulla colonna centerTx, raggio interno (r-1) tile.
    const rIn = (l.radiusTiles - 1) * TILE_SIZE;
    const lcx = ox + l.centerTx * TILE_SIZE;
    const lcy = oy + l.bottomFloorTy * TILE_SIZE - rIn;
    ctx.beginPath();
    ctx.arc(lcx, lcy, rIn, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lcx, lcy, rIn + 34, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.setLineDash([2, 2]);
  ctx.strokeRect(ox + 0.5, oy + 0.5, clip.w * TILE_SIZE - 1, clip.h * TILE_SIZE - 1);
  ctx.restore();
}

/** Oggetto trascinato: cornice nella nuova posizione e filo dalla vecchia. */
export function drawObjectGhost(
  ctx: CanvasRenderingContext2D,
  b: { x: number; y: number; w: number; h: number },
  dx: number,
  dy: number,
  camX: number,
  camY: number,
): void {
  const x0 = Math.floor(b.x - camX);
  const y0 = Math.floor(b.y - camY);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.moveTo(x0 + b.w / 2, y0 + b.h / 2);
  ctx.lineTo(x0 + dx + b.w / 2, y0 + dy + b.h / 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 216, 32, 0.22)';
  ctx.fillRect(x0 + dx, y0 + dy, Math.round(b.w), Math.round(b.h));
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd820';
  ctx.strokeRect(x0 + dx + 0.5, y0 + dy + 0.5, Math.round(b.w) - 1, Math.round(b.h) - 1);
  ctx.restore();
  label(ctx, `${dx >= 0 ? '+' : ''}${dx} ${dy >= 0 ? '+' : ''}${dy}`, x0 + dx, y0 + dy - 3, '#ffd820');
}

/** Maniglia di una colonna anti-G (strumento Selezione): striscia centrale da cui si trascina. */
export function drawGravityHandle(ctx: CanvasRenderingContext2D, sx: number, half: number, h: number, tick: number): void {
  const x = Math.round(sx);
  ctx.save();
  ctx.fillStyle = 'rgba(160, 120, 255, 0.16)';
  ctx.fillRect(x - half, 0, half * 2, h);
  ctx.strokeStyle = 'rgba(200, 170, 255, 0.75)';
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -(Math.floor(tick / 3) % 8);
  ctx.beginPath();
  ctx.moveTo(x + 0.5, 0);
  ctx.lineTo(x + 0.5, h);
  ctx.stroke();
  ctx.restore();
  // Sotto il riquadro EDITOR [..] TX TY in alto a sinistra, così non lo copre.
  label(ctx, '<> ANTI-G', x - 22, 40, '#c8aaff');
}
