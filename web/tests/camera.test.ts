import { describe, expect, it } from 'vitest';
import { Camera, CAMERA_BOUND_SPEED, cameraBoundsFor } from '../src/engine/camera';
import { CAMERA_LOOK_DOWN, CAMERA_LOOK_UP, PHYS, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import { FrameInterpolator, INTERP_MAX_JUMP, RefreshMeter, lerpPoint } from '../src/engine/frameInterp';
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
});
