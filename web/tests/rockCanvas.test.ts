import { describe, expect, it } from 'vitest';
import { Player, RockCanvas, TILE, TILE_SIZE, TerrainMap, flat, launchCurve, smoothCurve, steps, straightRoad } from '../src/engine';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { LevelObjects } from '../src/game/objects';
import { NO_INPUT, frame } from './kit';

/** La roccia disegnata a curve (Milestone 7, «luoghi, non corridoi»): figura in pixel → tile con maschera e angolo. */
const T = TILE_SIZE;

function terrainOf(rock: RockCanvas): TerrainMap {
  const terrain = new TerrainMap(rock.width, rock.height);
  rock.stampTo(terrain);
  return terrain;
}
/** Differenza fra due angoli SPG, col segno. */
const delta = (a: number, b: number) => ((((a - b) % 256) + 384) % 256) - 128;

describe('Curve morbide', () => {
  it('passano per i punti, non fanno gobbe in più e fuori restano alla quota degli estremi', () => {
    const points = [[0, 10], [5, 10], [12, 20], [20, 18], [21, 30]] as const;
    const c = smoothCurve(points);
    for (const [x, y] of points) expect(c(x)).toBeCloseTo(y, 9);
    expect([c(-5), c(40)]).toEqual([10, 30]);
    for (let i = 0; i < points.length - 1; i++) {
      const [lo, hi] = [Math.min(points[i][1], points[i + 1][1]), Math.max(points[i][1], points[i + 1][1])];
      for (let k = 0; k <= 50; k++) {
        const y = c(points[i][0] + ((points[i + 1][0] - points[i][0]) * k) / 50);
        expect(y).toBeGreaterThanOrEqual(lo - 1e-9);
        expect(y).toBeLessThanOrEqual(hi + 1e-9);
      }
    }
    expect(smoothCurve([[3, 7]])(100)).toBe(7);
    expect(() => smoothCurve([[0, 1], [0, 2]])).toThrow(/x non crescente/);
    expect(() => smoothCurve([])).toThrow();
  });
});

describe('Profili a gradini', () => {
  it('ogni quota vale dal suo punto fino al seguente, e i bordi cadono su quelli delle tile: solo blocchi interi', () => {
    const ceiling = steps([[4, 3], [8, 5], [12, 2]]);
    expect([0, 4, 7.99, 8, 11.99, 12, 40].map(ceiling)).toEqual([3, 3, 3, 5, 5, 2, 2]);
    const terrain = terrainOf(new RockCanvas(16, 12).fill(0, 16, flat(0), ceiling));
    for (let tx = 0; tx < 16; tx++) {
      for (let ty = 0; ty < 12; ty++) {
        const tile = terrain.getTileDefAt(tx, ty, 0);
        const full = ty < ceiling(tx);
        expect(tile.mask.every((m) => (m !== 0) === full), `${tx},${ty}`).toBe(true);
      }
    }
  });

  it('Knuckles che si arrampica si ferma sotto un gradino del soffitto, e non ci entra dentro', () => {
    // Una parete a destra; il soffitto ha un gradino, alto quattro tile sopra la testa di chi sta appeso alla parete
    const rock = new RockCanvas(40, 40).fill(0, 40, flat(30)).fill(20, 40, flat(0)).fill(10, 20, flat(0), flat(12));
    const terrain = terrainOf(rock);
    const p = new Player(19 * T, 20 * T, 'knuckles');
    p.grounded = false;
    p.climbing = true;
    p.climbDir = 1;
    let top = Infinity;
    for (let f = 0; f < 240; f++) {
      p.step({ ...NO_INPUT, up: true }, terrain);
      top = Math.min(top, p.y - p.heightRadius);
    }
    expect(p.climbing).toBe(true);
    // La testa tocca il soffitto, al pixel
    expect(top).toBeGreaterThanOrEqual(12 * T - 1);
    expect(top).toBeLessThanOrEqual(12 * T + 1);
    expect(terrain.isSolidPixel(p.x, p.y, p.layer)).toBe(false);
  });
});

