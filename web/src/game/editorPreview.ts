import { SCREEN_HEIGHT, SCREEN_WIDTH, byteAngleToRad } from '../engine/constants';
import { type CharacterId, type InputState, Player } from '../engine/player';
import { NO_INPUT, runBot } from './autoRunner';
import type { LevelData } from './levelEmeraldCoast';
import { cloneLevelData } from './levelSerializer';
import type { LevelObjects } from './objects';
import { PLUGIN_SIGNAL_CHANNELS, type PluginConfigField, getBadnikPlugin, getGimmickPlugin } from './plugins';

/**
 * Strumenti di progetto dell'editor (Milestone 8, punto 9), senza DOM: zoom della vista, traiettorie di salto disegnate
 * sotto il cursore e attraversamento automatico con la strada percorsa.
 */

/** Ingrandimenti della vista: 1 è il gioco, ½ e ¼ mostrano 4 e 16 schermate. */
export const EDITOR_ZOOMS = [1, 0.5, 0.25] as const;
export type EditorZoom = (typeof EDITOR_ZOOMS)[number];

/** Larghezza e altezza del mondo visibile, in pixel. */
export function viewSize(zoom: EditorZoom): { w: number; h: number } {
  return { w: SCREEN_WIDTH / zoom, h: SCREEN_HEIGHT / zoom };
}

/** Da un punto dello schermo (pixel del gioco) al mondo. */
export function screenToWorld(sx: number, sy: number, camX: number, camY: number, zoom: EditorZoom): { wx: number; wy: number } {
  return { wx: sx / zoom + camX, wy: sy / zoom + camY };
}

/** Cambia ingrandimento tenendo fermo il centro della vista; restituisce la nuova camera (da limitare alla mappa). */
export function zoomAround(camX: number, camY: number, from: EditorZoom, to: EditorZoom): { camX: number; camY: number } {
  const a = viewSize(from);
  const b = viewSize(to);
  return { camX: camX + (a.w - b.w) / 2, camY: camY + (a.h - b.h) / 2 };
}

/** Velocità a terra delle traiettorie disegnate: da fermi, di corsa, a piena corsa, lanciati. */
export const JUMP_ARC_SPEEDS = [0, 4, 8, 12] as const;

export interface JumpArc {
  speed: number;
  /** Centro dell'eroe a ogni fotogramma, dallo stacco all'atterraggio. */
  points: Array<{ x: number; y: number }>;
  /** Atterrato entro il tempo (se no, la traiettoria finisce fuori dalla mappa o dopo 3 secondi). */
  landed: boolean;
}

/**
 * Salti da (x, y), con la fisica vera dell'eroe e del terreno (senza oggetti): l'eroe scende sul pavimento sotto il
 * punto, prende la velocità a terra, salta tenendo premuti salto e direzione fino all'atterraggio.
 */
export function jumpArcs(level: LevelData, x: number, y: number, character: CharacterId = 'sonic', dir: 1 | -1 = 1): JumpArc[] {
  const t = level.terrain;
  const arcs: JumpArc[] = [];
  for (const speed of JUMP_ARC_SPEEDS) {
    const p = new Player(x, y, character);
    // giù fino al pavimento (al più un secondo)
    for (let f = 0; f < 60 && !p.grounded; f++) p.step(NO_INPUT, t);
    if (!p.grounded) return [];
    p.gsp = speed * dir;
    const rad = byteAngleToRad(p.angle);
    p.xsp = p.gsp * Math.cos(rad);
    p.ysp = p.gsp * -Math.sin(rad);
    const hold: InputState = { ...NO_INPUT, right: dir > 0, left: dir < 0, jumpHeld: true };
    const points = [{ x: p.x, y: p.y }];
    let left = false;
    let landed = false;
    for (let f = 0; f < 180; f++) {
      p.step(f === 0 ? { ...hold, jumpPressed: true } : hold, t);
      points.push({ x: p.x, y: p.y });
      if (!p.grounded) left = true;
      else if (left) {
        landed = true;
        break;
      }
      if (p.y > t.pixelHeight + 64 || p.x < 0 || p.x > t.pixelWidth) break;
    }
    arcs.push({ speed, points, landed: landed && left });
  }
  return arcs;
}

