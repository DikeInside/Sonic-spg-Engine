import { SCREEN_HEIGHT, SCREEN_WIDTH, byteAngleToRad } from '../engine/constants';
import { type CharacterId, type InputState, Player } from '../engine/player';
import { NO_INPUT, runBot } from './autoRunner';
import type { LevelData } from './levelEmeraldCoast';
import { type SonicLevelJSON, cloneLevelData } from './levelSerializer';
import { loadObjectLists, saveObjectLists } from './objectRegistry';
import { LevelObjects } from './objects';
import { StageSim, freshStageState } from './stageSim';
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
  /** Centro dell'eroe a ogni fotogramma, dallo stacco alla fine. */
  points: Array<{ x: number; y: number }>;
  /**
   * Come finisce: `land` atterrato (anche su un ponte o una piattaforma, o appeso a una liana), `hit` colpito da un
   * nemico o dalle spine, `out` fuori dalla mappa, morto, entrato in un anello gigante o ancora in aria dopo 5 secondi.
   */
  end: 'land' | 'hit' | 'out';
}

/** Durata massima di una traiettoria: una molla rossa dietro l'altra, non per sempre. */
const JUMP_ARC_MAX_FRAMES = 300;

/**
 * Salti da (x, y), con la fisica vera dell'eroe, del terreno e degli oggetti: l'eroe scende sul pavimento sotto il
 * punto, prende la velocità a terra, salta tenendo premuti salto e direzione fino all'atterraggio. Molle, bumper,
 * piattaforme, ponti, nemici, spine e gimmick agiscono come nel gioco, su copie dal loro stato di partenza: il livello
 * non cambia, e gli oggetti che si muovono partono da dove stanno a inizio Act. Il boss non c'è (chiuderebbe l'arena).
 */
export function jumpArcs(level: LevelData, x: number, y: number, character: CharacterId = 'sonic', dir: 1 | -1 = 1): JumpArc[] {
  const t = level.terrain;
  const lists = saveObjectLists(level.objects) as SonicLevelJSON;
  lists.scenery = [];
  const arcs: JumpArc[] = [];
  for (const speed of JUMP_ARC_SPEEDS) {
    const p = new Player(x, y, character);
    // giù fino al pavimento (al più un secondo)
    for (let f = 0; f < 60 && !p.grounded; f++) p.step(NO_INPUT, t);
    if (!p.grounded) return [];
    p.updateWater(level.waterLevelY, t);
    p.gsp = speed * dir;
    const rad = byteAngleToRad(p.angle);
    p.xsp = p.gsp * Math.cos(rad);
    p.ysp = p.gsp * -Math.sin(rad);
    const objects = new LevelObjects();
    loadObjectLists(objects, lists);
    objects.lavaLevelY = level.objects.lavaLevelY;
    // Qualche anello, così un colpo si vede come un colpo e non come una morte.
    const sim = new StageSim({ level: { ...level, objects }, player: p, state: freshStageState(level, 10) });
    const hold: InputState = { ...NO_INPUT, right: dir > 0, left: dir < 0, jumpHeld: true };
    const points = [{ x: p.x, y: p.y }];
    let left = false;
    let end: JumpArc['end'] = 'out';
    for (let f = 0; f < JUMP_ARC_MAX_FRAMES; f++) {
      const result = sim.step(f === 0 ? { ...hold, jumpPressed: true } : hold);
      points.push({ x: p.x, y: p.y });
      if (p.hurt) {
        end = 'hit';
        break;
      }
      if (result === 'dead' || result === 'warp') break;
      if (!p.grounded) left = true;
      if (left && (p.grounded || p.vineHold)) {
        end = 'land';
        break;
      }
      if (p.y > t.pixelHeight + 64 || p.x < 0 || p.x > t.pixelWidth) break;
    }
    arcs.push({ speed, points, end });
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

/** Come si dice senza tastiera quello che negli avvisi dell'editor è un tasto: col nome del pulsante che fa lo stesso. */
const TOUCH_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/CTRL\+Z/g, '↶'],
  [/CTRL\+C COPIA/g, 'TOCCA COPIA'],
  [/CTRL\+V INCOLLA/g, 'TOCCA INCOLLA'],
  [/ \((?:CTRL\+C|V)\)/g, ''],
  [/\(ESC ANNULLA\)/g, '(▶ DA QUI ANNULLA)'],
  [/\bF5 GIOCA\b/g, '▶ GIOCA'],
  [/\(\[ E \] PER /g, '(SOLO '],
  [/\bCLICCA\b/g, 'TOCCA'],
];

/** Un avviso dell'editor per chi usa il dito. */
export function touchWords(text: string): string {
  return TOUCH_WORDS.reduce((s, [key, button]) => s.replace(key, button), text);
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
