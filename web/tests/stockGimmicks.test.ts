import { beforeEach, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import { Player } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { pluginLinkGroups } from '../src/game/editorPreview';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { LevelObjects, ensurePluginGimmick } from '../src/game/objects';
import { clearCustomPlugins, getGimmickPlugin, registerBadnikPlugin } from '../src/game/plugins';
import type { GimmickInstance } from '../src/game/plugins';
import { STOCK_GIMMICK_PLUGINS, corkscrewStrands, corkscrewTopY, pathLength, pathPoints, pointAlong } from '../src/game/stockGimmicks';
import type { CorkscrewData } from '../src/game/stockGimmicks';
import type { DoorData, PathPlatformData } from '../src/game/stockGimmicks';
import { STAGES, buildStage } from '../src/game/stages';
import { StageSim } from '../src/game/stageSim';
import { drawPluginGimmick } from '../src/gfx/pluginArt';
import type { SteamPistonData } from '../src/game/zoneGimmicks';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;
const RIGHT = { ...NO_INPUT, right: true };
const LEFT = { ...NO_INPUT, left: true };

beforeEach(() => registerBuiltinPlugins());

type Level = ReturnType<typeof createBlankCustomLevel>;

function simWith(setup: (level: Level) => void, heroX: number, heroY = FLOOR_Y - 20): StageSim {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  setup(level);
  const player = new Player(heroX, heroY);
  return new StageSim({ level, player, state: freshState(10, heroX, heroY) });
}

const gimmick = (sim: StageSim, i = 0): GimmickInstance => sim.level.objects.pluginGimmicks[i].inst!;

describe('Gimmick di serie: molla in 8 direzioni (Milestone 8, punto 11)', () => {
  it('molla in su: cadendoci sopra si viene lanciati in alto con la sua forza; di lato è un muro', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('spring-8', 60 * T, FLOOR_Y - 8, { dir: 90, power: 12 }), 60 * T, FLOOR_Y - 100);
    let minYsp = 0;
    for (let f = 0; f < 60; f++) {
      sim.step(NO_INPUT);
      minYsp = Math.min(minYsp, sim.player.ysp);
    }
    expect(minYsp).toBeLessThanOrEqual(-11.9);

    const side = simWith((l) => l.objects.addPluginGimmick('spring-8', 60 * T, FLOOR_Y - 8, { dir: 90 }), 50 * T);
    for (let f = 0; f < 120; f++) side.step(RIGHT);
    expect(side.player.x).toBeLessThanOrEqual(60 * T - 16 - side.player.widthRadius + 0.01);
    expect(side.player.grounded).toBe(true);
  });

  it('molla di lato: chi ci corre contro torna indietro a terra, con i comandi bloccati', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('spring-8', 60 * T, FLOOR_Y - 16, { dir: 0, power: 10 }), 64 * T);
    let launched = false;
    for (let f = 0; f < 90 && !launched; f++) {
      sim.step(LEFT);
      if (sim.player.xsp >= 9.9) launched = true;
    }
    expect(launched).toBe(true);
    expect(sim.player.grounded).toBe(true);
    expect(sim.player.controlLock).toBeGreaterThan(0);
  });

  it('molla in giù sotto un soffitto: saltandoci contro si viene spinti in basso', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('spring-8', 60 * T, FLOOR_Y - 72, { dir: 270, power: 10 }), 60 * T);
    for (let f = 0; f < 5; f++) sim.step(NO_INPUT);
    let maxYsp = 0;
    for (let f = 0; f < 40; f++) {
      sim.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: f === 0 });
      maxYsp = Math.max(maxYsp, sim.player.ysp);
    }
    expect(maxYsp).toBeGreaterThanOrEqual(9.9);
  });

  it('molla in giù: lancia da qualunque altezza ci si salti contro (anche se la scatola rimette sotto la testa)', () => {
    const missed: number[] = [];
    for (let h = 56; h <= 100; h++) {
      const sim = simWith((l) => l.objects.addPluginGimmick('spring-8', 60 * T, FLOOR_Y - h, { dir: 270, power: 10 }), 60 * T);
      for (let f = 0; f < 5; f++) sim.step(NO_INPUT);
      let maxYsp = 0;
      for (let f = 0; f < 60; f++) {
        sim.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: f === 0 });
        maxYsp = Math.max(maxYsp, sim.player.ysp);
      }
      if (maxYsp < 9.9) missed.push(h);
    }
    expect(missed).toEqual([]);
  });

  it('molla diagonale: lancia con la forza piena su tutti e due gli assi', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('spring-8', 60 * T, FLOOR_Y - 8, { dir: 45, power: 10 }), 60 * T, FLOOR_Y - 100);
    let hit: { xsp: number; ysp: number } | null = null;
    for (let f = 0; f < 60 && !hit; f++) {
      sim.step(NO_INPUT);
      if (sim.player.xsp >= 9.9) hit = { xsp: sim.player.xsp, ysp: sim.player.ysp };
    }
    expect(hit).not.toBeNull();
    expect(hit!.ysp).toBeLessThanOrEqual(-9.5);
  });
});

