import { beforeAll, describe, expect, it } from 'vitest';
import { SCREEN_HEIGHT, TILE_SIZE } from '../src/engine/constants';
import { measureAct } from '../src/game/actMetrics';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { DEMO_LEVELS } from '../src/game/demoLevels';
import { type Block, COAST_BLOCKS, buildCoastBlocks } from '../src/game/levelCoastBlocks';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { type SonicLevelJSON, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT, runBot } from './kit';

/**
 * La nuova Emerald Coast a blocchi: il terreno dell'Act intero. I test tengono fermo quello che il proprietario ha
 * chiesto (lungo, squadrato, poche rampe basse, niente vuoti esagerati) e provano con la fisica vera che le tre strade si
 * percorrono, i giri della morte si completano, le molle portano dove devono e non c'è posto da cui non si riparta.
 */
const T = TILE_SIZE;
const P = COAST_BLOCKS;
type Hero = 'sonic' | 'tails' | 'knuckles';
const HEROES: Hero[] = ['sonic', 'tails', 'knuckles'];
type Keys = Partial<typeof NO_INPUT>;

let saved: SonicLevelJSON;
const fresh = (): LevelData => deserializeLevel(saved);

/** C'è terreno nel pixel? `layer` è il lato del giro della morte; `rock` esclude i piani che si attraversano da sotto. */
const solidAt = (level: LevelData, x: number, y: number, layer: 0 | 1 = 0, rock = false): boolean => {
  if (y < 0) return false;
  const d = level.terrain.getTileDefAt(Math.floor(x / T), Math.floor(y / T), layer);
  return d.kind !== 'empty' && !(rock && d.kind !== 'solid') && d.mask[(Math.floor(y) & 15) * T + (Math.floor(x) & 15)] !== 0;
};

/** Una partita con l'eroe in piedi alla colonna `tx`, sulla riga `row`; `level` si riusa dove gli oggetti non contano. */
function play(hero: Hero, tx: number, row: number, speed = 0, level = fresh()) {
  const sim = StageSim.start(level, { character: hero, rings: 30 });
  const p = sim.player;
  p.x = tx * T;
  p.y = row * T - p.heightRadius - 1;
  p.xsp = p.gsp = speed;
  const run = (frames: number, keys: (f: number) => Keys, until: () => boolean = () => false, each: () => void = () => {}): boolean => {
    for (let f = 0; f < frames; f++) {
      sim.step({ ...NO_INPUT, ...keys(f) });
      each();
      if (p.dead) return false;
      if (until()) return true;
    }
    return false;
  };
  const feet = () => (p.y + p.heightRadius) / T;
  return { level, sim, p, run, feet };
}
const right = (): Keys => ({ right: true });

beforeAll(() => {
  registerBuiltinPlugins();
  saved = serializeLevel(buildCoastBlocks());
});

