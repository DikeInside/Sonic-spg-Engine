import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TILE } from '../src/engine/tiles';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { CAMPAIGN_BADNIKS } from '../src/game/campaignBadniks';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { EMERALD_ACT1, buildEmeraldCoastAct1 } from '../src/game/levelEmeraldCoastAct1';
import { buildStage } from '../src/game/stages';
import { StageSim, freshStageState } from '../src/game/stageSim';
import { fishProblems, waterfallProblems } from '../src/game/waterRules';
import { NO_INPUT, firstSolid, runBot } from './kit';

/**
 * Emerald Coast Act 1, «il vento di mare» (livello pilota della Milestone 7, seconda versione): tre strade vicine
 * (scogliera, spiaggia, mare) unite dagli aquiloni, in quattro tempi. Questi test controllano che il disegno regga:
 * terreno vario, strade vicine, roccia mai sospesa nel vuoto, piattaforme che crollano solo sopra la spiaggia o il
 * mare, la strada alta più veloce, aquiloni che non entrano nella roccia e lasciano dove si atterra, l'anello gigante
 * per chi si lascia al momento giusto, un'uscita da ogni tratto di mare, la densità, i Gabbiadroni, l'attraversamento.
 */

const T = TILE_SIZE;
const L = EMERALD_ACT1;
const NO = NO_INPUT;
type Hero = 'sonic' | 'tails' | 'knuckles';
const HEROES: Hero[] = ['sonic', 'tails', 'knuckles'];

const beatOf = (x: number) => L.beats.findIndex((b) => x >= b.tx0 * T && x < (b.tx1 + 1) * T);
const inWater = (tx: number) => L.waters.some(([a, b]) => tx >= a && tx <= b);
const inLoop = (tx: number) => L.loops.some((l) => Math.abs(tx - l.centerTx) <= l.radiusTiles + 12);
const underCliff = (tx: number) => L.cliffs.some(([a, b]) => tx >= a && tx <= b);

/** Pavimento della strada principale (la spiaggia) alla colonna, in px, al centro della colonna. */
function roadFloor(level: LevelData, tx: number): number {
  const x = tx * T + 8;
  let y = underCliff(tx) ? 37 * T : 0;
  for (; y < level.terrain.height * T; y++) {
    const d = level.terrain.getTileDefAt(tx, Math.floor(y / T), 0);
    if (d.kind === 'solid' && d.mask[(y & 15) * 16 + (x & 15)]) return y;
  }
  return y;
}

/** Un livello senza nemici né monitor: per le misure di percorso. */
function calm(level: LevelData): LevelData {
  level.objects.enemies.length = 0;
  level.objects.pluginBadniks.length = 0;
  level.objects.monitors.length = 0;
  return level;
}

/** Corsa a destra con salti alle colonne date; restituisce i frame fino a `until` (-1 se non ci arriva). */
function runRight(level: LevelData, from: { x: number; y: number }, jumpsAt: number[], until: (p: Player) => boolean, max = 2400) {
  const p = new Player(from.x, from.y);
  const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
  const todo = [...jumpsAt];
  let hold = 0;
  for (let f = 0; f < max; f++) {
    const jump = p.grounded && todo.length > 0 && p.x >= todo[0] * T;
    if (jump) {
      todo.shift();
      hold = 20;
    }
    sim.step({ ...NO, right: true, jumpPressed: jump, jumpHeld: jump || hold-- > 0 });
    if (p.dead) return -1;
    if (until(p)) return f;
  }
  return -1;
}