describe('Gimmick di serie: piattaforma e tubo su un percorso', () => {
  it('i percorsi sono tratti in tile dal punto prima; il primo tratto nullo chiude', () => {
    const pts = pathPoints(100, 200, { dx1: 4, dy1: 0, dx2: 0, dy2: -2, dx3: 0, dy3: 0, dx4: 9, dy4: 9 }, 4);
    expect(pts).toEqual([
      { x: 100, y: 200 },
      { x: 164, y: 200 },
      { x: 164, y: 168 },
    ]);
    expect(pathLength(pts)).toBe(96);
    expect(pointAlong(pts, 80)).toMatchObject({ x: 164, y: 184, ux: 0, uy: -1 });
  });

  it('la piattaforma va avanti e indietro e porta chi ci sta sopra', () => {
    const sim = simWith(
      (l) => l.objects.addPluginGimmick('path-platform', 60 * T, FLOOR_Y - 64, { dx1: 8, dy1: 0, speed: 2 }),
      60 * T,
      FLOOR_Y - 70 - 19
    );
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect(sim.player.grounded).toBe(true);
    const offset = sim.player.x - gimmick(sim).x;
    let farthest = 0;
    for (let f = 0; f < 60; f++) {
      sim.step(NO_INPUT);
      farthest = Math.max(farthest, gimmick(sim).x);
    }
    expect(farthest).toBe(68 * T);
    expect(sim.player.x - gimmick(sim).x).toBeCloseTo(offset, 5);
    for (let f = 0; f < 64; f++) sim.step(NO_INPUT);
    // 154 frame in tutto: in fondo al frame 64, di nuovo all'inizio al 128, poi 26 frame avanti
    expect(gimmick(sim).x).toBe(60 * T + 52);
  });

  it('con un canale la piattaforma resta ferma finché il canale non si accende', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('path-platform', 60 * T, FLOOR_Y - 64, { dx1: 8, channel: 2 }), 40 * T);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect(gimmick(sim).x).toBe(60 * T);
    sim.level.objects.setSignal(2, true);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect(gimmick(sim).x).toBeGreaterThan(60 * T);
    // alla rinascita torna al punto di partenza
    sim.respawn();
    expect(gimmick(sim).x).toBe(60 * T);
    expect((gimmick(sim).data as unknown as PathPlatformData).s).toBe(0);
  });

  it('il tubo porta l\'eroe lungo il percorso, anche nel terreno, e lo lancia dall\'uscita', () => {
    const sim = simWith((l) => {
      // un muro pieno davanti all'uscita in alto: il tubo ci passa dentro
      for (let ty = 18; ty < 26; ty++) l.terrain.setTile(66, ty, TILE.DIRT_FULL);
      l.objects.addPluginGimmick('path-tube', 64 * T, FLOOR_Y - 20, { dx1: 0, dy1: -6, dx2: 8, dy2: 0, speed: 8 });
    }, 58 * T);
    let captured = -1;
    let released = -1;
    for (let f = 0; f < 200 && released < 0; f++) {
      sim.step(RIGHT);
      if (captured < 0 && sim.player.objectControl) captured = f;
      if (captured >= 0 && !sim.player.objectControl) released = f;
    }
    expect(captured).toBeGreaterThanOrEqual(0);
    expect(released - captured).toBe(Math.ceil((6 * 16 + 8 * 16) / 8) - 1);
    expect(sim.player.x).toBeGreaterThanOrEqual(64 * T + 8 * 16);
    expect(sim.player.y).toBeLessThan(FLOOR_Y - 20 - 6 * 16 + 16);
    expect(sim.player.xsp).toBeCloseTo(8, 5);
    expect(sim.player.rolling).toBe(true);
  });

  it('nel tubo di vetro nessuno si fa male: i colpi rimbalzano, i nemici sul percorso si abbattono (Milestone 9, punto 2.2)', () => {
    registerBadnikPlugin({
      kind: 'prova_corazzato',
      label: 'Prova',
      hitboxRadius: 8,
      create: (x, y) => ({ x, y, vx: 0, vy: 0, alive: true, armored: true, data: {} }),
      step: () => {},
    });
    try {
      const EY = FLOOR_Y - 14;
      const sim = simWith((l) => {
        l.objects.addPluginGimmick('path-tube', 64 * T, FLOOR_Y - 20, { dx1: 16, dy1: 0, speed: 4 });
        l.objects.enemies.push({ x: 68 * T, y: EY, startX: 68 * T, startY: EY, vx: 0, patrolRange: 0, kind: 'motobug', alive: true, phase: 0 });
        l.objects.addPluginBadnik('prova_corazzato', 72 * T, FLOOR_Y - 20);
      }, 64 * T);
      const objs = sim.level.objects;
      let held = 0;
      let hurt = false;
      let shotAt = -1;
      for (let f = 0; f < 100 && (held === 0 || sim.player.objectControl); f++) {
        if (shotAt < 0 && sim.player.objectControl && sim.player.x > 75 * T) {
          objs.projectiles.push({ x: sim.player.x + 6, y: sim.player.y, vx: 0, vy: 0, life: 60, radius: 6 });
          shotAt = f;
        }
        sim.step(NO_INPUT);
        if (sim.player.objectControl) held++;
        hurt ||= sim.player.hurt;
      }
      expect(held).toBeGreaterThan(50);
      expect(shotAt).toBeGreaterThan(0);
      expect(hurt).toBe(false);
      expect(sim.state.rings).toBe(10);
      // il colpo è rimbalzato sul vetro
      expect(objs.projectiles.every((pr) => pr.deflected)).toBe(true);
      expect(objs.projectiles).toHaveLength(1);
      expect(objs.enemies[0].alive).toBe(false);
      expect(objs.pluginBadniks[0].inst!.alive).toBe(true);
      // Fuori dal tubo il vetro non ripara più
      expect(sim.player.objectControl).toBe(false);
      objs.projectiles.push({ x: sim.player.x, y: sim.player.y, vx: 0, vy: 0, life: 60, radius: 6 });
      sim.step(NO_INPUT);
      expect(sim.player.hurt).toBe(true);
    } finally {
      clearCustomPlugins();
    }
  });

  it('nel tubo Tails lascia l\'eroe e non lo riprende: si esce dall\'uscita, non fra le sue mani', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    level.objects.addPluginGimmick('path-tube', 64 * T, FLOOR_Y - 120, { dx1: 8, dy1: 0, speed: 8 });
    level.spawnX = 64 * T;
    level.spawnY = FLOOR_Y - 120;
    const sim = StageSim.start(level, { character: 'sonic', sidekick: true });
    const tails = sim.sidekick!;
    // Tails porta l'eroe proprio sulla bocca del tubo
    tails.player.x = sim.player.x;
    tails.player.y = sim.player.y - 31;
    tails.carryingLeader = true;
    tails.player.carryingPartner = true;
    tails.player.flying = true;
    sim.player.attachToTailsCarry();
    let inside = 0;
    for (let f = 0; f < 40; f++) {
      sim.step({ ...NO_INPUT, up: true, jumpPressed: f % 2 === 0, jumpHeld: true });
      if (sim.player.objectControl) {
        inside++;
        expect(sim.player.carriedByTails).toBe(false);
        // Tails se ne accorge al suo passo seguente
        if (inside > 1) expect(tails.carryingLeader).toBe(false);
      }
    }
    expect(inside).toBeGreaterThan(5);
    expect(sim.player.objectControl).toBe(false);
    expect(sim.player.x).toBeGreaterThan(64 * T + 8 * 16 - 24);
  });

  it('se il gioco sposta l\'eroe mentre è nel tubo (ritorno da uno Special Stage), il tubo lo lascia', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('path-tube', 64 * T, FLOOR_Y - 20, { dx1: 12, dy1: 0, speed: 4 }), 64 * T);
    for (let f = 0; f < 5; f++) sim.step(NO_INPUT);
    expect(sim.player.objectControl).toBe(true);
    sim.player.x = 30 * T;
    sim.player.xsp = 0;
    sim.player.gsp = 0;
    sim.player.ysp = 0;
    sim.player.y = FLOOR_Y - 20;
    sim.step(NO_INPUT);
    expect(sim.player.objectControl).toBe(false);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect(Math.abs(sim.player.x - 30 * T)).toBeLessThan(8);
  });

  it('un eroe portato da un oggetto non ha fisica né comandi', () => {
    const level = createBlankCustomLevel();
    const p = new Player(60 * T, FLOOR_Y - 200);
    p.objectControl = true;
    p.xsp = 3;
    const sim = new StageSim({ level, player: p, state: freshState(10, p.x, p.y) });
    for (let f = 0; f < 20; f++) sim.step({ ...RIGHT, jumpPressed: true, jumpHeld: true });
    expect(p.x).toBe(60 * T);
    expect(p.y).toBe(FLOOR_Y - 200);
    p.die();
    expect(p.objectControl).toBe(false);
  });
});

