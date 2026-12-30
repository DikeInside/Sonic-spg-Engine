/** Disegno delle pagine del menu (`game/menuPages.ts` dice che voci ci sono e dove stanno). */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { STAGES } from '../game/stages';
import type { StageInfo } from '../game/stages';
import { HeroChoice, MENU_LAYOUT, MENU_TITLES, MenuData, MenuItem, MenuPage, MenuPicture, Rect, valueRect } from '../game/menuPages';
import { SpriteAtlas } from './pixelAtlas';

const YELLOW = '#ffd820';
const PALE = '#d0e2ff';
const SOFT = '#a8c8f8';
const DIM = '#6880b0';
const GREEN = '#80ff98';
const EDGE = '#3858a8';
const PANEL = 'rgba(6, 14, 42, 0.92)';

export interface MenuPageView {
  page: MenuPage;
  items: readonly MenuItem[];
  chosen: number;
  data: MenuData;
  /** Si sta usando un dito: niente suggerimenti sui tasti. */
  touch: boolean;
  /** Avviso al posto della nota (per esempio la seconda conferma). */
  notice: string | null;
}

/** Quello che il disegno chiede al MenuRenderer. */
export interface MenuPageKit {
  largeText(text: string, centerX: number, centerY: number, scale: number): void;
  stage(stage: StageInfo, r: Rect): void;
  extra(kind: 'special' | 'bonus', r: Rect): void;
}

/** Larghezza in pixel di una scritta col font piccolo (7 px per lettera, 5 per lo spazio). */
export function smallTextWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += ch === ' ' ? 5 : 7;
  return text.length > 0 && !text.endsWith(' ') ? w - 1 : w;
}

/** Va a capo fra le parole, senza superare la larghezza data. */
export function wrapSmall(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && smallTextWidth(longer) > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  return lines;
}

function drawHeroes(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, hero: HeroChoice, cx: number, y: number, tick: number): void {
  const tails = (x: number): void => {
    atlas.draw(ctx, 'spr_tails_tail_idle', Math.floor(tick / 6) % 5, x, y + 4);
    atlas.draw(ctx, 'spr_tails_idle', Math.floor(tick / 6) % 31, x, y + 4);
  };
  if (hero === 'sonic_tails') {
    tails(cx - 12);
    atlas.draw(ctx, 'spr_sonic_idle', 0, cx + 12, y);
  } else if (hero === 'tails') tails(cx);
  else atlas.draw(ctx, hero === 'knuckles' ? 'spr_knuckles_idle' : 'spr_sonic_idle', 0, cx, y);
}

function drawGrid(ctx: CanvasRenderingContext2D, r: Rect): void {
  ctx.fillStyle = '#0c2838';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = 'rgba(56, 224, 160, 0.28)';
  for (let x = r.x + 10; x < r.x + r.w; x += 10) ctx.fillRect(x, r.y, 1, r.h);
  for (let y = r.y + 10; y < r.y + r.h; y += 10) ctx.fillRect(r.x, y, r.w, 1);
}

function drawPicture(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, kit: MenuPageKit, view: MenuPageView, item: MenuItem, r: Rect, tick: number): void {
  const picture: MenuPicture | undefined = item.picture;
  const cx = r.x + Math.floor(r.w / 2);
  const hero = view.data.settings.heroChoice;
  if (picture === 'stage' && item.stage) {
    kit.stage(item.stage, r);
    drawHeroes(ctx, atlas, hero, cx, r.y + r.h - 28, tick);
  } else if (picture === 'heroes') {
    kit.stage(STAGES[0], r);
    drawHeroes(ctx, atlas, hero, cx, r.y + r.h - 28, tick);
  } else if (picture === 'zones') {
    const w = Math.floor(r.w / 4);
    const h = Math.floor(r.h / 2);
    for (let z = 0; z < 8; z++) kit.stage(STAGES[z * 2], { x: r.x + (z % 4) * w, y: r.y + Math.floor(z / 4) * h, w, h });
  } else if (picture === 'boss') {
    ctx.fillStyle = '#200414';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#480c18';
    ctx.fillRect(r.x, r.y + r.h - 24, r.w, 24);
    ctx.fillStyle = YELLOW;
    ctx.fillRect(r.x, r.y + r.h - 8, r.w, 2);
    atlas.drawEggmobileTinted(ctx, Math.floor(tick / 12) % 2, cx, r.y + 28, 'omega', 1, false);
  } else if (picture === 'special' || picture === 'bonus') {
    kit.extra(picture, r);
  } else if (picture === 'editor') {
    drawGrid(ctx, r);
    atlas.draw(ctx, 'spr_ring', Math.floor(tick / 8) % 4, cx, r.y + Math.floor(r.h / 2));
  } else if (picture === 'sound') {
    ctx.fillStyle = '#101838';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    for (let b = 0; b < 12; b++) {
      const tall = 8 + Math.round((Math.sin(tick * 0.09 + b * 1.3) + 1) * 0.5 * (r.h - 20) * (0.5 + (b % 3) * 0.25));
      ctx.fillStyle = b % 2 ? '#40d0ff' : '#3080f0';
      ctx.fillRect(r.x + 8 + b * 9, r.y + r.h - 6 - tall, 7, tall);
    }
  } else if (picture === 'screen') {
    ctx.fillStyle = '#181030';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const w = view.data.settings.aspect43 ? 52 : 68;
    const x = cx - w / 2;
    ctx.fillStyle = '#d888ff';
    ctx.fillRect(x - 2, r.y + 8, w + 4, 42);
    kit.stage(STAGES[0], { x, y: r.y + 10, w, h: 38 });
    if (view.data.settings.crtScanlines) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      for (let y = r.y + 10; y < r.y + 48; y += 2) ctx.fillRect(x, y, w, 1);
    }
  }
}

