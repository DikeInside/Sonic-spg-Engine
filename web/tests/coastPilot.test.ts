import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { measureAct } from '../src/game/actMetrics';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { DEMO_LEVELS } from '../src/game/demoLevels';
import { COAST_PILOT, buildCoastPilot } from '../src/game/levelCoastPilot';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { StageSim, freshStageState } from '../src/game/stageSim';
import { fishProblems } from '../src/game/waterRules';
import { NO_INPUT, firstSolid, runBot } from './kit';

/**
 * Il nuovo pilota di Emerald Coast, pezzo 1, «il bivio del vento» (Milestone 7, rifatto dopo lo studio dei
 * riferimenti). Questi test controllano che il disegno regga: tre strade 20 tile l'una sopra l'altra, scelte con la
 * corsa e il salto e tutte fino al cartello; la finestra che fa cadere chi non salta anche di corsa; gli aquiloni che
 * lasciano sulle torri; il varco e il pozzo; i monitor fuori dalla corsa e nessun nemico dove si atterra; la roccia
 * mai sospesa nel vuoto; i ponti che crollano sopra il ponte di tronchi; le misure della mappa dentro gli obiettivi di
 * `docs/RIFERIMENTI_LEVEL_DESIGN.md`.
 */

const T = TILE_SIZE;
const P = COAST_PILOT;
const NO = NO_INPUT;
type Hero = 'sonic' | 'tails' | 'knuckles';
const HEROES: Hero[] = ['sonic', 'tails', 'knuckles'];
const END_X = P.signpost * T - 16;

/** Che cosa resta nel pezzo: niente (misure di percorso), solo i monitor, o tutto (nemici compresi). */
type Keep = 'none' | 'monitors' | 'all';

/** Il pezzo con i soli oggetti chiesti. */
function calm(level: LevelData, keep: Keep = 'none'): LevelData {
  if (keep === 'all') return level;
  level.objects.enemies.length = 0;
  level.objects.pluginBadniks.length = 0;
  if (keep === 'none') level.objects.monitors.length = 0;
  return level;
}

interface Run {
  /** Il pavimento (riga, dai piedi) su cui l'eroe ha corso, colonna per colonna. */
  floorAt: Map<number, number>;
  end: Player;
  frames: number;
  level: LevelData;
}

/** Corsa a destra con salti alle colonne date, da `from` (di default la partenza) e alla velocità `speed`. */
function run(hero: Hero, jumpsAt: number[], from?: { tx: number; floor: number; speed?: number }, max = 2400, keep: Keep = 'none'): Run {
  const level = calm(buildCoastPilot(), keep);
  const p = new Player(from ? from.tx * T + 8 : level.spawnX, from ? from.floor * T - 20 : level.spawnY, hero);
  if (from?.speed) p.gsp = p.xsp = from.speed;
  const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
  const todo = [...jumpsAt];
  const floorAt = new Map<number, number>();
  let hold = 0;
  let f = 0;
  for (; f < max && !p.dead && p.x < END_X; f++) {
    while (todo.length && p.x > todo[0] * T + 40) todo.shift();
    const jump = p.grounded && todo.length > 0 && p.x >= todo[0] * T;
    if (jump) {
      todo.shift();
      hold = 20;
    }
    sim.step({ ...NO, right: true, jumpPressed: jump, jumpHeld: jump || hold-- > 0 });
    if (p.grounded) floorAt.set(Math.floor(p.x / T), Math.round((p.y + p.heightRadius) / T));
  }
  return { floorAt, end: p, frames: f, level };
}

/** Le colonne dove l'eroe ha corso fra tx0 e tx1, con il pavimento: tutte a `floor` (±1 per dossi e conche)? */
function onFloor(r: Run, tx0: number, tx1: number, floor: number) {
  const seen = [...r.floorAt].filter(([tx]) => tx >= tx0 && tx <= tx1);
  return seen.length >= (tx1 - tx0) / 4 && seen.every(([, row]) => Math.abs(row - floor) <= 1);
}

/**
 * Fa prendere all'eroe l'aquilone `i` di corsa e lo porta fino in fondo alla rotta, o finché `jumpWhen` dice di
 * lasciarsi con il salto. Dopo l'atterraggio tiene a destra per `after` frame. `hurt`: colpito dalla presa in poi.
 */