describe('Gimmick di serie: cavatappi', () => {
  function corkRun(input: typeof RIGHT, startGsp: number) {
    const sim = simWith((l) => l.objects.addPluginGimmick('corkscrew', 60 * T, FLOOR_Y - 8, { turns: 2, span: 12, depth: 32, minSpeed: 5 }), 50 * T);
    sim.player.grounded = true;
    for (let f = 0; f < 3; f++) sim.step(NO_INPUT);
    sim.player.gsp = startGsp;
    let minFeet = Infinity;
    let minY = Infinity;
    let maxAngle = 0;
    for (let f = 0; f < 240 && sim.player.x < 60 * T + 2 * 12 * T + 64; f++) {
      sim.step(input);
      minFeet = Math.min(minFeet, sim.player.y + sim.player.heightRadius);
      minY = Math.min(minY, sim.player.y);
      if (sim.player.x > 60 * T && sim.player.x < 60 * T + 24 * T) {
        // Capovolto attorno all'asse della spirale (cos del giro a −1), mai girato nel piano come in un loop
        maxAngle = Math.max(maxAngle, -Math.cos(sim.player.rollAngle));
        expect(sim.player.visualAngle).toBe(0);
      }
    }
    return { sim, minFeet, minY, maxAngle };
  }

  it('chi corre veloce lo percorre su e giù, girando su sé stesso, ed esce al suolo veloce', () => {
    const { sim, minY, maxAngle } = corkRun(RIGHT, 6);
    // Rotaia alta 32 + 32 px: in cima il centro dell'eroe, capovolto, è 19 px sotto (64 − 19 = 45 sopra il suolo)
    expect(minY).toBeLessThan(FLOOR_Y - 40);
    expect(maxAngle).toBeGreaterThan(0.95);
    expect(sim.player.x).toBeGreaterThan(60 * T + 24 * T);
    expect(sim.player.y + sim.player.heightRadius).toBeCloseTo(FLOOR_Y, 0);
    expect(sim.player.gsp).toBeGreaterThanOrEqual(5);
  });

  it('chi è lento resta sul suolo sotto', () => {
    const { minFeet } = corkRun({ ...NO_INPUT }, 3);
    expect(minFeet).toBeGreaterThan(FLOOR_Y - 2);
  });

  it('chi va veloce non si stacca dalla rotaia, anche con giri corti e alti (Milestone 9, blocco 2)', () => {
    // Prima la rotaia teneva chi restava entro 16 px dal passo prima: a 13 px a fotogramma su giri di 8 tile alti 56 se
    // ne staccava
    for (const gsp of [6, 10, 13, 16]) {
      const sim = simWith((l) => l.objects.addPluginGimmick('corkscrew', 60 * T, FLOOR_Y - 8, { turns: 3, span: 8, depth: 56, minSpeed: 5 }), 52 * T);
      sim.player.grounded = true;
      for (let f = 0; f < 3; f++) sim.step(NO_INPUT);
      const d = sim.level.objects.pluginGimmicks[0].inst!.data as unknown as CorkscrewData;
      sim.player.gsp = gsp;
      let inside = 0;
      let off = 0;
      for (let f = 0; f < 300 && sim.player.x < 60 * T + 3 * 8 * T + 48; f++) {
        sim.step(RIGHT);
        const x = sim.player.x;
        if (x > 60 * T + 8 && x < 60 * T + 3 * 8 * T - 8) {
          inside++;
          if (!d.riding[0]) off++;
        }
      }
      expect(inside, `gsp ${gsp}`).toBeGreaterThan(0);
      expect(off, `gsp ${gsp}`).toBe(0);
      expect(sim.player.grounded, `gsp ${gsp}`).toBe(true);
      expect(sim.player.y + sim.player.heightRadius, `gsp ${gsp}`).toBeCloseTo(FLOOR_Y, 0);
      expect(sim.player.gsp, `gsp ${gsp}`).toBeGreaterThanOrEqual(Math.min(gsp, 6) - 0.01);
    }
  });

  it('a 16 px per fotogramma la rotaia si prende al primo passo dentro, comunque cada il passo', () => {
    // Con giri di 8 tile alti 56 la rotaia sale fino a 13 px in un passo: chi arriva dal suolo la trova già sopra i piedi
    for (let shift = 0; shift < 16; shift += 0.25) {
      const sim = simWith((l) => l.objects.addPluginGimmick('corkscrew', 60 * T, FLOOR_Y - 8, { turns: 1, span: 8, depth: 56, minSpeed: 5 }), 40 * T + shift);
      sim.player.grounded = true;
      sim.step(NO_INPUT);
      const d = sim.level.objects.pluginGimmicks[0].inst!.data as unknown as CorkscrewData;
      sim.player.gsp = 16;
      let caught: boolean | null = null;
      for (let f = 0; f < 60 && caught === null; f++) {
        sim.step(RIGHT);
        if (sim.player.x >= 60 * T) caught = d.riding[0];
      }
      expect(caught, `spostamento ${shift}`).toBe(true);
    }
  });

  it('a metà giro l\'eroe è capovolto sotto la rotaia, con i piedi sulla rotaia, e la rotaia B gli passa davanti mentre sale', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('corkscrew', 60 * T, FLOOR_Y - 8, { turns: 2, span: 12, depth: 32, minSpeed: 5 }), 50 * T);
    sim.player.grounded = true;
    for (let f = 0; f < 3; f++) sim.step(NO_INPUT);
    const g = sim.level.objects.pluginGimmicks[0].inst!;
    sim.player.gsp = 6;
    let best = { dist: Infinity, y: 0, angle: 0, rail: 0 };
    for (let f = 0; f < 120 && sim.player.x < 60 * T + 12 * T; f++) {
      sim.step(RIGHT);
      const dist = Math.abs(sim.player.x - (60 * T + 6 * T));
      if (dist < best.dist) best = { dist, y: sim.player.y, angle: sim.player.rollAngle, rail: corkscrewTopY(g, sim.player.x)! };
    }
    expect(best.dist).toBeLessThan(4);
    expect(best.y - best.rail).toBeCloseTo(sim.player.heightRadius, 0);
    expect(Math.cos(best.angle)).toBeLessThan(-0.95);
    // Salendo (primo quarto di giro) la rotaia A è dietro e la B davanti; scendendo il contrario
    const up = corkscrewStrands(g, 60 * T + 3 * T)!;
    expect(up.a.z).toBeLessThan(0);
    expect(up.b.z).toBeGreaterThan(0);
    const down = corkscrewStrands(g, 60 * T + 9 * T)!;
    expect(down.a.z).toBeGreaterThan(0);
    expect(down.b.z).toBeLessThan(0);
    expect(STOCK_GIMMICK_PLUGINS.find((p) => p.kind === 'corkscrew')?.drawFront).toBeTypeOf('function');
  });

  it('la rotaia sale e riscende una volta per giro, alle estremità è al suolo', () => {
    const g: GimmickInstance = { x: 0, y: FLOOR_Y - 8, data: { turns: 2, span: 192, depth: 32, minSpeed: 5, baseY: FLOOR_Y, riding: [] } };
    expect(corkscrewTopY(g, 0)).toBeCloseTo(FLOOR_Y, 6);
    expect(corkscrewTopY(g, 96)).toBeCloseTo(FLOOR_Y - 64, 6);
    expect(corkscrewTopY(g, 384)).toBeCloseTo(FLOOR_Y, 6);
    expect(corkscrewTopY(g, -1)).toBeNull();
    expect(corkscrewTopY(g, 385)).toBeNull();
  });
});