function frameRect(ctx: CanvasRenderingContext2D, r: Rect, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, 1);
  ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
  ctx.fillRect(r.x, r.y, 1, r.h);
  ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
}

/** Fondo e bordo di una voce; quella scelta ha il bordo giallo doppio. */
function drawButton(ctx: CanvasRenderingContext2D, r: Rect, active: boolean): void {
  ctx.fillStyle = active ? '#183c98' : PANEL;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  frameRect(ctx, r, active ? YELLOW : EDGE);
  if (active) frameRect(ctx, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, YELLOW);
}

function drawRow(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, item: MenuItem, active: boolean, tick: number): void {
  const { x, y, w, h } = item.rect;
  drawButton(ctx, item.rect, active);
  const mid = y + Math.floor(h / 2);
  const color = item.disabled ? DIM : active ? YELLOW : '#ffffff';
  const chip = h < 24;
  const labelX = chip ? x + 7 : x + 30;
  if (!chip) atlas.draw(ctx, 'spr_ring', active ? Math.floor(tick / 6) % 4 : 0, x + 16, mid);
  if (item.label) atlas.drawSmallText(ctx, item.label, labelX, item.sub ? mid - 10 : mid - 4, color, 'left');
  if (item.sub) atlas.drawSmallText(ctx, item.sub, labelX, mid + 2, item.disabled ? DIM : active ? PALE : SOFT, 'left');
  if (item.kind === 'go') {
    atlas.drawSmallText(ctx, '>', x + w - 9, mid - 4, color, 'right');
  } else if (item.kind === 'choice') {
    const v = valueRect(item);
    atlas.drawSmallText(ctx, '<', v.x + (chip ? 6 : 4), mid - 4, active ? GREEN : SOFT, 'left');
    atlas.drawSmallText(ctx, '>', v.x + v.w - 6, mid - 4, active ? GREEN : SOFT, 'right');
    atlas.drawSmallText(ctx, item.value ?? '', v.x + Math.floor(v.w / 2), mid - 4, active ? GREEN : PALE, 'center');
  } else if (item.kind === 'bar') {
    const v = valueRect(item);
    const filled = Math.round((item.bar ?? 0) * 10);
    for (let b = 0; b < 10; b++) {
      ctx.fillStyle = b < filled ? (active ? YELLOW : '#40d0ff') : '#243458';
      ctx.fillRect(v.x + b * 9, mid - 6, 7, 12);
    }
    atlas.drawSmallText(ctx, item.value ?? '', x + w - 7, mid - 4, '#ffffff', 'right');
  }
}

