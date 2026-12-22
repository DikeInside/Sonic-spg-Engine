/**
 * Regole per i pesci che saltano (Chopper) e per le cascate (Milestone 7, osservazioni del proprietario del 15/12/2026:
 * «i pesci e le cascate vanno collocati in maniera intelligente»).
 *
 * Il pesce parte da sotto la superficie del mare, con acqua sotto, e salta dove la strada passa sopra l'acqua (un ponte,
 * un pontile, una riva bassa): il suo salto taglia la strada. Non sta vicino all'uscita di un loop. La cascata nasce dal
 * bordo di una massa di roccia, cade senza toccare pavimenti e finisce in acqua; non copre nemici né punte.
 *
 * Le funzioni restituiscono l'elenco dei problemi (vuoto = va bene): le usano i test su tutti gli Act della campagna.
 */
import { TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import type { LevelData } from './levelEmeraldCoast';

/** Spinta e gravità del Chopper in `objects.ts`: il salto arriva a circa 153 px sopra la partenza. */
export const FISH_JUMP_SPEED = 7;
export const FISH_GRAVITY = 0.16;
export const FISH_JUMP_HEIGHT = (FISH_JUMP_SPEED * FISH_JUMP_SPEED) / (2 * FISH_GRAVITY);
/** Il pesce parte fra mezzo tile e due tile e mezzo sotto la superficie. */
export const FISH_START_DEPTH = { min: 8, max: 40 } as const;
/** Sotto la partenza servono almeno tre tile d'acqua. */
export const FISH_WATER_BELOW = 3 * TILE_SIZE;
/** La strada sopra il pesce sta al più 7 tile e mezzo sopra la superficie: il salto, con l'eroe alto 40 px, la taglia. */
export const FISH_WALKWAY_MAX_HEIGHT = 120;
/** Distanza minima dalle due uscite di un loop. */
export const FISH_LOOP_CLEARANCE = 6 * TILE_SIZE;
/** Mezza larghezza dello sprite della cascata. */
export const WATERFALL_HALF_WIDTH = 32;

const solidAt = (level: LevelData, tx: number, ty: number): boolean => {
  const t = level.terrain;
  if (tx < 0 || ty < 0 || tx >= t.width || ty >= t.height) return false;
  return t.solid[ty * t.width + tx] !== TILE.EMPTY;
};

/** Prima riga solida in una colonna, da `fromTy` in giù (`-1` se non ce n'è). */
function firstSolidRow(level: LevelData, tx: number, fromTy: number): number {
  for (let ty = Math.max(0, fromTy); ty < level.terrain.height; ty++) if (solidAt(level, tx, ty)) return ty;
  return -1;
}

/** Le y dei piani percorribili sopra la colonna `x` ± `half`: cime di tile, ponti, mensole che crollano, gimmick solidi. */
export function walkwayTopsNear(level: LevelData, x: number, half: number): number[] {
  const tops: number[] = [];
  const t = level.terrain;
  for (let tx = Math.floor((x - half) / TILE_SIZE); tx <= Math.floor((x + half) / TILE_SIZE); tx++) {
    for (let ty = 1; ty < t.height; ty++) {
      if (solidAt(level, tx, ty) && !solidAt(level, tx, ty - 1)) tops.push(ty * TILE_SIZE);
    }
  }
  const o = level.objects;
  for (const br of o.bridges) if (x + half >= br.x && x - half <= br.x + br.logCount * 16) tops.push(br.y);
  for (const cl of o.collapsingLedges) if (Math.abs(cl.x - x) <= cl.width / 2 + half) tops.push(cl.y);
  for (const pg of o.pluginGimmicks) {
    const s = pg.inst?.solid;
    if (s && Math.abs(pg.inst!.x - x) <= s.halfW + half) tops.push(s.topY);
  }
  return tops;
}

/** Le x delle due uscite di ogni loop. */
function loopEnds(level: LevelData): number[] {
  const ends: number[] = [];
  for (const lp of level.loops ?? []) {
    ends.push((lp.centerTx - lp.radiusTiles) * TILE_SIZE, (lp.centerTx + lp.radiusTiles + 1) * TILE_SIZE);
  }
  return ends;
}

/** Problemi dei pesci che saltano (Chopper) di un livello. */
export function fishProblems(level: LevelData): string[] {
  const out: string[] = [];
  const water = level.waterLevelY;
  for (const e of level.objects.enemies) {
    if (e.kind !== 'chopper') continue;
    const at = `pesce a x ${Math.round(e.startX)}`;
    if (water === undefined) {
      out.push(`${at}: il livello non ha acqua`);
      continue;
    }
    const depth = e.startY - water;
    if (depth < FISH_START_DEPTH.min || depth > FISH_START_DEPTH.max) {
      out.push(`${at}: parte ${Math.round(depth)} px sotto la superficie (serve fra ${FISH_START_DEPTH.min} e ${FISH_START_DEPTH.max})`);
    }
    const tx = Math.floor(e.startX / TILE_SIZE);
    const ty = Math.floor(e.startY / TILE_SIZE);
    if (solidAt(level, tx, ty)) out.push(`${at}: parte dentro il terreno`);
    const floor = firstSolidRow(level, tx, ty + 1);
    if (floor >= 0 && floor * TILE_SIZE - e.startY < FISH_WATER_BELOW) {
      out.push(`${at}: sotto ha solo ${Math.round(floor * TILE_SIZE - e.startY)} px d'acqua`);
    }
    const walk = walkwayTopsNear(level, e.startX, 24).filter((y) => y <= water && y >= water - FISH_WALKWAY_MAX_HEIGHT);
    if (walk.length === 0) out.push(`${at}: sopra non passa una strada (ponte, pontile o riva fino a ${FISH_WALKWAY_MAX_HEIGHT} px sopra l'acqua)`);
    for (const end of loopEnds(level)) {
      if (Math.abs(end - e.startX) < FISH_LOOP_CLEARANCE) out.push(`${at}: troppo vicino all'uscita di un loop`);
    }
  }
  return out;
}

/** Problemi delle cascate di un livello. */
export function waterfallProblems(level: LevelData): string[] {
  const out: string[] = [];
  const water = level.waterLevelY;
  for (const s of level.objects.scenery) {
    if (s.kind !== 'waterfall') continue;
    const at = `cascata a x ${Math.round(s.x)}`;
    if (water === undefined || water <= s.y + 32) {
      out.push(`${at}: sotto non c'è acqua`);
      continue;
    }
    const tx = Math.floor(s.x / TILE_SIZE);
    const ty = Math.floor(s.y / TILE_SIZE);
    // Cade fino all'acqua senza toccare un pavimento (lungo tutta la sua larghezza visibile)
    for (let cx = tx - 1; cx <= tx + 1; cx++) {
      const floor = firstSolidRow(level, cx, Math.floor((s.y + 32) / TILE_SIZE));
      if (floor >= 0 && floor * TILE_SIZE <= water) {
        out.push(`${at}: cade su un pavimento a y ${floor * TILE_SIZE} prima dell'acqua`);
        break;
      }
    }
    // Nasce dal bordo di una massa di roccia: su un lato, nel riquadro di 3 × 3 tile accanto alla sorgente, almeno 6 pieni
    const side = (dir: -1 | 1): number => {
      let n = 0;
      for (let k = 1; k <= 3; k++) for (let r = 0; r < 3; r++) if (solidAt(level, tx + dir * k, ty + r)) n++;
      return n;
    };
    if (side(-1) < 6 && side(1) < 6) out.push(`${at}: non nasce dal bordo di una massa di roccia`);
    // Non copre nemici né punte (compresi i pesci che partono appena sotto la superficie)
    const covers = (x: number, y: number): boolean =>
      Math.abs(x - s.x) <= WATERFALL_HALF_WIDTH && y >= s.y && y <= water + FISH_START_DEPTH.max;
    const o = level.objects;
    for (const e of o.enemies) if (covers(e.startX, e.startY)) out.push(`${at}: copre un nemico (${e.kind})`);
    for (const b of o.pluginBadniks) if (covers(b.startX, b.startY)) out.push(`${at}: copre un nemico (${b.kind})`);
    for (const sp of o.spikes) if (covers(sp.x, sp.y)) out.push(`${at}: copre delle punte`);
  }
  return out;
}