describe('Gimmick di serie: interruttore, porta, corrente, stelo del pistone', () => {
  it('l\'interruttore apre la porta dello stesso canale e si passa; a porta chiusa ci si ferma', () => {
    const closed = simWith((l) => l.objects.addPluginGimmick('door', 64 * T, FLOOR_Y - 16, { channel: 1 }), 55 * T);
    for (let f = 0; f < 120; f++) closed.step(RIGHT);
    expect(closed.player.x).toBeLessThanOrEqual(64 * T - 8 - closed.player.widthRadius + 0.01);

    const sim = simWith((l) => {
      l.objects.addPluginGimmick('switch', 58 * T, FLOOR_Y - 8, { channel: 1, mode: 0 });
      l.objects.addPluginGimmick('door', 64 * T, FLOOR_Y - 16, { channel: 1 });
    }, 55 * T);
    for (let f = 0; f < 200; f++) sim.step(RIGHT);
    expect(sim.player.x).toBeGreaterThan(64 * T + 32);
    expect((gimmick(sim, 1).data as unknown as DoorData).open).toBe(64);
  });

  it('la porta «aperta a canale spento» parte già aperta', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('door', 64 * T, FLOOR_Y - 16, { channel: 1, invert: 1 }), 55 * T);
    sim.step(NO_INPUT);
    const d = gimmick(sim).data as unknown as DoorData;
    expect(d.open).toBe(d.height);
    expect(gimmick(sim).solidBox).toBeNull();
  });

  it('modo «acceso mentre premuto»: la porta si richiude, ma non su chi ci sta sotto', () => {
    const sim = simWith((l) => {
      l.objects.addPluginGimmick('switch', 60 * T, FLOOR_Y - 8, { channel: 4, mode: 1 });
      l.objects.addPluginGimmick('door', 64 * T, FLOOR_Y - 16, { channel: 4, speed: 8 });
    }, 60 * T, FLOOR_Y - 40);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect((gimmick(sim, 1).data as unknown as DoorData).open).toBe(64);
    // scende dall'interruttore e si ferma proprio sotto la porta
    sim.player.x = 64 * T;
    sim.player.gsp = 0;
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect(sim.level.objects.signal(4)).toBe(false);
    expect((gimmick(sim, 1).data as unknown as DoorData).open).toBeGreaterThan(0);
    expect(sim.player.y + sim.player.heightRadius).toBeCloseTo(FLOOR_Y, 0);
    // quando se ne va, la porta si chiude
    for (let f = 0; f < 60; f++) sim.step(RIGHT);
    for (let f = 0; f < 20; f++) sim.step(NO_INPUT);
    expect((gimmick(sim, 1).data as unknown as DoorData).open).toBe(0);
  });

  it('la corrente orizzontale trascina chi sta fermo a terra; quella in su solleva', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('water-current', 60 * T, FLOOR_Y - 24, { width: 24, height: 3, dir: 0, speed: 6 }), 52 * T);
    for (let f = 0; f < 40; f++) sim.step(NO_INPUT);
    expect(sim.player.gsp).toBeCloseTo(6, 5);
    expect(sim.player.grounded).toBe(true);

    const up = simWith((l) => l.objects.addPluginGimmick('water-current', 60 * T, FLOOR_Y - 64, { width: 4, height: 8, dir: 90, speed: 4 }), 60 * T);
    let top = Infinity;
    for (let f = 0; f < 40; f++) {
      up.step(NO_INPUT);
      top = Math.min(top, up.player.y);
    }
    expect(top).toBeLessThan(FLOOR_Y - 60);

    // Saltandoci dentro si sale alla stessa velocità, anche lasciando subito il tasto del salto
    const heights = [1, 30].map((held) => {
      const jet = simWith((l) => l.objects.addPluginGimmick('water-current', 60 * T, FLOOR_Y - 160, { width: 4, height: 14, dir: 90, speed: 10 }), 60 * T);
      let best = Infinity;
      for (let f = 0; f < 90; f++) {
        jet.step({ ...NO_INPUT, jumpPressed: f === 5, jumpHeld: f >= 5 && f < 5 + held });
        best = Math.min(best, jet.player.y);
      }
      return best;
    });
    expect(Math.abs(heights[0] - heights[1])).toBeLessThan(24);
    expect(heights[0]).toBeLessThan(FLOOR_Y - 330);
  });

  it('usciti dalla corrente in su restano il volo, la planata e l\'Insta-Shield, e nessuno ci resta a galleggiare senza comandi', () => {
    const jet = (hero: 'sonic' | 'tails' | 'knuckles') => {
      const sim = simWith((l) => l.objects.addPluginGimmick('water-current', 60 * T, FLOOR_Y - 160, { width: 4, height: 14, dir: 90, speed: 8 }), 60 * T);
      const p = sim.player;
      p.character = hero;
      return { sim, p };
    };
    const used = { sonic: (p: Player) => p.instaShieldTimer > 0, tails: (p: Player) => p.flying, knuckles: (p: Player) => p.gliding };
    for (const hero of ['sonic', 'tails', 'knuckles'] as const) {
      const { sim, p } = jet(hero);
      for (let f = 0; f < 40; f++) sim.step({ ...NO_INPUT, jumpPressed: f === 5, jumpHeld: f >= 5 && f < 8 });
      expect(p.grounded, hero).toBe(false);
      sim.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true });
      expect(used[hero](p), hero).toBe(true);
    }

    // La caduta con lo scudo bolla e il colpo tolgono i comandi fino a terra: qui a terra non si arriva, li ridà la corrente
    for (const how of ['bolla', 'colpito'] as const) {
      const { sim, p } = jet('sonic');
      for (let f = 0; f < 30; f++) sim.step({ ...NO_INPUT, jumpPressed: f === 5, jumpHeld: f >= 5 });
      if (how === 'bolla') Object.assign(p, { bubbleDropping: true, xsp: 0, ysp: 8 });
      else Object.assign(p, { hurt: true, jumping: false, xsp: 0, ysp: -4 });
      let f = 0;
      for (; f < 240 && (p.x < 63 * T || !p.grounded); f++) sim.step(RIGHT);
      expect(f, how).toBeLessThan(240);
    }

    // Chi è stato colpito resta invulnerabile come dopo un atterraggio: se no il nemico accanto al getto lo riprende subito
    const { sim, p } = jet('sonic');
    for (let f = 0; f < 30; f++) sim.step({ ...NO_INPUT, jumpPressed: f === 5, jumpHeld: f >= 5 });
    Object.assign(p, { hurt: true, jumping: false, ysp: -4, invulnTimer: 0 });
    sim.step(NO_INPUT);
    expect(p.hurt).toBe(false);
    expect(p.invulnTimer).toBeGreaterThan(100);
  });

  it('lo stelo del pistone alzato è pieno: di lato ci si ferma', () => {
    const sim = simWith((l) => l.objects.addPluginGimmick('steam-piston', 64 * T, FLOOR_Y - 16), 55 * T);
    sim.step(NO_INPUT);
    const d = gimmick(sim).data as unknown as SteamPistonData;
    d.state = 'top';
    d.lift = 64;
    d.t = 9999;
    for (let f = 0; f < 150; f++) sim.step(RIGHT);
    expect(sim.player.x).toBeLessThanOrEqual(64 * T - 6 - sim.player.widthRadius + 0.01);
  });
});

