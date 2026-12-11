import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import type { TerrainMap } from '../src/engine/terrain';
import { type BuiltInStageId, STAGES, buildStage } from '../src/game/stages';
import { NO_INPUT } from './kit';

/**
 * Prove di caduta a tappeto su tutti gli Act: l'eroe cade (a piedi e in palla; dritto, verso destra e verso sinistra)
 * su ogni pavimento che ha almeno 4 tile d'aria sopra, partendo da fermo con il corpo libero. Solo il terreno: niente
 * oggetti. Deve atterrare sul pavimento (dritto: sul primo pixel pieno sotto i piedi, con 2 px di tolleranza), mai
 * dentro il terreno né attraverso un pavimento; può uscire dal mondo solo in una fossa senza fondo.
 *
 * Aperto, punto 5 della Milestone 8: sulla cima dei loop l'eroe atterra con l'angolo del soffitto (i tile del loop
 * portano l'angolo della faccia interna) e in palla anche 10 px dentro. Quelle cadute si contano a parte.
 */

const T = TILE_SIZE;

function solidPx(t: TerrainMap, x: number, y: number, layer: 0 | 1, topOnly: boolean): boolean {
  const tx = Math.floor(x / T);
  const ty = Math.floor(y / T);
  if (!t.inBounds(tx, ty)) return false;
  const d = t.getTileDefAt(tx, ty, layer);
  if (d.kind !== 'solid' && !(topOnly && d.kind === 'top_only')) return false;
  return d.mask[(Math.floor(y) - ty * T) * T + (Math.floor(x) - tx * T)] === 1;
}

/** Primo pixel pieno (anche dei pavimenti attraversabili) sotto `y0` nella colonna `x`. */
function surfaceBelow(t: TerrainMap, x: number, y0: number): number {
  for (let y = Math.ceil(y0); y < t.pixelHeight; y++) if (solidPx(t, x, y, 0, true)) return y;
  return Infinity;
}

interface Sweep {
  drops: number;
  /** Cadute finite male: dove e perché. */
  problems: string[];
  /** Atterraggi sulla cima di un loop (aperto, punto 5). */
  loopTops: number;
  /** Uscite dal mondo in una fossa senza fondo. */
  pits: number;
}

function sweep(t: TerrainMap): Sweep {
  const r: Sweep = { drops: 0, problems: [], loopTops: 0, pits: 0 };
  for (const ball of [false, true]) {
    for (const xsp of [0, 4, -4]) {
      for (let tx = 2; tx < t.width - 2; tx++) {
        // A piedi e dritto su ogni colonna; le altre cadute una colonna sì e una no, alternate
        if ((ball || xsp !== 0) && (tx + (ball ? 1 : 0)) % 2 === 1) continue;
        for (let ty = 4; ty < t.height; ty++) {
          if (t.getTileDefAt(tx, ty, 0).kind === 'empty') continue;
          if (![1, 2, 3, 4].every((k) => t.getTileDefAt(tx, ty - k, 0).kind === 'empty')) continue;
          const x = tx * T + 1 + ((tx * 7) % 14);
          const y = ty * T - 40;
          let free = true;
          for (let dy = -19; dy <= 19 && free; dy++) for (const dx of [-10, 0, 10]) if (solidPx(t, x + dx, y + dy, 0, false)) free = false;
          if (!free) continue;
          const p = new Player(x, y, 'sonic');
          p.grounded = false;
          p.xsp = xsp;
          if (ball) {
            p.rolling = p.jumping = true;
            p.widthRadius = 7;
            p.heightRadius = 14;
          }
          const where = `${ball ? 'palla' : 'piedi'} xsp ${xsp}, tile ${tx},${ty}`;
          const feet0 = y + p.heightRadius;
          const expected = xsp === 0 ? Math.min(surfaceBelow(t, x - p.widthRadius, feet0), surfaceBelow(t, x + p.widthRadius, feet0)) : 0;
          r.drops++;
          let result = 'non atterra';
          for (let f = 0; f < 120; f++) {
            const feet = p.y + p.heightRadius;
            p.step(NO_INPUT, t);
            if (p.grounded) {
              result = 'atterra';
              break;
            }
            // Attraversa un pavimento: un pixel pieno più di 16 px sopra i piedi, nella colonna del centro
            let through = -1;
            for (let yy = Math.ceil(feet); yy <= p.y + p.heightRadius - 16 && through < 0; yy++) {
              if (solidPx(t, p.x, yy, p.layer, true)) through = yy;
            }
            if (through >= 0) {
              result = `attraversa il pavimento a ${Math.round(p.x)},${through}`;
              break;
            }
            if (p.y > t.pixelHeight + 32) {
              result = 'fossa';
              break;
            }
          }
          if (result === 'fossa') {
            r.pits++;
            continue;
          }
          if (result !== 'atterra') {
            r.problems.push(`${where}: ${result}`);
            continue;
          }
          if (p.angle > 32 && p.angle < 224) {
            r.loopTops++;
            continue;
          }
          if (solidPx(t, p.x, p.y, p.layer, false)) r.problems.push(`${where}: finisce dentro il terreno`);
          if (xsp === 0) {
            const off = p.y + p.heightRadius - expected;
            if (Math.abs(off) > 2) r.problems.push(`${where}: atterra ${off > 0 ? `${Math.round(off)} px sotto` : `${Math.round(-off)} px sopra`} il pavimento`);
          }
        }
      }
    }
  }
  return r;
}

describe('prove di caduta su tutti gli Act', () => {
  it.each(STAGES.map((s) => s.id))('%s: ogni caduta atterra sul pavimento, mai dentro né attraverso', (id) => {
    const r = sweep(buildStage(id as BuiltInStageId).terrain);
    expect(r.drops).toBeGreaterThan(500);
    expect(r.problems).toEqual([]);
    // Le fosse senza fondo ci sono solo a Volcano Foundry (da rifare con la Zona 3, Milestone 7)
    if (!id.startsWith('foundry')) expect(r.pits, 'fosse senza fondo').toBe(0);
  });

  it('sulla cima dei loop si atterra con l\'angolo del soffitto — aperto, punto 5', () => {
    expect(sweep(buildStage('act1').terrain).loopTops, 'la differenza non c\'è più: togliere l\'eccezione da sweep()').toBeGreaterThan(0);
  });
});
