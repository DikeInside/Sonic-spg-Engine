import { beforeAll, describe, expect, it } from 'vitest';
import { SCREEN_WIDTH } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import { columnFloors, measureAct, measureRoute, ringGroupSizes, ROUTE_SAMPLE_EVERY } from '../src/game/actMetrics';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { buildHollowCape } from '../src/game/levelHollowCape';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import { buildMapLevel, mapLevelGroups, slotMapId } from '../src/game/mapLevels';
import { saveLevelSlot } from '../src/game/levelSlots';
import { STAGES, buildStage } from '../src/game/stages';
import { runBot } from './kit';

beforeAll(() => registerBuiltinPlugins());

/** Livello vuoto (200×44, pavimento alla riga 26) con una mensola, un gradino basso, una piattaforma e un ponte. */
function testLevel() {
  const level = createBlankCustomLevel();
  const t = level.terrain;
  for (let tx = 40; tx < 60; tx++) t.setTile(tx, 18, TILE.GRASS_FLAT, 'solid');
  for (let tx = 80; tx < 90; tx++) t.setTile(tx, 24, TILE.GRASS_FLAT, 'solid');
  for (let tx = 100; tx < 110; tx++) t.setTile(tx, 20, TILE.PLATFORM_GRASS, 'solid');
  level.objects.bridges.push({ x: 120 * 16, y: 14 * 16, logCount: 6, logOffsets: [0, 0, 0, 0, 0, 0] } as (typeof level.objects.bridges)[number]);
  return level;
}