describe('Gimmick di serie: editor, salvataggi, determinismo', () => {
  it('sono registrati, si salvano con i parametri e si ricaricano uguali', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    STOCK_GIMMICK_PLUGINS.forEach((p, i) => level.objects.addPluginGimmick(p.kind, 40 * T + i * 64, FLOOR_Y - 32, { channel: 3 }));
    const json = serializeLevel(level);
    const back = serializeLevel(deserializeLevel(json));
    expect(back.pluginGimmicks).toEqual(json.pluginGimmicks);
    expect(json.pluginGimmicks!.map((g) => g.kind)).toEqual(STOCK_GIMMICK_PLUGINS.map((p) => p.kind));
  });

  it('nell\'editor interruttore e porta dello stesso canale sono collegati, la piattaforma senza canale no', () => {
    const o = new LevelObjects();
    o.addPluginGimmick('switch', 300, 400, { channel: 1 });
    o.addPluginGimmick('door', 600, 400, { channel: 1 });
    o.addPluginGimmick('path-platform', 800, 300, {});
    o.addPluginGimmick('path-platform', 900, 300, { channel: 1 });
    const groups = pluginLinkGroups(o);
    expect([...groups.keys()]).toEqual([1]);
    expect(groups.get(1)!.map((p) => p.x)).toEqual([300, 600, 900]);
  });

  it('stessa partita, stesso risultato', () => {
    const run = () => {
      const sim = simWith((l) => {
        l.objects.addPluginGimmick('spring-8', 70 * T, FLOOR_Y - 16, { dir: 180 });
        l.objects.addPluginGimmick('path-tube', 62 * T, FLOOR_Y - 20, { dx1: 4, dy1: -4 });
        l.objects.addPluginGimmick('water-current', 50 * T, FLOOR_Y - 24, { width: 8 });
      }, 46 * T);
      const trace: number[] = [];
      for (let f = 0; f < 240; f++) {
        sim.step(f % 50 < 30 ? RIGHT : NO_INPUT);
        trace.push(sim.player.x, sim.player.y);
      }
      return trace;
    };
    expect(run()).toEqual(run());
  });
});

