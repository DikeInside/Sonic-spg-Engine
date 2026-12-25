import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import type { Player } from '../src/engine/player';
import { measureAct } from '../src/game/actMetrics';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { DEMO_LEVELS } from '../src/game/demoLevels';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { HOLLOW_CAPE, buildHollowCape } from '../src/game/levelHollowCape';
import { deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { StageSim } from '../src/game/stageSim';
import { fishProblems } from '../src/game/waterRules';
import { NO_INPUT, runBot } from './kit';

/**
 * «Il capo scavato», il primo luogo della nuova Emerald Coast (Milestone 7, «luoghi, non corridoi»). I test provano che
 * il disegno regga con la fisica vera: la velocità decide la strada, l'onda si risale di corsa, dall'occhio si torna in
 * alto con il soffione, dal mare si esce sempre, e chi corre non incontra niente che non possa vedere.
 */
const T = TILE_SIZE;
const P = HOLLOW_CAPE;
type Hero = 'sonic' | 'tails' | 'knuckles';
const HEROES: Hero[] = ['sonic', 'tails', 'knuckles'];
const END_X = P.signpost * T - 16;
/** Un frame entro cui si arriva comunque: più del doppio della corsa più lenta. */
const LONG = 2400;

type Keys = Partial<typeof NO_INPUT>;
interface Place {
  tx: number;
  /** Riga sopra il pavimento cercato (0: il primo dall'alto). */
  row?: number;
  speed?: number;
}

const solidAt = (level: LevelData, x: number, y: number): boolean => {
  const d = level.terrain.getTileDefAt(Math.floor(x / T), Math.floor(y / T), 0);
  return d.kind !== 'empty' && d.mask[(Math.floor(y) & 15) * T + (Math.floor(x) & 15)] !== 0;
};
/** Il pavimento sotto (x, y) in pixel. */
const floorBelow = (level: LevelData, x: number, y: number): number => {
  let at = Math.floor(y);
  while (at < P.height * T && solidAt(level, x, at)) at++;
  while (at < P.height * T && !solidAt(level, x, at)) at++;
  return at;
};

/** Una partita nel luogo; senza nemici se si prova solo il percorso. */
function play(hero: Hero, from: Place | null, enemies = false) {
  const level = buildHollowCape();
  if (!enemies) {
    level.objects.enemies.length = 0;
    level.objects.pluginBadniks.length = 0;
  }
  const sim = StageSim.start(level, { character: hero, rings: 30 });
  const p = sim.player;
  if (from) {
    p.x = from.tx * T;
    p.y = floorBelow(level, p.x, (from.row ?? 0) * T) - 20;
    p.xsp = p.gsp = from.speed ?? 0;
  }
  const run = (frames: number, keys: (p: Player, f: number) => Keys, until?: (p: Player) => boolean, each?: (p: Player) => void): number => {
    for (let f = 0; f < frames; f++) {
      sim.step({ ...NO_INPUT, ...keys(p, f) });
      each?.(p);
      if (p.dead) return -1;
      if (until?.(p)) return f + 1;
    }
    return -1;
  };
  return { level, sim, p, run };
}
const right = (): Keys => ({ right: true });
const atEnd = (p: Player) => p.x >= END_X;
const feet = (p: Player) => (p.y + p.heightRadius) / T;
const onCrest = (p: Player) => p.grounded && p.x > (P.crest[0] + 5) * T && p.x < P.crest[1] * T && feet(p) < 55;
const inCave = (p: Player) => p.grounded && p.x > P.gap[1] * T && p.x < 120 * T && feet(p) > 74;

beforeAll(() => {
  registerBuiltinPlugins();
});

describe('Il capo scavato — il disegno', () => {
  it('è il primo fra i livelli di prova dell\'editor (non nella campagna) e si salva e si ricarica uguale', () => {
    expect(DEMO_LEVELS[0].id).toBe('demo:hollow-cape');
    expect(DEMO_LEVELS[0].build).toBe(buildHollowCape);
    const json = serializeLevel(buildHollowCape());
    const clean = sanitizeLevelJSON(JSON.parse(JSON.stringify(json)));
    expect(clean).not.toBeNull();
    expect(serializeLevel(deserializeLevel(clean!))).toEqual(json);
    expect(serializeLevel(buildHollowCape())).toEqual(json);
  });

  it('misure dentro gli obiettivi dello studio dei riferimenti', () => {
    const level = buildHollowCape();
    const m = measureAct(level);
    const per1000 = (n: number) => (n / (m.widthTiles * T)) * 1000;
    expect(m.floorBottom - m.floorTop).toBeGreaterThanOrEqual(55);
    expect(m.screens.filter((s) => s.maxFloors >= 3).length).toBeGreaterThanOrEqual(3);
    expect(per1000(m.counts.rings)).toBeGreaterThanOrEqual(12);
    expect(per1000(m.counts.rings)).toBeLessThanOrEqual(18);
    expect(per1000(m.counts.enemies)).toBeGreaterThanOrEqual(1.5);
    expect(per1000(m.counts.enemies)).toBeLessThanOrEqual(3);
    expect(m.counts.monitors).toBe(1);
    expect(m.counts.checkpoints).toBe(1);
    // Il gruppo di anelli più grande sta nella nicchia, dove si arriva solo dal soffione
    const inNiche = level.objects.rings.filter((r) => r.x > P.niche[0] * T && r.x < P.niche[1] * T && r.y > 58 * T && r.y < 65 * T);
    expect(inNiche.length).toBeGreaterThanOrEqual(10);
    // Terreno disegnato a curve, ma lontano dal limite di tile proprie (2048)
    expect(new Set(level.terrain.solid).size).toBeLessThan(800);
  });

  it('nessun anello dentro la roccia, il pesce rispetta le regole, ogni sporgenza ha dietro una parete o il mare', () => {
    const level = buildHollowCape();
    for (const r of level.objects.rings) expect(solidAt(level, r.x, r.y), `anello ${r.x / T},${r.y / T}`).toBe(false);
    expect(fishProblems(level)).toEqual([]);
    const covered = (tx: number, ty: number) =>
      ty >= P.sea - 3 || level.objects.backWalls.some((w) => tx * T >= w.x && tx * T < w.x + w.w && ty * T >= w.y && ty * T < w.y + w.h);
    const bad: string[] = [];
    for (let tx = 0; tx < P.width; tx++) {
      for (let ty = 1; ty < P.height; ty++) {
        if (level.terrain.getTileDefAt(tx, ty - 1, 0).kind === 'empty' || level.terrain.getTileDefAt(tx, ty, 0).kind !== 'empty') continue;
        let ok = false;
        for (let d = 0; d <= 8 && !ok; d++) ok = covered(tx - d, ty) || covered(tx + d, ty);
        // Uno sbalzo corto attaccato alla scogliera (il trampolino) si regge da solo
        for (let d = 1; d <= 4 && !ok; d++) ok = level.terrain.getTileDefAt(tx - d, ty, 0).kind !== 'empty' && level.terrain.getTileDefAt(tx - d, ty + 3, 0).kind !== 'empty';
        if (!ok) bad.push(`${tx},${ty}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('Il capo scavato — la velocità decide la strada', () => {
  for (const hero of HEROES) {
    it(`${hero}, tenendo a destra: scavalca il varco, risale l'onda, corre sul dorso e vola fino alla spiaggia`, () => {
      const g = play(hero, null);
      let crest = false;
      let cave = false;
      let wet = false;
      let landing = 0;
      let slowest = 99;
      let still = 0;
      const frames = g.run(LONG, right, atEnd, (p) => {
        crest ||= onCrest(p);
        cave ||= inCave(p);
        wet ||= p.underwater;
        if (!landing && p.x > (P.crest[1] + 3) * T && p.grounded) landing = p.x;
        if (p.x > (P.crest[0] + 5) * T && p.x < P.crest[1] * T) slowest = Math.min(slowest, Math.hypot(p.xsp, p.ysp));
        still = Math.max(still, p.x > 20 * T && Math.abs(p.xsp) < 0.5 && Math.abs(p.ysp) < 0.5 ? still + 1 : 0);
      });
      expect(frames).toBeGreaterThan(0);
      expect(frames).toBeLessThan(720);
      expect([crest, cave, wet]).toEqual([true, false, false]);
      expect(landing).toBeGreaterThan((P.shore + 4) * T);
      expect(slowest, 'velocità sul dorso').toBeGreaterThan(5);
      expect(still, 'fermo contro qualcosa').toBeLessThan(5);
    });

    it(`${hero}, frenando sulla discesa: cade nel varco, passa dalla grotta, prende l'aquilone e arriva`, () => {
      const g = play(hero, null);
      let cave = false;
      let kite = false;
      const frames = g.run(
        LONG,
        (p) => (p.x < P.gap[0] * T ? { right: p.xsp < 1.8, left: p.xsp > 2.6 } : { right: true }),
        atEnd,
        (p) => {
          cave ||= inCave(p);
          kite ||= p.objectHang;
        }
      );
      expect(frames).toBeGreaterThan(0);
      expect([cave, kite]).toEqual([true, true]);
    });

    it(`${hero} al varco: chi cammina o corre cade nella grotta, chi arriva lanciato dalla discesa passa`, () => {
      for (const speed of [0, 2, 4, 6, 9, 11, 14]) {
        const g = play(hero, { tx: P.gap[0] - 0.5, speed });
        g.run(90, right, (p) => p.grounded && p.x > (P.gap[0] + 1) * T);
        expect(feet(g.p) > P.wave.foot + 1, `a ${speed}`).toBe(speed <= 6);
      }
    });
  }

  it('dalla conca si sale sempre l\'onda, anche da fermi: l\'acceleratore dà la spinta, pure a chi scivola indietro', () => {
    for (const hero of HEROES) {
      for (let tx = P.gap[1] + 1; tx <= P.dashPad; tx++) {
        const g = play(hero, { tx, row: 45 });
        expect(g.run(400, right, onCrest), `${hero}, colonna ${tx}`).toBeGreaterThan(0);
      }
      for (const tx of [87, 90, 93, 96]) {
        const g = play(hero, { tx, row: 45 });
        expect(g.run(400, () => ({ left: true }), (p) => p.gsp > 10), `${hero}, dalla parete ${tx}`).toBeGreaterThan(0);
        expect(g.run(400, right, onCrest), `${hero}, dalla parete ${tx}`).toBeGreaterThan(0);
      }
    }
  });

  it('tenendo solo a destra si arriva in fondo da qualunque punto; fanno eccezione il balcone (c\'è lo scudo da rompere) e la parete dell\'onda', () => {
    const level = buildHollowCape();
    const stuck: string[] = [];
    for (let tx = 2; tx < P.signpost - 2; tx += 3) {
      for (let y = floorBelow(level, tx * T, 0); y < P.height * T; y = floorBelow(level, tx * T, y)) {
        if (Array.from({ length: 40 }, (_, d) => solidAt(level, tx * T, y - 1 - d)).some(Boolean)) continue;
        const g = play('sonic', { tx, row: y / T - 1 });
        if (g.run(1500, right, atEnd) < 0) stuck.push(`${tx},${Math.round(y / T)}`);
      }
    }
    // Le eccezioni valgono solo a quelle quote: sotto l'onda e sotto il balcone passa la grotta
    const at = (s: string) => s.split(',').map(Number);
    const balcony = (s: string) => at(s)[0] > P.balcony[0] && at(s)[0] < P.balcony[1] && at(s)[1] > 62 && at(s)[1] < 69;
    const wave = (s: string) => at(s)[0] > P.dashPad && at(s)[0] < P.wave.topX + 3 && at(s)[1] <= P.wave.foot + 1;
    expect(stuck.filter((s) => !balcony(s) && !wave(s))).toEqual([]);
  });

  it('dal trampolino, a qualunque velocità, con o senza salto, si arriva in fondo', () => {
    for (const hero of HEROES) {
      for (const speed of [0, 2, 4, 6, 8, 10, 12]) {
        for (const jump of [false, true]) {
          const g = play(hero, { tx: P.crest[1] - 2, speed });
          let jumped = false;
          const keys = (p: Player, f: number): Keys => {
            const now = jump && !jumped && p.grounded && f > 0;
            jumped ||= now;
            return { right: true, jumpPressed: now, jumpHeld: jump && f < 30 };
          };
          const where = `${hero}, ${speed} px per frame${jump ? ', saltando' : ''}`;
          expect(g.run(LONG, keys, atEnd), where).toBeGreaterThan(0);
        }
      }
    }
  });

  it('anche atterrando a palla dopo il salto più lungo si continua a correre', () => {
    for (let k = 0; k < 24; k++) {
      const g = play('sonic', { tx: P.crest[1] - 4 + k / 16, speed: 10 });
      const land = g.run(300, (p, f) => ({ right: true, jumpPressed: f === 1, jumpHeld: f > 0 && f < 40 }), (p) => p.grounded && p.x > (P.shore - 4) * T);
      expect(land).toBeGreaterThan(0);
      expect(g.p.gsp, `stacco ${k}`).toBeGreaterThan(4);
    }
  });
});

describe('Il capo scavato — l\'occhio e il mare', () => {
  /** Salto nel soffione; `side` da `after` frame dopo il salto in poi. */
  const jet = (hero: Hero, side: Keys, after: number) => {
    const g = play(hero, { tx: P.jet.x, row: 78 });
    g.run(12, () => ({}));
    let air = false;
    const f = g.run(400, (_, k) => ({ ...(k >= after ? side : {}), jumpPressed: k === 0, jumpHeld: k < 12 }), (p) => {
      air ||= !p.grounded;
      return air && p.grounded;
    });
    return { f, p: g.p, g };
  };

  it('il soffione porta sul dorso, sul balcone dello scudo o nella nicchia degli anelli', () => {
    for (const hero of HEROES) {
      const up = jet(hero, { right: true }, 90);
      expect(up.f, hero).toBeGreaterThan(0);
      expect(onCrest(up.p), `${hero}, dorso ${up.p.x / T},${feet(up.p)}`).toBe(true);
      const spots = [4, 8, 12, 16, 20].map((after) => jet(hero, { right: true }, after).p).map((p) => [p.x / T, feet(p)]);
      expect(spots.some(([x, y]) => x > P.balcony[0] - 1 && x < P.balcony[1] + 1 && y > 60 && y < 68), `${hero}, balcone ${spots}`).toBe(true);
      const left = [4, 8, 12, 16, 20].map((after) => jet(hero, { left: true }, after).p).map((p) => [p.x / T, feet(p)]);
      expect(left.some(([x, y]) => x > P.niche[0] && x < P.niche[1] + 1 && Math.abs(y - 64.5) < 0.6), `${hero}, nicchia ${left}`).toBe(true);
    }
  });

  it('con lo scudo bolla, premendo di nuovo il salto sopra il camino o nel soffione, non si resta intrappolati', () => {
    for (let second = 4; second < 60; second += 4) {
      for (const from of ['dorso', 'balcone'] as const) {
        const crest = from === 'dorso';
        const g = play('sonic', crest ? { tx: P.chimney[0] - 6 } : { tx: P.balcony[0] + 1.5, row: 58 });
        g.p.shield = 'bubble';
        g.run(12, () => ({}));
        if (crest) g.run(200, right, (p) => p.x > (P.chimney[0] - 1.2) * T);
        g.run(second + 90, (_, f) => ({ [crest ? 'right' : 'left']: true, jumpPressed: f === 0 || f === second, jumpHeld: f < second - 1 || f >= second }));
        expect(g.run(900, right, (p) => p.grounded && p.x > (P.crest[1] + 1) * T || p.x > P.stack[0] * T), `${from}, ${second}`).toBeGreaterThan(0);
      }
    }
  });

  it('Tails, volando nel soffione o appena uscito, non finisce fuori dallo schermo', () => {
    for (let second = 14; second < 90; second += 4) {
      for (const side of ['left', 'right', 'none'] as const) {
        const g = play('tails', { tx: P.jet.x, row: 78 });
        g.run(12, () => ({}));
        let top = Infinity;
        g.run(700, (_, f) => ({ left: side === 'left' && f > 60, right: side === 'right' && f > 60, jumpPressed: f === 0 || f === second, jumpHeld: f < 10 || f === second }), atEnd, (p) => (top = Math.min(top, p.y)));
        expect(top, `${second}, ${side}`).toBeGreaterThan(12 * T);
      }
    }
  });

  it('chi cade dal dorso nel camino è rilanciato fuori; chi corre lo scavalca', () => {
    for (const hero of HEROES) {
      const g = play(hero, { tx: P.chimney[0] - 3 });
      let deepest = 0;
      expect(g.run(600, right, (p) => p.grounded && p.x > P.chimney[1] * T, (p) => (deepest = Math.max(deepest, p.y))), hero).toBeGreaterThan(0);
      expect(deepest, hero).toBeLessThan(58 * T);
      const fast = play(hero, { tx: P.chimney[0] - 8, speed: 8 });
      expect(fast.run(60, right, (p) => p.x > P.chimney[1] * T), hero).toBeGreaterThan(0);
      expect(feet(fast.p), hero).toBeLessThan(47.5);
    }
  });

  it('l\'aquilone non entra nella roccia e lascia oltre la grotta; senza prenderlo si passa sul ponte', () => {
    for (const hero of HEROES) {
      const g = play(hero, { tx: P.kite.tx - 6, row: 74 });
      let hang = false;
      expect(g.run(300, right, (p) => hang && !p.objectHang, (p) => {
        hang ||= p.objectHang;
        if (p.objectHang) for (const [dx, dy] of [[-9, -19], [9, -19], [-9, 14], [9, 14]]) expect(solidAt(g.level, p.x + dx, p.y + dy), `${hero} ${p.x / T},${p.y / T}`).toBe(false);
      }), hero).toBeGreaterThan(0);
      expect(g.p.x, hero).toBeGreaterThan(P.stack[1] * T);
      const walk = play(hero, { tx: P.bridge.tx - 1, row: 70 });
      expect(walk.run(300, right, (p) => p.grounded && p.x > (P.reef[0] + 1) * T, (p) => expect(p.underwater, hero).toBe(false)), hero).toBeGreaterThan(0);
    }
  });

  it('dal mare si esce da ogni colonna tenendo a destra, molto prima di annegare', () => {
    for (const hero of HEROES) {
      for (let tx = P.bridge.tx + 1; tx <= P.shore; tx += hero === 'sonic' ? 1 : 3) {
        const g = play(hero, { tx, row: P.sea - 1 });
        const out = g.run(600, right, (p) => p.grounded && !p.underwater && p.x > P.shore * T);
        expect(out, `${hero}, colonna ${tx}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('Il capo scavato — i nemici', () => {
  const PHASES = [0, 25, 50, 75, 100, 125, 150, 175];

  it('chi corre in alto non è mai colpito, in otto momenti diversi, dopo il primo Motobug', () => {
    for (const hero of HEROES) {
      for (const wait of PHASES) {
        const g = play(hero, null, true);
        g.run(wait, () => ({}));
        expect(g.p.hurt).toBe(false);
        // Il primo Motobug si vede da fermi: lo si salta. Dalla spiaggia in poi si rallenta e si gioca
        let hold = 0;
        let hurt = '';
        const f = g.run(LONG, (p) => {
          const m = g.level.objects.enemies[0];
          const jump = p.grounded && m.alive && m.x > p.x && m.x - p.x < 60 && p.x < 20 * T;
          if (jump) hold = 20;
          return { right: true, jumpPressed: jump, jumpHeld: hold-- > 0 };
        }, (p) => p.x > P.checkpoint * T, (p) => {
          if (p.hurt && !hurt) hurt = `${(p.x / T).toFixed(0)},${(p.y / T).toFixed(0)}`;
        });
        expect(hurt, `${hero}, attesa ${wait}`).toBe('');
        expect(f, `${hero}, attesa ${wait}`).toBeGreaterThan(0);
      }
    }
  });

  it('nella nicchia, arrivando dal soffione, si prendono tutti gli anelli senza essere colpiti', () => {
    for (const hero of HEROES) {
      const g = play(hero, { tx: P.jet.x, row: 78 }, true);
      const left = () => g.level.objects.rings.filter((r) => !r.collected && r.x > P.niche[0] * T && r.x < P.niche[1] * T && r.y > 58 * T && r.y < 65 * T);
      expect(left().length).toBe(12);
      g.run(12, () => ({}));
      const inNiche = (p: Player) => p.grounded && p.x < P.niche[1] * T && feet(p) < 65;
      expect(g.run(400, (_, f) => ({ left: f >= 8, jumpPressed: f === 0, jumpHeld: f < 12 }), inNiche), hero).toBeGreaterThan(0);
      // Avanti e indietro saltando, senza uscire dal davanzale
      let way = -1;
      let hold = 0;
      g.run(900, (p) => {
        if (p.x < (P.niche[0] + 1) * T) way = 1;
        if (p.x > 126 * T) way = -1;
        const jump = p.grounded && hold < -6;
        if (jump) hold = 12;
        return { left: way < 0, right: way > 0, jumpPressed: jump, jumpHeld: hold-- > 0 };
      }, () => left().length === 0, (p) => expect(p.hurt, hero).toBe(false));
      expect(left().length, hero).toBe(0);
    }
  });

  it('nella grotta, a passo di corsa, un nemico è a schermo da almeno 25 frame quando ci si arriva addosso', () => {
    for (const hero of HEROES) {
      for (const speed of [2, 4, 6]) {
        for (const wait of PHASES) {
          const g = play(hero, { tx: 88, row: 74 }, true);
          g.run(wait, () => ({}));
          g.p.gsp = g.p.xsp = speed;
          const seen = new Map<object, number>();
          g.run(300, right, (p) => p.hurt || p.x > 134 * T, () => {
            // Mezzo schermo davanti all'eroe
            for (const e of g.level.objects.enemies) if (e.x - g.p.x < 200) seen.set(e, (seen.get(e) ?? 0) + 1);
          });
          if (!g.p.hurt) continue;
          const by = g.level.objects.enemies.find((e) => e.alive && Math.abs(e.x - g.p.x) < 40 && Math.abs(e.y - g.p.y) < 40);
          if (by) expect(seen.get(by), `${hero}, ${speed}, attesa ${wait}, ${by.kind}`).toBeGreaterThanOrEqual(25);
        }
      }
    }
  });

  it('nessun nemico dove si atterra: sotto il varco, nell\'occhio, sotto l\'aquilone, sulla spiaggia', () => {
    const level = buildHollowCape();
    const all = [...level.objects.enemies, ...level.objects.pluginBadniks].map((e) => [e.startX / T, e.startY / T]);
    for (const [x0, x1, y0, y1] of [[P.gap[0], P.wave.x + 6, 60, 82], [P.niche[1] - 5, P.balcony[1], 55, 85], [P.shore - 4, P.checkpoint + 4, 40, 90], [P.stack[0], P.stack[1], 40, 64]]) {
      expect(all.filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), `${x0}–${x1}`).toEqual([]);
    }
  });

  it('il giocatore automatico arriva al cartello con i nemici, dalla partenza e dal segnapunti', () => {
    for (const hero of HEROES) {
      const a = runBot(buildHollowCape(), { character: hero, maxFrames: 6000, warpAfter: Infinity });
      expect([a.reached, a.deaths, a.warps], `${hero} ${a.stalls}`).toEqual([true, 0, 0]);
      expect(a.sim.state.actClear).toBe(true);
      const level = buildHollowCape();
      const x = P.checkpoint * T;
      const b = runBot(level, { character: hero, warpAfter: Infinity, from: { x, y: floorBelow(level, x, 0) - 20 }, maxFrames: 2000 });
      expect([b.reached, b.deaths, b.warps], hero).toEqual([true, 0, 0]);
      expect(b.sim.state.actClear).toBe(true);
    }
  });
});
