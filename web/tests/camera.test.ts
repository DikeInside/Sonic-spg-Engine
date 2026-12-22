import { describe, expect, it } from 'vitest';
import { Camera, CAMERA_BOUND_SPEED, cameraBoundsFor } from '../src/engine/camera';
import { CAMERA_FOCAL_Y, CAMERA_LOOK_DOWN, CAMERA_LOOK_UP, PHYS, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import { FrameInterpolator, INTERP_MAX_JUMP, RefreshMeter, lerpPoint, movingObjectTargets } from '../src/engine/frameInterp';
import { Player } from '../src/engine/player';
import { applyEditorTool, CAMERA_ZONE_PRESETS, CAMERA_ZONE_STEP_H, CAMERA_ZONE_STEP_W } from '../src/game/editorTools';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { eraseObjectsAt, simpleObjectBounds } from '../src/game/objectRegistry';
import { LevelObjects } from '../src/game/objects';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;

describe('Camera: confini per zona (Milestone 8, punto 12)', () => {
  const zones = [{ x: 800, y: 0, w: 900, h: 300 }];

  it('dentro una zona valgono i suoi bordi, fuori il livello intero; mai meno di una schermata', () => {
    expect(cameraBoundsFor(zones, 1000, 100, 4000, 1000)).toEqual({ left: 800, right: 1700, top: 0, bottom: 300 });
    expect(cameraBoundsFor(zones, 500, 100, 4000, 1000)).toEqual({ left: 0, right: 4000, top: 0, bottom: 1000 });
    expect(cameraBoundsFor(zones, 1000, 400, 4000, 1000)).toEqual({ left: 0, right: 4000, top: 0, bottom: 1000 });
    const small = [{ x: 100, y: 100, w: 50, h: 50 }];
    const b = cameraBoundsFor(small, 120, 120, 4000, 1000);
    expect(b.right - b.left).toBe(SCREEN_WIDTH);
    expect(b.bottom - b.top).toBe(SCREEN_HEIGHT);
  });

  it('entrando in una zona i bordi si spostano piano, poi la camera non ne esce', () => {
    const cam = new Camera();
    const p = new Player(700, 400);
    p.grounded = true;
    cam.snapTo(p, 4000, 1000, zones);
    const startBottom = cam.boundBottom;
    expect(startBottom).toBe(1000);
    p.x = 900;
    p.y = 200;
    const bottoms: number[] = [];
    for (let f = 0; f < 200; f++) {
      cam.update(p, 4000, 1000);
      bottoms.push(cam.boundBottom);
      expect(cam.y + SCREEN_HEIGHT).toBeLessThanOrEqual(cam.boundBottom + 0.001);
    }
    for (let i = 1; i < bottoms.length; i++) expect(bottoms[i - 1] - bottoms[i]).toBeLessThanOrEqual(CAMERA_BOUND_SPEED);
    expect(cam.boundBottom).toBe(300);
    expect(cam.y).toBeLessThanOrEqual(300 - SCREEN_HEIGHT);
    expect(cam.x).toBeGreaterThanOrEqual(800);
  });

  /** Eroe che corre a terra a `speed` px per frame, con la camera dietro. */
  function runner(x: number, y: number, speed: number) {
    const p = new Player(x, y);
    p.grounded = true;
    p.gsp = speed;
    p.xsp = speed;
    p.facing = speed >= 0 ? 1 : -1;
    return p;
  }

  it('uscendo di lato da una zona l\'eroe resta sempre nell\'inquadratura', () => {
    const cam = new Camera();
    const p = runner(400, 500, 12);
    cam.snapTo(p, 4000, 1000, [{ x: 0, y: 0, w: 864, h: 1000 }]);
    for (let f = 0; f < 240; f++) {
      p.x += 12;
      cam.update(p, 4000, 1000);
      expect(p.x).toBeGreaterThanOrEqual(cam.x);
      expect(p.x).toBeLessThanOrEqual(cam.x + SCREEN_WIDTH);
    }
  });

  it('entrando in una zona lontana dal bordo del livello, la camera ci rientra in meno di un secondo', () => {
    const cam = new Camera();
    const p = runner(7600, 500, 12);
    cam.snapTo(p, 16000, 1000, [{ x: 8000, y: 0, w: 4000, h: 1000 }]);
    let outside = 0;
    for (let f = 0; f < 200; f++) {
      p.x += 12;
      cam.update(p, 16000, 1000);
      if (p.x >= 8000 && cam.x < 8000) outside++;
    }
    expect(outside).toBeGreaterThan(0);
    expect(outside).toBeLessThan(60);
    expect(cam.x).toBeGreaterThanOrEqual(8000);
  });

  it('allo sblocco dell\'arena del boss la camera non salta', () => {
    const cam = new Camera();
    const p = runner(1800, 500, 0);
    cam.snapTo(p, 6000, 1000, [{ x: 0, y: 0, w: 2000, h: 1000 }]);
    for (let f = 0; f < 60; f++) {
      p.x += 12;
      cam.update(p, 6000, 1000);
    }
    cam.lockArena(2300, 2900);
    for (let f = 0; f < 120; f++) cam.update(p, 6000, 1000);
    p.x = 2400;
    for (let f = 0; f < 10; f++) cam.update(p, 6000, 1000);
    cam.unlockArena();
    let maxStep = 0;
    for (let f = 0; f < 60; f++) {
      const before = cam.x;
      cam.update(p, 6000, 1000);
      maxStep = Math.max(maxStep, Math.abs(cam.x - before));
    }
    expect(maxStep).toBeLessThanOrEqual(16);
  });

  it('nel gioco: un confine basso tiene la camera sopra il fondo del livello', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    level.objects.addCameraZone(0, 0, 4096, FLOOR_Y + 32);
    const p = new Player(40 * T, FLOOR_Y - 20);
    const sim = new StageSim({ level, player: p, state: freshState(10, p.x, p.y) });
    for (let f = 0; f < 120; f++) sim.step({ ...NO_INPUT, right: true });
    expect(sim.camera.y + SCREEN_HEIGHT).toBeLessThanOrEqual(FLOOR_Y + 32 + 0.001);
  });
});