describe('Gimmick lunghi: si vedono finché un loro pezzo è sullo schermo', () => {
  /** Tela che ricorda solo fin dove si disegna in orizzontale. */
  function ruler() {
    let lo = Infinity, hi = -Infinity;
    const see = (x: number, w = 0) => { lo = Math.min(lo, x, x + w); hi = Math.max(hi, x, x + w); };
    const known: Record<string, unknown> = {
      fillRect: (x: number, _y: number, w: number) => see(x, w), moveTo: (x: number) => see(x), lineTo: (x: number) => see(x),
    };
    const ctx = new Proxy(known, { get: (t, k) => t[k as string] ?? (() => undefined), set: () => true });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, range: () => [lo, hi] };
  }

  it('tubi, cavatappi, correnti e rotaie della campagna non spariscono a metà passaggio', () => {
    const LONG = ['path-tube', 'corkscrew', 'water-current', 'path-platform'];
    const seen = new Set<string>();
    for (const { id } of STAGES) {
      for (const g of buildStage(id).objects.pluginGimmicks) {
        if (!LONG.includes(g.kind)) continue;
        seen.add(g.kind);
        const inst = ensurePluginGimmick(g)!;
        const all = ruler();
        getGimmickPlugin(g.kind)!.draw!(all.ctx, inst, inst.x, 0, 0, 'emerald');
        const [lo, hi] = all.range();
        // Lo schermo mostra solo l'ultima, poi solo la prima colonna del disegno
        for (const camX of [hi - 8, lo - 416]) {
          const shot = ruler();
          drawPluginGimmick(shot.ctx, g, camX, 0, 0);
          expect(Number.isFinite(shot.range()[0]), `${id} ${g.kind} a ${g.startX / T}, schermo a ${Math.round(camX / T)}`).toBe(true);
        }
      }
    }
    expect([...seen].sort()).toEqual([...LONG].sort());
  });
});