/** Fa prendere all'eroe l'aquilone `i` di corsa e lo porta fino in fondo (o fino a `jumpAt`, frame dalla presa). */
function rideKite(i: number, jumpAt = -1, hero: Hero = 'sonic') {
  const k = L.kites[i];
  const level = calm(buildStage('act1'));
  const p = new Player(k.tx * T + 8 - 60, k.floor * T - 20, hero);
  const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
  let grab = -1;
  let release: { x: number; y: number } | null = null;
  let land: { x: number; feet: number; underwater: boolean } | null = null;
  for (let f = 0; f < 900 && !land && !p.dead; f++) {
    const jump = grab >= 0 && f - grab === jumpAt;
    sim.step({ ...NO, right: grab < 0 && f < 60, jumpPressed: jump, jumpHeld: jump });
    if (grab < 0 && p.objectHang) grab = f;
    if (grab >= 0 && !release && !p.objectHang) release = { x: p.x, y: p.y };
    if (release && p.grounded) land = { x: p.x, feet: p.y + p.heightRadius, underwater: p.underwater };
  }
  return { level, grab, release, land, dead: p.dead };
}

/** Fine della rotta dell'aquilone: dove sta il centro dell'eroe appeso. */
function kiteEnd(i: number) {
  const k = L.kites[i];
  let x = k.tx * T + 8;
  let y = k.floor * T - 16 - 20 + 16;
  for (const [dx, dy] of k.route) {
    x += dx * T;
    y += dy * T;
  }
  return { x, y };
}

beforeAll(() => {
  registerBuiltinPlugins();
});