describe('Camera: distanze dello sguardo', () => {
  function lookRun(up: boolean): number {
    const cam = new Camera();
    const p = new Player(2000, 500);
    p.grounded = true;
    cam.snapTo(p, 4000, 2000);
    if (up) p.lookingUp = true;
    else p.crouching = true;
    p.lookTimer = PHYS.LOOK_DELAY_FRAMES;
    for (let f = 0; f < 80; f++) cam.update(p, 4000, 2000);
    return cam.lookOffset;
  }

  it('guardando in alto 104 px, accucciati 88 px, a 2 px per frame', () => {
    expect(CAMERA_LOOK_UP).toBe(104);
    expect(CAMERA_LOOK_DOWN).toBe(88);
    expect(lookRun(true)).toBe(-104);
    expect(lookRun(false)).toBe(88);
  });

  it('come la SPG e Orbinaut Framework: eroe 16 px sopra il centro, sguardo dopo 120 frame, ritorno a 2 px per frame', () => {
    expect(CAMERA_FOCAL_Y).toBe(SCREEN_HEIGHT / 2 - 16);
    expect(PHYS.LOOK_DELAY_FRAMES).toBe(120);
    const cam = new Camera();
    const p = new Player(2000, 500);
    p.grounded = true;
    cam.snapTo(p, 4000, 2000);
    for (let f = 0; f < 10; f++) cam.update(p, 4000, 2000);
    expect(p.y - cam.y).toBeCloseTo(CAMERA_FOCAL_Y, 6);
    // prima del ritardo la camera non si muove
    p.lookingUp = true;
    p.lookTimer = PHYS.LOOK_DELAY_FRAMES - 1;
    cam.update(p, 4000, 2000);
    expect(cam.lookOffset).toBe(0);
    p.lookTimer = PHYS.LOOK_DELAY_FRAMES;
    for (let f = 0; f < 60; f++) cam.update(p, 4000, 2000);
    expect(cam.lookOffset).toBe(-CAMERA_LOOK_UP);
    expect(p.y - cam.y).toBeCloseTo(CAMERA_FOCAL_Y + CAMERA_LOOK_UP, 6);
    // lasciando il tasto torna indietro a 2 px per frame
    p.lookingUp = false;
    p.lookTimer = 0;
    const back: number[] = [];
    for (let f = 0; f < 3; f++) {
      cam.update(p, 4000, 2000);
      back.push(cam.lookOffset);
    }
    expect(back).toEqual([-102, -100, -98]);
  });
});

