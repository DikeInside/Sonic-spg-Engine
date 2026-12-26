import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { RockCanvas, flat, launchCurve } from '../src/engine/rockCanvas';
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

/** Un pendio disegnato a pixel, di pendenza `slope`, che passa per la riga 50 alla colonna 60. */
function curve(slope: number): TerrainMap {
  const t = new TerrainMap(120, 90);
  new RockCanvas(120, 90).fill(0, 120, (x) => 50 + slope * (x - 60)).stampTo(t);
  return t;
}
const inRock = (t: TerrainMap, x: number, y: number): boolean => t.isSolidPixel(x, y, 0);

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

  /** Rampa di tile di serie che sale verso `up`, con il piano prima e dopo. */
  const stockRamp = (ids: number[], up: 1 | -1): TerrainMap => {
    const t = new TerrainMap(120, 90);
    for (let x = 0; x < 120; x++) {
      const k = Math.max(-1, Math.min(8 * ids.length, up === 1 ? x - 40 : 80 - x));
      const ramp = k >= 0 && k < 8 * ids.length;
      const y = 59 - (ramp ? Math.floor(k / ids.length) : k < 0 ? -1 : 7);
      t.setTile(x, y, ramp ? ids[up === 1 ? k % ids.length : ids.length - 1 - (k % ids.length)] : TILE.GRASS_FLAT, 'solid');
      for (let below = y + 1; below < 90; below++) t.setTile(x, below, TILE.DIRT_FULL, 'solid');
    }
    return t;
  };
  it('chi atterra veloce continua a muoversi, e non finisce mai nella roccia: il pavimento raggiunto dall\'alto non è un muro', () => {
    // A palla il centro è a 14 px dai piedi: a 16 px per frame finiva sotto la superficie e il sensore del muro fermava tutto
    const grounds: [string, TerrainMap][] = [
      ...[0, 0.1, -0.2, 0.35, -0.5, 0.75, -0.9, 1].map((k): [string, TerrainMap] => [`pendenza ${k}`, curve(k)]),
      ['45° di serie', stockRamp([TILE.SLOPE_45_UP], 1)],
      ['26° di serie a destra', stockRamp([TILE.SLOPE_26_UP_A, TILE.SLOPE_26_UP_B], 1)],
      ['26° di serie a sinistra', stockRamp([TILE.SLOPE_26_DOWN_A, TILE.SLOPE_26_DOWN_B], -1)],
      ['14° di serie a destra', stockRamp([TILE.SLOPE_14_UP_1, TILE.SLOPE_14_UP_2, TILE.SLOPE_14_UP_3, TILE.SLOPE_14_UP_4], 1)],
      ['14° di serie a sinistra', stockRamp([TILE.SLOPE_14_DOWN_1, TILE.SLOPE_14_DOWN_2, TILE.SLOPE_14_DOWN_3, TILE.SLOPE_14_DOWN_4], -1)],
    ];
    const bad: string[] = [];
    let k = 0;
    for (const [name, t] of grounds) {
      for (const xsp of [-11.3, -6.2, -1.7, 1.7, 6.2, 11.3]) {
        for (const ysp of [10.4, 13.1, 15.7]) {
          for (let i = 0; i < 40; i++, k++) {
            const p = new Player(56 * T + (k * 7.31) % (7 * T), 0, 'sonic');
            if (k % 2) Object.assign(p, { jumping: true, rolling: true, heightRadius: 14, widthRadius: 7 });
            while (!inRock(t, p.x, p.y)) p.y++;
            p.y -= 60 + ((k * 3.77) % 40);
            Object.assign(p, { grounded: false, xsp, ysp });
            let inside = 0;
            for (let f = 0; f < 40 && !p.grounded; f++) {
              p.step({ ...NO_INPUT, right: xsp > 0, left: xsp < 0 }, t);
              if (inRock(t, p.x, p.y)) inside++;
            }
            if (!p.grounded || inside > 0 || Math.abs(p.gsp) < 1) bad.push(`${name}: ${xsp}, ${ysp}, x ${p.x.toFixed(1)}, dentro ${inside}, gsp ${p.gsp.toFixed(2)}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('il fianco di un gradino resta un muro anche cadendo veloce: ci sale solo chi ha i piedi, o il centro, sopra lo spigolo', () => {
    let blocked = 0;
    let landed = 0;
    // La cima piana, e quella in discesa dalla parte opposta all'eroe: la pendenza non è una scusa per salire
    for (const down of [0, 0.5, 1]) {
      const t = new TerrainMap(80, 90);
      new RockCanvas(80, 90).fill(0, 80, () => 80).fill(40, 80, (x) => 40 + down * (x - 40)).stampTo(t);
      for (const xsp of [3, 6, 11, 16]) {
        for (const ysp of [6, 10, 13, 15.5]) {
          for (let k = 0; k < 40; k++) {
            const p = new Player(40 * T - 40 - (k % 5), 40 * T - 60 + k * 1.7, 'sonic');
            Object.assign(p, { grounded: false, jumping: true, rolling: true, heightRadius: 14, widthRadius: 7, xsp, ysp });
            let before = 0;
            for (let f = 0; f < 60 && !p.grounded && p.x < 41 * T && p.y < 42 * T; f++) {
              // Sopra lo spigolo con i piedi all'inizio del passo, o con il centro alla fine (SPG: un gradino basso si sale)
              before = Math.min(p.y + p.heightRadius, p.y + p.ysp);
              p.step({ ...NO_INPUT, right: true }, t);
            }
            const where = `cima ${down}, ${xsp}, ${ysp}, ${k}: ${(before - 40 * T).toFixed(1)} px sotto lo spigolo`;
            if (p.grounded) {
              landed++;
              // Se la cima scende dalla parte opposta, in un passo i piedi arrivano dove la superficie è già più in basso
              expect(before, where).toBeLessThanOrEqual(40 * T + 2 + down * 13);
            } else if (p.y > 40 * T && (down === 0 || p.x < 40 * T)) {
              blocked++;
              expect(p.x, where).toBeLessThanOrEqual(40 * T - 10);
            } else {
              // Passato sopra lo spigolo e ancora in aria, dove la cima scende
              expect(inRock(t, p.x, p.y), where).toBe(false);
            }
          }
        }
      }
    }
    expect(Math.min(blocked, landed)).toBeGreaterThan(200);
  });

  it('un pendio più ripido di 45° resta una parete: cadendoci contro veloce non si è tirati in su', () => {
    for (const slope of [-1.6, -2.2, -3.5]) {
      const t = curve(slope);
      for (const [xsp, ysp] of [[4, 10], [8, 10], [6, 13], [12, 13], [8, 15.5], [14, 15.5]]) {
        for (let k = 0; k < 40; k++) {
          const p = new Player(56 * T - (k % 7), 0, 'sonic');
          Object.assign(p, { grounded: false, jumping: true, rolling: true, heightRadius: 14, widthRadius: 7 });
          while (!inRock(t, p.x + 10, p.y)) p.y++;
          p.y -= 40 + k * 2.3;
          Object.assign(p, { xsp, ysp });
          for (let f = 0; f < 30 && !p.grounded; f++) {
            const before = p.y;
            p.step({ ...NO_INPUT, right: true }, t);
            // Il pavimento si prende al più a ysp + 8 px sopra i piedi (SPG)
            expect(p.y - before, `pendenza ${slope}, ${xsp}, ${ysp}, ${k}, frame ${f}`).toBeGreaterThan(-9);
          }
        }
      }
    }
  });

  it('Tails, volando basso contro una salita, non affonda nel terreno', () => {
    const sunk: string[] = [];
    for (const slope of [0.2, 0.25, 0.3, 0.6, 0.85]) {
      for (const dir of [1, -1] as const) {
        const t = curve(-slope * dir);
        for (let k = 0; k < 80; k++) {
          const x = (60 - 12 * dir) * T + k * 0.9;
          const p = new Player(x, 0, 'tails');
          while (!inRock(t, x + 10 * dir, p.y)) p.y++;
          p.y -= 16 + ((k * 7) % 40);
          Object.assign(p, { grounded: false, flying: true, flyTimer: 400, xsp: 6 * dir, ysp: k % 2 ? -0.6 : -2 });
          let f = 0;
          for (; f < 260 && !p.grounded && !inRock(t, p.x, p.y + 2); f++) p.step({ ...NO_INPUT, right: dir > 0, left: dir < 0 }, t);
          if (!p.grounded) sunk.push(`${slope}, ${dir}, ${k}, frame ${f}`);
        }
      }
    }
    expect(sunk).toEqual([]);
  });
});

describe('una parete, o un soffitto, sta dalla parte del sensore (Milestone 7, «il capo scavato»)', () => {
  /** Gioca finché atterra e dice se il centro dell'eroe è mai entrato nella roccia. */
  const sinks = (p: Player, t: TerrainMap, keys: typeof NO_INPUT, frames: number): boolean => {
    for (let f = 0; f < frames; f++) {
      p.step(keys, t);
      if (inRock(t, p.x, p.y)) return true;
    }
    return false;
  };

  it('un saltello basso in salita non finisce sotto il pavimento: la testa, arrivata nella salita, non la scambia per un soffitto', () => {
    // Sott'acqua, spinti da una corrente: si sale più piano del pendio, e la testa ci arriva prima dei piedi
    const bad: string[] = [];
    for (const dir of [1, -1] as const) {
      const t = curve(-0.4 * dir);
      const keys = { ...NO_INPUT, right: dir > 0, left: dir < 0 };
      for (const hero of ['sonic', 'tails', 'knuckles'] as const) {
        for (let speed = 5; speed <= 7; speed += 0.5) {
          for (let k = 0; k < 64; k++) {
            const p = new Player((60 - 8 * dir) * T + k * dir, 0, hero);
            while (!inRock(t, p.x, p.y)) p.y++;
            p.y -= p.heightRadius;
            Object.assign(p, { grounded: true, gsp: speed * dir, underwater: true });
            p.step(keys, t);
            p.step({ ...keys, jumpPressed: true, jumpHeld: true }, t);
            p.xsp = speed * dir;
            if (sinks(p, t, keys, 60)) bad.push(`${hero} ${dir} ${speed} ${k}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('cadendo veloce nell\'angolo fra una salita e una parete non si passa attraverso la parete', () => {
    const bad: string[] = [];
    for (const dir of [1, -1] as const) {
      const rock = new RockCanvas(80, 40);
      if (dir > 0) rock.fill(0, 34, flat(32)).fill(34, 40, launchCurve(34, 32, 6)).fill(40, 80, flat(16));
      else rock.fill(46, 80, flat(32)).fill(40, 46, launchCurve(46, 32, 6, -1)).fill(0, 40, flat(16));
      const t = new TerrainMap(80, 40);
      rock.stampTo(t);
      for (const hero of ['sonic', 'tails', 'knuckles'] as const) {
        for (let xsp = 5; xsp <= 8; xsp += 0.25) {
          for (let k = 0; k < 16; k++) {
            const p = new Player((40 - 4 * dir) * T + k * dir, 20 * T + k * 5, hero);
            Object.assign(p, { grounded: false, xsp: xsp * dir, ysp: 5.5 });
            if (sinks(p, t, { ...NO_INPUT, right: dir > 0, left: dir < 0 }, 90)) bad.push(`${hero} ${dir} ${xsp} ${k}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('in cima a una curva di lancio (Milestone 7, «il capo scavato»)', () => {
  /** La curva fra un piano a riga `foot` e uno `r` tile più in alto, verso destra o verso sinistra. */
  const lip = (foot: number, r: number, dir: 1 | -1): TerrainMap => {
    const rock = new RockCanvas(80, 40);
    if (dir > 0) rock.fill(0, 40, flat(foot)).fill(40, 40 + r, launchCurve(40, foot, r)).fill(40 + r, 80, flat(foot - r));
    else rock.fill(40, 80, flat(foot)).fill(40 - r, 40, launchCurve(40, foot, r, -1)).fill(0, 40 - r, flat(foot - r));
    const t = new TerrainMap(80, 40);
    rock.stampTo(t);
    return t;
  };

  it('chi arriva di corsa o in palla non resta mai fermo a mezza parete con la velocità addosso', () => {
    // Prima, col ciglio a mezza tile, un arrivo su dieci si congelava: a pavimento, sulla parete, di nuovo a pavimento…
    for (const hero of ['sonic', 'tails', 'knuckles'] as const) {
      for (const dir of [1, -1] as const) {
        for (const foot of [25, 25.5]) {
          for (const r of [2, 3, 4, 6]) {
            const t = lip(foot, r, dir);
            for (const ball of [false, true]) {
              for (let speed = 3; speed <= 15; speed += 0.25) {
                const p = new Player((40 - 10 * dir) * T, 0, hero);
                p.y = foot * T - p.heightRadius;
                p.grounded = true;
                p.gsp = p.xsp = speed * dir;
                const keys = { ...NO_INPUT, right: !ball && dir > 0, left: !ball && dir < 0, down: ball };
                let still = 0;
                let up = false;
                for (let f = 0; f < 260 && !up; f++) {
                  const [x, y] = [p.x, p.y];
                  p.step(keys, t);
                  still = p.grounded && Math.abs(p.gsp) > 1 && Math.abs(p.x - x) + Math.abs(p.y - y) < 0.01 ? still + 1 : 0;
                  expect(still, `${hero}, ciglio ${foot - r}, raggio ${r}, verso ${dir}, a ${speed}${ball ? ' in palla' : ''}`).toBeLessThan(3);
                  up = p.grounded && (p.x - (40 + r * dir) * T) * dir > 8;
                }
                // Da 3 tile di raggio in su, con la velocità che serve per salire si finisce sul piano in alto
                if (!ball && r >= 3 && speed >= 4 + r) expect(up, `${hero}, raggio ${r}, verso ${dir}, a ${speed}: in cima`).toBe(true);
              }
            }
          }
        }
      }
    }
  });
});