describe('Emerald Coast a blocchi: la forma', () => {
  it('sta fra i livelli di prova, si salva e si ricarica uguale', () => {
    expect(DEMO_LEVELS.map((d) => d.id)).toContain('demo:coast-blocks');
    expect(sanitizeLevelJSON(saved)).not.toBeNull();
    expect(serializeLevel(fresh())).toEqual(saved);
  });

  it('è lunga come un livello intero e i sei luoghi la coprono tutta', () => {
    expect(P.width * T).toBeGreaterThanOrEqual(16000);
    expect(P.width / P.height).toBeGreaterThan(8);
    expect(P.places.length).toBe(6);
    P.places.forEach(([, from], i) => expect(from).toBe(i === 0 ? 0 : P.places[i - 1][2]));
    expect(P.places[5][2]).toBe(P.width);
  });

  it('è squadrata: poche rampe, basse, mai ripide', () => {
    const blocks: Block[] = [...P.middle, ...P.low, ...P.high, ...P.wreck];
    let sloped = 0;
    let total = 0;
    for (const { top } of blocks) {
      for (let i = 1; i < top.length; i++) {
        const [w, h] = [top[i][0] - top[i - 1][0], Math.abs(top[i][1] - top[i - 1][1])];
        total += w;
        if (h > 0) sloped += w;
        expect(h).toBeLessThanOrEqual(7);
        expect(h / w).toBeLessThanOrEqual(0.67);
      }
    }
    expect(sloped / total).toBeLessThan(0.2);
  });

  it('da nessun bordo si cade per più di tre schermate, e quasi sempre per meno di due', () => {
    const level = fresh();
    const { bridges, collapsingLedges, movingPlatforms } = level.objects;
    const tops = [
      ...bridges.map((b) => ({ x0: b.x, x1: b.x + b.logCount * T, y: b.y })),
      ...collapsingLedges.map((c) => ({ x0: c.x - c.width / 2, x1: c.x + c.width / 2, y: c.y })),
      ...movingPlatforms.map((m) => ({ x0: m.baseX - 32, x1: m.baseX + 32, y: m.baseY - 10 })),
    ];
    const drops: number[] = [];
    for (let tx = 1; tx < P.width - 1; tx++) {
      for (let ty = 4; ty < P.height; ty++) {
        const x = tx * T + 8;
        if (!solidAt(level, x, ty * T + 12) || solidAt(level, x, ty * T - 8)) continue;
        for (const dir of [-1, 1]) {
          const side = x + dir * T;
          if (solidAt(level, side, ty * T + 12) || solidAt(level, side, ty * T - 8)) continue;
          let y = ty * T;
          while (y < P.height * T && !solidAt(level, side, y)) y += 4;
          for (const t of tops) if (side >= t.x0 && side <= t.x1 && t.y >= ty * T - 4) y = Math.min(y, t.y);
          drops.push(y - ty * T);
        }
      }
    }
    expect(drops.length).toBeGreaterThan(100);
    expect(Math.max(...drops)).toBeLessThanOrEqual(3 * 240);
    expect(drops.filter((d) => d > 2 * 240).length / drops.length).toBeLessThan(0.05);
  });

  it('quasi ovunque ci sono almeno tre strade, e non ci sono nemici: si giudica il terreno', () => {
    const m = measureAct(fresh());
    expect(m.screens.filter((s) => s.maxFloors >= 3).length / m.screens.length).toBeGreaterThan(0.75);
    expect(m.counts.enemies).toBe(0);
    expect(m.counts.monitors).toBeLessThanOrEqual(6);
    expect(m.counts.checkpoints).toBeLessThanOrEqual(4);
  });

  it('attorno a ogni giro della morte il pavimento è piano: la curva non tocca un gradino', () => {
    // Un gradino a ridosso della curva apriva un buco nella roccia, e si cadeva fuori dal mondo
    for (const [cx, foot, r] of P.loops) {
      const base = [...P.middle, ...P.low].filter(({ top }) => top[0][0] <= cx && top[top.length - 1][0] > cx && Math.abs(top[0][1] - foot) <= 7);
      const line = base.flatMap(({ top }) => top.slice(1).map((b, i) => ({ a: top[i], b }))).find(({ a, b }) => a[0] <= cx - r && b[0] >= cx + r && a[1] === foot && b[1] === foot);
      expect(line, `giro alla colonna ${cx}`).toBeDefined();
      expect(cx + r + 2.5, `a destra del giro alla colonna ${cx}`).toBeLessThanOrEqual(line!.b[0]);
    }
  });
});

