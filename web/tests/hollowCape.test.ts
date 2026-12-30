import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import type { Player } from '../src/engine/player';
import { columnFloors, measureAct } from '../src/game/actMetrics';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { DEMO_LEVELS } from '../src/game/demoLevels';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { HOLLOW_CAPE, buildHollowCape } from '../src/game/levelHollowCape';
import { type SonicLevelJSON, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { StageSim } from '../src/game/stageSim';
import { fishProblems } from '../src/game/waterRules';
import { NO_INPUT, runBot } from './kit';

/**
 * «Il capo scavato», il primo luogo della nuova Emerald Coast (Milestone 7, «luoghi, non corridoi»), terza versione. I
 * test provano che il disegno regga con la fisica vera: la roccia è fatta di pezzi corti, ogni pezzo lancia nel seguente,
 * le strade restano una sopra l'altra e le spaccature le uniscono, le scale si salgono, non c'è posto da cui non si
 * riparta, e un nemico si vede sempre prima di arrivarci addosso.
 */
const T = TILE_SIZE;
const P = HOLLOW_CAPE;
type Hero = 'sonic' | 'tails' | 'knuckles';
const HEROES: Hero[] = ['sonic', 'tails', 'knuckles'];
/** Un frame entro cui si arriva comunque. */
const LONG = 2700;

type Keys = Partial<typeof NO_INPUT>;
interface Place {
  tx: number;
  /** Riga sopra il pavimento cercato (0: il primo dall'alto). */
  row?: number;
  speed?: number;
}

/** Il livello salvato: ricaricarlo costa la metà che ridisegnarlo. */
let saved: SonicLevelJSON;
const fresh = (): LevelData => deserializeLevel(saved);

const solidAt = (level: LevelData, x: number, y: number): boolean => {
  if (y < 0) return false;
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
  const level = fresh();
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
      if (until ? until(p) : sim.state.actClear) return f + 1;
    }
    return -1;
  };
  return { level, sim, p, run };
}
const right = (): Keys => ({ right: true });
const feet = (p: Player) => (p.y + p.heightRadius) / T;
const inside = (p: Player, [x0, x1]: readonly [number, number], y0: number, y1: number) => p.x >= x0 * T && p.x < x1 * T && feet(p) > y0 && feet(p) < y1;
/** Le strade del capo, dall'alto in basso. */
const onRidge = (p: Player) => p.grounded && inside(p, P.cape, 36, 51);
const inGallery = (p: Player) => p.grounded && inside(p, [P.cape[0], P.hall[0]], 58, 72);
const inVault = (p: Player) => p.grounded && inside(p, [P.vault.x[0], 158], 79, 85);
const onSlide = (p: Player) => p.grounded && inside(p, [P.cape[0], P.hall[1]], 76, 102) && !inVault(p);
const inCave = (p: Player) => p.grounded && inside(p, [P.cape[0], P.cape[1]], 108, 118);
/** Salta, tenendo premuto, quando `when` è vero e i piedi sono a terra. */
const jumper = (when: (p: Player) => boolean) => {
  let hold = 0;
  return (p: Player): Keys => {
    const now = p.grounded && hold <= 0 && when(p);
    if (now) hold = 24;
    return { right: true, jumpPressed: now, jumpHeld: hold-- > 0 };
  };
};

beforeAll(() => {
  registerBuiltinPlugins();
  saved = serializeLevel(buildHollowCape());
});

