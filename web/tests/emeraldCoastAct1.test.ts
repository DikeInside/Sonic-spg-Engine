import { beforeAll, describe, expect, it } from 'vitest';
import { CollisionMode, TILE_SIZE } from '../src/engine/constants';
import { Player, type InputState } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { CAMPAIGN_BADNIKS } from '../src/game/campaignBadniks';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { EMERALD_ACT1, buildEmeraldCoastAct1 } from '../src/game/levelEmeraldCoastAct1';
import type { SpringObj } from '../src/game/objectTypes';
import { buildStage } from '../src/game/stages';

/**
 * Emerald Coast Act 1, il livello pilota della Milestone 7: strada alta, spiaggia e grotte, in quattro tempi. Questi
 * test controllano che il disegno regga: si attraversa con tutti gli eroi incontrando la presentazione del
 * Gabbiadrone, ogni molla porta allo strato sopra anche a chi ci arriva di corsa, da ogni grotta si esce, nessuna
 * fossa uccide, i loop riescono, i segnapunti stanno dove l'eroe passa a terra, la spiaggia non è un lungo piano.
 */

const T = TILE_SIZE;
const L = EMERALD_ACT1;
const NO: InputState = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };
type Hero = 'sonic' | 'tails' | 'knuckles';
const HEROES: Hero[] = ['sonic', 'tails', 'knuckles'];

/** Riga del primo tile pieno dall'alto nella colonna, a partire da `from` (H se non ce n'è). */
const firstSolid = (level: LevelData, tx: number, from = 0): number => {
  let ty = from;
  while (ty < level.terrain.height && level.terrain.getTileDefAt(tx, ty, 0).kind === 'empty') ty++;
  return ty;
};

const beatOf = (x: number) => L.beats.findIndex((b) => x >= b.tx0 * T && x < (b.tx1 + 1) * T);

beforeAll(() => {
  registerBuiltinPlugins();
});

