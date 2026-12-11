import { describe, expect, it } from 'vitest';
import { PHYS, TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import type { TerrainMap } from '../src/engine/terrain';
import { type BuiltInStageId, STAGES, buildStage } from '../src/game/stages';
import { NO_INPUT } from './kit';

/**
 * Prove di caduta a tappeto su tutti gli Act: l'eroe cade (Sonic a piedi e in palla, Tails a piedi; dritto, verso destra
 * e verso sinistra) su ogni pavimento che ha almeno 4 tile d'aria sopra, partendo da fermo con il corpo libero. Solo il terreno: niente
 * oggetti. Deve atterrare sul pavimento (dritto: sul primo pixel pieno sotto i piedi, con 2 px di tolleranza), mai
 * dentro il terreno né attraverso un pavimento; può uscire dal mondo solo in una fossa senza fondo. Le partenze con un
 * fianco 1–2 px dentro un muro valgono anche loro: il muro lo spinge fuori (prima attraversava il pavimento).
 *
 * Corse a tappeto: l'eroe parte a terra su un pavimento ogni 6 colonne e corre per 150 fotogrammi a sinistra e a
 * destra, a piedi a 4 e 8 tenendo la direzione e in palla a 8 (Sonic), e a piedi a 6 (Tails). Il centro non finisce mai dentro il terreno (sul suo
 * strato) e si esce dal mondo solo nelle fosse di Volcano Foundry. Trovano le fessure più strette dell'eroe: lì i due
 * piedi toccano i fianchi, più dentro della tolleranza dell'atterraggio, e contando solo il più alto si passava sotto il
 * pavimento.
 *
 * Aperto, punto 5 della Milestone 8: sulla cima dei loop l'eroe atterra con l'angolo del soffitto (i tile del loop
 * portano l'angolo della faccia interna) e in palla anche 10 px dentro. Quelle cadute si contano a parte. Per lo stesso
 * motivo, cadendo lungo la faccia esterna del loop l'eroe resta appeso alla spalla.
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

/** Prima superficie (anche dei pavimenti attraversabili: un pixel pieno con il vuoto sopra) da `y0` in giù nella colonna `x`. */
function surfaceBelow(t: TerrainMap, x: number, y0: number): number {
  for (let y = Math.ceil(y0); y < t.pixelHeight; y++) if (solidPx(t, x, y, 0, true) && !solidPx(t, x, y - 1, 0, true)) return y;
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
  // Sonic a piedi e in palla, e Tails a piedi (più basso: raggio 15)
  for (const [ball, character] of [[false, 'sonic'], [true, 'sonic'], [false, 'tails']] as const) {
    for (const xsp of [0, 4, -4]) {
      for (let tx = 2; tx < t.width - 2; tx++) {
        // Sonic a piedi e dritto su ogni colonna; le altre cadute una colonna sì e una no, alternate
        if ((ball || xsp !== 0 || character === 'tails') && (tx + (ball ? 1 : 0)) % 2 === 1) continue;
        for (let ty = 4; ty < t.height; ty++) {
          if (t.getTileDefAt(tx, ty, 0).kind === 'empty') continue;
          if (![1, 2, 3, 4].every((k) => t.getTileDefAt(tx, ty - k, 0).kind === 'empty')) continue;
          const x = tx * T + 1 + ((tx * 7) % 14);
          const y = ty * T - 40;
          // Corpo libero, oppure solo un fianco 1–2 px dentro un muro
          const hits = (dxs: number[]) => {
            for (let dy = -19; dy <= 19; dy++) for (const dx of dxs) if (solidPx(t, x + dx, y + dy, 0, false)) return true;
            return false;
          };
          if (hits([-8, 0, 8])) continue;
          const nearWall = hits([-10, -9, 9, 10]);
          if (nearWall && (ball || xsp !== 0)) continue;
          const p = new Player(x, y, character);
          p.grounded = false;
          p.xsp = xsp;
          if (ball) {
            p.rolling = p.jumping = true;
            p.widthRadius = 7;
            p.heightRadius = 14;
          }
          const where = `${character === 'tails' ? 'Tails ' : ''}${ball ? 'palla' : 'piedi'} xsp ${xsp}${nearWall ? ' vicino a un muro' : ''}, tile ${tx},${ty}`;
          const feet0 = y + p.heightRadius;
          const wr = p.widthRadius;
          // Un pavimento attraversabile fino a 8 px sopra i piedi del via conta: l'atterraggio lo prende (tolleranza
          // ysp + 8, SPG). Succede a Tails, più basso, che parte con i piedi pochi pixel sotto la cima di una piattaforma.
          const floorAt = (cx: number) => Math.min(surfaceBelow(t, cx - wr, feet0 - 8), surfaceBelow(t, cx + wr, feet0 - 8));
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
            const off = p.y + p.heightRadius - floorAt(nearWall ? p.x : x);
            if (Math.abs(off) > 2) r.problems.push(`${where}: atterra ${off > 0 ? `${Math.round(off)} px sotto` : `${Math.round(-off)} px sopra`} il pavimento`);
          }
        }
      }
    }
  }
  return r;
}