describe('Disegno interpolato oltre 60 Hz', () => {
  it('lo schermo a 120 Hz si riconosce, quello a 60 no; le pause lunghe non contano', () => {
    const m120 = new RefreshMeter();
    for (let i = 0; i < 200; i++) m120.sample(1000 / 120);
    m120.sample(800);
    expect(m120.highRefresh).toBe(true);
    const m60 = new RefreshMeter();
    for (let i = 0; i < 200; i++) m60.sample(1000 / 60);
    expect(m60.highRefresh).toBe(false);
  });

  it('a metà strada fra i due passi; un salto (rinascita) non si interpola', () => {
    expect(lerpPoint(100, 110, 0.5)).toBe(105);
    expect(lerpPoint(100, 110, 2)).toBe(110);
    expect(lerpPoint(100, 100 + INTERP_MAX_JUMP + 1, 0.5)).toBe(100 + INTERP_MAX_JUMP + 1);
  });

  it('le posizioni tornano quelle vere dopo il disegno', () => {
    const interp = new FrameInterpolator();
    const cam = { x: 0, y: 0 };
    const hero = { x: 50, y: 50 };
    interp.capture([cam, hero, null]);
    cam.x = 8;
    hero.y = 54;
    const restore = interp.apply([cam, hero, null], 0.25);
    expect(cam.x).toBe(2);
    expect(hero.y).toBe(51);
    restore();
    expect(cam).toEqual({ x: 8, y: 0 });
    expect(hero).toEqual({ x: 50, y: 54 });
  });

  it('chi sta su una piattaforma mobile non trema: disegnati a metà strada, eroe e piattaforma restano alla stessa distanza', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    const px = 40 * T;
    const py = FLOOR_Y - 96;
    // si muove in diagonale, 2–3 px per passo
    level.objects.movingPlatforms.push({ x: px, y: py, baseX: px, baseY: py, ampX: 96, ampY: 48, speed: 0.03, phase: 0 });
    // appena sopra la piattaforma, che sale: ci si posa subito
    const p = new Player(px, py + 48 - 22);
    const sim = new StageSim({ level, player: p, state: freshState(10, p.x, p.y) });
    for (let f = 0; f < 60; f++) sim.step(NO_INPUT);
    const plat = level.objects.movingPlatforms[0];
    expect(p.grounded).toBe(true);
    const interp = new FrameInterpolator();
    const targets = () => [sim.camera, p, ...movingObjectTargets(level.objects)];
    let moved = 0;
    for (let f = 0; f < 120; f++) {
      interp.capture(targets());
      const before = { x: plat.x, y: plat.y };
      sim.step(NO_INPUT);
      expect(p.grounded).toBe(true);
      moved = Math.max(moved, Math.hypot(plat.x - before.x, plat.y - before.y));
      const dx = p.x - plat.x;
      const dy = p.y - plat.y;
      const truth = { px: p.x, py: p.y, ex: plat.x, ey: plat.y };
      for (const alpha of [0.25, 0.5, 0.75]) {
        const restore = interp.apply(targets(), alpha);
        expect(p.x - plat.x).toBeCloseTo(dx, 6);
        expect(p.y - plat.y).toBeCloseTo(dy, 6);
        restore();
        expect({ px: p.x, py: p.y, ex: plat.x, ey: plat.y }).toEqual(truth);
      }
    }
    expect(moved).toBeGreaterThan(1.5);
  });

  it('anche nemici, gimmick e badnik dei plugin, il boss e la sua palla; senza boss né cartello nessun errore', () => {
    const objs = new LevelObjects();
    objs.enemies.push({ x: 10, y: 10, startX: 10, startY: 10, vx: 1, patrolRange: 64, kind: 'motobug', alive: true, phase: 0 });
    objs.pluginBadniks.push({ kind: 'x', startX: 0, startY: 0, config: {}, inst: { x: 0, y: 0, vx: 0, vy: 0, alive: true, data: {} } });
    objs.pluginBadniks.push({ kind: 'y', startX: 0, startY: 0, config: {}, inst: null });
    objs.pluginGimmicks.push({ kind: 'z', startX: 0, startY: 0, config: {}, inst: { x: 5, y: 5, data: {} } });
    expect(movingObjectTargets(objs)).toHaveLength(3);
    const boss = { x: 100, y: 100, ballX: 100, ballY: 160 };
    objs.boss = boss as unknown as typeof objs.boss;
    const targets = movingObjectTargets(objs);
    expect(targets).toHaveLength(5);
    // la palla è lo stesso punto a ogni chiamata, così il passo prima si ritrova
    expect(movingObjectTargets(objs)[4]).toBe(targets[4]);
    const interp = new FrameInterpolator();
    interp.capture(movingObjectTargets(objs));
    boss.x = 104;
    boss.ballX = 120;
    boss.ballY = 150;
    const restore = interp.apply(movingObjectTargets(objs), 0.5);
    expect(boss).toEqual({ x: 102, y: 100, ballX: 110, ballY: 155 });
    restore();
    expect(boss).toEqual({ x: 104, y: 100, ballX: 120, ballY: 150 });
  });

  it('anche particelle, tronchi dei ponti e lava che sale; una particella appena nata resta dove nasce, senza lava nessun punto in più', () => {
    const objs = new LevelObjects();
    objs.addBridge(0, 100, 4);
    objs.particles.push({ x: 10, y: 10, vx: 2, vy: -1, life: 20, color: '#ffffff', size: 1 });
    expect(movingObjectTargets(objs)).toHaveLength(1 + 4);
    objs.lavaLevelY = 400;
    const targets = movingObjectTargets(objs);
    expect(targets).toHaveLength(1 + 4 + 1);
    // tronchi e lava sono gli stessi punti a ogni chiamata, così il passo prima si ritrova
    movingObjectTargets(objs).forEach((t, i) => expect(t).toBe(targets[i]));
    const interp = new FrameInterpolator();
    interp.capture(movingObjectTargets(objs));
    const old = objs.particles[0];
    old.x = 12;
    old.y = 9;
    const logs = objs.bridges[0].logOffsets;
    logs.splice(0, 4, 0, 4, 8, 2);
    objs.lavaLevelY = 399.4;
    objs.particles.push({ x: 50, y: 50, vx: 0, vy: 1, life: 20, color: '#ffffff', size: 1 });
    const restore = interp.apply(movingObjectTargets(objs), 0.5);
    expect([old.x, old.y]).toEqual([11, 9.5]);
    expect(logs).toEqual([0, 2, 4, 1]);
    expect(objs.lavaLevelY).toBeCloseTo(399.7, 9);
    expect([objs.particles[1].x, objs.particles[1].y]).toEqual([50, 50]);
    expect([objs.bridges[0].x, objs.bridges[0].y]).toEqual([0, 100]);
    restore();
    expect([old.x, old.y, objs.lavaLevelY]).toEqual([12, 9, 399.4]);
    expect(logs).toEqual([0, 4, 8, 2]);
    objs.lavaLevelY = null;
    expect(movingObjectTargets(objs)).toHaveLength(2 + 4);
    interp.capture(movingObjectTargets(objs));
    interp.apply(movingObjectTargets(objs), 0.5)();
    expect(objs.lavaLevelY).toBe(null);
  });

  it('nel gioco: corsa e frenata su un ponte mentre la lava sale; tronchi, polvere e lava disegnati a metà strada, poi rimessi', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    const objs = level.objects;
    const bridgeY = FLOOR_Y - 48;
    objs.addBridge(20 * T, bridgeY, 24);
    objs.lavaLevelY = FLOOR_Y + 160;
    objs.setLavaRise(0, 1e6, FLOOR_Y + 60, 0.6, 5);
    const p = new Player(22 * T, bridgeY - 21);
    const sim = new StageSim({ level, player: p, state: freshState(0, p.x, p.y) });
    const interp = new FrameInterpolator();
    const targets = () => [sim.camera, p, ...movingObjectTargets(objs)];
    const moved = { logs: 0, lava: 0, dust: 0 };
    let onBridge = 0;
    for (let f = 0; f < 150; f++) {
      const input = { ...NO_INPUT, right: f < 110, left: f >= 110 };
      interp.capture(targets());
      const logsBefore = [...objs.bridges[0].logOffsets];
      const lavaBefore = objs.lavaLevelY!;
      const dustBefore = new Map(objs.particles.map((d) => [d, { x: d.x, y: d.y }]));
      sim.step(input);
      if (p.grounded && p.y < bridgeY) onBridge++;
      const logsAfter = [...objs.bridges[0].logOffsets];
      const lavaAfter = objs.lavaLevelY!;
      const dustAfter = new Map(objs.particles.map((d) => [d, { x: d.x, y: d.y }]));
      const restore = interp.apply(targets(), 0.5);
      logsAfter.forEach((y, i) => {
        expect(objs.bridges[0].logOffsets[i]).toBeCloseTo((logsBefore[i] + y) / 2, 9);
        moved.logs = Math.max(moved.logs, Math.abs(y - logsBefore[i]));
      });
      expect(objs.lavaLevelY!).toBeCloseTo((lavaBefore + lavaAfter) / 2, 9);
      moved.lava = Math.max(moved.lava, lavaBefore - lavaAfter);
      for (const [d, now] of dustAfter) {
        const was = dustBefore.get(d);
        expect(d.x).toBeCloseTo(was ? (was.x + now.x) / 2 : now.x, 9);
        expect(d.y).toBeCloseTo(was ? (was.y + now.y) / 2 : now.y, 9);
        if (was && (was.x !== now.x || was.y !== now.y)) moved.dust++;
      }
      restore();
      expect(objs.bridges[0].logOffsets).toEqual(logsAfter);
      expect(objs.lavaLevelY).toBe(lavaAfter);
      for (const [d, now] of dustAfter) expect({ x: d.x, y: d.y }).toEqual(now);
    }
    expect(onBridge).toBeGreaterThan(120);
    expect(moved.logs).toBeGreaterThan(1);
    expect(moved.lava).toBeCloseTo(0.6, 9);
    expect(moved.dust).toBeGreaterThan(10);
  });
});