describe('Il capo scavato — il disegno', () => {
  it('è il primo fra i livelli di prova dell\'editor (non nella campagna) e si salva e si ricarica uguale', () => {
    expect(DEMO_LEVELS[0].id).toBe('demo:hollow-cape');
    expect(DEMO_LEVELS[0].build).toBe(buildHollowCape);
    const clean = sanitizeLevelJSON(JSON.parse(JSON.stringify(saved)));
    expect(clean).not.toBeNull();
    expect(serializeLevel(deserializeLevel(clean!))).toEqual(saved);
    expect(serializeLevel(buildHollowCape())).toEqual(saved);
  });

  it('la roccia è a pezzi corti: almeno otto tratti di pavimento ogni 1000 px, di solito più corti di uno schermo', () => {
    const level = fresh();
    let open: { row: number; length: number }[] = [];
    const pieces: number[] = [];
    for (let tx = 0; tx < P.width; tx++) {
      const next: typeof open = [];
      for (const row of columnFloors(level, tx)) {
        const at = open.findIndex((o) => Math.abs(o.row - row) <= 1);
        next.push({ row, length: at < 0 ? 1 : open.splice(at, 1)[0].length + 1 });
      }
      pieces.push(...open.map((o) => o.length));
      open = next;
    }
    pieces.push(...open.map((o) => o.length));
    const real = pieces.filter((n) => n >= 2).sort((a, b) => a - b);
    // Le piattaforme delle scale sono pezzi anche loro
    const count = real.length + P.stairs.flat().length;
    expect((count / (P.width * T)) * 1000).toBeGreaterThanOrEqual(8);
    expect(real[real.length >> 1]).toBeLessThan(24);
  });

  it('misure: alto più di cento tile, strade sovrapposte, anelli e monitor con parsimonia', () => {
    const level = fresh();
    const m = measureAct(level);
    const per1000 = (n: number) => (n / (m.widthTiles * T)) * 1000;
    expect(m.floorBottom - m.floorTop).toBeGreaterThanOrEqual(95);
    expect(m.screens.filter((s) => s.maxFloors >= 3).length).toBeGreaterThanOrEqual(10);
    expect(per1000(m.counts.rings)).toBeGreaterThanOrEqual(12);
    expect(per1000(m.counts.rings)).toBeLessThanOrEqual(18);
    expect(per1000(m.counts.enemies)).toBeGreaterThanOrEqual(1.7);
    expect(per1000(m.counts.enemies)).toBeLessThanOrEqual(3);
    expect(m.counts.monitors).toBe(3);
    expect(m.counts.checkpoints).toBe(2);
    expect(level.loops).toHaveLength(3);
    // Terreno disegnato a curve, ma lontano dal limite di tile proprie (2048)
    expect(new Set(level.terrain.solid).size).toBeLessThan(1200);
  });

  it('nessun anello, monitor o molla dentro la roccia, e il pesce rispetta le regole', () => {
    const level = fresh();
    const o = level.objects;
    for (const r of o.rings) expect(solidAt(level, r.x, r.y), `anello ${r.x / T},${r.y / T}`).toBe(false);
    for (const q of [...o.monitors, ...o.springs, ...o.dashPads]) {
      expect(solidAt(level, q.x, q.y - 6), `oggetto ${q.x / T},${q.y / T}`).toBe(false);
      expect(solidAt(level, q.x, q.y + 2), `oggetto ${q.x / T},${q.y / T}`).toBe(true);
    }
    expect(fishProblems(level)).toEqual([]);
  });
});

