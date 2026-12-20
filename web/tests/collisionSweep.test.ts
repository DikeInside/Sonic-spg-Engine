import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE, TileRegistry } from '../src/engine/tiles';
import { NO_INPUT } from './kit';

/**
 * In aria l'eroe si sposta fino a 16 px in un passo (Milestone 9, punto 1.1). I sensori guardano dalla posizione
 * nuova, quindi una superficie già attraversata nel passo non si vedeva: muri, pavimenti e soffitti più sottili del
 * passo, e anche un muro pieno toccato a distanza 0 nel passo prima. Ora, se il sensore normale non trova niente, si
 * guarda dalla posizione di prima. Le prove partono da 16 posizioni diverse (una per pixel), così il passo cade in
 * ogni punto rispetto alla superficie.
 */

const T = TILE_SIZE;
const SPEEDS = [4, 6, 8, 10, 12, 14, 16];
const PHASES = Array.from({ length: 16 }, (_, k) => k);
type Kind = 'solid' | 'lrb_only' | 'top_only';

/** Una colonna di muro larga `w` px (attaccata al lato sinistro della tile 40), dalla riga 10 alla 49, sopra un pavimento. */
function wall(w: number, kind: Kind): TerrainMap {
  const reg = new TileRegistry();
  const t = new TerrainMap(96, 64, reg);
  for (let tx = 0; tx < 96; tx++) t.setTile(tx, 50, TILE.DIRT_FULL);
  const mask = new Uint8Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < w; x++) mask[y * T + x] = 1;
  const id = reg.registerCustomTile(mask, 0, 'checkered_wall', false, true, kind);
  for (let ty = 10; ty <= 49; ty++) t.setTile(40, ty, id);
  return t;
}

/** Un pavimento spesso `h` px in fondo alla riga 40 (o un soffitto in cima alla riga 40), vuoto sopra e sotto. */
function slab(h: number, kind: Kind, ceiling = false): TerrainMap {
  const reg = new TileRegistry();
  const t = new TerrainMap(96, 64, reg);
  const mask = new Uint8Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (ceiling ? y < h : y >= T - h) mask[y * T + x] = 1;
  const id = reg.registerCustomTile(mask, 0, 'checkered_wall', !ceiling, false, kind);
  for (let tx = 20; tx <= 70; tx++) t.setTile(tx, 40, id);
  return t;
}