describe('Emerald Coast Act 1 — il disegno', () => {
  it('quattro tempi uno dopo l\'altro, tre loop, l\'anello gigante sulla sporgenza del cielo, l\'arena alla fine', () => {
    const level = buildEmeraldCoastAct1();
    expect(level.terrain.width).toBe(L.width);
    expect(L.width * T).toBeGreaterThanOrEqual(13_900);
    expect(L.beats.map((b) => b.name)).toEqual(['presentazione', 'sviluppo', 'svolta', 'chiusura']);
    expect(L.beats[0].tx0).toBe(0);
    for (let i = 1; i < L.beats.length; i++) expect(L.beats[i].tx0, L.beats[i].name).toBe(L.beats[i - 1].tx1 + 1);
    expect(L.beats[L.beats.length - 1].tx1).toBe(L.width - 1);

    expect(level.loops).toHaveLength(3);
    // Uno in fondo alla conca, uno sulla strada alta, uno dopo la discesa
    expect(level.loops!.filter((l) => l.bottomFloorTy === L.high)).toHaveLength(1);

    const o = level.objects;
    expect(o.giantRings).toHaveLength(1);
    const ring = o.giantRings[0];
    expect(level.terrain.getTileDefAt(Math.floor(ring.x / T), L.sky, 0).kind).not.toBe('empty');
    expect(L.sky * T - ring.y).toBeGreaterThan(0);
    expect(L.sky * T - ring.y).toBeLessThan(48);

    const boss = o.boss!;
    expect(boss.kind).toBe('eggmobile');
    expect(boss.arenaMaxX).toBeLessThanOrEqual(L.width * T);
    expect(beatOf(boss.arenaMinX)).toBe(3);
  });

  it('nessuna fossa senza fondo: ogni colonna ha un pavimento entro le grotte, fino in fondo alla mappa', () => {
    const level = buildEmeraldCoastAct1();
    for (let tx = 0; tx < L.width; tx++) {
      expect(firstSolid(level, tx), `colonna ${tx}`).toBeLessThanOrEqual(L.grotto);
      expect(level.terrain.getTileDefAt(tx, level.terrain.height - 1, 0).kind, `colonna ${tx}`).not.toBe('empty');
    }
  });

  it('strati: la strada alta nei primi tre tempi, le grotte nel secondo, le pozze della caletta nel terzo', () => {
    const level = buildEmeraldCoastAct1();
    const count = (i: number) => L.islands.filter(([a]) => a >= L.beats[i].tx0 && a <= L.beats[i].tx1).length;
    expect(count(0)).toBeGreaterThanOrEqual(1);
    expect(count(1)).toBeGreaterThanOrEqual(4);
    expect(count(2)).toBeGreaterThanOrEqual(4);
    expect(count(3)).toBe(0);
    for (const [a, z, ty] of L.islands) {
      for (let tx = a; tx <= z; tx++) {
        expect(level.terrain.getTileDefAt(tx, ty, 0).kind, `isola ${a}-${z}, colonna ${tx}`).not.toBe('empty');
        // Sotto l'isola almeno 9 tile d'aria: un salto (96 px) più l'eroe (40 px) non tocca il fondo
        expect(firstSolid(level, tx, ty + 2) - ty, `isola ${a}-${z}, colonna ${tx}`).toBeGreaterThanOrEqual(11);
      }
    }
    for (const g of L.grottoes) {
      expect(beatOf(g.tx0 * T), `grotta ${g.tx0}`).toBe(1);
      expect(g.pit[0]).toBeGreaterThan(g.tx0);
      // La molla è in fondo: l'eroe fermo contro il muro (9 px) le sta sopra (scatta entro 18 px). La lastra arriva
      // fino all'ultima colonna
      expect((g.tx1 + 1 - g.spring) * T).toBeLessThanOrEqual(24);
      expect(g.slab[0]).toBeLessThanOrEqual(g.spring - 6);
      expect(g.slab[1]).toBe(g.tx1);
    }
    for (const [a] of L.pools) expect(beatOf(a * T), `pozza ${a}`).toBe(2);
    // I ponti tengono unita la strada alta: dal primo piedistallo alla collina nessun varco supera 21 tile
    for (const [a, z] of L.bridges) {
      for (let tx = a; tx <= z; tx++) expect(level.terrain.getTileDefAt(tx, L.high, 0).kind, `ponte ${a}-${z}`).toBe('top_only');
    }
    const spans = [...L.islands.map(([a, z]) => [a, z]), ...L.bridges].sort((p, q) => p[0] - q[0]);
    for (let i = 1; i < spans.length; i++) {
      const gap = spans[i][0] - Math.max(...spans.slice(0, i).map((s) => s[1])) - 1;
      expect(gap, `varco prima di ${spans[i][0]}`).toBeLessThanOrEqual(21);
    }
    expect(spans[0][0]).toBe(L.pedestals[0] - 3);
    expect(spans[spans.length - 1][1]).toBeGreaterThanOrEqual(L.beats[3].tx0 + 20);
  });

  it('la spiaggia non resta piana per più di 40 tile di fila (fuori dai loop e dall\'arena)', () => {
    const level = buildEmeraldCoastAct1();
    const arena = Math.floor(level.objects.boss!.arenaMinX / T);
    let longest = 0;
    let run = 0;
    let last = -1;
    for (let tx = 0; tx < arena; tx++) {
      if (level.loops!.some((l) => Math.abs(tx - l.centerTx) <= 9)) {
        run = 0;
        last = -1;
        continue;
      }
      // La strada bassa: il primo tile pieno sotto le isole, senza contare i piedistalli delle molle
      let ty = firstSolid(level, tx, L.high + 3);
      if (ty === L.pedestal) ty = firstSolid(level, tx, ty + 1);
      run = ty === last ? run + 1 : 1;
      last = ty;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeLessThanOrEqual(40);
  });

  it('ogni molla porta allo strato sopra, da ferma o di corsa, tenendo destra o lasciando i tasti', () => {
    const springs = buildEmeraldCoastAct1().objects.springs;
    expect(springs.length).toBeGreaterThanOrEqual(9);
    expect(springs.every((s) => s.dir === 'up')).toBe(true);
    const onPedestal = (sp: SpringObj) => sp.y === L.pedestal * T && L.pedestals.includes(sp.x / T);
    expect(springs.filter(onPedestal)).toHaveLength(L.pedestals.length);
    /** Prove: [velocità, destra tenuta]. Nelle grotte, nella caletta e sui piedistalli si arriva anche di corsa. */
    const cases = (sp: SpringObj): [number, boolean][] =>
      sp.y === L.grotto * T
        ? [[0, false], [2, true], [4, true], [6, true]]
        : sp.y >= L.pedestal * T
          ? [[0, false], [0, true], [3, true], [6, true]]
          : [[0, false], [0, true]];
    for (const [i, sp] of springs.entries()) {
      for (const [v, right] of cases(sp)) {
        const level = buildEmeraldCoastAct1();
        const o = level.objects;
        o.enemies.length = 0;
        let p: Player;
        if (v === 0) {
          p = new Player(sp.x, sp.y - 40);
        } else {
          // Di corsa: dal pavimento della molla (sul piedistallo, dalla sua parte sinistra)
          p = new Player(sp.x - (onPedestal(sp) ? 5 * T : 48), sp.y - 20);
          for (let f = 0; f < 10; f++) p.step(NO, level.terrain);
          p.gsp = v;
        }
        const state = { score: 0, rings: 10, respawnX: 0, respawnY: 0, actClear: false };
        let up = false;
        let landed: number | undefined;
        for (let f = 0; f < 300 && landed === undefined; f++) {
          p.step({ ...NO, right }, level.terrain);
          o.update(p, level.terrain, state);
          if (!p.grounded && p.ysp < -4) up = true;
          if (up && p.grounded) landed = p.y + p.heightRadius;
        }
        const where = `molla ${i} a x ${sp.x}, ${v} px/frame${right ? ', destra' : ''}`;
        expect(landed, where).toBeDefined();
        // Almeno otto tile più in alto (la strada alta è a 11-12 tile, la sporgenza del cielo a 9)
        expect(landed!, where).toBeLessThanOrEqual(sp.y - 8 * T);
      }
    }
  });

  it('l\'anello gigante si prende solo dall\'alto: nessun pavimento vicino è a portata di salto', () => {
    const level = buildEmeraldCoastAct1();
    const ring = level.objects.giantRings[0];
    const rtx = Math.floor(ring.x / T);
    for (let tx = rtx - 8; tx <= rtx + 8; tx++) {
      for (let ty = L.sky + 1; ty < level.terrain.height; ty++) {
        const solid = level.terrain.getTileDefAt(tx, ty, 0).kind !== 'empty';
        const airAbove = level.terrain.getTileDefAt(tx, ty - 1, 0).kind === 'empty';
        // Salto 96 px più l'altezza dell'eroe: da qui l'anello resta fuori portata
        if (solid && airAbove) expect(ty * T - ring.y, `pavimento ${tx},${ty}`).toBeGreaterThan(96 + 40);
      }
    }
  });

  it('i tre loop si fanno a velocità di corsa (6 px/frame), girando tutto il cerchio', () => {
    for (const loop of buildEmeraldCoastAct1().loops!) {
      const level = buildEmeraldCoastAct1();
      const p = new Player((loop.centerTx - 14) * T, loop.bottomFloorTy * T - 20);
      for (let i = 0; i < 10; i++) p.step(NO, level.terrain);
      expect(p.grounded, `loop ${loop.centerTx}`).toBe(true);
      p.gsp = 6;
      const modes = new Set<CollisionMode>();
      for (let f = 0; f < 400 && p.x <= (loop.centerTx + 12) * T; f++) {
        p.step({ ...NO, right: true }, level.terrain);
        modes.add(p.mode);
      }
      expect(modes.has(CollisionMode.CEILING), `loop ${loop.centerTx}`).toBe(true);
      expect(p.x, `loop ${loop.centerTx}`).toBeGreaterThan((loop.centerTx + 12) * T);
    }
  });

  it('denso: ogni tempo ha anelli, nemici e monitor, e nessun tratto di 50 tile resta senza anelli', () => {
    const level = buildStage('act1');
    const o = level.objects;
    const perBeat = L.beats.map(() => ({ rings: 0, foes: 0, monitors: 0 }));
    for (const r of o.rings) perBeat[beatOf(r.x)].rings++;
    for (const e of o.enemies) perBeat[beatOf(e.startX)].foes++;
    for (const b of o.pluginBadniks) perBeat[beatOf(b.startX)].foes++;
    for (const m of o.monitors) perBeat[beatOf(m.x)].monitors++;
    for (const [i, b] of perBeat.entries()) {
      expect(b.rings, L.beats[i].name).toBeGreaterThanOrEqual(45);
      expect(b.foes, L.beats[i].name).toBeGreaterThanOrEqual(3);
      expect(b.monitors, L.beats[i].name).toBeGreaterThanOrEqual(2);
    }
    expect(o.rings.length).toBeGreaterThanOrEqual(280);
    expect(o.enemies.length).toBeGreaterThanOrEqual(18);
    expect(o.monitors.length).toBeGreaterThanOrEqual(12);
    const arena = Math.floor(o.boss!.arenaMinX / (50 * T));
    for (let s = 0; s < arena; s++) {
      const n = o.rings.filter((r) => Math.floor(r.x / (50 * T)) === s).length;
      expect(n, `tratto ${s * 50}-${s * 50 + 49}`).toBeGreaterThanOrEqual(8);
    }
    // Nessun anello dentro il terreno
    for (const r of o.rings) {
      expect(level.terrain.getTileDefAt(Math.floor(r.x / T), Math.floor(r.y / T), 0).kind, `anello ${r.x},${r.y}`).toBe('empty');
    }
  });

  it('i sei Gabbiadroni della campagna: uno per tempo almeno, la presentazione per primo, uno in alto e uno nella caletta', () => {
    const list = CAMPAIGN_BADNIKS.act1;
    expect(list).toHaveLength(6);
    expect(list.every((b) => b.kind === 'skimmer')).toBe(true);
    expect(list[0].tier).toBe('intro');
    expect(beatOf(list[0].x)).toBe(0);
    for (let i = 0; i < L.beats.length; i++) expect(list.some((b) => beatOf(b.x) === i), L.beats[i].name).toBe(true);
    // y del Gabbiadrone = pavimento − 104
    expect(list.some((b) => b.y === L.high * T - 104)).toBe(true);
    expect(list.some((b) => b.y === L.cove * T - 104)).toBe(true);
  });
});

describe('Emerald Coast Act 1 — attraversamento', () => {
  interface Run {
    reached: boolean;
    frames: number;
    deaths: number;
    warps: number;
    checkpoints: number[];
    /** Incontri della campagna in cui l'eroe è passato, a terra sul pavimento del Gabbiadrone, entro 60 px. */
    met: Set<number>;
    /** Quota dei piedi all'arrivo. */
    feet: number;
  }

  /**
   * Il giocatore automatico dei test di campagna: tiene destra, salta i monitor, se si blocca prova spindash, salto
   * e rincorsa; dopo otto tentativi salta avanti (e lo conta). Salta solo da terra (non vola e non plana). Prende i
   * colpi di nemici e Badnik, ma gli anelli non finiscono: muore solo cadendo o schiacciato. Parte dalla partenza o
   * da `from`, e si ferma all'arena del boss o quando `done` lo dice.
   */
  const cross = (hero: Hero, delay: number, from?: { x: number; y: number }, done?: (p: Player) => boolean): Run => {
    const level = buildStage('act1');
    const o = level.objects;
    const trigger = o.boss!.triggerX;
    const sx = from?.x ?? level.spawnX;
    const sy = from?.y ?? level.spawnY;
    const p = new Player(sx, sy, hero);
    const state = { score: 0, rings: 50, lives: 3, nextLifeRings: 100, respawnX: sx, respawnY: sy, actClear: false };
    const script: InputState[] = Array.from({ length: delay }, () => ({ ...NO }));
    const run: Run = { reached: false, frames: 0, deaths: 0, warps: 0, checkpoints: [], met: new Set(), feet: 0 };
    let bestX = p.x;
    let stuck = 0;
    let attempt = 0;
    for (let f = 0; f < 6000 && run.deaths <= 5; f++) {
      run.frames = f;
      state.rings = 50;
      let inp: InputState = { ...NO, right: true };
      if (script.length > 0) {
        inp = script.shift()!;
        if (inp.jumpPressed && !p.grounded) inp = { ...inp, jumpPressed: false };
      } else if (
        p.grounded &&
        o.monitors.some((m) => !m.broken && m.x - p.x > 8 && m.x - p.x < 20 + Math.abs(p.gsp) * 6 && Math.abs(m.y - (p.y + p.heightRadius)) < 12)
      ) {
        inp = { ...NO, right: true, jumpPressed: true, jumpHeld: true };
        for (let i = 0; i < 24; i++) script.push({ ...NO, right: true, jumpHeld: true });
      }
      p.step(inp, level.terrain);
      if (!p.dead) o.update(p, level.terrain, state, level.waterLevelY, undefined, 1);
      if (p.dead) {
        run.deaths++;
        p.dead = false;
        p.x = state.respawnX;
        p.y = state.respawnY;
        p.xsp = p.ysp = p.gsp = 0;
      }
      const feet = p.y + p.heightRadius;
      for (const [i, b] of CAMPAIGN_BADNIKS.act1.entries()) {
        if (p.grounded && Math.abs(p.x - b.x) < 60 && Math.abs(feet - (b.y + 104)) < 16) run.met.add(i);
      }
      if (done ? done(p) : p.x >= trigger) {
        run.reached = true;
        run.feet = feet;
        break;
      }
      if (p.x > bestX + 4) {
        bestX = p.x;
        stuck = 0;
        attempt = 0;
      } else if (attempt >= 8 && p.grounded) {
        const nx = bestX + 256;
        p.x = nx;
        p.y = firstSolid(level, Math.floor(nx / T)) * T - p.heightRadius - 1;
        p.xsp = p.ysp = p.gsp = 0;
        bestX = nx;
        attempt = stuck = 0;
        run.warps++;
      } else if (++stuck > 45 && script.length === 0 && p.grounded) {
        stuck = 0;
        attempt++;
        if (attempt % 3 === 0) {
          for (let i = 0; i < 50; i++) script.push({ ...NO, left: true });
          for (let i = 0; i < 20; i++) script.push({ ...NO });
        } else if (attempt % 3 === 1) {
          script.push({ ...NO, right: true });
          for (let i = 0; i < 4; i++) script.push({ ...NO, down: true });
          for (let r = 0; r < 4; r++) {
            script.push({ ...NO, down: true, jumpPressed: true, jumpHeld: true });
            script.push({ ...NO, down: true }, { ...NO, down: true });
          }
        } else {
          script.push({ ...NO, right: true, jumpPressed: true, jumpHeld: true });
          for (let i = 0; i < 40; i++) script.push({ ...NO, right: true, jumpHeld: true });
        }
      }
    }
    run.checkpoints = o.checkpoints.filter((c) => c.activated).map((c) => c.x);
    return run;
  };

  for (const hero of HEROES) {
    it(`${hero}: arriva al boss in meno di un minuto, senza morti né salti avanti, passando dalla presentazione del Gabbiadrone e toccando un segnapunti per tempo`, () => {
      for (const delay of [0, 23]) {
        const run = cross(hero, delay);
        const where = `${hero}, ritardo ${delay}`;
        expect(run.reached, where).toBe(true);
        expect(run.deaths, where).toBe(0);
        expect(run.warps, where).toBe(0);
        expect(run.frames, where).toBeLessThan(3600);
        // Chi tiene destra resta sulla spiaggia e incontra la presentazione, a terra
        expect(run.met.has(0), where).toBe(true);
        for (let i = 0; i < L.beats.length; i++) {
          expect(run.checkpoints.some((x) => beatOf(x) === i), `${where}: ${L.beats[i].name}`).toBe(true);
        }
      }
    });
  }

  it('da ogni grotta si esce: chi cade nel buco arriva in fondo e la molla lo riporta sulla spiaggia', () => {
    for (const g of L.grottoes) {
      for (const hero of HEROES) {
        const from = { x: ((g.pit[0] + g.pit[1] + 1) / 2) * T, y: L.beach * T - 20 };
        const run = cross(hero, 0, from, (p) => p.grounded && p.x > (g.tx1 + 2) * T);
        const where = `grotta ${g.tx0}, ${hero}`;
        expect(run.reached, where).toBe(true);
        expect(run.deaths, where).toBe(0);
        expect(run.warps, where).toBe(0);
        // Fuori, sulla spiaggia (non più nella grotta), in meno di 40 s
        expect(run.feet, where).toBeLessThanOrEqual(L.roof * T);
        expect(run.frames, where).toBeLessThan(2400);
      }
    }
  });

  it('chi cade dalla strada alta non atterra addosso a un Gabbiadrone (da ogni bordo, a ogni velocità)', () => {
    const edges = [...L.islands.map(([, z, ty]) => [z, ty] as const), ...L.bridges.map(([, z]) => [z, L.high] as const)];
    const bad: string[] = [];
    for (const [z, ty] of edges) {
      // Il bordo dell'isola di un Gabbiadrone fa parte del suo incontro
      if (CAMPAIGN_BADNIKS.act1.some((b) => b.y + 104 === ty * T && Math.abs(b.x - z * T) < 160)) continue;
      for (const v of [0.5, 3, 6, 9]) {
        for (const wait of [0, 60, 120]) {
          for (const right of [true, false]) {
            const level = buildStage('act1');
            const o = level.objects;
            const p = new Player(z * T, ty * T - 20);
            const state = { score: 0, rings: 50, lives: 3, nextLifeRings: 100, respawnX: 0, respawnY: 0, actClear: false };
            // L'attesa sposta i nemici lungo la loro pattuglia
            for (let f = 0; f < wait + 10; f++) {
              p.x = z * T;
              p.xsp = p.gsp = 0;
              p.invulnTimer = 5;
              p.step(NO, level.terrain);
              o.update(p, level.terrain, state);
            }
            p.invulnTimer = 0;
            p.gsp = p.xsp = v;
            let left = false;
            let landed = -1;
            for (let f = 0; f < 240 && (landed < 0 || f - landed <= 40); f++) {
              const was = p.hurt;
              p.step({ ...NO, right: right || f < 2 }, level.terrain);
              o.update(p, level.terrain, state, level.waterLevelY, undefined, 1);
              if (!p.grounded) left = true;
              if (left && landed < 0 && p.grounded) landed = f;
              if (left && p.hurt && !was) {
                const near = o.pluginBadniks.some((b) => b.inst && Math.hypot(b.inst.x - p.x, b.inst.y - p.y) < 80);
                if (near) bad.push(`bordo ${z}, ${v} px/frame, attesa ${wait}${right ? ', destra' : ''}`);
                break;
              }
            }
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