describe('Il capo scavato — le strade', () => {
  for (const hero of HEROES) {
    // Knuckles rompe i muri anche di corsa: lui dalla galleria esce dritto dalla finestra
    const road = hero === 'knuckles' ? ['galleria'] : ['galleria', 'scivolo', 'grotta'];
    it(`${hero}, tenendo solo a destra: ${road.join(', ')}, cartello`, () => {
      const g = play(hero, null);
      const seen: string[] = [];
      let back = 0;
      let flights = 0;
      let still = 0;
      let air = 0;
      const frames = g.run(LONG, right, undefined, (p) => {
        const where = onRidge(p) ? 'dorso' : inGallery(p) ? 'galleria' : onSlide(p) ? 'scivolo' : inCave(p) ? 'grotta' : '';
        if (where && seen[seen.length - 1] !== where) seen.push(where);
        if (onSlide(p) && p.xsp < -5) back++;
        air = p.grounded ? 0 : air + 1;
        if (air === 30) flights++;
        still = p.x > 20 * T && Math.abs(p.xsp) < 0.5 && Math.abs(p.ysp) < 0.5 ? still + 1 : 0;
        expect(still, `fermo a ${p.x / T},${p.y / T}`).toBeLessThan(40);
      });
      expect(frames).toBeGreaterThan(0);
      expect(frames).toBeLessThan(1900);
      expect(seen).toEqual(road);
      expect(back > 40, 'di corsa all\'indietro sullo scivolo').toBe(road.includes('scivolo'));
      expect(flights, 'voli di mezzo secondo').toBeGreaterThanOrEqual(5);
    });

    it(`${hero}, saltando il pozzo: dorso, volo fino all'isola alta, molla, ultimo giro della morte, senza mai scendere`, () => {
      const g = play(hero, null);
      const jump = jumper((p) => p.x > (P.shaft[0] - 2.5) * T && p.x < P.shaft[0] * T);
      let [ridge, isle, loop] = [false, false, false];
      const frames = g.run(LONG, jump, undefined, (p) => {
        ridge ||= onRidge(p);
        isle ||= p.grounded && inside(p, P.highIsle, 62, 69);
        loop ||= p.grounded && Math.abs(p.x / T - P.loops[2][0]) < 6 && p.y < 59 * T;
        if (p.x < P.mainland * T) expect(feet(p), `a ${p.x / T}`).toBeLessThan(70);
      });
      expect([ridge, isle, loop]).toEqual([true, true, true]);
      expect(frames).toBeGreaterThan(0);
      expect(frames).toBeLessThan(1400);
    });

    it(`${hero}: ogni curva di lancio, a ogni velocità di corsa, porta più in alto e avanti`, () => {
      for (const [x, foot, r] of P.lips) {
        for (let speed = 5; speed <= 14; speed++) {
          const g = play(hero, { tx: x - 3, row: foot - 4, speed });
          let top = Infinity;
          const up = g.run(400, right, (p) => p.grounded && p.x > (x + r + 0.5) * T, (p) => (top = Math.min(top, feet(p))));
          const where = `${hero}, curva ${x}, a ${speed}`;
          // La grotta ha la curva più alta: al passo non basta, ma l'acceleratore prima della curva dà sempre la spinta
          if (r < 5 || speed >= 9) expect(up, where).toBeGreaterThan(0);
          if (speed >= 9) expect(top, where).toBeLessThan(foot - r - 2);
        }
      }
    });
  }

  it('la prima curva di lancio, presa veloce, porta fino all\'isola in cielo: di corsa e in palla', () => {
    for (const ball of [false, true]) {
      let reached = 0;
      for (let speed = 8; speed <= 16; speed++) {
        const g = play('sonic', { tx: P.lips[0][0] - 3, speed });
        const keys = (p: Player): Keys => (ball && p.grounded && p.x < (P.lips[0][0] + P.lips[0][2]) * T ? { down: true } : { right: true });
        if (g.run(400, keys, (p) => p.grounded && inside(p, P.skyIsle, 25, 29)) > 0) reached++;
      }
      expect(reached, ball ? 'in palla' : 'di corsa').toBeGreaterThanOrEqual(3);
    }
  });

  /** Sale una scala: cammina fino al bordo, salta, e in aria si aggiusta verso la piattaforma dopo. */
  const climb = (hero: Hero, k: number, late: number): [boolean, number] => {
    const from = [{ tx: 52, row: 34 }, { tx: 145, row: 34 }, { tx: 216.5, row: 78 }][k];
    const edge = [P.cracks[0][0], 151, P.outcrop[1]][k];
    const goal = [P.skyIsle, P.balcony, P.middleIsle][k];
    const stair = P.stairs[k];
    const targets = [...stair, [goal[0] + 2.5, [27, 31, 85.7][k]] as const];
    const g = play(hero, from);
    const seen = new Set<number>();
    let [at, hold] = [-1, 0];
    const keys = (p: Player): Keys => {
      const x = p.x / T;
      if (p.grounded) {
        const i = stair.findIndex(([sx, row]) => Math.abs(x - sx) < 2.8 && Math.abs(feet(p) - row) < 1);
        if (i >= 0) seen.add((at = i));
        if (x > (at < 0 ? edge : stair[at][0] + 2) - late) {
          hold = 30;
          return { right: true, jumpPressed: true, jumpHeld: true };
        }
        return { right: p.gsp < 2.4 };
      }
      const [tx, row] = targets[at + 1];
      const time = Math.max(3, (-p.ysp + Math.sqrt(Math.max(0, p.ysp ** 2 + 2 * 0.21875 * (row * T - feet(p) * T)))) / 0.21875);
      const want = (tx * T - p.x) / time;
      return { right: p.xsp < want - 0.05, left: p.xsp > want + 0.25, jumpHeld: hold-- > 0 };
    };
    const up = g.run(900, keys, (p) => p.grounded && inside(p, goal, targets[4][1] - 2, targets[4][1] + 3));
    return [up > 0, seen.size];
  };

  it('i tre giri della morte si completano tenendo solo a destra: in cima si passa a testa in giù, attaccati', () => {
    for (const hero of HEROES) {
      for (const [keys, loops] of [[right, [0, 1]], [jumper((p) => p.x > (P.shaft[0] - 2.5) * T && p.x < P.shaft[0] * T), [0, 2]]] as const) {
        const done = new Set<number>();
        play(hero, null).run(LONG, keys, undefined, (p) => {
          P.loops.forEach(([cx, foot, r], i) => {
            const top = p.grounded && Math.abs(p.x - cx * T) < 20 && p.y < (foot - r) * T && p.y > (foot - 2 * r - 1) * T;
            if (top && Math.abs((p.angle & 255) - 128) < 14) done.add(i);
          });
        });
        expect([...done], hero).toEqual(loops);
      }
    }
  });

  it('le tre scale di piattaforme si salgono saltando da ferme, con tutti e tre gli eroi, senza saltarne una', () => {
    for (const hero of HEROES) {
      for (let k = 0; k < P.stairs.length; k++) {
        for (const late of [0.4, 0.8, 1.2]) expect(climb(hero, k, late), `${hero}, scala ${k + 1}, salto a ${late} dal bordo`).toEqual([true, 4]);
      }
    }
  });

  it('le spaccature: chi corre le salta senza accorgersene, chi va piano o si lascia cadere trova la strada sotto', () => {
    const [first, vault, land] = P.cracks;
    const reach = (hero: Hero, from: Place, ok: (p: Player) => boolean, keys = right) => play(hero, from).run(200, keys, ok) > 0;
    for (const hero of HEROES) {
      // La prima, con la velocità che si ha uscendo dal giro della morte, e al passo
      const over = (p: Player) => p.grounded && p.x > first[1] * T && feet(p) < 46;
      expect(reach(hero, { tx: 52.5, row: 34, speed: 7 }, over), `${hero}: prima, di corsa`).toBe(true);
      expect(reach(hero, { tx: 52.5, row: 34, speed: 1 }, (p) => p.grounded && inside(p, P.quarry.x, 58, 66)), `${hero}: prima, piano`).toBe(true);
      // Quella della galleria si passa sempre tenendo a destra; lasciandosi cadere si entra nella sala degli anelli
      expect(reach(hero, { tx: 127, row: 56 }, (p) => p.grounded && inside(p, [vault[1], 145], 59, 65)), `${hero}: galleria`).toBe(true);
      const drop = play(hero, { tx: 127, row: 56 });
      expect(drop.run(300, (p) => ({ right: p.x < (vault[0] + 1.5) * T, left: p.x > (vault[0] + 2) * T }), inVault), `${hero}: sala`).toBeGreaterThan(0);
      // La terza divide chi corre (scivolo coperto) da chi passeggia (grotta)
      expect(reach(hero, { tx: 292, row: 76, speed: 5 }, (p) => p.grounded && inside(p, [land[1], 318], 80, 84)), `${hero}: terza, di corsa`).toBe(true);
      expect(reach(hero, { tx: 292, row: 76, speed: 1 }, (p) => p.grounded && inside(p, [290, 340], 97, 105)), `${hero}: terza, piano`).toBe(true);
    }
  });

  it('il ponte che cede: di corsa si passa, fermandosi sopra si cade nella finestra sul mare', () => {
    const [x0, x1] = P.trapdoor.x;
    for (const hero of HEROES) {
      const fast = play(hero, { tx: 192, row: 38, speed: 5 });
      expect(fast.run(200, right, (p) => p.grounded && p.x > (x1 + 1) * T && feet(p) < 50), hero).toBeGreaterThan(0);
      const stay = play(hero, { tx: 192, row: 38, speed: 2 });
      const middle = ((x0 + x1) / 2) * T;
      expect(stay.run(400, (p) => ({ right: p.x < middle - 8, left: p.x > middle + 8 }), (p) => p.grounded && inside(p, [P.hall[1], P.cape[1]], 69, 75)), hero).toBeGreaterThan(0);
    }
  });

  it('l\'ultima discesa: dal giro della morte si atterra su un gradone a ogni velocità; scivolo e grotta escono insieme', () => {
    const onTerrace = (p: Player) => p.grounded && P.terraces.some(([x0, x1, row]) => p.x >= x0 * T && p.x < x1 * T + 8 && Math.abs(feet(p) - row) < 2);
    for (const hero of HEROES) {
      for (let speed = 4; speed <= 14; speed += 2) {
        const top = play(hero, { tx: 319, row: 62, speed });
        expect(top.run(200, right, onTerrace), `${hero} a ${speed}`).toBeGreaterThan(0);
      }
      for (const from of [{ tx: 308, row: 79, speed: 5 }, { tx: 300, row: 93 }]) {
        const g = play(hero, from);
        expect(g.run(900, right), `${hero} da ${from.tx},${from.row}`).toBeGreaterThan(0);
      }
    }
  });

  it('non si finisce mai dentro la roccia: saltelli sul fondale, tuffi e planate in fondo alla galleria, comandi a caso', () => {
    const bad: string[] = [];
    const watch = (g: ReturnType<typeof play>, name: string, frames: number, keys: (p: Player, f: number) => Keys) => {
      let rock = 0;
      g.run(frames, keys, () => rock > 2, (p) => {
        rock = g.level.terrain.isSolidPixel(p.x, p.y, p.layer) ? rock + 1 : 0;
      });
      if (rock > 2 || g.p.dead) bad.push(`${name} → ${(g.p.x / T).toFixed(1)},${(g.p.y / T).toFixed(1)}`);
    };
    for (const hero of HEROES) {
      for (const [tx, at] of [[219, 55], [224, 30], [231, 10], [231, 12], [236, 40]]) {
        watch(play(hero, { tx, row: 117 }), `${hero}, saltello ${tx}/${at}`, 200, (_, f) => ({ right: true, jumpPressed: f === at, jumpHeld: f === at }));
      }
      for (const speed of [6, 7.5, 9]) {
        for (const jumpAt of [171, 172, 173, 174]) {
          let left = 0;
          let jumped = false;
          watch(play(hero, { tx: 168, row: 62, speed }), `${hero}, tuffo a ${speed} da ${jumpAt}`, 160, (p) => {
            const now = !jumped && p.grounded && p.x >= jumpAt * T;
            if (now) [jumped, left] = [true, 4];
            return { right: true, jumpPressed: now, jumpHeld: left-- > 0 };
          });
        }
      }
      // Tornando a sinistra: dai gradoni dell'ultima discesa, dove fra una terrazza e l'altra non devono restare fessure
      for (let tx = P.terraces[0][0]; tx < P.terraces[3][1] + 8; tx += 4) watch(play(hero, { tx, row: 60 }), `${hero}, a sinistra da ${tx}`, 260, () => ({ left: true }));
      // In cima al muro da rompere resta una tile di vuoto: chi ci arriva planando e scivolando si ferma contro la roccia
      for (let k = 0; hero === 'knuckles' && k < 6; k++) {
        const g = play(hero, { tx: 189, row: 62 });
        Object.assign(g.p, { x: 189.5 * T + k * 3, y: 65.7 * T, grounded: false, gliding: true, glideSpeed: 4.4, xsp: 4.4, ysp: 0.5 });
        watch(g, `planata ${k}`, 60, () => ({ right: true, jumpHeld: true }));
      }
      for (let seed = 1; seed <= 12; seed++) {
        let r = seed * 7919 + hero.length;
        const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        let keys: Keys = {};
        const from = [[4, 0], [130, 0], [127, 56], [140, 104], [226, 104], [290, 76], [64, 56], [68, 78], [142, 77], [326, 66], [306, 95], [189, 26]][seed % 12];
        watch(play(hero, { tx: from[0], row: from[1] }), `${hero}, a caso ${seed}`, 700, (_, f) => {
          if (f % 12) return { ...keys, jumpPressed: false };
          const [a, held] = [rnd(), keys.jumpHeld];
          const jumpHeld = rnd() < 0.45;
          keys = { left: a < 0.12, right: a >= 0.12 && a < 0.95, up: rnd() < 0.05, down: rnd() > 0.85, jumpHeld };
          return { ...keys, jumpPressed: jumpHeld && !held };
        });
      }
    }
    expect(bad).toEqual([]);
  });

  it('il muro si rompe rotolando, e dietro c\'è la finestra sul mare; di corsa Sonic e Tails prendono lo scivolo', () => {
    for (const hero of HEROES) {
      const roll = play(hero, { tx: 160, row: 62, speed: 9 });
      const out = roll.run(300, (p) => (p.x > 163 * T && p.x < P.cape[1] * T ? { down: true } : { right: true }), (p) => p.x > P.cape[1] * T);
      expect(out, hero).toBeGreaterThan(0);
      expect(feet(roll.p), hero).toBeLessThan(76);
      expect(roll.level.objects.breakableWalls[0].broken, hero).toBe(true);
      if (hero === 'knuckles') continue;
      const walk = play(hero, { tx: 160, row: 62, speed: 9 });
      expect(walk.run(300, right, onSlide), hero).toBeGreaterThan(0);
      expect(walk.level.objects.breakableWalls[0].broken, hero).toBe(false);
    }
  });

  it('in fondo allo scivolo si sceglie: chi corre va nella grotta, chi salta prende la corrente, verso la cava o di nuovo in alto', () => {
    for (const hero of HEROES) {
      for (const at of [126, 129, 132]) {
        const slide = (then: (p: Player) => Keys) => {
          const g = play(hero, { tx: 150, row: 97, speed: -6 });
          let jumped = false;
          return {
            g,
            keys: (p: Player): Keys => {
              const now = !jumped && p.grounded && p.x < at * T;
              jumped ||= now;
              return jumped ? { ...then(p), jumpPressed: now, jumpHeld: true } : { left: true };
            },
          };
        };
        const where = `${hero}, salto a ${at}`;
        // Tenendo sempre a sinistra si entra nel piano di sotto della cava
        const quarry = slide(() => ({ left: true }));
        expect(quarry.g.run(600, quarry.keys, (p) => p.grounded && inside(p, P.secret.x, 82, 90)), `${where}: cava`).toBeGreaterThan(0);
        // Andando a sinistra quando si vede la bocca di sopra si entra nella stanza
        const room = slide((p) => (feet(p) < 70 ? { left: true } : { left: p.x > (P.updraft.x + 0.5) * T, right: p.x < P.updraft.x * T }));
        expect(room.g.run(600, room.keys, (p) => p.grounded && inside(p, P.secret.x, 66, 71)), `${where}: stanza`).toBeGreaterThan(0);
        // Restando in mezzo alla corrente si sale fino all'isola di roccia
        const top = slide((p) => (feet(p) < 42 ? { left: true } : { left: p.x > (P.updraft.x + 0.5) * T, right: p.x < P.updraft.x * T }));
        expect(top.g.run(600, top.keys, (p) => p.grounded && inside(p, [P.shaft[0] - 6, P.shaft[0] + 1], 40, 46)), `${where}: in cima`).toBeGreaterThan(0);
      }
      const run = play(hero, { tx: 150, row: 97, speed: -6 });
      let turned = false;
      expect(run.run(600, (p) => ((turned ||= p.x < 118 * T) ? { right: true } : { left: true }), inCave), `${hero}: correndo`).toBeGreaterThan(0);
    }
  });

  it('dal mare si esce da ogni colonna tenendo a destra, molto prima di annegare', () => {
    for (const hero of HEROES) {
      for (let tx = P.cape[1] + 1; tx < P.lowIsle[0]; tx += hero === 'sonic' ? 2 : 5) {
        const g = play(hero, { tx, row: P.sea + 1 });
        const out = g.run(700, right, (p) => p.grounded && !p.underwater && p.x > P.lowIsle[1] * T);
        expect(out, `${hero}, colonna ${tx}`).toBeGreaterThan(0);
      }
    }
  });

  it('da ogni pavimento si riparte: tenendo a destra, e se ci si ferma con una rincorsa, un salto o uno spindash', () => {
    const level = fresh();
    const stuck: string[] = [];
    let n = 0;
    for (let tx = 4; tx < P.signpost - 8; tx += 9) {
      for (let y = floorBelow(level, tx * T, 0); y < P.height * T; y = floorBelow(level, tx * T, y)) {
        if (Array.from({ length: 40 }, (_, d) => solidAt(level, tx * T, y - 1 - d)).some(Boolean)) continue;
        const hero = HEROES[n++ % 3];
        const g = play(hero, { tx, row: y / T - 1 });
        const visits = new Map<string, number>();
        let [back, jump, spin, helped] = [0, 0, 0, 0];
        const frames = g.run(3600, (p) => {
          if (spin > 0) {
            // Fermo, giù, quattro colpi, via
            if (spin === 44 && Math.abs(p.gsp) > 0.3) return {};
            spin--;
            return { down: spin > 2, jumpPressed: spin % 8 === 4 && spin < 36 && spin > 8 };
          }
          if (back > 0) {
            back--;
            if (back === 0) [jump, spin] = helped % 2 ? [25, 0] : [0, 44];
            return { left: true };
          }
          if (jump === 25) {
            if (!p.grounded || p.angle !== 0) return { right: true };
            jump--;
            return { right: true, jumpPressed: true, jumpHeld: true };
          }
          if (jump > 0) {
            jump--;
            return { right: true, jumpHeld: true };
          }
          const cell = `${Math.floor(p.x / 64)},${Math.floor(p.y / 64)}`;
          visits.set(cell, (visits.get(cell) ?? 0) + 1);
          if (visits.get(cell)! > 150) {
            visits.clear();
            back = 60;
            helped++;
          }
          return { right: true };
        });
        if (frames < 0) stuck.push(`${hero} ${tx},${Math.round(y / T)} → ${Math.round(g.p.x / T)},${Math.round(g.p.y / T)}`);
      }
    }
    expect(n).toBeGreaterThan(70);
    expect(stuck).toEqual([]);
  });
});