describe('Strade dritte e curve di lancio', () => {
  it('fra un raccordo e l\'altro la pendenza è una sola, gli spigoli sono raccordati senza scalini', () => {
    const points = [[0, 30], [14, 30], [30, 38], [53, 38], [66, 44.5], [77, 44.5]] as const;
    const road = straightRoad(points, 2);
    expect([road(-3), road(7), road(41), road(77), road(90)]).toEqual([30, 30, 38, 44.5, 44.5]);
    for (const x of [17, 20, 22, 27]) expect(road(x)).toBeCloseTo(30 + (x - 14) / 2, 9);
    let before = 0;
    for (let x = 0.05; x < 77; x += 0.05) {
      const slope = (road(x) - road(x - 0.05)) / 0.05;
      // In un ventesimo di tile la pendenza cambia di poco: niente spigoli, mai più ripida del tratto dritto
      expect(Math.abs(slope - before), `x ${x}`).toBeLessThan(0.02);
      expect(slope).toBeGreaterThan(-1e-9);
      expect(slope).toBeLessThan(0.5 + 1e-9);
      before = slope;
    }
    // Punti più vicini del raccordo: i due raccordi si toccano ma non si accavallano
    const tight = straightRoad([[0, 0], [1, 1], [2, 0], [3, 1]], 5);
    for (let x = 0.01; x < 3; x += 0.01) expect(Math.abs(tight(x) - tight(x - 0.01))).toBeLessThan(0.0101);
    expect(straightRoad([[3, 7]])(100)).toBe(7);
    expect(() => straightRoad([[0, 1], [0, 2]])).toThrow(/x non crescente/);
    expect(() => straightRoad([])).toThrow();
  });

  it('la curva di lancio parte in piano al piede e finisce dritta in alto, a destra e a sinistra', () => {
    const [right, left] = [launchCurve(10, 20, 4), launchCurve(10, 20, 4, -1)];
    for (const [c, dir] of [[right, 1], [left, -1]] as const) {
      expect([c(10 - 5 * dir), c(10), c(10 + 4 * dir), c(10 + 9 * dir)]).toEqual([20, 20, 16, 16]);
      for (const d of [1, 2, 3]) expect(Math.hypot(d, c(10 + d * dir) - 16)).toBeCloseTo(4, 9);
    }
  });
});