describe('Confini della camera: editor, salvataggi, validazione', () => {
  it('lo strumento li posa dall\'angolo in alto a sinistra, con la misura scelta', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    applyEditorTool('camera_zone', level, 10, 4, { monitorKind: 'ring', zoneProp: 'palm', size: 4 } as never);
    const z = level.objects.cameraZones[0];
    expect(z).toEqual({ x: 160, y: 64, w: CAMERA_ZONE_PRESETS[4].w * CAMERA_ZONE_STEP_W, h: CAMERA_ZONE_PRESETS[4].h * CAMERA_ZONE_STEP_H });
    expect(CAMERA_ZONE_STEP_W).toBe(432);
    // si prende e si cancella dalla maniglia
    expect(simpleObjectBounds(level.objects, 'cameraZones', 0)).toEqual({ x: 160, y: 64, w: 24, h: 24 });
    eraseObjectsAt(level.objects, 400, 200);
    expect(level.objects.cameraZones).toHaveLength(1);
    eraseObjectsAt(level.objects, 170, 74);
    expect(level.objects.cameraZones).toHaveLength(0);
  });

  it('si salvano e si ricaricano; un livello senza confini non scrive la chiave', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    expect('cameraZones' in serializeLevel(level)).toBe(false);
    level.objects.addCameraZone(32, 16, 900, 300);
    const json = serializeLevel(level);
    expect(json.cameraZones).toEqual([{ x: 32, y: 16, w: 900, h: 300 }]);
    expect(serializeLevel(deserializeLevel(json)).cameraZones).toEqual(json.cameraZones);
  });

  it('nei livelli condivisi: posizioni non numeriche tolte, misure tenute nei limiti', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    const json = serializeLevel(level) as unknown as Record<string, unknown>;
    json.cameraZones = [
      { x: 'a', y: 0, w: 500, h: 300 },
      { x: 0, y: 0, w: 99999, h: 10 },
    ];
    const clean = sanitizeLevelJSON(json);
    expect(clean).not.toBeNull();
    const back = serializeLevel(deserializeLevel(clean!));
    expect(back.cameraZones).toEqual([{ x: 0, y: 0, w: 4096, h: 240 }]);
  });

  it('la scia dell\'eroe veloce: l\'immagine appena nata sta sotto l\'eroe anche a metà strada, poi resta ferma', () => {
    const interp = new FrameInterpolator();
    const hero = { x: 100, y: 50 };
    const trail: Array<{ x: number; y: number }> = [];
    const targets = () => [hero, ...trail];
    interp.capture(targets());
    hero.x = 112;
    const ghost = { x: hero.x, y: hero.y };
    trail.push(ghost);
    interp.bornAt(ghost, hero);
    let restore = interp.apply(targets(), 0.5);
    expect(ghost).toEqual({ x: 106, y: 50 });
    expect(hero).toEqual({ x: 106, y: 50 });
    restore();
    expect(ghost).toEqual({ x: 112, y: 50 });
    // passo dopo: l'eroe va avanti, l'immagine no
    interp.capture(targets());
    hero.x = 124;
    restore = interp.apply(targets(), 0.5);
    expect(ghost).toEqual({ x: 112, y: 50 });
    expect(hero.x).toBe(118);
    restore();
    // senza un passo catturato non fa niente
    new FrameInterpolator().bornAt(ghost, hero);
  });
});