describe('Il capo scavato — i nemici', () => {
  it('chi corre senza saltare è colpito solo da nemici a schermo da almeno 22 frame', () => {
    // Partenze con la velocità che si ha davvero in quel punto: inizio, dorso, piede delle curve, finestra, isole, terra ferma
    const starts: Place[] = [
      { tx: P.start.tx }, { tx: 58, row: 50 }, { tx: 85, row: 63, speed: 5 }, { tx: 30, row: 76, speed: 3 }, { tx: 80, row: 78, speed: 6 },
      { tx: 126, speed: 8 }, { tx: 126, speed: 5 }, { tx: 126, row: 56 }, { tx: 126, row: 77, speed: 5 }, { tx: 176, row: 43, speed: 10 }, { tx: 176, row: 108, speed: 9 },
      { tx: 206, row: 68, speed: 14 }, { tx: 212, row: 40, speed: 9 }, { tx: 210, row: 94, speed: 6 }, { tx: 217, row: 80, speed: 3 }, { tx: 252, row: 103, speed: 6 },
      { tx: 264, row: 82, speed: 5 }, { tx: 286, row: 58, speed: 6 }, { tx: 285, row: 76, speed: 5 }, { tx: 299, row: 76, speed: 6 }, { tx: 300, row: 90, speed: 2 },
    ];
    for (const hero of HEROES) {
      for (const from of starts) {
        for (const wait of [0, 45, 90, 135]) {
          const g = play(hero, null, true);
          g.run(wait, () => ({}));
          g.p.x = from.tx * T;
          g.p.y = floorBelow(g.level, g.p.x, (from.row ?? 0) * T) - 20;
          g.p.xsp = g.p.gsp = from.speed ?? 0;
          const seen = new Map<object, number>();
          const foes = () => [
            ...g.level.objects.enemies.filter((e) => e.alive),
            ...g.level.objects.pluginBadniks.flatMap((b) => (b.inst ? [b.inst as unknown as { x: number; y: number }] : [])),
          ];
          g.run(500, right, (p) => p.hurt, (p) => {
            // Mezzo schermo attorno all'eroe
            for (const e of foes()) if (Math.abs(e.x - p.x) < 205 && Math.abs(e.y - p.y) < 115) seen.set(e, (seen.get(e) ?? 0) + 1);
          });
          if (!g.p.hurt) continue;
          const [by] = foes().sort((a, b) => Math.hypot(a.x - g.p.x, a.y - g.p.y) - Math.hypot(b.x - g.p.x, b.y - g.p.y));
          expect(seen.get(by) ?? 0, `${hero} da ${from.tx},${from.row ?? 0}, attesa ${wait}: colpito a ${g.p.x / T},${g.p.y / T}`).toBeGreaterThanOrEqual(22);
        }
      }
    }
  });

  it('nessun nemico dove si atterra o si corre più veloci: isola di roccia, dopo le curve di lancio, stanza, scivolo, grotta, isole sul mare', () => {
    const level = fresh();
    const all = [...level.objects.enemies, ...level.objects.pluginBadniks].map((e) => [e.startX / T, e.startY / T]);
    for (const [x0, x1, y0, y1] of [
      [54, 112, 20, 50], [152, P.cape[1], 24, 55], [...P.cape, 85, 104], [P.vault.x[0], 140, 72, 85], [...P.secret.x, 60, 72], [P.shaft[0], P.lips[2][0] + 6, 104, 118],
      [...P.highIsle, 55, 70], [P.outcrop[0], P.middleIsle[1], 75, 90], [...P.lowIsle, 95, 112], [320, P.signpost, 50, 110],
    ]) {
      expect(all.filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), `${x0}–${x1}, righe ${y0}–${y1}`).toEqual([]);
    }
  });

  it('il giocatore automatico arriva al cartello con i nemici, dalla partenza e dai due segnapunti', () => {
    for (const hero of HEROES) {
      for (const from of [null, ...P.checkpoints]) {
        const level = fresh();
        const at = from === null ? undefined : { x: from * T, y: floorBelow(level, from * T, 0) - 20 };
        const run = runBot(level, { character: hero, maxFrames: 6000, warpAfter: Infinity, from: at });
        expect([run.reached, run.deaths, run.warps], `${hero} da ${from}: ${run.stalls}`).toEqual([true, 0, 0]);
        expect(run.sim.state.actClear).toBe(true);
      }
    }
  });
});