describe('collisione in aria: niente superfici attraversate nel passo (Milestone 9, punto 1.1)', () => {
  for (const kind of ['solid', 'lrb_only'] as const) {
    it(`contro un muro ${kind} spesso da 1 a 16 px, da 4 a 16 px per frame, il centro resta prima della faccia`, () => {
      for (const w of [1, 2, 4, 8, 16]) {
        for (const v of SPEEDS) {
          for (const k of PHASES) {
            const t = wall(w, kind);
            const p = new Player(40 * T - 60 - k, 30 * T, 'sonic');
            p.grounded = false;
            p.xsp = v;
            p.ysp = 0;
            for (let f = 0; f < 30; f++) p.step(NO_INPUT, t);
            expect(p.x, `${kind} ${w} px a ${v} px per frame, partenza −${k}`).toBeLessThanOrEqual(40 * T - 10);
          }
        }
      }
    });
  }

  it('contro una colonna lrb_only alta, tenendo destra e scendendo in diagonale, non si entra mai di lato', () => {
    let runs = 0;
    for (const v of [11, 13, 16]) {
      for (const ysp of [0, 2, 4, 6, 8]) {
        for (const kx of [0, 3, 6, 9, 12, 15]) {
          for (const ky of [0, 5, 10, 15]) {
            const t = wall(16, 'lrb_only');
            const p = new Player(40 * T - 60 - kx, 26 * T - ky, 'sonic');
            p.grounded = false;
            p.xsp = v;
            p.ysp = ysp;
            for (let f = 0; f < 20 && !p.grounded; f++) p.step({ ...NO_INPUT, right: true }, t);
            runs++;
            expect(p.x, `xsp ${v}, ysp ${ysp}, partenza −${kx}, −${ky}`).toBeLessThanOrEqual(40 * T - 10);
          }
        }
      }
    }
    expect(runs).toBe(360);
  });

  for (const kind of ['solid', 'top_only'] as const) {
    it(`cadendo su un pavimento ${kind} spesso da 1 a 16 px, da 4 a 16 px per frame, si atterra sulla superficie`, () => {
      for (const h of [1, 2, 4, 8, 16]) {
        for (const v of [4, 8, 12, 16]) {
          for (const k of PHASES) {
            const t = slab(h, kind);
            const p = new Player(45 * T, 40 * T - 80 - k, 'sonic');
            p.grounded = false;
            p.ysp = v;
            for (let f = 0; f < 30 && !p.grounded; f++) {
              p.ysp = v;
              p.step(NO_INPUT, t);
            }
            const why = `${kind} ${h} px a ${v} px per frame, partenza −${k}`;
            expect(p.grounded, why).toBe(true);
            expect(p.y + p.heightRadius, why).toBeCloseTo(41 * T - h, 0);
          }
        }
      }
    });
  }

  it('salendo contro un soffitto spesso da 1 a 8 px, da 4 a 16 px per frame, ci si ferma sotto', () => {
    for (const h of [1, 2, 4, 8]) {
      for (const v of [4, 8, 12, 16]) {
        for (const k of PHASES) {
          const t = slab(h, 'solid', true);
          const p = new Player(45 * T, 40 * T + 80 + k, 'sonic');
          p.grounded = false;
          p.ysp = -v;
          for (let f = 0; f < 30; f++) {
            p.ysp = Math.min(p.ysp, -v);
            p.step(NO_INPUT, t);
            if (p.ysp === 0) break;
          }
          expect(p.y - p.heightRadius, `${h} px a ${v} px per frame, partenza +${k}`).toBeGreaterThanOrEqual(40 * T + h - 1);
        }
      }
    }
  });

  it('un pozzo di tile lrb_only fra due muri pieni resta aperto sopra: cadendoci dentro, anche in diagonale, lo si attraversa', () => {
    // Pozzo largo 5 tile (colonne 38–42) chiuso da tile lrb_only alle righe 30–49, muri pieni alle colonne 37 e 43. Dentro
    // le tile lrb_only i sensori di lato, se le trovassero solide, arretrerebbero fino al muro pieno e spingerebbero
    // l'eroe: solo la regola «entrato da sopra» le fa ignorare finché si scende.
    for (const xsp of [0, 0.5, 1, -0.5, -1]) {
      for (const k of PHASES) {
        const reg = new TileRegistry();
        const t = new TerrainMap(96, 64, reg);
        for (let tx = 0; tx < 96; tx++) t.setTile(tx, 50, TILE.DIRT_FULL);
        const id = reg.registerCustomTile(new Uint8Array(T * T).fill(1), 0, 'checkered_wall', false, true, 'lrb_only');
        for (let ty = 20; ty <= 49; ty++) {
          t.setTile(37, ty, TILE.DIRT_FULL);
          t.setTile(43, ty, TILE.DIRT_FULL);
          if (ty >= 30) for (let tx = 38; tx <= 42; tx++) t.setTile(tx, ty, id);
        }
        const x0 = 40 * T + 8 - xsp * 24 + (k % 4) - 2;
        const p = new Player(x0, 26 * T - k, 'sonic');
        p.grounded = false;
        p.xsp = xsp;
        p.ysp = 2;
        for (let f = 0; f < 200 && !p.grounded; f++) p.step(NO_INPUT, t);
        const why = `xsp ${xsp}, partenza −${k}`;
        expect(p.grounded, why).toBe(true);
        // Sul pavimento della riga 50: attraversato tutto, senza essere spinto né fermato di lato
        expect(p.y + p.heightRadius, why).toBeCloseTo(50 * T, 0);
        expect(Math.abs(p.x - x0 - xsp * 46), why).toBeLessThan(12);
        expect(Math.abs(p.gsp), why).toBeCloseTo(Math.abs(xsp), 5);
      }
    }
  });
});