function rideKite(i: number, hero: Hero, opts: { keep?: Keep; jumpWhen?: (p: Player) => boolean; after?: number } = {}) {
  const k = P.kites[i];
  const level = calm(buildCoastPilot(), opts.keep);
  const p = new Player(k.tx * T + 8 - 60, k.floor * T - 20, hero);
  const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
  let grab = -1;
  let release: { x: number; y: number } | null = null;
  let land: { x: number; feet: number; underwater: boolean } | null = null;
  let hurt = false;
  let jumped = false;
  let after = opts.after ?? 0;
  for (let f = 0; f < 900 && !p.dead && (!land || after-- > 0); f++) {
    const jump = !jumped && p.objectHang && (opts.jumpWhen?.(p) ?? false);
    if (jump) jumped = true;
    sim.step({ ...NO, right: (grab < 0 && f < 60) || land !== null, jumpPressed: jump, jumpHeld: jump });
    if (grab < 0 && p.objectHang) grab = f;
    if (grab >= 0 && p.hurt) hurt = true;
    if (grab >= 0 && !release && !p.objectHang) release = { x: p.x, y: p.y };
    if (release && !land && p.grounded) land = { x: p.x, feet: p.y + p.heightRadius, underwater: p.underwater };
  }
  return { grab, release, land, dead: p.dead, hurt, level };
}