describe('Emerald Coast Act 1 — il disegno', () => {
  it('quattro tempi uno dopo l\'altro, tre strade vicine (scogliera 7 tile sopra la spiaggia, mare 3 sotto), nessuna fossa, l\'arena in cima al faro', () => {
    const level = buildEmeraldCoastAct1();
    expect(level.terrain.width).toBe(L.width);
    expect(L.width * T).toBeGreaterThanOrEqual(14_000);
    expect(L.beats.map((b) => b.name)).toEqual(['presentazione', 'sviluppo', 'svolta', 'chiusura']);
    expect(L.beats[0].tx0).toBe(0);
    for (let i = 1; i < L.beats.length; i++) expect(L.beats[i].tx0, L.beats[i].name).toBe(L.beats[i - 1].tx1 + 1);
    expect(L.beats[L.beats.length - 1].tx1).toBe(L.width - 1);
    expect(L.beach - L.cliff).toBe(7);
    expect(L.sea - L.beach).toBe(3);
    expect(level.waterLevelY).toBe(L.sea * T);
    // Le scogliere stanno a una quota vicina a quella della strada alta (32..36)
    for (const [a, b] of L.cliffs) {
      for (let tx = a; tx <= b; tx++) {
        if (inLoop(tx)) continue;
        const top = firstSolid(level, tx);
        expect(top, `scogliera, colonna ${tx}`).toBeGreaterThanOrEqual(L.cliff - 2);
        expect(top, `scogliera, colonna ${tx}`).toBeLessThanOrEqual(L.cliff + 2);
      }
    }
    // Ogni colonna ha un pavimento: niente fosse senza fondo
    for (let tx = 0; tx < L.width; tx++) expect(firstSolid(level, tx), `colonna ${tx}`).toBeLessThan(level.terrain.height);
    // L'arena è l'ultima schermata, in cima al faro
    const boss = level.objects.boss!;
    expect(boss.arenaMaxX).toBe(L.width * T);
    expect(boss.arenaMaxX - boss.arenaMinX).toBe(424);
    expect(firstSolid(level, Math.floor(boss.homeX / T))).toBe(L.lighthouse);
  });

  it('terreno vario: pendenze a 14°, 26° e 45° in su e in giù, almeno tre conche, il trampolino, loop di raggio 8 e 12, il cavatappi', () => {
    const level = buildEmeraldCoastAct1();
    const seen = new Set<number>();
    for (let tx = 0; tx < L.width; tx++) {
      for (let ty = 0; ty < L.height; ty++) seen.add(level.terrain.getTileIdAt(tx, ty, 0));
    }
    const slopes = {
      '14 su': TILE.SLOPE_14_UP_1,
      '14 giù': TILE.SLOPE_14_DOWN_1,
      '26 su': TILE.SLOPE_26_UP_A,
      '26 giù': TILE.SLOPE_26_DOWN_A,
      '45 su': TILE.SLOPE_45_UP,
      '45 giù': TILE.SLOPE_45_DOWN,
    };
    for (const [name, tile] of Object.entries(slopes)) expect(seen.has(tile), name).toBe(true);
    // Conche: la spiaggia scende e risale entro 12 colonne
    let dips = 0;
    for (let tx = 1; tx < L.width - 12; tx++) {
      if (inWater(tx) || inLoop(tx)) continue;
      const y0 = roadFloor(level, tx - 1);
      if (roadFloor(level, tx) <= y0) continue;
      if (roadFloor(level, tx - 2) > y0) continue;
      for (let k = 2; k <= 12; k++) {
        if (roadFloor(level, tx + k) <= y0) {
          dips++;
          break;
        }
      }
    }
    expect(dips).toBeGreaterThanOrEqual(3);
    // Il trampolino: una rampa che sale e poi il vuoto
    for (const [a, b] of L.trampolines) {
      const top0 = firstSolid(level, a);
      const top1 = firstSolid(level, b);
      expect(top1, `trampolino ${a}`).toBeLessThan(top0);
      expect(firstSolid(level, b + 1), `trampolino ${a}`).toBeGreaterThan(top1 + 2);
    }
    expect(new Set(level.loops!.map((l) => l.radiusTiles))).toEqual(new Set([8, 12]));
    expect(level.objects.pluginGimmicks.filter((g) => g.kind === 'corkscrew')).toHaveLength(1);
  });

  it('la spiaggia non resta piana per più di 24 tile di fila (fuori dai loop, dal mare e dall\'arena)', () => {
    const level = buildEmeraldCoastAct1();
    const arena = Math.floor(level.objects.boss!.arenaMinX / T);
    let run = 0;
    let longest = 0;
    let where = 0;
    for (let tx = 1; tx < arena; tx++) {
      const skip = inWater(tx) || inLoop(tx) || (tx >= L.highCliff[0] && tx <= L.highCliff[1]);
      if (!skip && roadFloor(level, tx) === roadFloor(level, tx - 1)) run++;
      else run = 0;
      if (run + 1 > longest) {
        longest = run + 1;
        where = tx;
      }
    }
    expect(longest, `fino alla colonna ${where}`).toBeLessThanOrEqual(24);
  });

  it('nessuna roccia sospesa nel vuoto: sotto ogni sporgenza, a meno di 8 colonne, una parete di fondo o il mare', () => {
    const level = buildEmeraldCoastAct1();
    const t = level.terrain;
    const covered = (tx: number, ty: number) =>
      level.objects.backWalls.some((w) => tx * T >= w.x && tx * T < w.x + w.w && ty * T >= w.y && ty * T < w.y + w.h) ||
      ty * T >= L.sea * T - 3 * T;
    const bad: string[] = [];
    for (let tx = 0; tx < L.width; tx++) {
      if (inLoop(tx)) continue;
      for (let ty = 1; ty < L.height; ty++) {
        if (t.getTileDefAt(tx, ty - 1, 0).kind === 'empty' || t.getTileDefAt(tx, ty, 0).kind !== 'empty') continue;
        let ok = false;
        for (let d = 0; d <= 8 && !ok; d++) ok = covered(tx - d, ty) || covered(tx + d, ty);
        if (!ok) bad.push(`${tx},${ty}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('piattaforme che crollano: sotto c\'è la spiaggia o il mare; si passano di corsa con ogni eroe, chi si ferma cade', () => {
    const ledges = buildEmeraldCoastAct1().objects.collapsingLedges;
    expect(ledges.filter((c) => c.style === 'planks')).toHaveLength(L.plankBridges.length);
    expect(ledges.filter((c) => c.style === 'cliff')).toHaveLength(L.rockLedges.length);
    const level = buildEmeraldCoastAct1();
    for (const c of ledges) {
      const tx = Math.floor(c.x / T);
      const below = firstSolid(level, tx, Math.floor(c.y / T) + 1) * T;
      expect(Math.min(below, L.sea * T) - c.y, `crollo ${tx}`).toBeLessThanOrEqual(12 * T);
    }
    for (const [i, c] of ledges.entries()) {
      const left = c.x - c.width / 2;
      const right = c.x + c.width / 2;
      for (const hero of HEROES) {
        // Di corsa a 6 px per frame, da sinistra: non si scende sotto il piano finché si è sopra
        if (c.style === 'planks' || c.y === L.cliff * T) {
          const lv = calm(buildStage('act1'));
          const p = new Player(left - 40, c.y - 20, hero);
          const sim = new StageSim({ level: lv, player: p, state: freshStageState(lv, 50) });
          p.gsp = p.xsp = 6;
          for (let f = 0; f < 120 && p.x < right; f++) {
            sim.step({ ...NO, right: true });
            if (p.x > left + 8 && p.x < right - 8) expect(p.y + p.heightRadius, `crollo ${i}, ${hero}`).toBeLessThanOrEqual(c.y + 4);
          }
        }
        // Fermo nel mezzo: cade
        const lv = calm(buildStage('act1'));
        const p = new Player(c.x, c.y - 20, hero);
        const sim = new StageSim({ level: lv, player: p, state: freshStageState(lv, 50) });
        for (let f = 0; f < 150; f++) sim.step(NO);
        expect(p.y + p.heightRadius, `crollo ${i}, ${hero} fermo`).toBeGreaterThan(c.y + 32);
        expect(p.dead).toBe(false);
      }
    }
  });

  it('pesci solo nel mare sotto ponti e pontili, cascate dalla roccia al mare (regole di waterRules.ts)', () => {
    const level = buildStage('act1');
    const fish = level.objects.enemies.filter((e) => e.kind === 'chopper');
    expect(fish.length).toBeGreaterThanOrEqual(2);
    // Mai sotto i ponti di assi: chi viene colpito ricadrebbe sulle assi già cadute
    for (const f of fish) {
      for (const [a, b] of L.plankBridges) expect(f.x >= a * T && f.x < (b + 1) * T, `pesce ${f.x}`).toBe(false);
    }
    for (const f of fish) expect(inWater(Math.floor(f.x / T)), `pesce ${f.x}`).toBe(true);
    expect(level.objects.scenery.filter((s) => s.kind === 'waterfall')).toHaveLength(2);
    expect(fishProblems(level)).toEqual([]);
    expect(waterfallProblems(level)).toEqual([]);
  });

  it('la strada alta è più veloce della spiaggia di almeno il 15% nello sviluppo e nella svolta (corsa a destra, senza nemici né monitor)', () => {
    // Sviluppo: dall'acceleratore e dal trampolino in su, contro la spiaggia senza acceleratori né aquiloni
    const high2 = runRight(calm(buildStage('act1')), { x: 196 * T, y: L.beach * T - 20 }, [], (p) => p.x >= 502 * T);
    const lowLevel = calm(buildStage('act1'));
    lowLevel.objects.dashPads.length = 0;
    lowLevel.objects.pluginGimmicks = lowLevel.objects.pluginGimmicks.filter((g) => g.kind !== 'sea-kite');
    const low2 = runRight(lowLevel, { x: 196 * T, y: L.beach * T - 20 }, [], (p) => p.x >= 502 * T);
    expect(high2).toBeGreaterThan(0);
    expect(low2).toBeGreaterThan(0);
    expect(high2 / low2, `sviluppo: ${high2} contro ${low2} frame`).toBeLessThanOrEqual(0.85);
    // Svolta: dalla scogliera con gli aquiloni e un salto tra i faraglioni, contro la galleria e il fondale
    const high3 = runRight(calm(buildStage('act1')), { x: 486 * T, y: L.cliff * T - 20 }, [529], (p) => p.x >= 704 * T);
    const seaLevel = calm(buildStage('act1'));
    seaLevel.objects.pluginGimmicks = seaLevel.objects.pluginGimmicks.filter((g) => g.kind !== 'sea-kite');
    const low3 = runRight(seaLevel, { x: 486 * T, y: L.beach * T - 20 }, [], (p) => p.x >= 704 * T);
    expect(high3).toBeGreaterThan(0);
    expect(low3).toBeGreaterThan(0);
    expect(high3 / low3, `svolta: ${high3} contro ${low3} frame`).toBeLessThanOrEqual(0.85);
  });
});

describe('Emerald Coast Act 1 — aquiloni, salti, anello gigante, mare', () => {
  it('dalla prima scogliera si salta sulla seconda con ogni eroe, saltando in fondo alla mensola che crolla', () => {
    for (const hero of HEROES) {
      const level = calm(buildStage('act1'));
      const p = new Player(186 * T, L.cliff * T - 20, hero);
      const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
      let jumped = false;
      for (let f = 0; f < 300; f++) {
        const jump = !jumped && p.grounded && p.x >= 204 * T;
        if (jump) jumped = true;
        sim.step({ ...NO, right: true, jumpPressed: jump, jumpHeld: jumped });
        if (jumped && p.grounded) break;
      }
      expect(p.grounded, hero).toBe(true);
      expect(p.x, hero).toBeGreaterThanOrEqual(L.cliffs[1][0] * T);
      expect(p.y + p.heightRadius, hero).toBeLessThanOrEqual(35 * T);
    }
  });

  it('nessun aquilone entra nella roccia: ognuno porta fino in fondo alla rotta e lascia sopra un pavimento, all\'asciutto', () => {
    // Dove si atterra: la prima scogliera, la mensola, la scogliera della svolta (due), i faraglioni A e grande, la
    // scogliera alta, il faro
    const floors = [L.cliff, L.cliff, L.cliff, L.cliff, L.beach, 40, 28, L.lighthouse];
    expect(L.kites).toHaveLength(floors.length);
    for (let i = 0; i < L.kites.length; i++) {
      for (const hero of HEROES) {
        const r = rideKite(i, -1, hero);
        const where = `aquilone ${i + 1}, ${hero}`;
        expect(r.grab, where).toBeGreaterThanOrEqual(0);
        const end = kiteEnd(i);
        expect(Math.abs(r.release!.x - end.x), where).toBeLessThan(2);
        expect(Math.abs(r.release!.y - end.y), where).toBeLessThan(2);
        expect(r.dead, where).toBe(false);
        expect(r.land, where).not.toBeNull();
        expect(r.land!.underwater, where).toBe(false);
        // Sul pavimento, nella sua conca o sul suo dosso (un tile)
        expect(r.land!.feet, where).toBeGreaterThanOrEqual((floors[i] - 1) * T);
        expect(r.land!.feet, where).toBeLessThanOrEqual((floors[i] + 1) * T);
      }
    }
  });

  it('l\'anello gigante lo prende chi si lascia dall\'aquilone 3 vicino al punto più alto, non chi resta appeso; da terra non ci si arriva', () => {
    const through = rideKite(2);
    expect(through.level.objects.giantRings[0].collected).toBe(false);
    const ok: number[] = [];
    for (let k = 0; k < 200; k += 2) {
      const r = rideKite(2, k);
      if (r.level.objects.giantRings[0].collected) ok.push(k);
    }
    expect(ok.length).toBeGreaterThanOrEqual(2);
    // Nessun pavimento entro 4 colonne è a portata di salto (al più 100 px)
    const level = buildEmeraldCoastAct1();
    const g = L.giantRing;
    for (let tx = Math.floor(g.x / T) - 4; tx <= Math.floor(g.x / T) + 4; tx++) {
      expect(firstSolid(level, tx) * T - g.y, `colonna ${tx}`).toBeGreaterThan(160);
    }
  });

  it('dal mare si esce da ogni tratto e da ogni punto (laguna e cala saltando i gradini, il fondale con la molla), senza colpi e prima del conto alla rovescia dell\'aria', () => {
    for (const [tx0, tx1, bottom] of L.waters) {
      // Sotto i ponti di assi si cade senza volerlo: lì il mare non ha nemici. La laguna si raggiunge solo dal ponte di
      // tronchi, che non crolla: il suo pesce è per chi ci corre sopra.
      const fallIn = L.plankBridges.some(([a]) => a >= tx0 && a <= tx1);
      for (const hero of HEROES) {
        for (let sx = tx0 + 3; sx < tx1 - 2; sx += 12) {
        const level = buildStage('act1');
        let minAir = Infinity;
        let hits = 0;
        let wasHurt = false;
        const run = runBot(level, {
          character: hero,
          from: { x: sx * T, y: (bottom - 4) * T },
          until: (p) => p.grounded && p.y + p.heightRadius <= (L.sea - 2) * T && p.x > sx * T,
          maxFrames: 1500,
          afterStep: ({ player: p }) => {
            minAir = Math.min(minAir, p.airTimer);
            if (p.hurt && !wasHurt) hits++;
            wasHurt = p.hurt;
          },
        });
        const where = `mare ${tx0}-${tx1} da ${sx}, ${hero}`;
        expect(run.reached, where).toBe(true);
        expect(run.deaths, where).toBe(0);
        expect(run.warps, where).toBe(0);
        if (fallIn) expect(hits, where).toBe(0);
        // Il conto alla rovescia comincia a 5 secondi d'aria: il giocatore automatico, che sale i gradini solo dopo
        // essersi bloccato, non ci arriva mai
        expect(minAir, where).toBeGreaterThan(300);
        }
      }
    }
  });

  it('sui ponti di assi nessun nemico raggiunge chi corre: a ogni velocità e in ogni momento si passano senza colpi', () => {
    // I Gabbiadroni non ci arrivano nemmeno se l'eroe si ferma: oltre la pattuglia, in picchiata si spostano al più di
    // ~95 px mentre sono all'altezza dell'eroe, più i raggi dei due corpi (10 + 9)
    for (const d of CAMPAIGN_BADNIKS.act1) {
      const reach = Number(d.config?.patrol ?? 64) + 95 + 19;
      for (const [a, b] of L.plankBridges) {
        expect(d.x + reach < a * T || d.x - reach > (b + 1) * T, `Gabbiadrone ${d.x}, ponte ${a}`).toBe(true);
      }
    }
    for (const [a, b, row] of L.plankBridges) {
      for (const hero of ['sonic', 'knuckles'] as const) {
        for (const speed of [4, 6, 8, 10]) {
          for (let wait = 0; wait < 120; wait += 10) {
            const level = buildStage('act1');
            const p = new Player((a - 3) * T, row * T - 20, hero);
            const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
            for (let f = 0; f < wait; f++) sim.step(NO);
            p.gsp = p.xsp = speed;
            let hit = false;
            for (let f = 0; f < 200 && p.x < (b + 1) * T; f++) {
              sim.step({ ...NO, right: true });
              hit ||= p.hurt;
            }
            const where = `ponte ${a}, ${hero}, ${speed} px/f, attesa ${wait}`;
            expect(hit, where).toBe(false);
            expect(p.y + p.heightRadius, where).toBeLessThanOrEqual(row * T + 4);
          }
        }
      }
    }
  });
});

describe('Emerald Coast Act 1 — densità e Gabbiadroni', () => {
  it('denso: per tempo almeno 45 anelli, 3 nemici e 2 monitor; nessun tratto di 50 tile senza anelli; nessun anello dentro il terreno', () => {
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
    const arena = Math.floor(o.boss!.arenaMinX / (50 * T));
    for (let s = 0; s < arena; s++) {
      const n = o.rings.filter((r) => Math.floor(r.x / (50 * T)) === s).length;
      expect(n, `tratto ${s * 50}-${s * 50 + 49}`).toBeGreaterThanOrEqual(8);
    }
    const t = level.terrain;
    for (const r of o.rings) {
      const d = t.getTileDefAt(Math.floor(r.x / T), Math.floor(r.y / T), 0);
      const inside = d.kind === 'solid' && d.mask[(Math.floor(r.y) & 15) * 16 + (Math.floor(r.x) & 15)] !== 0;
      expect(inside, `anello ${r.x},${r.y}`).toBe(false);
    }
  });

  it('i sei Gabbiadroni: uno per tempo almeno, la presentazione per prima; nessuno dove si atterra da un aquilone, da una molla o da un loop', () => {
    const list = CAMPAIGN_BADNIKS.act1;
    expect(list).toHaveLength(6);
    expect(list.every((b) => b.kind === 'skimmer')).toBe(true);
    expect(list[0].tier).toBe('intro');
    expect(beatOf(list[0].x)).toBe(0);
    for (let i = 0; i < L.beats.length; i++) expect(list.some((b) => beatOf(b.x) === i), L.beats[i].name).toBe(true);
    // A 104 px sopra il pavimento della strada che pattugliano
    const level = buildEmeraldCoastAct1();
    for (const b of list) {
      const tx = Math.floor(b.x / T);
      const floors = [roadFloor(level, tx), firstSolid(level, tx) * T];
      expect(floors.some((y) => y - b.y === 104), `Gabbiadrone ${b.x}`).toBe(true);
    }
    // Atterraggi: fine degli aquiloni (più qualche tile di volo), molle del mare, uscite dei loop
    const landings = [
      ...L.kites.map((_, i) => kiteEnd(i).x + 4 * T),
      ...level.objects.springs.map((s) => s.x),
      ...L.loops.map((l) => (l.centerTx + l.radiusTiles + 2) * T),
    ];
    for (const b of list) {
      for (const x of landings) expect(Math.abs(b.x - x), `Gabbiadrone ${b.x}, atterraggio ${x}`).toBeGreaterThan(200);
    }
  });
});

describe('Emerald Coast Act 1 — attraversamento', () => {
  for (const hero of HEROES) {
    it(`${hero}: arriva al boss in poco più di un minuto, senza morti né salti avanti, passando dalla presentazione del Gabbiadrone e toccando un segnapunti per tempo`, () => {
      for (const delay of [0, 23]) {
        const level = buildStage('act1');
        const intro = CAMPAIGN_BADNIKS.act1[0];
        let met = false;
        const run = runBot(level, {
          character: hero,
          delay,
          maxFrames: 6000,
          afterStep: ({ player: p }) => {
            if (p.grounded && Math.abs(p.x - intro.x) < 60 && Math.abs(p.y + p.heightRadius - (intro.y + 104)) < 16) met = true;
          },
        });
        const where = `${hero}, ritardo ${delay}`;
        expect(run.reached, where).toBe(true);
        expect(run.deaths, where).toBe(0);
        expect(run.warps, where).toBe(0);
        expect(run.frames, where).toBeLessThan(4500);
        expect(met, where).toBe(true);
        const cps = level.objects.checkpoints.filter((c) => c.activated).map((c) => c.x);
        for (let i = 0; i < L.beats.length; i++) expect(cps.some((x) => beatOf(x) === i), `${where}: ${L.beats[i].name}`).toBe(true);
      }
    });
  }

  it('da ogni segnapunti si arriva al boss con ogni eroe, senza morti né salti avanti', () => {
    const cps = buildStage('act1').objects.checkpoints;
    expect(cps.length).toBeGreaterThanOrEqual(8);
    for (const c of cps) {
      for (const hero of HEROES) {
        const run = runBot(buildStage('act1'), { character: hero, from: { x: c.x, y: c.y - 20 }, maxFrames: 5000 });
        const where = `segnapunti ${Math.round(c.x / T)}, ${hero}`;
        expect(run.reached, where).toBe(true);
        expect(run.deaths, where).toBe(0);
        expect(run.warps, where).toBe(0);
      }
    }
  });
});