export interface BotPath {
  character: CharacterId;
  /** Centro dell'eroe ogni 3 fotogrammi. */
  points: Array<{ x: number; y: number }>;
  /** Dove si è fermato e ha dovuto riprovare (x). */
  stalls: number[];
  /** Dove è morto. */
  deaths: Array<{ x: number; y: number }>;
  warps: number;
  reached: boolean;
  frames: number;
}

/**
 * Attraversamento automatico del livello con il giocatore dei test, su una copia (il livello dell'editor non cambia):
 * la strada percorsa, i blocchi, le morti e se arriva in fondo.
 */
export function botPath(level: LevelData, character: CharacterId = 'sonic', maxFrames = 12000): BotPath {
  const copy = cloneLevelData(level);
  const points: BotPath['points'] = [];
  const deaths: BotPath['deaths'] = [];
  const run = runBot(copy, {
    character,
    maxFrames,
    afterStep: (sim, f) => {
      const p = sim.player;
      if (p.dead) deaths.push({ x: p.x, y: p.y });
      if (f % 3 === 0) points.push({ x: p.x, y: p.y });
    },
  });
  const last = run.sim.player;
  points.push({ x: last.x, y: last.y });
  return { character, points, stalls: run.stalls, deaths, warps: run.warps, reached: run.reached, frames: run.frames };
}

/** Tasti di progetto dell'editor, come li chiama `handleDesignKey`. */
export type DesignKey = 'KeyH' | 'KeyJ' | 'KeyL' | 'KeyT' | 'KeyP' | 'Minus' | 'Equal' | 'BracketLeft' | 'BracketRight';

/**
 * Da un tasto premuto al tasto di progetto: le lettere per posizione (`code`), i simboli per carattere (`key`), così
 * + e - fanno lo zoom e [ ] cambiano misura anche sulle tastiere italiane (dove + sta al posto di ] e [ ] chiedono AltGr).
 */
export function designKeyOf(code: string, key: string): DesignKey | null {
  if (key === '+' || key === '=') return 'Equal';
  if (key === '-') return 'Minus';
  if (key === '[') return 'BracketLeft';
  if (key === ']') return 'BracketRight';
  if (code === 'NumpadAdd') return 'Equal';
  if (code === 'NumpadSubtract') return 'Minus';
  if (code === 'KeyH' || code === 'KeyJ' || code === 'KeyL' || code === 'KeyT' || code === 'KeyP') return code;
  return null;
}

/**
 * Collegamenti fra oggetti dei plugin da disegnare nell'editor: per ogni canale (parametro `channel` dei badnik e dei
 * gimmick che lo dichiarano) i punti degli oggetti che lo usano, da sinistra a destra. Solo i canali con almeno due.
 */
export function pluginLinkGroups(objects: LevelObjects): Map<number, Array<{ x: number; y: number }>> {
  const groups = new Map<number, Array<{ x: number; y: number }>>();
  const add = (fields: PluginConfigField[] | undefined, config: Record<string, number>, x: number, y: number) => {
    if (!fields?.some((f) => f.key === 'channel')) return;
    const ch = Math.round(config.channel ?? fields.find((f) => f.key === 'channel')!.default);
    if (!Number.isFinite(ch) || ch < 0 || ch >= PLUGIN_SIGNAL_CHANNELS) return;
    groups.set(ch, [...(groups.get(ch) ?? []), { x, y }]);
  };
  for (const g of objects.pluginGimmicks) add(getGimmickPlugin(g.kind)?.config, g.config, g.startX, g.startY);
  for (const b of objects.pluginBadniks) add(getBadnikPlugin(b.kind)?.config, b.config, b.startX, b.startY);
  for (const [ch, pts] of groups) {
    if (pts.length < 2) groups.delete(ch);
    else pts.sort((a, b) => a.x - b.x || a.y - b.y);
  }
  return groups;
}