/** Fine della rotta dell'aquilone: dove sta il centro dell'eroe appeso. */
function kiteEnd(i: number) {
  const k = P.kites[i];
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

describe('Pilota di Emerald Coast, pezzo 1 — il disegno', () => {
  it('è fra i livelli di prova dell\'editor (non nella campagna) e si salva e si ricarica uguale', () => {
    const demo = DEMO_LEVELS.find((d) => d.id === 'demo:coast-pilot');
    expect(demo?.build).toBe(buildCoastPilot);
    const json = serializeLevel(buildCoastPilot());
    const clean = sanitizeLevelJSON(JSON.parse(JSON.stringify(json)));
    expect(clean).not.toBeNull();
    expect(serializeLevel(deserializeLevel(clean!))).toEqual(json);
  });

  it('tre strade una sopra l\'altra, 20 tile l\'una dall\'altra, sotto le due torri', () => {
    const level = buildCoastPilot();
    for (const tx of [214, 300]) {
      const alta = firstSolid(level, tx, 0);
      const media = firstSolid(level, tx, alta + 6);
      const bassa = firstSolid(level, tx, media + 6);
      expect([alta, media, bassa], `colonna ${tx}`).toEqual([P.alta, P.media, P.bassa]);
    }
  });

  it('misure della mappa dentro gli obiettivi dello studio dei riferimenti', () => {
    const m = measureAct(buildCoastPilot());
    const px = m.widthTiles * T;
    const routes = m.screens.map((s) => s.maxFloors);
    // Si parte e si arriva su una strada sola; in mezzo almeno cinque schermate con tre strade, alte 40 tile o più
    expect(routes[0]).toBe(1);
    expect(routes[routes.length - 1]).toBe(1);
    const three = m.screens.filter((s) => s.maxFloors >= 3);
    expect(three.length).toBeGreaterThanOrEqual(5);
    for (const s of three) expect(s.spanTiles).toBeGreaterThanOrEqual(40);
    expect(m.screenSpanMean).toBeGreaterThanOrEqual(20);
    // Almeno il 40% delle schermate con due strade o più (il primo terzo è la presentazione, su una strada sola)
    expect(routes.filter((n) => n >= 2).length / routes.length).toBeGreaterThanOrEqual(0.4);
    // Altezza: le strade percorribili vanno dalla riga 27 (il dosso in cima alla prima torre) alla 69 (la conca della
    // spiaggia), 42 righe; il fondale della baia (riga 82), dove non si arriva, non conta. L'obiettivo di 55–80 tile
    // è per l'Act intero.
    expect(m.floorTop).toBe(P.alta - 1);
    // Anelli 12–18 ogni 1000 px, nemici 1,5–3, al più due monitor, un segnapunti
    expect((m.counts.rings / px) * 1000).toBeGreaterThanOrEqual(12);
    expect((m.counts.rings / px) * 1000).toBeLessThanOrEqual(18);
    expect((m.counts.enemies / px) * 1000).toBeGreaterThanOrEqual(1.5);
    expect((m.counts.enemies / px) * 1000).toBeLessThanOrEqual(3);
    expect(m.counts.monitors).toBeLessThanOrEqual(2);
    expect(m.counts.checkpoints).toBe(1);
  });

  it('nessun anello dentro il terreno', () => {
    const level = buildCoastPilot();
    const t = level.terrain;
    for (const r of level.objects.rings) {
      const d = t.getTileDefAt(Math.floor(r.x / T), Math.floor(r.y / T), 0);
      const inside = d.kind === 'solid' && d.mask[(Math.floor(r.y) & 15) * 16 + (Math.floor(r.x) & 15)] !== 0;
      expect(inside, `anello ${r.x},${r.y}`).toBe(false);
    }
  });

  it('nessuna roccia sospesa nel vuoto: sotto ogni sporgenza, a meno di 8 colonne, una parete di fondo o il mare', () => {
    const level = buildCoastPilot();
    const t = level.terrain;
    const covered = (tx: number, ty: number) =>
      level.objects.backWalls.some((w) => tx * T >= w.x && tx * T < w.x + w.w && ty * T >= w.y && ty * T < w.y + w.h) ||
      ty >= P.sea - 3;
    const inLoop = (tx: number) => Math.abs(tx - P.loop.centerTx) <= P.loop.radiusTiles + 12;
    const bad: string[] = [];
    for (let tx = 0; tx < P.width; tx++) {
      if (inLoop(tx)) continue;
      for (let ty = 1; ty < P.height; ty++) {
        if (t.getTileDefAt(tx, ty - 1, 0).kind === 'empty' || t.getTileDefAt(tx, ty, 0).kind !== 'empty') continue;
        let ok = false;
        for (let d = 0; d <= 8 && !ok; d++) ok = covered(tx - d, ty) || covered(tx + d, ty);
        if (!ok) bad.push(`${tx},${ty}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('il pesce salta nel mare sotto il faraglione, mai sotto i ponti di assi (regole di waterRules.ts)', () => {
    const level = buildCoastPilot();
    const fish = level.objects.enemies.filter((e) => e.kind === 'chopper');
    expect(fish).toHaveLength(1);
    for (const f of fish) {
      for (const [a, b] of P.plankBridges) expect(f.x >= a * T && f.x < (b + 1) * T, `pesce ${f.x}`).toBe(false);
    }
    expect(fishProblems(level)).toEqual([]);
  });
});

describe('Pilota di Emerald Coast, pezzo 1 — le tre strade', () => {
  // Sotto la seconda torre, fra la baia e il varco (dove le tre strade sono separate)
  const [t0, t1] = [P.bay[1] + 4, P.towerGap[0] - 2];

  for (const hero of HEROES) {
    it(`${hero}: senza saltare si cade dalla finestra sulla spiaggia, si passa la baia sul ponte di tronchi e si esce dal pozzo con la molla`, () => {
      const r = run(hero, []);
      expect(r.end.dead).toBe(false);
      expect(r.end.x).toBeGreaterThanOrEqual(END_X);
      expect(onFloor(r, t0, t1, P.bassa)).toBe(true);
      expect(onFloor(r, P.bay[0], P.bay[1], P.bassa)).toBe(true);
    });

    it(`${hero}: saltando la finestra si tocca l'aquilone e si va in alto, sulle torri, fino al cartello`, () => {
      const r = run(hero, [P.window[0] - 2]);
      expect(r.end.dead).toBe(false);
      expect(r.end.x).toBeGreaterThanOrEqual(END_X);
      expect(onFloor(r, t0, t1, P.alta)).toBe(true);
    });

    it(`${hero}: saltando la finestra e poi l'aquilone si resta sulla mensola e si passa la baia sui ponti di assi`, () => {
      const r = run(hero, [P.window[0] - 2, P.kites[0].tx - 3]);
      expect(r.end.dead).toBe(false);
      expect(r.end.x).toBeGreaterThanOrEqual(END_X);
      expect(onFloor(r, t0, t1, P.media)).toBe(true);
      expect(onFloor(r, P.plankBridges[0][0], P.plankBridges[0][1], P.media)).toBe(true);
    });
  }

  it('chi non salta cade dalla finestra anche lanciato a 12 px per frame', () => {
    for (const hero of HEROES) {
      const r = run(hero, [], { tx: P.window[0] - 12, floor: P.media, speed: 12 }, 400);
      expect(onFloor(r, P.window[1] + 4, P.window[1] + 30, P.bassa), hero).toBe(true);
    }
  });

  it('il varco della seconda torre: di corsa si passa, chi ci arriva da fermo cade sulla mensola', () => {
    for (const hero of HEROES) {
      const fast = run(hero, [], { tx: P.towerGap[0] - 12, floor: P.alta, speed: 6 }, 200);
      expect(onFloor(fast, P.towerGap[1] + 1, P.towers[1][1] - 2, P.alta), `${hero} di corsa`).toBe(true);
      const slow = run(hero, [], { tx: P.towerGap[0] - 2, floor: P.alta }, 200);
      expect(onFloor(slow, P.towerGap[1] + 2, P.towerGap[1] + 12, P.media), `${hero} da fermo`).toBe(true);
    }
  });

  it('dalla mensola, anche da fermi sul bordo, si arriva nella valle', () => {
    for (const hero of HEROES) {
      const r = run(hero, [], { tx: P.shelves[1][1] - 1, floor: P.media }, 600);
      expect(r.end.dead, hero).toBe(false);
      expect(r.end.x, hero).toBeGreaterThanOrEqual(END_X);
      expect([...r.floorAt].some(([tx, row]) => tx >= P.pit[0] && tx <= P.pit[1] && row >= P.bassa - 1), hero).toBe(false);
    }
  });

  it('dal pozzo si esce con la molla tenendo a destra, da qualunque colonna', () => {
    for (const hero of HEROES) {
      for (let tx = P.pit[0]; tx <= P.pit[1]; tx++) {
        const level = calm(buildCoastPilot());
        const p = new Player(tx * T + 8, P.bassa * T - 20, hero);
        const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
        let out = false;
        for (let f = 0; f < 400 && !out; f++) {
          sim.step({ ...NO, right: true });
          out = p.grounded && p.x > P.valley[0] * T && Math.abs(p.y + p.heightRadius - P.valle * T) < 8;
        }
        expect(out, `${hero}, colonna ${tx}`).toBe(true);
      }
    }
  });
});

describe('Pilota di Emerald Coast, pezzo 1 — aquiloni e ponti', () => {
  it('nessun aquilone entra nella roccia: ognuno porta fino in fondo alla rotta e lascia sulla torre, all\'asciutto', () => {
    for (let i = 0; i < P.kites.length; i++) {
      for (const hero of HEROES) {
        const r = rideKite(i, hero);
        const where = `aquilone ${i + 1}, ${hero}`;
        expect(r.grab, where).toBeGreaterThanOrEqual(0);
        const end = kiteEnd(i);
        expect(Math.abs(r.release!.x - end.x), where).toBeLessThan(2);
        expect(Math.abs(r.release!.y - end.y), where).toBeLessThan(2);
        expect(r.dead, where).toBe(false);
        expect(r.land, where).not.toBeNull();
        expect(r.land!.underwater, where).toBe(false);
        expect(r.land!.feet, where).toBeGreaterThanOrEqual((P.alta - 1) * T);
        expect(r.land!.feet, where).toBeLessThanOrEqual((P.alta + 1) * T);
        // L'aquilone 1 lascia sulla prima torre, il 2 sulla seconda
        const tower = P.towers[i];
        expect(r.land!.x, where).toBeGreaterThan(tower[0] * T);
        expect(r.land!.x, where).toBeLessThan(tower[1] * T);
      }
    }
  });

  it('i ponti di assi si passano di corsa; chi si ferma cade sul ponte di tronchi o sulla riva, non in mare', () => {
    const ledges = buildCoastPilot().objects.collapsingLedges;
    expect(ledges).toHaveLength(P.plankBridges.length);
    for (const [i, c] of ledges.entries()) {
      const left = c.x - c.width / 2;
      const right = c.x + c.width / 2;
      for (const hero of HEROES) {
        const lv = calm(buildCoastPilot());
        const p = new Player(left - 40, c.y - 20, hero);
        const sim = new StageSim({ level: lv, player: p, state: freshStageState(lv, 50) });
        p.gsp = p.xsp = 6;
        for (let f = 0; f < 120 && p.x < right; f++) {
          sim.step({ ...NO, right: true });
          if (p.x > left + 8 && p.x < right - 8) expect(p.y + p.heightRadius, `ponte ${i}, ${hero}`).toBeLessThanOrEqual(c.y + 4);
        }
        expect(p.x, `ponte ${i}, ${hero}`).toBeGreaterThanOrEqual(right);
        const lv2 = calm(buildCoastPilot());
        const q = new Player(c.x, c.y - 20, hero);
        const sim2 = new StageSim({ level: lv2, player: q, state: freshStageState(lv2, 50) });
        let landed = false;
        for (let f = 0; f < 240 && !landed; f++) {
          sim2.step(NO);
          landed = q.grounded && q.y + q.heightRadius > c.y + 32;
        }
        expect(landed, `ponte ${i}, ${hero} fermo`).toBe(true);
        // Il ponte di tronchi si piega sotto il peso, fino a 16 px
        expect(Math.abs(q.y + q.heightRadius - P.bassa * T), `ponte ${i}, ${hero} fermo`).toBeLessThanOrEqual(16);
        expect(q.underwater, `ponte ${i}, ${hero} fermo`).toBe(false);
      }
    }
  });
});

describe('Pilota di Emerald Coast, pezzo 1 — monitor e nemici', () => {
  const flame = (level: LevelData) => level.objects.monitors.find((m) => m.kind === 'flame')!;
  const bubble = (level: LevelData) => level.objects.monitors.find((m) => m.kind === 'bubble')!;

  it('i due monitor stanno fuori dalla linea della corsa: sulle tre strade chi tiene destra non li tocca e arriva al cartello', () => {
    const routes = [[], [P.window[0] - 2], [P.window[0] - 2, P.kites[0].tx - 3]];
    for (const hero of HEROES) {
      for (const jumps of routes) {
        const r = run(hero, jumps, undefined, 2400, 'monitors');
        const where = `${hero}, salti ${jumps.join(',')}`;
        expect(r.level.objects.monitors, where).toHaveLength(2);
        expect(r.end.x, where).toBeGreaterThanOrEqual(END_X);
        expect(r.level.objects.monitors.every((m) => !m.broken), where).toBe(true);
      }
    }
  });

  it('lo scudo di fuoco lo prende chi si lascia dall\'aquilone 1 nell\'ultimo tratto in salita, non chi resta appeso', () => {
    for (const hero of HEROES) {
      const early = rideKite(0, hero, { keep: 'monitors', jumpWhen: (p) => p.x >= (P.monitors.flame - 8) * T });
      expect(flame(early.level).broken, `${hero}, lasciandosi`).toBe(true);
      expect(early.land!.feet, `${hero}, lasciandosi`).toBeLessThanOrEqual((P.alta + 1) * T);
      const full = rideKite(0, hero, { keep: 'monitors' });
      expect(flame(full.level).broken, `${hero}, appeso`).toBe(false);
    }
  });

  it('lo scudo bolla: chi cade dalla finestra lo vede atterrando e lo prende tornando indietro, rotolandoci contro', () => {
    for (const hero of HEROES) {
      const level = calm(buildCoastPilot(), 'monitors');
      const p = new Player((P.window[0] - 12) * T, P.media * T - 20, hero);
      p.gsp = p.xsp = 10;
      const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
      let f = 0;
      for (; f < 300 && !(p.grounded && p.y > (P.bassa - 2) * T); f++) sim.step({ ...NO, right: true });
      const landX = p.x;
      // In vista: meno di mezza schermata (13 colonne) fra il monitor e chi atterra
      expect(Math.abs(landX - P.monitors.bubble * T), hero).toBeLessThan(13 * T);
      expect(bubble(level).broken, hero).toBe(false);
      for (let g = 0; g < 240 && !bubble(level).broken; g++) {
        const roll = p.grounded && p.gsp < -2 && Math.abs(p.x - bubble(level).x) < 64;
        sim.step({ ...NO, left: !roll, down: roll });
      }
      expect(bubble(level).broken, hero).toBe(true);
    }
  });

  it('nessun nemico dove l\'aquilone lascia l\'eroe: non si è colpiti dalla presa a 40 frame dopo l\'atterraggio', () => {
    for (let i = 0; i < P.kites.length; i++) {
      for (const hero of HEROES) {
        const r = rideKite(i, hero, { keep: 'all', after: 40 });
        expect(r.land, `aquilone ${i + 1}, ${hero}`).not.toBeNull();
        expect(r.hurt, `aquilone ${i + 1}, ${hero}`).toBe(false);
      }
    }
  });

  it('nessun nemico all\'uscita del loop né sulla presentazione del Gabbiadrone: di corsa dalla discesa alla finestra senza colpi', () => {
    for (const hero of HEROES) {
      const level = buildCoastPilot();
      const p = new Player(P.descent[0] * T + 8, P.alta * T - 20, hero);
      const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
      let hurt = false;
      for (let f = 0; f < 900 && p.x < (P.window[0] - 2) * T; f++) {
        sim.step({ ...NO, right: true });
        if (p.hurt) hurt = true;
      }
      expect(p.x, hero).toBeGreaterThanOrEqual((P.window[0] - 2) * T);
      expect(hurt, hero).toBe(false);
    }
  });

  it('nessun nemico dove la molla del pozzo lascia nella valle: non si è colpiti fino a 40 frame dopo l\'atterraggio', () => {
    for (const hero of HEROES) {
      const level = buildCoastPilot();
      const p = new Player(P.pit[0] * T + 8, P.bassa * T - 20, hero);
      const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
      let hurt = false;
      let landed = -1;
      for (let f = 0; f < 600 && (landed < 0 || f - landed < 40); f++) {
        sim.step({ ...NO, right: true });
        if (p.hurt) hurt = true;
        if (landed < 0 && p.grounded && p.x > P.valley[0] * T) landed = f;
      }
      expect(landed, hero).toBeGreaterThanOrEqual(0);
      expect(hurt, hero).toBe(false);
    }
  });
});

describe('Pilota di Emerald Coast, pezzo 1 — il mare', () => {
  it('dal mare della baia si esce da ogni colonna, tenendo a destra e saltando sui gradini, prima che manchi l\'aria', () => {
    const [l0, l1] = P.logBridge;
    for (const hero of HEROES) {
      for (let tx = l0; tx <= l1; tx++) {
        const level = calm(buildCoastPilot());
        const floor = firstSolid(level, tx, P.sea);
        const p = new Player(tx * T + 8, floor * T - 20, hero);
        const sim = new StageSim({ level, player: p, state: freshStageState(level, 50) });
        let out = -1;
        for (let f = 0; f < 1200 && out < 0 && !p.dead; f++) {
          const jump = p.grounded && f % 30 === 0;
          sim.step({ ...NO, right: true, jumpPressed: jump, jumpHeld: true });
          if (p.grounded && !p.underwater && p.y + p.heightRadius <= P.bassa * T + 16) out = f;
        }
        expect(p.dead, `${hero}, colonna ${tx}`).toBe(false);
        expect(out, `${hero}, colonna ${tx}`).toBeGreaterThanOrEqual(0);
        // Prima del conto alla rovescia dell'aria (20 s sott'acqua)
        expect(out, `${hero}, colonna ${tx}`).toBeLessThan(20 * 60);
      }
    }
  });
});

describe('Pilota di Emerald Coast, pezzo 1 — attraversamento', () => {
  for (const hero of HEROES) {
    it(`${hero}: il giocatore automatico arriva al cartello con i nemici, senza morti né salti avanti, in meno di 40 secondi`, () => {
      const r = runBot(buildCoastPilot(), { character: hero, until: (p) => p.x >= END_X, maxFrames: 6000 });
      expect(r.reached).toBe(true);
      expect(r.deaths).toBe(0);
      expect(r.warps).toBe(0);
      expect(r.frames).toBeLessThan(40 * 60);
    });
  }

  it('dal segnapunti si arriva al cartello con ogni eroe', () => {
    const cp = buildCoastPilot().objects.checkpoints[0];
    for (const hero of HEROES) {
      const r = runBot(buildCoastPilot(), { character: hero, from: { x: cp.x, y: cp.y - 20 }, until: (p) => p.x >= END_X, maxFrames: 2000 });
      expect(r.reached, hero).toBe(true);
      expect(r.deaths, hero).toBe(0);
    }
  });
});