describe('Dalla figura al terreno', () => {
  it('il terreno ha la stessa forma, pixel per pixel, e usa le tile di serie dove è pieno', () => {
    const rock = new RockCanvas(40, 30).fill(0, 40, smoothCurve([[0, 12], [20, 20.3], [39, 9.7]]));
    rock.carve(8, 25, smoothCurve([[8, 24], [25, 22]]), flat(27.4));
    const t = terrainOf(rock);
    const wrong: string[] = [];
    for (let py = 0; py < 30 * T; py++) {
      for (let px = 0; px < 40 * T; px++) {
        const def = t.getTileDefAt(Math.floor(px / T), Math.floor(py / T), 0);
        if ((def.mask[(py % T) * T + (px % T)] === 1) !== rock.isSolid(px, py)) wrong.push(`${px},${py}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(t.getTileIdAt(2, 29, 0)).toBe(TILE.DIRT_FULL);
    // L'erba è in ogni colonna di superficie, anche dove il terreno passa giusto in cima a una tile piena
    for (let px = 0; px < 40 * T; px++) {
      let py = 0;
      while (!rock.isSolid(px, py)) py++;
      expect(t.getTileDefAt(Math.floor(px / T), Math.floor(py / T), 0).hasGrassTop, `colonna ${px}`).toBe(true);
    }
    const level = terrainOf(new RockCanvas(10, 10).fill(0, 10, flat(5)));
    expect([level.getTileIdAt(4, 4, 0), level.getTileIdAt(4, 5, 0), level.getTileIdAt(4, 6, 0)]).toEqual([TILE.EMPTY, TILE.GRASS_FLAT, TILE.DIRT_FULL]);
  });

  it('l\'angolo di ogni tile è quello della curva: su un cerchio pieno e in una conca, entro 3 gradi e mezzo', () => {
    const [cx, cy, r] = [20, 20, 14];
    const half = (x: number) => Math.sqrt(Math.max(0, r * r - (x - cx) ** 2));
    const hill = terrainOf(new RockCanvas(40, 40).fill(cx - r, cx + r, (x) => cy - half(x), (x) => cy + half(x)));
    const bowl = terrainOf(new RockCanvas(40, 40).fill(0, 40, flat(0)).carve(cx - r, cx + r, (x) => cy - half(x), (x) => cy + half(x)));
    for (const [terrain, sign] of [[hill, 1], [bowl, -1]] as const) {
      let tested = 0;
      for (let ty = 0; ty < 40; ty++) {
        for (let tx = 0; tx < 40; tx++) {
          const def = terrain.getTileDefAt(tx, ty, 0);
          const n = def.mask.reduce((a, b) => a + b, 0);
          // Le tile sfiorate dal bordo hanno pochi pixel da una parte: lì la tangente vera cambia poco ma si misura male
          if (n < 24 || n > 232) continue;
          let [sx, sy, k] = [0, 0, 0];
          for (let y = 0; y < T; y++) {
            for (let x = 0; x < T; x++) {
              const [wx, wy] = [tx + (x + 0.5) / T - cx, ty + (y + 0.5) / T - cy];
              if (Math.abs(Math.hypot(wx, wy) - r) > 0.08) continue;
              sx += wx;
              sy += wy;
              k++;
            }
          }
          if (k === 0) continue;
          const want = (Math.atan2(-sx * sign, -sy * sign) / (Math.PI * 2)) * 256;
          expect(Math.abs(delta(def.angle, want)), `${sign} ${tx},${ty}`).toBeLessThan(2.5);
          tested++;
        }
      }
      expect(tested).toBeGreaterThan(60);
    }
  });

  it('al ciglio di uno strapiombo la tile guarda in su: nessun pavimento a 45° in mezzo al piano', () => {
    const t = terrainOf(new RockCanvas(30, 30).fill(0, 14.5, flat(10.3)).fill(20.5, 30, flat(10.3), flat(16.6)));
    for (const [tx, ty] of [[13, 10], [14, 10], [20, 10], [22, 10]]) expect(Math.abs(delta(t.getTileDefAt(tx, ty, 0).angle, 0)), `${tx}`).toBeLessThan(6);
    // Un pendio di 27° tagliato di netto: l'ultima tile ha la pendenza del pendio, non quella a mezza strada col muro
    const cut = terrainOf(new RockCanvas(30, 40).fill(0, 14.5, (x) => 10 + x / 2));
    const last = Array.from({ length: 40 }, (_, ty) => cut.getTileDefAt(14, ty, 0)).find((d) => d.kind !== 'empty')!;
    expect(Math.abs(delta(last.angle, 256 - (Math.atan(0.5) / (Math.PI * 2)) * 256))).toBeLessThan(2.5);
    // Anche quando nella tile dello spigolo restano solo un paio di pixel, in piano o in pendenza
    const tip = terrainOf(new RockCanvas(30, 40).fill(14.875, 30, flat(9.875)));
    expect(delta(tip.getTileDefAt(14, 9, 0).angle, 0)).toBe(0);
    const slope = terrainOf(new RockCanvas(30, 40).fill(14, 30, (x) => 9.9 + (x - 14) * 0.6));
    expect(Math.abs(delta(slope.getTileDefAt(14, 9, 0).angle, 256 - (Math.atan(0.6) / (Math.PI * 2)) * 256))).toBeLessThan(3);
    expect(t.getTileDefAt(14, 13, 0).angle).toBe(192);
    expect(t.getTileDefAt(24, 16, 0).angle).toBe(128);
  });

  it('uguale a sé stesso, e poche tile diverse: un pavimento in piano a mezza tile ne usa una sola', () => {
    const make = () => terrainOf(new RockCanvas(60, 20).fill(0, 60, flat(10.5)));
    expect([...make().solid]).toEqual([...make().solid]);
    expect(new Set(make().solid.subarray(10 * 60, 11 * 60)).size).toBe(1);
  });
});

describe('Ci si corre sopra', () => {
  const run = (rock: RockCanvas, x: number, y: number, frames: number, input: (p: Player) => Partial<typeof NO_INPUT>, each?: (p: Player) => void) => {
    const level: LevelData = { name: 'P', zoneName: 'P', actNumber: 1, terrain: terrainOf(rock), objects: new LevelObjects(), spawnX: x, spawnY: y };
    const p = new Player(x, y, 'sonic');
    for (let f = 0; f < frames; f++) {
      frame(level, p, { ...NO_INPUT, ...input(p) });
      each?.(p);
    }
    return p;
  };

  it('su colline e conche morbide l\'eroe resta a terra e la velocità cambia senza scatti', () => {
    const hills = smoothCurve([[0, 30], [12, 30], [30, 38], [44, 33], [58, 39], [74, 30], [90, 34], [120, 34]]);
    let before = 0;
    const p = run(new RockCanvas(120, 60).fill(0, 120, hills), 4 * T, 30 * T - 20, 330, (q) => ({ right: q.x < 105 * T }), (q) => {
      if (q.x > 6 * T) {
        expect(q.grounded, `in aria a ${q.x / T}`).toBe(true);
        expect(Math.abs(q.gsp - before), `scatto a ${q.x / T}`).toBeLessThan(0.6);
      }
      before = q.gsp;
    });
    expect(p.x).toBeGreaterThan(95 * T);
  });

  it('una parete a onda si risale di corsa e lancia in alto; piano si torna indietro', () => {
    const R = 14;
    const rock = () => new RockCanvas(90, 60).fill(0, 50, flat(50)).fill(50, 50 + R, (x) => 50 - R + Math.sqrt(Math.max(0, R * R - (x - 50) ** 2))).fill(50 + R, 90, flat(34));
    for (const [speed, over] of [[12, true], [2, false]] as const) {
      const level: LevelData = { name: 'P', zoneName: 'P', actNumber: 1, terrain: terrainOf(rock()), objects: new LevelObjects(), spawnX: 0, spawnY: 0 };
      const p = new Player(47 * T, 50 * T - 20, 'sonic');
      p.grounded = true;
      p.gsp = p.xsp = speed;
      let top = p.y;
      for (let f = 0; f < 120; f++) {
        frame(level, p, { ...NO_INPUT, right: true });
        top = Math.min(top, p.y);
      }
      expect(top < 34 * T, `a ${speed}`).toBe(over);
      expect(p.x > (50 + R) * T, `a ${speed}`).toBe(over);
    }
  });
});