interface Runs {
  runs: number;
  problems: string[];
  pits: number;
}

function runs(t: TerrainMap): Runs {
  const r: Runs = { runs: 0, problems: [], pits: 0 };
  for (let tx = 4; tx < t.width - 4; tx += 6) {
    for (let ty = 3; ty < t.height - 1; ty++) {
      if (t.getTileDefAt(tx, ty, 0).kind !== 'solid' || ![1, 2, 3].every((k) => t.getTileDefAt(tx, ty - k, 0).kind === 'empty')) continue;
      const x = tx * T + 8;
      let y = ty * T - 40;
      while (!solidPx(t, x, y + 19, 0, false) && y < ty * T + T) y++;
      for (const dir of [-1, 1] as const) {
        for (const [speed, ball, character] of [[4, false, 'sonic'], [8, false, 'sonic'], [8, true, 'sonic'], [6, false, 'tails']] as const) {
          const p = new Player(x, y, character);
          // Tails è più basso: piedi allo stesso posto
          p.y += PHYS.STAND_HEIGHT_RADIUS - p.heightRadius;
          p.layer = 0;
          p.grounded = true;
          p.gsp = speed * dir;
          p.xsp = p.gsp;
          p.facing = dir;
          if (ball) {
            // In palla: corpo più basso, piedi allo stesso posto
            p.rolling = true;
            p.y += 5;
            p.widthRadius = 7;
            p.heightRadius = 14;
          }
          r.runs++;
          const where = `${character === 'tails' ? 'Tails ' : ''}${ball ? 'palla' : 'piedi'} ${dir < 0 ? 'a sinistra' : 'a destra'} a ${speed}, tile ${tx},${ty}`;
          for (let i = 0; i < 150; i++) {
            p.step({ ...NO_INPUT, left: !ball && dir < 0, right: !ball && dir > 0 }, t);
            if (p.y > t.pixelHeight + 64) {
              r.pits++;
              break;
            }
            if (solidPx(t, p.x, p.y, p.layer, false) && solidPx(t, p.x, p.y + 4, p.layer, false)) {
              r.problems.push(`${where}: dentro il terreno al fotogramma ${i} (${Math.round(p.x)}, ${Math.round(p.y)})`);
              break;
            }
          }
        }
      }
      break;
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

  it.each(STAGES.map((s) => s.id))('%s: correndo e rotolando non si finisce mai dentro il terreno', (id) => {
    const r = runs(buildStage(id as BuiltInStageId).terrain);
    expect(r.runs).toBeGreaterThan(300);
    expect(r.problems).toEqual([]);
    if (!id.startsWith('foundry')) expect(r.pits, 'fosse senza fondo').toBe(0);
  });

  it('lungo la faccia esterna del loop non si finisce dentro né fuori; si resta appesi alla spalla — aperto, punto 5', () => {
    // Emerald Coast Act 1, primo loop: cadute da 400 px sopra il pavimento, a 152–176 px a destra del centro del loop,
    // a 0, 6 e 12 di velocità verticale
    const level = buildStage('act1');
    const t = level.terrain;
    const loop = level.loops![0];
    const floorY = loop.bottomFloorTy * T;
    let hung = 0;
    for (const ysp of [0, 6, 12]) {
      for (let dx = 152; dx <= 176; dx += 2) {
        const p = new Player(loop.centerTx * T + dx, floorY - 236);
        p.ysp = ysp;
        p.layer = 0;
        let i = 0;
        for (; i < 300; i++) {
          p.step(NO_INPUT, t);
          expect(solidPx(t, p.x, p.y, p.layer, false) && solidPx(t, p.x, p.y + 4, p.layer, false), `${ysp}/${dx}: dentro`).toBe(false);
          expect(p.y + p.heightRadius, `${ysp}/${dx}: sotto il pavimento`).toBeLessThanOrEqual(floorY);
          if (p.grounded && p.y + p.heightRadius >= floorY - 40 && Math.abs(p.gsp) < 0.5) break;
        }
        if (i === 300) hung++;
      }
    }
    expect(hung, 'la differenza non c\'è più: togliere «aperto» dal test').toBeGreaterThan(0);
  });

  it('sulla cima dei loop si atterra con l\'angolo del soffitto — aperto, punto 5', () => {
    expect(sweep(buildStage('act1').terrain).loopTops, 'la differenza non c\'è più: togliere l\'eccezione da sweep()').toBeGreaterThan(0);
  });
});
