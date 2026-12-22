import { describe, expect, it } from 'vitest';
import { CollisionMode, PHYS, TILE_SIZE, angleDiff } from '../src/engine/constants';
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
 * Nessuna caduta atterra con l'angolo del soffitto. Sui fianchi esterni dei loop si atterra su una faccia ripida (in
 * modalità parete): lì i piedi non sono sotto il centro e il controllo del pavimento sotto i piedi non vale; si conta a
 * parte, e lontano dai loop è un difetto (dal punto 5 della Milestone 8 ogni tile del loop porta l'angolo della faccia che espone; prima portavano tutte
 * quello della faccia interna, e sulla cima si atterrava con l'angolo del soffitto).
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
  /** Atterraggi su una faccia ripida, in modalità parete (fianchi esterni dei loop). */
  steep: number;
  /** Uscite dal mondo in una fossa senza fondo. */
  pits: number;
}

/** C'è una tile di loop entro 3 tile dal centro dell'eroe, su uno dei due piani. */
function nearLoop(t: TerrainMap, x: number, y: number): boolean {
  const cx = Math.floor(x / T);
  const cy = Math.floor(y / T);
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (t.getTileDefAt(cx + dx, cy + dy, 0).visual === 'loop_curve' || t.getTileDefAt(cx + dx, cy + dy, 1).visual === 'loop_curve') return true;
    }
  }
  return false;
}

function sweep(t: TerrainMap): Sweep {
  const r: Sweep = { drops: 0, problems: [], steep: 0, pits: 0 };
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
          if (solidPx(t, p.x, p.y, p.layer, false)) r.problems.push(`${where}: finisce dentro il terreno`);
          if (p.angle > 95 && p.angle <= 160) {
            r.problems.push(`${where}: atterra con l'angolo del soffitto (${p.angle})`);
            continue;
          }
          if (p.angle > 32 && p.angle < 224) {
            if (nearLoop(t, p.x, p.y)) r.steep++;
            else r.problems.push(`${where}: atterra su una faccia ripida lontano dai loop (${p.angle})`);
            continue;
          }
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

  it('cadendo lungo la faccia esterna del loop si scende dalla spalla, mai dentro né sotto il pavimento', () => {
    // Emerald Coast Act 1, primo loop: cadute da 400 px sopra il pavimento, a 152–176 px a destra del centro del loop,
    // a 0, 6 e 12 di velocità verticale, sui due lati (a destra sul piano A, a sinistra sul piano B). Si atterra sulla
    // spalla, ripida, e la caduta diventa velocità a terra: entro 70 fotogrammi l'eroe ha lasciato la spalla (oggi al
    // massimo 51; prima ci restava appeso, con l'angolo della faccia interna)
    const level = buildStage('act1');
    const t = level.terrain;
    const loop = level.loops![0];
    const cx = loop.centerTx * T;
    const floorY = loop.bottomFloorTy * T;
    for (const side of [1, -1]) {
      for (const ysp of [0, 6, 12]) {
        for (let dx = 152; dx <= 176; dx += 2) {
          const where = `${side > 0 ? 'destra' : 'sinistra'} ${ysp}/${dx}`;
          const p = new Player(cx + side * dx, floorY - 236);
          p.ysp = ysp;
          p.layer = side > 0 ? 0 : 1;
          let left = -1;
          for (let i = 0; i < 300; i++) {
            p.step(NO_INPUT, t);
            expect(solidPx(t, p.x, p.y, p.layer, false) && solidPx(t, p.x, p.y + 4, p.layer, false), `${where}: dentro`).toBe(false);
            // In modalità parete y + raggio non sono i piedi: il controllo vale in aria e sul pavimento
            if (Math.abs(p.x - cx) < 240 && (!p.grounded || p.mode === CollisionMode.FLOOR)) {
              expect(p.y + p.heightRadius, `${where}: sotto il pavimento`).toBeLessThanOrEqual(floorY + 1);
            }
            const away = side * (p.x - cx) > 240;
            if (left < 0 && (away || (p.grounded && p.mode === CollisionMode.FLOOR && p.y + p.heightRadius >= floorY - 40))) left = i;
          }
          expect(left, `${where}: resta sulla spalla`).toBeGreaterThanOrEqual(0);
          expect(left, `${where}: resta sulla spalla`).toBeLessThan(70);
        }
      }
    }
  });

  it('sulla cima dei loop si atterra con l\'angolo del pavimento, sulla faccia esterna', () => {
    // Tutti i loop della campagna: cadute dritte sopra la cima, a piedi e in palla
    for (const st of STAGES) {
      const level = buildStage(st.id);
      for (const loop of level.loops ?? []) {
        const cx = loop.centerTx * T;
        const floorY = loop.bottomFloorTy * T;
        for (const dx of [-12, 0, 12]) {
          for (const ball of [false, true]) {
            const p = new Player(cx + dx, floorY - 420);
            p.layer = 0;
            if (ball) {
              p.rolling = true;
              p.widthRadius = 7;
              p.heightRadius = 14;
            }
            for (let i = 0; i < 200 && !p.grounded; i++) p.step(NO_INPUT, level.terrain);
            const where = `${st.id}, loop a ${loop.centerTx}, ${dx}, ${ball ? 'palla' : 'piedi'}`;
            expect(p.grounded, where).toBe(true);
            expect(angleDiff(p.angle, 0), `${where}: angolo ${p.angle}`).toBeLessThanOrEqual(8);
            // I piedi sulla faccia esterna dell'arco, in cima: sopra il vuoto interno del loop e mai dentro l'arco
            expect(solidPx(level.terrain, p.x, p.y, p.layer, false), `${where}: dentro`).toBe(false);
            expect(p.y + p.heightRadius, where).toBeLessThan(floorY - 2 * (loop.radiusTiles - 1) * T);
          }
        }
      }
    }
  });
});