describe('misure di un Act (mappa intera)', () => {
  it('pavimenti: una tile su cui si sta con 2 tile libere sopra; piattaforme e ponti contano, un pavimento senza spazio sopra no', () => {
    const level = testLevel();
    expect(columnFloors(level, 10)).toEqual([26]);
    expect(columnFloors(level, 50)).toEqual([18, 26]);
    // Il gradino alla riga 24 lascia una sola tile libera sul pavimento: sotto non ci si sta in piedi
    expect(columnFloors(level, 85)).toEqual([24]);
    expect(columnFloors(level, 105)).toEqual([20, 26]);
    expect(columnFloors(level, 122)).toEqual([14, 26]);
    expect(columnFloors(level, 126)).toEqual([26]);
  });

  it('strade sovrapposte, altezza usata e conti per schermata', () => {
    const level = testLevel();
    const m = measureAct(level);
    expect(m.widthTiles).toBe(200);
    expect(m.screensWide).toBeCloseTo(3200 / SCREEN_WIDTH);
    // 20 colonne con la mensola, 10 con la piattaforma, 6 con il ponte: 36 su 200 hanno due strade
    expect(m.layerShare[2]).toBeCloseTo(36 / 200);
    expect(m.layerShare[0]).toBe(0);
    expect(m.layerShare.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(m.floorTop).toBe(14);
    expect(m.floorBottom).toBe(26);
    // La prima schermata (tx 0–26) ha solo il pavimento; la seconda ha la mensola (righe 18–26)
    expect(m.screens[0]).toMatchObject({ maxFloors: 1, spanTiles: 0, rings: 5 });
    expect(m.screens[1]).toMatchObject({ maxFloors: 2, spanTiles: 8 });
    expect(m.counts.rings).toBe(5);
    expect(m.perScreen.rings).toBeCloseTo(5 / m.screensWide);
    expect(m.counts.gimmicks).toBe(1);
  });

  it('gruppi di anelli: in fila stanno insieme, uno lontano fa gruppo da solo', () => {
    const line = [0, 1, 2, 3, 4].map((i) => ({ x: 100 + i * 24, y: 200 }));
    const pair = [{ x: 500, y: 200 }, { x: 500, y: 230 }];
    const single = [{ x: 900, y: 100 }];
    expect(ringGroupSizes([...single, ...pair, ...line])).toEqual([5, 2, 1]);
    // Un arco di anelli a 30 px l'uno dall'altro è un solo gruppo
    const arc = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 300 + i * 24, y: 200 - Math.sin((i / 5) * Math.PI) * 40 }));
    expect(ringGroupSizes(arc)).toEqual([6]);
  });

  it('ogni Act della campagna: le quote delle strade fanno 1, i conti per schermata tornano con i totali', () => {
    for (const s of STAGES) {
      const level = buildStage(s.id);
      const m = measureAct(level);
      expect(m.layerShare.reduce((a, b) => a + b, 0), s.id).toBeCloseTo(1);
      expect(m.screens.length, s.id).toBe(Math.ceil(level.terrain.pixelWidth / SCREEN_WIDTH));
      const inside = level.objects.rings.filter((r) => r.x >= 0 && r.x < level.terrain.pixelWidth).length;
      expect(m.screens.reduce((a, x) => a + x.rings, 0), s.id).toBe(inside);
      expect(ringGroupSizes(level.objects.rings).reduce((a, b) => a + b, 0), s.id).toBe(m.counts.rings);
      expect(m.floorTop, s.id).toBeLessThanOrEqual(m.floorBottom);
      expect(m.floors.length, s.id).toBe(m.widthTiles);
    }
  });

  it("percorso dell'Act 1: è lo stesso giro del giocatore automatico dei test, con un punto ogni 4 fotogrammi", () => {
    const r = measureRoute(buildStage('act1'));
    const bot = runBot(buildStage('act1'));
    expect(r.reached).toBe(true);
    expect(r.frames).toBe(bot.frames);
    expect(r.warps).toBe(bot.warps);
    expect(r.samples.length).toBe(Math.floor(r.frames / ROUTE_SAMPLE_EVERY) + 1);
    expect(r.seconds).toBeCloseTo(r.frames / 60);
    expect(r.fastShare + r.slowShare).toBeLessThanOrEqual(1);
    for (const p of r.samples) {
      expect(p.y).toBeGreaterThanOrEqual(Math.floor(r.topY));
      expect(p.y).toBeLessThanOrEqual(Math.ceil(r.bottomY));
    }
  }, 60000);

  it('al Capo la mappa aspetta il cartello, anche oltre i 600 px finali', () => {
    const level = buildHollowCape();
    const edge = level.terrain.pixelWidth - 600;
    const short = runBot(buildHollowCape(), { until: (p) => p.x > edge, warpAfter: Infinity });
    expect(short.reached).toBe(true);
    expect(short.sim.state.actClear).toBe(false);
    const route = measureRoute(level);
    expect(route.reached).toBe(true);
    expect(level.objects.signpost?.triggered).toBe(true);
    expect(route.frames).toBeGreaterThan(short.frames);
    expect(route.warps).toBe(0);
  });

  it('chi è riportato indietro di due schermi riparte come se niente fosse; un giro senza uscita non arriva mai', () => {
    const lap = (times: number) => {
      const level = createBlankCustomLevel();
      level.objects.signpost = null;
      let back = 0;
      return runBot(level, {
        maxFrames: 3000,
        until: (p) => p.x >= 1500,
        beforeStep: ({ player: p }) => {
          if (p.x < 1200 || back >= times) return;
          back++;
          p.x = 200;
          p.xsp = p.gsp = 0;
        },
      });
    };
    const once = lap(1);
    expect([once.reached, once.stalls, once.warps]).toEqual([true, [], 0]);
    const forever = lap(Infinity);
    expect(forever.reached).toBe(false);
    expect(forever.stalls.length).toBeGreaterThan(0);
  });

  it('un arrivo esplicito ha la precedenza e un cartello anticipato chiude subito il giro', () => {
    const level = createBlankCustomLevel();
    level.objects.signpost!.x = 800;
    const early = runBot(createBlankCustomLevel(), { until: (p) => p.x >= 300 });
    expect(early.reached).toBe(true);
    expect(early.sim.state.actClear).toBe(false);
    const finish = runBot(level, { maxFrames: 300 });
    expect(finish.reached).toBe(true);
    expect(finish.sim.state.actClear).toBe(true);
  });

  it('una capsula va aperta, mentre un livello senza obiettivi si misura fino al bordo', () => {
    const level = createBlankCustomLevel();
    level.objects.signpost = null;
    level.objects.capsule = { x: 1200, y: 80, opened: false, openTimer: 0 };
    const missed = runBot(level, { maxFrames: 650 });
    expect(missed.sim.player.x).toBeGreaterThan(1200);
    expect(missed.reached).toBe(false);
    const button = createBlankCustomLevel();
    button.objects.signpost = null;
    button.objects.capsule = { x: 1200, y: 492, opened: false, openTimer: 0 };
    expect(runBot(button, { maxFrames: 300 }).reached).toBe(true);
    expect(button.objects.capsule.opened).toBe(true);
    const empty = createBlankCustomLevel();
    empty.objects.signpost = null;
    const edge = runBot(empty, { warpAfter: Infinity });
    expect(edge.reached).toBe(true);
    expect(edge.sim.player.x).toBe(level.terrain.pixelWidth - 16);
    expect(edge.sim.state.actClear).toBe(false);
  });

  it('la mappa elenca campagna, livelli di prova e slot dell\'editor, e di uno slot dà misure e percorso', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(mapLevelGroups(storage)).toHaveLength(2);
    const level = testLevel();
    level.name = 'IL MIO LIVELLO';
    const saved = saveLevelSlot(level, '', null, storage);
    if (!saved.ok) throw new Error(saved.reason);
    const groups = mapLevelGroups(storage);
    expect(groups[0].levels.map((l) => l.id)).toEqual(STAGES.map((s) => s.id));
    expect(groups[2].levels).toEqual([{ id: slotMapId(saved.slot.id), label: 'IL MIO LIVELLO' }]);
    // ogni voce ha un id suo, e quelle dei livelli di prova si costruiscono
    const ids = groups.flatMap((g) => g.levels.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(buildMapLevel(groups[1].levels[0].id, storage)).not.toBeNull();

    const built = buildMapLevel(slotMapId(saved.slot.id), storage)!;
    expect(measureAct(built)).toEqual(measureAct(level));
    const r = measureRoute(built);
    expect(r.reached).toBe(true);
    expect(r.deaths).toBe(0);
    // uno slot cancellato o un id sconosciuto (un indirizzo vecchio) non dà errori
    expect(buildMapLevel(slotMapId('sparito'), storage)).toBeNull();
    expect(buildMapLevel('boh', storage)).toBeNull();
  });
});
