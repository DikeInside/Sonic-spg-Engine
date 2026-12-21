import { SCREEN_WIDTH } from '../engine/constants';
import {
  LevelObjects,
  PluginBadnikObj,
  PluginGimmickObj,
  ensurePluginBadnik,
  ensurePluginGimmick,
} from '../game/objects';
import { getBadnikPlugin, getGimmickPlugin } from '../game/plugins';
import type { PluginDrawLayer } from '../game/plugins';

/**
 * Disegno di badnik e gimmick dei plugin: usa `draw` del plugin; se manca, o se il plugin non è
 * registrato (livello fatto con un plugin che qui non c'è), mostra un segnaposto riconoscibile.
 * Un `draw` che lancia un errore non ferma il gioco: si passa al segnaposto.
 */

const brokenDraw = new Set<string>();

function safeDraw(id: string, ctx: CanvasRenderingContext2D, draw: () => void): boolean {
  if (brokenDraw.has(id)) return false;
  ctx.save();
  try {
    draw();
    return true;
  } catch (err) {
    brokenDraw.add(id);
    console.error(`[plugin] disegno di "${id}" non riuscito, uso il segnaposto:`, err);
    return false;
  } finally {
    ctx.restore();
  }
}

/** Rombo con punto interrogativo: badnik (magenta) o gimmick (ciano) senza disegno. */
export function drawPluginPlaceholder(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radius: number,
  variant: 'badnik' | 'gimmick',
  missing: boolean
): void {
  const r = Math.max(6, Math.min(24, Math.round(radius)));
  ctx.save();
  ctx.globalAlpha = missing ? 0.6 : 1;
  ctx.fillStyle = variant === 'badnik' ? '#c026d3' : '#0891b2';
  ctx.strokeStyle = '#0b1640';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy - r);
  ctx.lineTo(sx + r, sy);
  ctx.lineTo(sx, sy + r);
  ctx.lineTo(sx - r, sy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', sx, sy + 1);
  ctx.restore();
}

export function drawPluginBadnik(ctx: CanvasRenderingContext2D, obj: PluginBadnikObj, camX: number, camY: number, tick: number, biome = 'emerald'): void {
  const plugin = getBadnikPlugin(obj.kind);
  const inst = plugin ? ensurePluginBadnik(obj) : null;
  if (inst && !inst.alive) return;
  const x = inst ? inst.x : obj.startX;
  const y = inst ? inst.y : obj.startY;
  const sx = Math.floor(x - camX);
  const sy = Math.floor(y - camY);
  if (sx < -80 || sx > SCREEN_WIDTH + 80) return;
  const drawn = plugin?.draw && inst ? safeDraw(`badnik:${obj.kind}`, ctx, () => plugin.draw!(ctx, inst, sx, sy, tick, biome)) : false;
  if (!drawn) drawPluginPlaceholder(ctx, sx, sy, plugin?.hitboxRadius ?? 12, 'badnik', !plugin);
}

/** Un gimmick dei plugin; con `front` la sua seconda parte, davanti all'eroe (`GimmickPlugin.drawFront`). */
export function drawPluginGimmick(
  ctx: CanvasRenderingContext2D,
  obj: PluginGimmickObj,
  camX: number,
  camY: number,
  tick: number,
  front = false,
  biome = 'emerald'
): void {
  const plugin = getGimmickPlugin(obj.kind);
  const inst = plugin ? ensurePluginGimmick(obj) : null;
  const x = inst ? inst.x : obj.startX;
  const y = inst ? inst.y : obj.startY;
  const sx = Math.floor(x - camX);
  const sy = Math.floor(y - camY);
  const span = inst?.drawSpan;
  const left = span && Number.isFinite(span.minX) ? Math.min(x, span.minX) : x;
  const right = span && Number.isFinite(span.maxX) ? Math.max(x, span.maxX) : x;
  if (right - camX < -120 || left - camX > SCREEN_WIDTH + 120) return;
  if (front) {
    if (plugin?.drawFront && inst) safeDraw(`gimmick-front:${obj.kind}`, ctx, () => plugin.drawFront!(ctx, inst, sx, sy, tick, biome));
    return;
  }
  const drawn = plugin?.draw && inst ? safeDraw(`gimmick:${obj.kind}`, ctx, () => plugin.draw!(ctx, inst, sx, sy, tick, biome)) : false;
  if (!drawn) drawPluginPlaceholder(ctx, sx, sy, plugin?.size ?? 12, 'gimmick', !plugin);
}

/**
 * I gimmick dei plugin di un livello di disegno: quelli dietro l'eroe vanno disegnati prima dei nemici, quelli davanti
 * dopo l'eroe (`GimmickPlugin.layer`). I gimmick di un plugin non registrato stanno dietro. Nel passo davanti si
 * disegna anche la seconda parte (`drawFront`) dei gimmick che la hanno.
 */
export function drawPluginGimmicks(
  ctx: CanvasRenderingContext2D,
  objects: LevelObjects,
  camX: number,
  camY: number,
  tick: number,
  layer: PluginDrawLayer = 'behind',
  biome = 'emerald'
): void {
  for (const g of objects.pluginGimmicks) {
    const plugin = getGimmickPlugin(g.kind);
    if ((plugin?.layer ?? 'behind') === layer) drawPluginGimmick(ctx, g, camX, camY, tick, false, biome);
    if (layer === 'front' && plugin?.drawFront) drawPluginGimmick(ctx, g, camX, camY, tick, true, biome);
  }
}

export function drawPluginBadniks(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, biome = 'emerald'): void {
  for (const b of objects.pluginBadniks) drawPluginBadnik(ctx, b, camX, camY, tick, biome);
}
