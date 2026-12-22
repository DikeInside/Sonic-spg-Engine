import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import {
  type EnemyObj,
  LevelObjects,
  NEWTRON_CLOAK_MIN,
  NEWTRON_FADE_IN,
  NEWTRON_SHOW_RANGE_X,
  type ProjectileObj,
  newtronAlpha,
} from '../src/game/objects';
import { StageSim } from '../src/game/stageSim';
import { NEWTRON_SOLID_ALPHA, newtronPose } from '../src/gfx/renderer';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;
const NX = 100 * T;

/** Un Newtron sul prato vuoto in NX, com'è posato dall'editor, e l'eroe fermo in `heroX`, invincibile (i colpi non lo spostano). */
function scene(heroX: number) {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  const y = FLOOR_Y - 19;
  level.objects.enemies.push({ x: NX, y, startX: NX, startY: y, vx: 0, patrolRange: 0, kind: 'newtron', alive: true, phase: 0, cloakAlpha: 0.25 });
  const hy = FLOOR_Y - 20;
  const player = new Player(heroX, hy, 'sonic');
  const sim = new StageSim({ level, player, state: freshState(10, heroX, hy) });
  player.invincibilityTimer = 100000;
  const newtron = level.objects.enemies[0] as EnemyObj;
  const seen = new Set<ProjectileObj>();
  /** Colpi nuovi sparati in questo passo. */
  const step = (input = NO_INPUT): number => {
    sim.step(input);
    let fresh = 0;
    for (const p of level.objects.projectiles) {
      if (p.plasmaBolt && !seen.has(p)) {
        seen.add(p);
        fresh++;
      }
    }
    return fresh;
  };
  return { sim, newtron, step };
}

describe('Newtron: resta visibile abbastanza a lungo (Milestone 9, punto 2.4)', () => {
  it('l\'opacità disegnata va dal mimetismo al pieno; senza valore è mimetizzato', () => {
    expect(newtronAlpha({})).toBe(NEWTRON_CLOAK_MIN);
    expect(newtronAlpha({ cloakAlpha: 0.25 })).toBe(NEWTRON_CLOAK_MIN);
    expect(newtronAlpha({ cloakAlpha: 0.8 })).toBe(0.8);
    expect(newtronAlpha({ cloakAlpha: 3 })).toBe(1);
    expect(newtronAlpha({ cloakAlpha: Number.NaN })).toBe(1);
  });

  it('si disegna a puntini solo mentre compare o sparisce: vicino è intero, finito il colpo resta intero, nell\'editor è intero e pieno', () => {
    expect(newtronPose({ cloakAlpha: NEWTRON_CLOAK_MIN })).toEqual({ frame: 0, alpha: NEWTRON_CLOAK_MIN });
    expect(newtronPose({ cloakAlpha: NEWTRON_SOLID_ALPHA - 0.01 }).frame).toBe(0);
    expect(newtronPose({ cloakAlpha: NEWTRON_SOLID_ALPHA }).frame).toBe(1);
    expect(newtronPose({ cloakAlpha: 1, aiState: 'roam' })).toEqual({ frame: 1, alpha: 1 });
    expect(newtronPose({ cloakAlpha: 1, aiState: 'hover', aiTimer: 20 }).frame).toBe(1);
    expect(newtronPose({ cloakAlpha: 1, aiState: 'hover', aiTimer: 4 }).frame).toBe(2);
    const fire = [32, 20, 12, 6, 1].map((t) => newtronPose({ cloakAlpha: 1, aiState: 'fire', aiTimer: t }).frame);
    expect(fire).toEqual([3, 4, 5, 5, 5]);
    expect(newtronPose({ cloakAlpha: 0.25 }, true)).toEqual({ frame: 1, alpha: 1 });
  });

  it('lontano è mimetizzato; a una schermata dall\'eroe compare del tutto in pochi fotogrammi, prima di poter sparare', () => {
    const { sim, newtron, step } = scene(NX - 600);
    for (let f = 0; f < 60; f++) step();
    expect(newtronAlpha(newtron)).toBe(NEWTRON_CLOAK_MIN);
    // Dentro la schermata ma fuori dal tiro (175 px)
    sim.player.x = NX - 220;
    const frames = Math.ceil((1 - NEWTRON_CLOAK_MIN) / NEWTRON_FADE_IN);
    let shots = 0;
    for (let f = 0; f < frames; f++) shots += step();
    expect(newtronAlpha(newtron)).toBe(1);
    expect(shots).toBe(0);
  });

  it('resta pieno fra un colpo e l\'altro finché l\'eroe gli sta vicino', () => {
    const { newtron, step } = scene(NX - 150);
    let shots = 0;
    let full = -1;
    let lowest = 1;
    const frames = new Set<number>();
    for (let f = 0; f < 700; f++) {
      shots += step();
      if (full < 0 && newtronAlpha(newtron) === 1) full = f;
      if (full >= 0) {
        lowest = Math.min(lowest, newtronAlpha(newtron));
        frames.add(newtronPose(newtron).frame);
      }
    }
    expect(full).toBeGreaterThanOrEqual(0);
    expect(full).toBeLessThan(10);
    expect(shots).toBeGreaterThanOrEqual(3);
    expect(lowest).toBe(1);
    // Mai il contorno a puntini (0 e 6): sempre il corpo intero, fermo o mentre spara
    expect([...frames].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([2, 4, 6, 8, 10, 12])('chi arriva a %i px per fotogramma lo vede pieno per almeno 10 fotogrammi prima del colpo o del contatto', (speed) => {
    const { sim, newtron, step } = scene(NX - 600);
    sim.player.gsp = speed;
    sim.player.xsp = speed;
    let fullFrames = 0;
    let alphaAtShot = -1;
    for (let f = 0; f < 600 && newtron.alive; f++) {
      // Velocità costante: senza tasti, rimessa a ogni passo
      sim.player.gsp = speed;
      const shots = step();
      if (shots > 0) {
        alphaAtShot = newtronAlpha(newtron);
        break;
      }
      // Fin qui lo ha visto: ancora vivo e davanti all'eroe
      if (newtron.alive && newtron.x - sim.player.x > 16 && newtronAlpha(newtron) === 1) fullFrames++;
      if (newtron.x - sim.player.x <= 16) break;
    }
    expect(fullFrames).toBeGreaterThanOrEqual(10);
    // Non spara mai se non è pieno
    if (alphaAtShot >= 0) expect(alphaAtShot).toBe(1);
  });

  it('quando l\'eroe se ne va torna mimetizzato, piano', () => {
    const { sim, newtron, step } = scene(NX - 220);
    for (let f = 0; f < 20; f++) step();
    expect(newtronAlpha(newtron)).toBe(1);
    sim.player.x = NX - NEWTRON_SHOW_RANGE_X - 200;
    for (let f = 0; f < 10; f++) step();
    expect(newtronAlpha(newtron)).toBeGreaterThan(0.7);
    for (let f = 0; f < 30; f++) step();
    expect(newtronAlpha(newtron)).toBe(NEWTRON_CLOAK_MIN);
  });
});