function drawTiles(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, kit: MenuPageKit, view: MenuPageView): void {
  const T = MENU_LAYOUT.tile;
  const chosen = view.items[view.chosen];
  for (let z = 1; z <= 8; z++) {
    const acts = view.items.filter((it) => it.kind === 'act' && it.stage?.zoneNumber === z);
    const first = acts[0].rect;
    const active = acts.includes(chosen);
    const thumb = { x: first.x, y: first.y - T.thumb - 1, w: T.w, h: T.thumb };
    kit.stage((active ? chosen : acts[0]).stage!, thumb);
    // Il nome su un fondo scuro, una parola per riga
    ctx.fillStyle = 'rgba(4, 10, 32, 0.72)';
    ctx.fillRect(thumb.x, thumb.y + 11, thumb.w, 22);
    acts[0].stage!.zone.split(' ').forEach((word, i) => {
      atlas.drawSmallText(ctx, word, thumb.x + 18, thumb.y + 13 + i * 10, active ? YELLOW : '#ffffff', 'left');
    });
    atlas.drawSmallText(ctx, String(z), thumb.x + 5, thumb.y + 18, YELLOW, 'left');
    frameRect(ctx, thumb, active ? YELLOW : EDGE);
    for (const act of acts) {
      const on = act === chosen;
      const r = act.rect;
      drawButton(ctx, r, on);
      const cx = r.x + Math.floor(r.w / 2);
      const rec = view.data.records[act.stage!.id];
      atlas.drawSmallText(ctx, act.label, cx, r.y + 5, on ? YELLOW : '#ffffff', 'center');
      atlas.drawSmallText(ctx, act.sub ?? '', cx, r.y + 15, rec && !rec.legacy ? GREEN : DIM, 'center');
    }
  }
}

/** I sette smeraldi in fondo al riquadro: quelli presi e i posti vuoti. */
function drawEmeralds(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, count: number): void {
  const P = MENU_LAYOUT.panel;
  for (let e = 0; e < 7; e++) {
    const x = P.x + 22 + e * 16;
    const y = P.y + P.h - 13;
    if (e < count) atlas.draw(ctx, 'spr_gui_emerald', e, x, y);
    else {
      ctx.fillStyle = '#182858';
      ctx.fillRect(x - 4, y - 5, 8, 10);
      frameRect(ctx, { x: x - 4, y: y - 5, w: 8, h: 10 }, '#304888');
    }
  }
}

/** INDIETRO (o TITOLO) in alto a sinistra, uguale in ogni schermata del menu. */
export function drawBackButton(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, label = 'INDIETRO', active = false): void {
  const r = { x: 4, y: 6, w: 80, h: 19 };
  if (active) drawButton(ctx, r, true);
  else frameRect(ctx, r, EDGE);
  atlas.drawSmallText(ctx, `< ${label}`, 9, 12, active ? YELLOW : PALE, 'left');
}

export function drawMenuPage(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, kit: MenuPageKit, tick: number, view: MenuPageView): void {
  const chosen = view.items[view.chosen];
  const wide = view.page === 'levels';
  kit.largeText(MENU_TITLES[view.page], 224, 16, 0.72);

  for (const item of view.items) {
    if (item.kind === 'act') continue;
    if (item.kind === 'back') {
      drawBackButton(ctx, atlas, item.label, item === chosen);
      continue;
    }
    drawRow(ctx, atlas, item, item === chosen, tick);
  }

  const note = view.notice ?? chosen.note;
  const noteColor = view.notice ? '#ffb060' : PALE;
  if (wide) {
    drawTiles(ctx, atlas, kit, view);
  } else {
    const P = MENU_LAYOUT.panel;
    ctx.fillStyle = PANEL;
    ctx.fillRect(P.x, P.y, P.w, P.h);
    frameRect(ctx, P, '#3870d8');
    const pic = { x: P.x + 8, y: P.y + 8, w: P.w - 16, h: 58 };
    ctx.save();
    ctx.beginPath();
    ctx.rect(pic.x, pic.y, pic.w, pic.h);
    ctx.clip();
    if (chosen.kind === 'back') kit.stage(STAGES[0], pic);
    else drawPicture(ctx, atlas, kit, view, chosen, pic, tick);
    ctx.restore();
    frameRect(ctx, pic, '#6898e8');
    wrapSmall(note, P.w - 14).slice(0, 8).forEach((line, i) => {
      atlas.drawSmallText(ctx, line, P.x + 8, P.y + 74 + i * 11, noteColor, 'left');
    });
    if (view.page === 'home' || view.page === 'challenges') drawEmeralds(ctx, atlas, view.data.settings.emeralds);
  }

  ctx.fillStyle = '#041038';
  ctx.fillRect(0, MENU_LAYOUT.footerY, SCREEN_WIDTH, SCREEN_HEIGHT - MENU_LAYOUT.footerY);
  ctx.fillStyle = '#3870d8';
  ctx.fillRect(0, MENU_LAYOUT.footerY, SCREEN_WIDTH, 2);
  const cx = Math.floor(SCREEN_WIDTH / 2);
  const hint = view.touch ? 'TOCCA UNA VOCE PER USARLA' : 'FRECCE: SCEGLI * INVIO: USA * ESC: INDIETRO';
  if (wide) atlas.drawSmallText(ctx, note, cx, 215, noteColor, 'center');
  atlas.drawSmallText(ctx, hint, cx, wide ? 227 : 221, view.touch ? DIM : SOFT, 'center');
}