describe('Emerald Coast a blocchi: le strade', () => {
  it.each([
    ['sonic', 'dalla partenza', undefined],
    ['tails', 'dalla strada bassa', { x: 52 * T, y: 82 * T }],
    ['knuckles', 'dalla strada alta', { x: 118 * T, y: 25 * T }],
  ] as const)('%s arriva in fondo %s, senza morire', (hero, _where, from) => {
    const run = runBot(fresh(), { character: hero, from, warpAfter: Infinity, maxFrames: 7200 });
    expect(run.reached).toBe(true);
    expect(run.deaths).toBe(0);
  });

  it('tenendo solo destra si corre senza muri fino alla scalinata del primo luogo', () => {
    const g = play('sonic', P.start.tx, P.start.floor);
    let slow = 0;
    expect(g.run(900, right, () => g.p.x > 150 * T, () => (slow = g.p.x > 30 * T && Math.abs(g.p.gsp) < 1 ? slow + 1 : slow))).toBe(true);
    expect(slow).toBe(0);
  });

  it.each(HEROES)('%s completa tutti i giri della morte', (hero) => {
    const starts: [number, number][] = [[5, 50], [60.8, 80], [172, 40], [508.6, 74], [645, 36], [942, 62]];
    P.loops.forEach(([cx, , r], i) => {
      const g = play(hero, ...starts[i]);
      let upside = false;
      expect(g.run(900, right, () => g.p.x > (cx + r + 3) * T, () => (upside ||= g.p.grounded && (g.p.angle & 255) > 112 && (g.p.angle & 255) < 144)), `giro alla colonna ${cx}`).toBe(true);
      expect(upside, `giro alla colonna ${cx}`).toBe(true);
    });
  });

  it.each(HEROES)('%s torna su con le molle rosse, dalla strada bassa a quella di mezzo e da lì a quella alta', (hero) => {
    const level = fresh();
    const springs = level.objects.springs.filter((s) => s.color === 'red');
    expect(springs.length).toBe(P.lifts.length + P.jumps.length);
    for (const s of springs) {
      const g = play(hero, s.x / T, s.y / T - 1, 0, level);
      let top = Infinity;
      g.run(90, () => ({}), () => false, () => (top = Math.min(top, g.feet())));
      expect(s.y / T - top, `molla alla colonna ${s.x / T}`).toBeGreaterThan(30);
    }
  });

  it('chi arriva correndo sulla prima molla non batte la testa: finisce sulla strada alta', () => {
    const [x, row] = P.jumps[0];
    for (const speed of [3, 6, 9]) {
      const g = play('sonic', x - 7, row, speed);
      let up = false;
      expect(g.run(400, right, () => up && g.p.grounded, () => (up ||= g.p.ysp < -12))).toBe(true);
      expect(g.feet()).toBeLessThan(30);
    }
  });

  it.each(HEROES)('%s atterra sulla strada alta correndo su ciascuna delle quattro molle', (hero) => {
    for (const [x, row] of P.jumps) {
      for (const speed of [0, 3, 6, 9, 11, 12]) {
        const g = play(hero, x - 1, row, speed);
        const where = `molla a ${x}, velocità ${speed}`;
        let launched = false;
        let peak = row;
        expect(g.run(240, right, () => launched && g.p.grounded, () => {
          launched ||= g.p.ysp < -12;
          peak = Math.min(peak, g.feet());
        }), where).toBe(true);
        expect(row - peak, where).toBeGreaterThan(30);
        expect(g.feet(), where).toBeLessThan(30);
      }
    }
  }, 20000);

  it.each(HEROES)('%s sale su ogni torre con un salto, e ci passa davanti correndo', (hero) => {
    const level = fresh();
    for (const { x, top, base } of P.towers) {
      expect(base - top).toBeLessThanOrEqual(5);
      // Appoggio sul terreno reale (anche in pendenza), a sinistra della molla sulla torre.
      const g = play(hero, (x[0] + x[1]) / 2 - 1.5, base - 2, 0, level);
      expect(g.run(32, () => ({}), () => g.p.grounded)).toBe(true);
      expect(g.feet()).toBeGreaterThan(top);
      expect(g.run(90, (f) => ({ jumpPressed: f === 0, jumpHeld: true }), () => g.p.grounded)).toBe(true);
      expect(g.feet(), `torre alla colonna ${x[0]}`).toBeCloseTo(top, 0);
    }
    const run = play(hero, P.start.tx, P.start.floor);
    expect(run.run(400, right, () => run.p.x > 47 * T)).toBe(true);
    expect(run.feet()).toBeGreaterThan(46);
  });

  it.each(HEROES)('%s esce dal mare e dalle vasche con i soli salti', (hero) => {
    for (const [tx, row, to] of [[260, 92, 270], [278, 92, 292], [353, 92, 362], [370, 92, 382], [389, 92, 412], [645, 99, 668]]) {
      const g = play(hero, tx, row);
      let hold = 0;
      let last = -20;
      const keys = (f: number): Keys => {
        const jump = g.p.grounded && hold <= 0 && f > 20 && f - last > 10 && Math.abs(g.p.gsp) < 0.6;
        if (jump) [hold, last] = [60, f];
        return { right: true, jumpPressed: jump, jumpHeld: hold-- > 0 };
      };
      expect(g.run(600, keys, () => g.p.x > to * T), `dalla colonna ${tx}`).toBe(true);
    }
  });

  it('i ponti di assi reggono chi corre e lasciano cadere chi si ferma, sulla strada bassa', () => {
    const fast = play('sonic', 340, 47, 6);
    expect(fast.run(400, right, () => fast.p.x > 422 * T)).toBe(true);
    expect(fast.feet()).toBeLessThan(48);
    const still = play('sonic', 214, 44);
    expect(still.run(240, () => ({}), () => still.p.grounded && still.feet() > 80)).toBe(true);
  });

  // La misura statica dei bordi considera i ponti intatti. Qui si parte fra due assi, oltre la portata del bordo solido.
  for (const [x, row, width] of P.planks) {
    it(`dal ponte alla colonna ${x} si cade al massimo per tre schermate`, () => {
      const level = fresh();
      const { collapsingLedges, bridges } = level.objects;
      for (let tx = x + 1; tx < x + width; tx++) {
        // Le assi e i tronchi devono essere di nuovo intatti per ogni partenza.
        level.objects.collapsingLedges = structuredClone(collapsingLedges);
        level.objects.bridges = structuredClone(bridges);
        const g = play('sonic', tx, row, 0, level);
        expect(g.run(8, () => ({}), () => g.p.grounded), `asse a ${tx}`).toBe(true);
        expect(g.feet()).toBeCloseTo(row, 1);
        // Sotto l'ultimo ponte la molla a 854 rilancia senza un fotogramma a terra.
        const landed = () => g.feet() > row + 1 && (g.p.grounded || g.p.ysp < -12);
        expect(g.run(240, () => ({}), landed), `asse a ${tx}`).toBe(true);
        expect((g.feet() - row) * T, `asse a ${tx}`).toBeLessThanOrEqual(3 * SCREEN_HEIGHT);
      }
    });
  }

  it('da ogni pavimento, a caso, nessuno muore, cade fuori o finisce nella roccia', () => {
    const level = fresh();
    const places: [number, number][] = [];
    for (let tx = 4; tx < P.width - 12; tx += 11) {
      for (let ty = 4, air = 0; ty < P.height; ty++) {
        const full = solidAt(level, tx * T + 8, ty * T + 12);
        if (full && air >= 4) places.push([tx + 0.5, ty]);
        air = full ? 0 : air + 1;
      }
    }
    expect(places.length).toBeGreaterThan(150);
    let seed = 12345;
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    places.forEach(([tx, row], i) => {
      const g = play(HEROES[i % 3], tx, row, 0, level);
      let keys: Keys = {};
      let hold = 0;
      let buried = 0;
      let worst = 0;
      g.run(200, (f) => {
        if (f % 35 === 0) keys = [{ right: true }, { right: true }, { left: true }, { down: true }][Math.floor(random() * 4)];
        const jump = g.p.grounded && hold <= 0 && random() < 0.04;
        if (jump) hold = 24;
        return { ...keys, jumpPressed: jump, jumpHeld: hold-- > 0 };
      }, () => false, () => {
        const inside = ([0, 1] as const).every((layer) => solidAt(g.level, g.p.x, g.p.y, layer, true));
        buried = inside ? buried + 1 : 0;
        worst = Math.max(worst, buried);
      });
      expect(worst, `nella roccia, partito da ${tx},${row}`).toBeLessThan(6);
      expect(g.p.dead, `morto, partito da ${tx},${row}`).toBe(false);
    });
  });
});
