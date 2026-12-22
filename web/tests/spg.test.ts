import { describe, expect, it } from 'vitest';
import { PHYS, SensorDir, TILE_SIZE, angleToMode, byteAngleToRad } from '../src/engine/constants';
import { type CharacterId, type InputState, Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE, TileRegistry, flipTileId } from '../src/engine/tiles';
import { TailsSidekick } from '../src/engine/sidekick';
import { type BossObj, DEFLECT_FRAMES, DEFLECT_SPEED, LevelObjects, resetBoss } from '../src/game/objects';
import { clearCustomPlugins, registerBadnikPlugin } from '../src/game/plugins';
import { NO_INPUT, freshState } from './kit';

/**
 * Regole numeriche della fisica, una tabella per regola, confrontate con la Sonic Physics Guide (SPG) per Sonic 3 &
 * Knuckles: ogni riga fa girare l'eroe vero su un terreno costruito apposta e misura. Le righe che oggi non tornano
 * portano «aperto» e il punto della ROADMAP (Milestone 8) che le correggerà: il test controlla che la differenza ci
 * sia ancora, così quando il punto la corregge il test fallisce e chiede di togliere il segno.
 *
 * Angoli in byte (256 = giro intero), nel verso del motore e dei gradi della SPG: da 1 a 63 la salita verso destra
 * (byte × 1,40625 = gradi). Attenzione: i valori esadecimali tra parentesi nella SPG sono nel verso opposto
 * (esadecimale = 256 − byte del motore).
 * Fonte: le pagine «Slope Physics» e «Special Abilities» della SPG, incollate dal proprietario l'11/12/2026 (il sito
 * blocca le letture automatiche); il resto a memoria. Resta da riscontrare solo se l'attrito di rotolata agisce già
 * nel fotogramma del rilascio dello spindash.
 */

const T = TILE_SIZE;
const X0 = 48 * T;
const BASE = 32 * T;
const RIGHT: InputState = { ...NO_INPUT, right: true };
const LEFT: InputState = { ...NO_INPUT, left: true };
const sin = (a: number) => Math.sin(byteAngleToRad(a));

/** Terreno di prova: una retta di angolo `angle` che passa per (X0, BASE), pieno sotto; i tile portano quell'angolo. */
function ramp(angle: number): TerrainMap {
  const reg = new TileRegistry();
  const t = new TerrainMap(96, 64, reg);
  const k = Math.tan(byteAngleToRad(angle));
  const solid = (x: number, y: number) => y + 0.5 >= BASE - (x + 0.5 - X0) * k;
  const ids = new Map<string, number>();
  for (let tx = 0; tx < t.width; tx++) {
    for (let ty = 0; ty < t.height; ty++) {
      const mask = new Uint8Array(T * T);
      let n = 0;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (solid(tx * T + x, ty * T + y)) (mask[y * T + x] = 1), n++;
      if (n === 0) continue;
      const aboveFull = solid(tx * T, ty * T - T) && solid(tx * T + T - 1, ty * T - T);
      if (n === T * T && aboveFull) {
        t.setTile(tx, ty, TILE.DIRT_FULL);
        continue;
      }
      const key = mask.join('');
      if (!ids.has(key)) ids.set(key, reg.registerCustomTile(mask, angle));
      t.setTile(tx, ty, ids.get(key)!);
    }
  }
  return t;
}

/** Cielo vuoto, per le prove in aria. */
const sky = () => new TerrainMap(64, 64);

interface Setup {
  character?: CharacterId;
  gsp?: number;
  rolling?: boolean;
  set?: (p: Player) => void;
}

/** Eroe a terra sulla retta di `ramp(angle)`, nel punto (X0, BASE). */
function onGround(angle: number, s: Setup = {}): { p: Player; t: TerrainMap } {
  const t = ramp(angle);
  const p = new Player(X0, BASE, s.character ?? 'sonic');
  if (s.rolling) {
    p.rolling = true;
    p.widthRadius = 7;
    p.heightRadius = 14;
  }
  const th = byteAngleToRad(angle);
  p.x = X0 - Math.sin(th) * p.heightRadius;
  p.y = BASE - Math.cos(th) * p.heightRadius;
  p.grounded = true;
  p.angle = angle;
  p.mode = angleToMode(angle);
  p.gsp = s.gsp ?? 0;
  s.set?.(p);
  return { p, t };
}

/** Eroe in aria nel cielo vuoto. */
function inAir(xsp: number, ysp: number, s: Setup = {}): { p: Player; t: TerrainMap } {
  const t = sky();
  const p = new Player(512, 300, s.character ?? 'sonic');
  p.grounded = false;
  p.xsp = xsp;
  p.ysp = ysp;
  s.set?.(p);
  return { p, t };
}

/** Un passo a terra; se l'eroe non resta sulla retta con il suo angolo la misura non vale. */
function groundStep(angle: number, input: InputState, s: Setup = {}): Player {
  const { p, t } = onGround(angle, s);
  p.step(input, t);
  if (!p.grounded || p.angle !== angle) throw new Error(`l'eroe non è rimasto sulla retta (a terra ${p.grounded}, angolo ${p.angle})`);
  return p;
}

interface Row {
  regola: string;
  spg: number;
  misura: () => number;
  /** Punto della Milestone 8 che correggerà la differenza di oggi. */
  aperto?: string;
  /** Cifre decimali del confronto (di serie 4). */
  cifre?: number;
}

function table(rows: Row[]): void {
  it.each(rows.map((r) => [r.aperto ? `${r.regola} — aperto, ${r.aperto}` : r.regola, r] as const))('%s', (_name, r) => {
    const got = r.misura();
    if (r.aperto) {
      expect(got, `la differenza non c'è più: togliere «aperto» dalla riga (SPG ${r.spg})`).not.toBeCloseTo(r.spg, r.cifre ?? 4);
    } else {
      expect(got).toBeCloseTo(r.spg, r.cifre ?? 4);
    }
  });
}

describe('SPG — corsa in piano', () => {
  table([
    { regola: 'accelerazione: +0,046875 al fotogramma tenendo avanti', spg: 0.046875, misura: () => groundStep(0, RIGHT).gsp },
    {
      regola: 'velocità massima 6 in 128 fotogrammi da fermi',
      spg: 128,
      misura: () => {
        const { p, t } = onGround(0);
        let f = 0;
        while (p.gsp < 6 && f < 500) p.step(RIGHT, t), f++;
        return f;
      },
    },
    { regola: 'sopra la massima, tenendo avanti, la velocità resta', spg: 8, misura: () => groundStep(0, RIGHT, { gsp: 8 }).gsp },
    { regola: 'decelerazione: −0,5 tenendo indietro', spg: 2.5, misura: () => groundStep(0, LEFT, { gsp: 3 }).gsp },
    { regola: 'inversione: frenando oltre lo zero si riparte a −0,5', spg: -0.5, misura: () => groundStep(0, LEFT, { gsp: 0.3 }).gsp },
    { regola: 'attrito: −0,046875 senza tasti', spg: 3 - 0.046875, misura: () => groundStep(0, NO_INPUT, { gsp: 3 }).gsp },
    { regola: 'attrito: sotto 0,046875 si ferma', spg: 0, misura: () => groundStep(0, NO_INPUT, { gsp: 0.04 }).gsp },
    { regola: 'sbandata se dopo la frenata la velocità è ancora almeno 4', spg: 1, misura: () => +groundStep(0, LEFT, { gsp: 4.5 }).skidding },
    { regola: 'niente sbandata sotto 4', spg: 0, misura: () => +groundStep(0, LEFT, { gsp: 4.4 }).skidding },
    {
      regola: 'comandi bloccati, nessun tasto: l\'attrito agisce',
      spg: 3 - 0.046875,
      misura: () => groundStep(0, NO_INPUT, { gsp: 3, set: (p) => (p.controlLock = 10) }).gsp,
    },
  ]);
});

describe('SPG — pendenze', () => {
  const a26 = 19;
  table([
    {
      regola: 'di corsa su 26,7°: −0,125·sin(angolo), poi l\'attrito',
      spg: 3 - 0.125 * sin(a26) - 0.046875,
      misura: () => groundStep(a26, NO_INPUT, { gsp: 3 }).gsp,
    },
    {
      regola: 'di corsa su 45°: −0,125·sin(angolo), poi l\'attrito',
      spg: 4 - 0.125 * sin(32) - 0.046875,
      misura: () => groundStep(32, NO_INPUT, { gsp: 4 }).gsp,
    },
    {
      regola: 'in palla in salita: −0,078125·sin(angolo), poi l\'attrito di rotolata',
      spg: 3 - 0.078125 * sin(a26) - 0.0234375,
      misura: () => groundStep(a26, NO_INPUT, { gsp: 3, rolling: true }).gsp,
    },
    {
      regola: 'in palla in discesa: −0,3125·sin(angolo), poi l\'attrito di rotolata',
      spg: -3 - 0.3125 * sin(a26) + 0.0234375,
      misura: () => groundStep(a26, NO_INPUT, { gsp: -3, rolling: true }).gsp,
    },
    {
      regola: 'fermi su 22,5°: la pendenza (0,048) è sotto 13/256 e l\'eroe resta fermo (px percorsi in 60 fotogrammi)',
      spg: 0,
      misura: () => {
        const { p, t } = onGround(16);
        for (let f = 0; f < 60; f++) p.step(NO_INPUT, t);
        return Math.abs(p.x - (X0 - sin(16) * p.heightRadius));
      },
      cifre: 1,
    },
  ]);
});

describe('SPG — scivolamento e distacco (sotto 2,5 di velocità)', () => {
  table([
    {
      regola: 'su 45°, da fermi con destra tenuta: non si risale a dente di sega (px saliti in 90 fotogrammi)',
      spg: 0,
      misura: () => {
        const { p, t } = onGround(32);
        const x0 = p.x;
        for (let f = 0; f < 90; f++) p.step({ ...NO_INPUT, right: true }, t);
        return Math.max(0, p.x - x0);
      },
    },
    { regola: '39,4° (fascia di scivolamento): comandi bloccati 30 fotogrammi', spg: 30, misura: () => groundStep(28, NO_INPUT).controlLock },
    {
      regola: '39,4°: spinta di 0,5 verso valle',
      spg: -0.125 * sin(28) + 0.046875 - 0.5,
      misura: () => groundStep(28, NO_INPUT).gsp,
    },
    { regola: '56,25°: comandi bloccati 30 fotogrammi', spg: 30, misura: () => groundStep(40, NO_INPUT).controlLock },
    { regola: '56,25°: spinta di 0,5 verso valle', spg: -0.125 * sin(40) + 0.046875 - 0.5, misura: () => groundStep(40, NO_INPUT).gsp },
    {
      regola: '66,1°: ancora nella fascia di scivolamento, resta a terra',
      spg: 1,
      misura: () => {
        const { p, t } = onGround(47);
        p.step(NO_INPUT, t);
        return +p.grounded;
      },
    },
    {
      regola: '78,75° (fascia di distacco): si stacca',
      spg: 0,
      misura: () => {
        const { p, t } = onGround(56);
        p.step(NO_INPUT, t);
        return +p.grounded;
      },
    },
    { regola: '56,25° a velocità 3: nessun blocco', spg: 0, misura: () => groundStep(40, NO_INPUT, { gsp: 3 }).controlLock },
    {
      regola: 'il blocco dei comandi scende solo a terra: in aria resta',
      spg: 10,
      misura: () => {
        const { p, t } = inAir(0, 1, { set: (q) => (q.controlLock = 10) });
        p.step(NO_INPUT, t);
        return p.controlLock;
      },
    },
  ]);
});

describe('SPG — atterraggio (velocità a terra presa da quella in aria)', () => {
  /** Cade dritto sulla retta: velocità a terra all'atterraggio e velocità verticale con cui ha toccato. */
  const land = (angle: number, xsp: number, ysp: number) => {
    const t = ramp(angle);
    const p = new Player(X0, BASE - 19 - 6, 'sonic');
    p.grounded = false;
    p.xsp = xsp;
    p.ysp = ysp;
    let hit = 0;
    for (let f = 0; f < 10 && !p.grounded; f++) {
      hit = Math.min(16, p.ysp + 0.21875);
      p.step(NO_INPUT, t);
    }
    if (!p.grounded || p.angle !== angle) throw new Error(`atterraggio mancato (angolo ${p.angle})`);
    return { gsp: p.gsp, hit };
  };
  table([
    // Fasce (byte del motore): piana fino a 16 (22,5°), di pendenza da 17 a 32 (45° compreso), ripida oltre
    { regola: 'piano: la velocità orizzontale', spg: 0, misura: () => land(0, 0, 6).gsp },
    { regola: '16,9° (fascia piana): la velocità orizzontale', spg: 0, misura: () => land(12, 0, 6).gsp },
    {
      regola: '26,7° (fascia di pendenza): metà della verticale, verso valle',
      spg: -1,
      misura: () => {
        const r = land(19, 0, 6);
        return r.gsp / (r.hit * 0.5);
      },
    },
    {
      regola: '45° (ancora fascia di pendenza): metà della verticale, verso valle',
      spg: -1,
      misura: () => {
        const r = land(32, 0, 6);
        return r.gsp / (r.hit * 0.5);
      },
    },
    {
      regola: '56,25° (fascia ripida): tutta la verticale, verso valle',
      spg: -1,
      misura: () => {
        const r = land(40, 0, 6);
        return r.gsp / r.hit;
      },
    },
    { regola: 'su qualsiasi pendenza, se l\'orizzontale è più forte: l\'orizzontale', spg: 6, misura: () => land(19, 6, 3).gsp },
  ]);
});

describe('SPG — in aria', () => {
  const air = (xsp: number, ysp: number, input: InputState = NO_INPUT, s: Setup = {}) => {
    const { p, t } = inAir(xsp, ysp, s);
    p.step(input, t);
    return p;
  };
  table([
    { regola: 'accelerazione in aria: +0,09375', spg: 0.09375, misura: () => air(0, 1, RIGHT).xsp },
    { regola: 'sopra la massima, tenendo avanti, la velocità resta', spg: 8, misura: () => air(8, 1, RIGHT).xsp },
    { regola: 'attrito dell\'aria salendo piano (−4 < ysp < 0): xsp −= ⌊xsp/0,125⌋/256', spg: 4 - 32 / 256, misura: () => air(4, -2).xsp },
    { regola: 'niente attrito dell\'aria salendo forte', spg: 4, misura: () => air(4, -5).xsp },
    { regola: 'gravità: +0,21875', spg: 0.21875, misura: () => air(0, 0).ysp },
    { regola: 'velocità di caduta massima: 16', spg: 16, misura: () => air(0, 15.9).ysp },
    { regola: 'salto lasciato: la salita si taglia a −4 (poi la gravità)', spg: -4 + 0.21875, misura: () => air(0, -6, NO_INPUT, { set: (p) => (p.jumping = true) }).ysp },
  ]);
});

describe('SPG — salto', () => {
  const jump = (character: CharacterId, s: Setup = {}, angle = 0) => groundJump(angle, { ...s, character });
  function groundJump(angle: number, s: Setup): Player {
    const { p, t } = onGround(angle, s);
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    if (p.grounded) throw new Error('salto mancato');
    return p;
  }
  table([
    { regola: 'Sonic: 6,5', spg: -6.5, misura: () => jump('sonic').ysp },
    { regola: 'Tails: 6,5', spg: -6.5, misura: () => jump('tails').ysp },
    { regola: 'Knuckles: 6', spg: -6, misura: () => jump('knuckles').ysp },
    { regola: 'Super Sonic: 8', spg: -8, misura: () => jump('sonic', { set: (p) => (p.isSuper = true) }).ysp },
    { regola: 'sott\'acqua: 3,5', spg: -3.5, misura: () => jump('sonic', { set: (p) => (p.underwater = true) }).ysp },
    { regola: 'Knuckles sott\'acqua: 3', spg: -3, misura: () => jump('knuckles', { set: (p) => (p.underwater = true) }).ysp },
    // Il salto parte prima della pendenza: da fermi la velocità a terra è ancora 0
    { regola: 'su 45°, da fermi: xsp = −6,5·sin(angolo)', spg: -6.5 * sin(32), misura: () => groundJump(32, {}).xsp },
    { regola: 'su 45°, da fermi: ysp = −6,5·cos(angolo)', spg: -6.5 * Math.cos(byteAngleToRad(32)), misura: () => groundJump(32, {}).ysp },
  ]);
});

describe('SPG — spindash', () => {
  /** Accovacciato, poi lo spindash e `presses` cariche (un fotogramma ciascuna), poi rilascio: velocità di partenza. */
  const spindash = (presses: number, s: Setup = {}) => {
    const { p, t } = onGround(0, s);
    const down = { ...NO_INPUT, down: true };
    const rev = { ...down, jumpPressed: true, jumpHeld: true };
    p.step(down, t);
    p.step(rev, t);
    for (let i = 0; i < presses; i++) p.step(rev, t);
    p.step(NO_INPUT, t);
    return p.gsp;
  };
  // La carica cresce di 2 (fino a 8) e cala di ⌊carica·8⌋/256 a ogni fotogramma; la partenza è 8 + ⌊carica⌋/2.
  // Confronto a una cifra: il motore toglie già nel fotogramma del rilascio l'attrito di rotolata (0,0234375); da
  // riscontrare se la SPG lo fa solo dal fotogramma dopo.
  table([
    { regola: 'una carica (2): partenza 9', spg: 9, misura: () => spindash(1), cifre: 1 },
    { regola: 'due cariche (3,94): partenza 9,5', spg: 9.5, misura: () => spindash(2), cifre: 1 },
    { regola: 'tre cariche (5,82): partenza 10,5', spg: 10.5, misura: () => spindash(3), cifre: 1 },
    { regola: 'carica piena (8): partenza 12', spg: 12, misura: () => spindash(8), cifre: 1 },
    { regola: 'sott\'acqua la partenza non cambia: una carica, 9', spg: 9, misura: () => spindash(1, { set: (p) => (p.underwater = true) }), cifre: 1 },
  ]);
});

describe('SPG — sott\'acqua', () => {
  const water = { set: (p: Player) => (p.underwater = true) };
  table([
    { regola: 'accelerazione: 0,0234375', spg: 0.0234375, misura: () => groundStep(0, RIGHT, water).gsp },
    { regola: 'decelerazione: 0,25', spg: 1.75, misura: () => groundStep(0, LEFT, { ...water, gsp: 2 }).gsp },
    { regola: 'attrito: 0,0234375', spg: 2 - 0.0234375, misura: () => groundStep(0, NO_INPUT, { ...water, gsp: 2 }).gsp },
    { regola: 'attrito in palla: 0,01171875', spg: 4 - 0.01171875, misura: () => groundStep(0, NO_INPUT, { ...water, rolling: true, gsp: 4 }).gsp },
    { regola: 'velocità massima: 3', spg: 3, misura: () => groundStep(0, RIGHT, { ...water, gsp: 2.99 }).gsp },
    {
      regola: 'accelerazione in aria: 0,046875',
      spg: 0.046875,
      misura: () => {
        const { p, t } = inAir(0, 1, water);
        p.step(RIGHT, t);
        return p.xsp;
      },
    },
    {
      regola: 'gravità: 0,0625',
      spg: 0.0625,
      misura: () => {
        const { p, t } = inAir(0, 0, water);
        p.step(NO_INPUT, t);
        return p.ysp;
      },
    },
    {
      regola: 'salto lasciato: la salita si taglia a −2',
      spg: -2 + 0.0625,
      misura: () => {
        const { p, t } = inAir(0, -3, { set: (q) => ((q.underwater = true), (q.jumping = true)) });
        p.step(NO_INPUT, t);
        return p.ysp;
      },
    },
    {
      regola: 'entrando in acqua: xsp a metà',
      spg: 2,
      misura: () => {
        const { p } = inAir(4, 4);
        p.updateWater(p.y - 1);
        return p.xsp;
      },
    },
    {
      regola: 'entrando in acqua: ysp a un quarto',
      spg: 1,
      misura: () => {
        const { p } = inAir(4, 4);
        p.updateWater(p.y - 1);
        return p.ysp;
      },
    },
    {
      regola: 'uscendo dall\'acqua: ysp raddoppia',
      spg: -6,
      misura: () => {
        const { p } = inAir(0, -3, water);
        p.updateWater(p.y + 1);
        return p.ysp;
      },
    },
    {
      regola: 'uscendo dall\'acqua da colpiti: ysp non raddoppia',
      spg: -3,
      misura: () => {
        const { p } = inAir(0, -3, { set: (q) => ((q.underwater = true), (q.hurt = true)) });
        p.updateWater(p.y + 1);
        return p.ysp;
      },
    },
    {
      regola: 'uscendo dall\'acqua veloci: al massimo −16',
      spg: -16,
      misura: () => {
        const { p } = inAir(0, -10, water);
        p.updateWater(p.y + 1);
        return p.ysp;
      },
    },
  ]);
});

describe('SPG — Super Sonic e scarpe veloci', () => {
  const superS = { set: (p: Player) => (p.isSuper = true) };
  const shoes = { set: (p: Player) => (p.speedShoesTimer = 600) };
  const airRight = (s: Setup) => {
    const { p, t } = inAir(0, 1, s);
    p.step(RIGHT, t);
    return p.xsp;
  };
  table([
    { regola: 'Super: accelerazione 0,1875', spg: 0.1875, misura: () => groundStep(0, RIGHT, superS).gsp },
    { regola: 'Super: decelerazione 1', spg: 2, misura: () => groundStep(0, LEFT, { ...superS, gsp: 3 }).gsp },
    { regola: 'Super: velocità massima 10', spg: 10, misura: () => groundStep(0, RIGHT, { ...superS, gsp: 9.9 }).gsp },
    { regola: 'Super: accelerazione in aria 0,375', spg: 0.375, misura: () => airRight(superS) },
    { regola: 'Super: attrito in palla 0,09375', spg: 4 - 0.09375, misura: () => groundStep(0, NO_INPUT, { ...superS, rolling: true, gsp: 4 }).gsp },
    {
      regola: 'Super sott\'acqua: decelerazione 0,5',
      spg: 2.5,
      misura: () => groundStep(0, LEFT, { gsp: 3, set: (p) => ((p.isSuper = true), (p.underwater = true)) }).gsp,
    },
    { regola: 'scarpe: accelerazione 0,09375', spg: 0.09375, misura: () => groundStep(0, RIGHT, shoes).gsp },
    { regola: 'scarpe: attrito 0,09375', spg: 3 - 0.09375, misura: () => groundStep(0, NO_INPUT, { ...shoes, gsp: 3 }).gsp },
    { regola: 'scarpe: decelerazione 0,5', spg: 2.5, misura: () => groundStep(0, LEFT, { ...shoes, gsp: 3 }).gsp },
    { regola: 'scarpe: velocità massima 12', spg: 12, misura: () => groundStep(0, RIGHT, { ...shoes, gsp: 11.95 }).gsp },
    { regola: 'scarpe: accelerazione in aria 0,1875', spg: 0.1875, misura: () => airRight(shoes) },
    { regola: 'scarpe: attrito in palla 0,046875', spg: 4 - 0.046875, misura: () => groundStep(0, NO_INPUT, { ...shoes, rolling: true, gsp: 4 }).gsp },
  ]);
});

describe('SPG — abilità', () => {
  const press = { ...NO_INPUT, jumpPressed: true, jumpHeld: true };
  const hold = { ...NO_INPUT, jumpHeld: true };
  /**
   * Sonic in palla sopra la retta di `ramp(angle)`: preme di nuovo il salto in aria (Super Sonic con giù tenuto), lo tiene
   * e atterra con `xsp`; velocità a terra.
   */
  const dropDash = (xsp: number, angle = 0, isSuper = false) => {
    const t = ramp(angle);
    const p = new Player(X0, BASE - 180, 'sonic');
    p.grounded = false;
    p.jumping = p.rolling = true;
    p.isSuper = isSuper;
    p.widthRadius = 7;
    p.heightRadius = 14;
    p.xsp = xsp;
    p.step(isSuper ? { ...press, down: true } : press, t);
    for (let f = 0; f < 120 && !p.grounded; f++) p.step(hold, t);
    if (!p.grounded || !p.rolling) throw new Error('drop dash mancato');
    return p.gsp;
  };
  /** Tails o Knuckles saltano nel cielo vuoto e premono di nuovo il salto: volo o planata. */
  const ability = (character: CharacterId, ysp: number) => {
    const { p, t } = inAir(0, ysp, { character, set: (q) => (q.jumping = q.rolling = true) });
    p.step(press, t);
    return { p, t };
  };
  table([
    { regola: 'drop dash in avanti da 4: 4/4 + 8 = 9', spg: 9, misura: () => dropDash(4) },
    { regola: 'drop dash in avanti da 10: 10/4 + 8 = 10,5', spg: 10.5, misura: () => dropDash(10) },
    { regola: 'drop dash in avanti da 18: al massimo 12', spg: 12, misura: () => dropDash(18) },
    { regola: 'drop dash all\'indietro su un piano: 8 verso dove guarda', spg: 8, misura: () => dropDash(-4) },
    // Su 22,5° l'atterraggio è ancora piano (velocità a terra = −4), ma l'angolo non è 0: −4/2 + 8
    { regola: 'drop dash all\'indietro in pendenza: velocità/2 + 8 = 6', spg: 6, misura: () => dropDash(-4, 16) },
    { regola: 'Super Sonic, drop dash all\'indietro su un piano: 12', spg: 12, misura: () => dropDash(-4, 0, true) },
    { regola: 'Super Sonic, drop dash in avanti da 8: 8/4 + 12 = 14, al massimo 13', spg: 13, misura: () => dropDash(8, 0, true) },
    {
      regola: 'drop dash pronto 20 fotogrammi dopo la seconda pressione, tenendo il tasto',
      spg: 20,
      misura: () => {
        const { p, t } = inAir(0, -2, { set: (q) => (q.jumping = q.rolling = true) });
        p.step(press, t);
        let n = 0;
        while (!p.dropDashReady && n < 100) n++, p.step(hold, t);
        return n;
      },
      cifre: 0,
    },
    {
      regola: 'Insta-Shield attivo per 14 fotogrammi',
      spg: 14,
      misura: () => {
        const { p, t } = inAir(0, -2, { set: (q) => (q.jumping = true) });
        p.step(press, t);
        let n = 0;
        while (p.instaShieldTimer > 0 && n < 100) n++, p.step(hold, t);
        return n;
      },
    },
    { regola: 'Tails, inizio del volo cadendo: la velocità verticale non cambia', spg: 2, misura: () => ability('tails', 2).p.ysp, cifre: 1 },
    {
      regola: 'Tails in volo: gravità 0,03125',
      spg: 0.03125,
      misura: () => {
        const { p, t } = ability('tails', 2);
        const before = p.ysp;
        p.step(NO_INPUT, t);
        return p.ysp - before;
      },
    },
    {
      regola: 'Tails in volo, premendo: la gravità diventa −0,125',
      spg: -0.125,
      misura: () => {
        const { p, t } = ability('tails', 2);
        p.step(NO_INPUT, t);
        const before = p.ysp;
        p.step(press, t);
        return p.ysp - before;
      },
    },
    {
      regola: 'Tails in volo, premendo con una salita già oltre 1: non cambia nulla (gravità 0,03125)',
      spg: 0.03125,
      misura: () => {
        const { p, t } = ability('tails', 2);
        p.ysp = -1.5;
        p.step(NO_INPUT, t);
        const before = p.ysp;
        p.step(press, t);
        return p.ysp - before;
      },
    },
    {
      regola: 'Tails in volo: superata la salita di 1, la gravità torna 0,03125',
      spg: 0.03125,
      misura: () => {
        const { p, t } = ability('tails', 2);
        p.step(NO_INPUT, t);
        p.ysp = -0.95;
        p.step(press, t);
        const before = p.ysp;
        p.step(NO_INPUT, t);
        return p.ysp - before;
      },
    },
    {
      regola: 'Tails stanco: premendo non si sale (gravità 0,03125)',
      spg: 0.03125,
      misura: () => {
        const { p, t } = ability('tails', 2);
        p.flyTimer = 1;
        p.step(NO_INPUT, t);
        const before = p.ysp;
        p.step(press, t);
        return p.flyTired ? p.ysp - before : NaN;
      },
    },
    {
      regola: 'Tails in volo: accelerazione in aria 0,09375',
      spg: 0.09375,
      misura: () => {
        const { p, t } = ability('tails', 2);
        const before = p.xsp;
        p.step(RIGHT, t);
        return p.xsp - before;
      },
    },
    {
      regola: 'Tails: 480 fotogrammi di volo prima della stanchezza',
      spg: 480,
      misura: () => {
        const { p, t } = ability('tails', 2);
        let n = 1;
        while (!p.flyTired && n < 2000) n++, p.step(NO_INPUT, t);
        return n;
      },
      cifre: 0,
    },
    { regola: 'Knuckles, planata: velocità iniziale 4', spg: 4, misura: () => Math.abs(ability('knuckles', -1).p.xsp), cifre: 1 },
    {
      regola: 'Knuckles, planata: accelerazione 0,015625',
      spg: 0.015625,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        const before = Math.abs(p.xsp);
        p.step(hold, t);
        return Math.abs(p.xsp) - before;
      },
    },
    {
      regola: 'Knuckles, planata: velocità massima 24',
      spg: 24,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        p.glideSpeed = 23.99;
        p.step(hold, t);
        return Math.abs(p.xsp);
      },
    },
    {
      regola: 'Knuckles, planata: la discesa va verso 0,5 di 0,125 al fotogramma',
      spg: 1.875,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        p.ysp = 2;
        p.step(hold, t);
        return p.ysp;
      },
    },
    {
      regola: 'Knuckles, planata: la virata dura 64 fotogrammi',
      spg: 64,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        let n = 0;
        while (p.glideAngle !== 128 && n < 200) n++, p.step({ ...hold, left: true }, t);
        return n;
      },
      cifre: 0,
    },
    {
      regola: 'Knuckles, planata: dopo la virata la velocità è la stessa, nell\'altro verso (da 6 a −6)',
      spg: -6,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        p.glideSpeed = 6;
        for (let f = 0; f < 64; f++) p.step({ ...hold, left: true }, t);
        return p.xsp;
      },
    },
    {
      regola: 'Knuckles, planata: a metà virata la velocità orizzontale è 0',
      spg: 0,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        p.glideSpeed = 6;
        for (let f = 0; f < 32; f++) p.step({ ...hold, left: true }, t);
        return p.xsp;
      },
    },
    {
      regola: 'Knuckles, planata lasciata: atterrando la velocità a terra è 0',
      spg: 0,
      misura: () => {
        const t = ramp(0);
        const p = new Player(X0, BASE - 120, 'knuckles');
        p.grounded = false;
        p.jumping = p.rolling = true;
        p.step(press, t);
        for (let f = 0; f < 10; f++) p.step(hold, t);
        for (let f = 0; f < 200 && !p.grounded; f++) p.step(NO_INPUT, t);
        if (!p.grounded || Math.abs(p.xsp) < 0.5) throw new Error('atterraggio mancato');
        return p.gsp;
      },
    },
    {
      regola: 'Knuckles, scivolata: attrito 0,125 tenendo il tasto',
      spg: 5 - 0.125,
      misura: () => groundStep(0, { ...NO_INPUT, jumpHeld: true }, { character: 'knuckles', gsp: 5, set: (p) => (p.glideSliding = true) }).gsp,
    },
    {
      regola: 'Knuckles, scivolata: lasciando il tasto ci si ferma',
      spg: 0,
      misura: () => groundStep(0, NO_INPUT, { character: 'knuckles', gsp: 5, set: (p) => (p.glideSliding = true) }).gsp,
    },
    {
      regola: 'Knuckles, planata lasciata: xsp × 0,25',
      spg: 1,
      misura: () => {
        const { p, t } = ability('knuckles', -1);
        p.glideSpeed = 4;
        p.xsp = 4;
        p.step(NO_INPUT, t);
        return Math.abs(p.xsp);
      },
    },
  ]);
});

describe('SPG — corpo (raggi della scatola di collisione)', () => {
  const stand = (c: CharacterId) => new Player(0, 0, c);
  const curled = (character: CharacterId = 'sonic') => {
    const { p, t } = onGround(0, { character });
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    return p;
  };
  table([
    { regola: 'Sonic in piedi: larghezza 9', spg: 9, misura: () => stand('sonic').widthRadius },
    { regola: 'Sonic in piedi: altezza 19', spg: 19, misura: () => stand('sonic').heightRadius },
    { regola: 'in palla: larghezza 7', spg: 7, misura: () => curled().widthRadius },
    { regola: 'in palla: altezza 14', spg: 14, misura: () => curled().heightRadius },
    { regola: 'Knuckles in piedi: altezza 19', spg: 19, misura: () => stand('knuckles').heightRadius },
    { regola: 'Tails in piedi: altezza 15', spg: 15, misura: () => stand('tails').heightRadius },
    { regola: 'Tails in palla: altezza 14', spg: 14, misura: () => curled('tails').heightRadius },
    {
      regola: 'Tails in palla e di nuovo in piedi: i piedi restano sul pavimento',
      spg: BASE,
      misura: () => {
        const { p, t } = onGround(0, { character: 'tails', gsp: 3 });
        p.step({ ...NO_INPUT, down: true }, t);
        if (!p.rolling) throw new Error('rotolata mancata');
        for (let f = 0; f < 200 && p.rolling; f++) p.step(NO_INPUT, t);
        return p.y + p.heightRadius;
      },
    },
  ]);
});

describe('SPG — muri in aria', () => {
  it('fermo in aria, 1 px dentro un muro: il muro lo spinge fuori (cadendo i sensori dei muri guardano tutti e due i lati)', () => {
    const t = ramp(0);
    for (let ty = 0; ty < 32; ty++) t.setTile(40, ty, TILE.DIRT_FULL);
    const wallRight = 41 * T;
    const p = new Player(wallRight + 9, BASE - 200, 'sonic');
    p.grounded = false;
    p.step(NO_INPUT, t);
    expect(p.x).toBe(wallRight + 10);
  });
});

describe('SPG — sensori di spinta a terra, ruotati con la modalità', () => {
  // Una parete verticale (tile con angolo 64) e, più in alto, un blocco pieno che sporge dalla parete: correndo su per la
  // parete il sensore di spinta guarda in alto e ferma l'eroe sotto il blocco, a 10 px (prima lo attraversava)
  const wall = () => {
    const reg = new TileRegistry();
    const t = new TerrainMap(96, 64, reg);
    const full = new Uint8Array(T * T).fill(1);
    const up = reg.registerCustomTile(full, 64);
    for (let ty = 4; ty < 48; ty++) t.setTile(50, ty, up);
    t.setTile(48, 20, TILE.DIRT_FULL);
    t.setTile(49, 20, TILE.DIRT_FULL);
    return t;
  };
  const solidAt = (t: TerrainMap, x: number, y: number) => {
    const d = t.getTileDefAt(Math.floor(x / T), Math.floor(y / T), 0);
    return d.kind === 'solid' && d.mask[(Math.floor(y) % T) * T + (Math.floor(x) % T)] === 1;
  };
  it.each([4, 8, 12])('su per la parete a %i: ci si ferma 10 px sotto il blocco, mai dentro', (speed) => {
    const t = wall();
    const p = new Player(50 * T - 19, 40 * T, 'sonic');
    p.grounded = true;
    p.angle = 64;
    p.mode = angleToMode(64);
    p.gsp = speed;
    for (let f = 0; f < 120 && p.grounded; f++) {
      p.step(NO_INPUT, t);
      expect(solidAt(t, p.x, p.y), `fotogramma ${f}`).toBe(false);
    }
    expect(p.y).toBeGreaterThanOrEqual(21 * T + 10);
  });
});

describe('SPG — angoli segnalati e tile capovolte (Solid Tiles, Slope Collision)', () => {
  const reg = new TileRegistry();
  /** L'angolo che un sensore trova entrando in un blocco pieno dal lato da cui guarda. */
  const fullBlock = (dir: SensorDir) => {
    const t = new TerrainMap(8, 8);
    t.setTile(4, 4, TILE.DIRT_FULL);
    const c = 4 * T + 8;
    const from: Record<SensorDir, [number, number]> = {
      [SensorDir.DOWN]: [c, 4 * T - 4],
      [SensorDir.UP]: [c, 5 * T + 4],
      [SensorDir.RIGHT]: [4 * T - 4, c],
      [SensorDir.LEFT]: [5 * T + 4, c],
    };
    const s = t.castSensor(from[dir][0], from[dir][1], dir, 0, false);
    if (!s.found) throw new Error('blocco non trovato');
    return s.angle;
  };
  /** Eroe a terra contro una parete (colonna di blocchi pieni) o sotto un soffitto (riga di blocchi pieni). */
  const onFull = (angle: 64 | 128, gsp: number) => {
    const t = new TerrainMap(96, 64);
    if (angle === 64) for (let ty = 4; ty < 60; ty++) t.setTile(50, ty, TILE.DIRT_FULL);
    else for (let tx = 0; tx < 96; tx++) t.setTile(tx, 20, TILE.DIRT_FULL);
    const p = angle === 64 ? new Player(50 * T - 19, 40 * T) : new Player(48 * T, 21 * T + 19);
    p.grounded = true;
    p.angle = angle;
    p.mode = angleToMode(angle);
    p.gsp = gsp;
    for (let f = 0; f < 10; f++) p.step(NO_INPUT, t);
    return p.grounded && p.mode === angleToMode(angle) ? p.angle : -1;
  };
  /** Da un pavimento piano a una salita di 45° (tile già pronte, senza raccordo né gradino): l'angolo dopo 6 tile di salita. */
  const flatTo45 = (s3kSnap: boolean) => {
    const t = new TerrainMap(96, 64);
    for (let tx = 0; tx < 96; tx++) {
      const top = tx < 50 ? 40 : Math.max(20, 39 - (tx - 50));
      t.setTile(tx, top, tx < 50 || top === 20 ? TILE.GRASS_FLAT : TILE.SLOPE_45_UP);
      for (let ty = top + 1; ty < 64; ty++) t.setTile(tx, ty, TILE.DIRT_FULL);
    }
    const p = new Player(46 * T, 40 * T - 19);
    p.grounded = true;
    p.gsp = 6;
    p.s3kAngleSnap = s3kSnap;
    while (p.x < 56 * T && p.grounded) p.step(RIGHT, t);
    return p.angle;
  };
  const flipped = (id: number, h: boolean, v: boolean) => reg.get(flipTileId(id, h, v));

  table([
    { regola: 'blocco pieno (angolo segnalato) visto dall\'alto: pavimento, 0', spg: 0, misura: () => fullBlock(SensorDir.DOWN) },
    { regola: 'blocco pieno visto da sinistra: muro, 64', spg: 64, misura: () => fullBlock(SensorDir.RIGHT) },
    { regola: 'blocco pieno visto dal basso: soffitto, 128', spg: 128, misura: () => fullBlock(SensorDir.UP) },
    { regola: 'blocco pieno visto da destra: muro, 192', spg: 192, misura: () => fullBlock(SensorDir.LEFT) },
    { regola: 'parete di blocchi pieni: salendo a 6 si resta sulla parete, angolo 64', spg: 64, misura: () => onFull(64, 6) },
    { regola: 'soffitto di blocchi pieni: correndo a 8 si resta sul soffitto, angolo 128', spg: 128, misura: () => onFull(128, 8) },
    { regola: 'pendenza di 45° capovolta in orizzontale: scende a destra, 224', spg: 224, misura: () => flipped(TILE.SLOPE_45_UP, true, false).angle },
    { regola: 'capovolta in verticale: soffitto che scende a destra, 96', spg: 96, misura: () => flipped(TILE.SLOPE_45_UP, false, true).angle },
    { regola: 'capovolta nei due versi: 160', spg: 160, misura: () => flipped(TILE.SLOPE_45_UP, true, true).angle },
    { regola: 'pendenza di 26° (19) capovolta in verticale: 128 − 19', spg: 109, misura: () => flipped(TILE.SLOPE_26_UP_A, false, true).angle },
    {
      regola: 'capovolta in verticale: l\'altezza dall\'alto è quella dal basso della tile dritta (26°, colonna 15)',
      spg: 8,
      misura: () => flipped(TILE.SLOPE_26_UP_A, false, true).heightFromTop[15],
    },
    {
      regola: 'capovolta in orizzontale: la colonna 0 è la colonna 15 della tile dritta (26°)',
      spg: 8,
      misura: () => flipped(TILE.SLOPE_26_UP_A, true, false).heightFromBottom[0],
    },
    {
      regola: 'sotto una pendenza di 45° capovolta in verticale un sensore verso l\'alto trova un soffitto che scende di 10 px in 10 colonne verso destra',
      spg: 10,
      misura: () => {
        const t = new TerrainMap(8, 8);
        t.setTile(4, 4, flipTileId(TILE.SLOPE_45_UP, false, true));
        const a = t.castSensor(4 * T + 2, 5 * T + 4, SensorDir.UP, 0, true);
        const b = t.castSensor(4 * T + 12, 5 * T + 4, SensorDir.UP, 0, true);
        if (a.angle !== 96 || b.angle !== 96) throw new Error(`angoli ${a.angle} e ${b.angle}`);
        return a.distance - b.distance;
      },
    },
    { regola: 'un blocco pieno capovolto resta segnalato', spg: 1, misura: () => (flipped(TILE.DIRT_FULL, true, true).flagged ? 1 : 0) },
    {
      regola: 'una piattaforma attraversabile capovolta in verticale resta una piattaforma (angolo 0, regge da sopra)',
      spg: 0,
      misura: () => {
        const p = flipped(TILE.PLATFORM_GRASS, false, true);
        if (p.kind !== 'top_only' || p.heightFromBottom[8] !== reg.get(TILE.PLATFORM_GRASS).heightFromBottom[8]) throw new Error('sagoma cambiata');
        return p.angle;
      },
    },
    { regola: 'due capovolgimenti nello stesso verso rimettono la tile dritta', spg: TILE.SLOPE_45_UP, misura: () => flipTileId(flipTileId(TILE.SLOPE_45_UP, true, true), true, true) },
    { regola: 'da piano a 45° senza raccordo l\'angolo segue la pendenza (scatto di S3K spento, di serie)', spg: 32, misura: () => flatTo45(false) },
    { regola: 'con lo scatto di S3K acceso (opzione, dal codice originale) la stessa salita resta a 0', spg: 0, misura: () => flatTo45(true) },
    {
      regola: 'terzo tipo di solidità (lrb_only): ignorata verso il basso (0), solida per su/sinistra/destra (3)',
      spg: 3,
      misura: () => {
        const t = new TerrainMap(8, 8);
        const full = new Uint8Array(256).fill(1);
        const id = t.registry.registerCustomTile(full, 0, 'checkered_wall', false, true, 'lrb_only');
        t.setTile(4, 4, id, 'solid');
        const down = t.castSensor(4 * T + 8, 4 * T + 2, SensorDir.DOWN, 0, false).found ? 10 : 0;
        const up = t.castSensor(4 * T + 8, 4 * T + 14, SensorDir.UP, 0, true).found ? 1 : 0;
        const left = t.castSensor(4 * T + 14, 4 * T + 8, SensorDir.LEFT, 0, true).found ? 1 : 0;
        const right = t.castSensor(4 * T + 2, 4 * T + 8, SensorDir.RIGHT, 0, true).found ? 1 : 0;
        return down + up + left + right;
      },
    },
  ]);

  it('l\'editor ristampa i loop a ogni modifica: le tile identiche riusano l\'id e gli id non crescono', () => {
    const r = new TileRegistry();
    const t = new TerrainMap(120, 64, r);
    t.stampLoop(40, 50, 8);
    const once = r.all().length;
    for (let i = 0; i < 200; i++) t.stampLoop(40 + (i % 3) * 20, 50, 8);
    expect(r.all().length).toBe(once);
  });
});

describe('Sensori e aggancio al suolo (Milestone 9, punto 1.2)', () => {
  /** Pavimento piatto ovunque, `drop` px sotto i piedi dell'eroe; ritorna se dopo un passo a `v` px per frame è a terra. */
  function staysOnFloor(drop: number, v: number): number {
    const reg = new TileRegistry();
    const t = new TerrainMap(96, 64, reg);
    const surface = BASE + drop;
    const row = Math.floor(surface / T);
    const local = surface - row * T;
    const mask = new Uint8Array(T * T);
    for (let y = local; y < T; y++) for (let x = 0; x < T; x++) mask[y * T + x] = 1;
    const id = local === 0 ? TILE.DIRT_FULL : reg.registerCustomTile(mask, 0);
    for (let tx = 0; tx < t.width; tx++) {
      t.setTile(tx, row, id);
      for (let ty = row + 1; ty < t.height; ty++) t.setTile(tx, ty, TILE.DIRT_FULL);
    }
    const p = new Player(X0, BASE - 19, 'sonic');
    p.grounded = true;
    p.gsp = v;
    p.xsp = v;
    p.step(NO_INPUT, t);
    return p.grounded ? 1 : 0;
  }

  // SPG «Slope Collision»: da Sonic 2 ci si aggancia se la distanza è fra −14 e min(|X Speed| + 4, 14); la velocità
  // conta per la parte intera (byte alto), quindi −3,5 vale 4. Prima il motore usava |velocità a terra| + 5.
  table([
    { regola: 'quasi fermi (0,5): il suolo 4 px sotto si aggancia', spg: 1, misura: () => staysOnFloor(4, 0.5) },
    { regola: 'quasi fermi (0,5): il suolo 5 px sotto no, ci si stacca', spg: 0, misura: () => staysOnFloor(5, 0.5) },
    { regola: 'a 3,5 verso destra: 7 px sì', spg: 1, misura: () => staysOnFloor(7, 3.5) },
    { regola: 'a 3,5 verso destra: 8 px no', spg: 0, misura: () => staysOnFloor(8, 3.5) },
    { regola: 'a 3,5 verso sinistra (parte intera −4): 8 px sì', spg: 1, misura: () => staysOnFloor(8, -3.5) },
    { regola: 'a 3,5 verso sinistra: 9 px no', spg: 0, misura: () => staysOnFloor(9, -3.5) },
    { regola: 'a 12: al massimo 14 px', spg: 1, misura: () => staysOnFloor(14, 12) },
    { regola: 'a 12: 15 px no', spg: 0, misura: () => staysOnFloor(15, 12) },
    {
      // Nella SPG sotto −14 non ci si aggancia ma si resta a terra, perché i sensori di spinta fermano l'eroe contro
      // qualsiasi muro. I nostri fermano solo sui muri cardinali (per non impuntarsi all'ingresso di loop e curve):
      // restando a terra si entrerebbe nei pendii ripidi presi di fronte (provato: 10 Act in drops.test.ts).
      regola: 'il suolo 15 px sopra i piedi: si resta a terra senza agganciarsi',
      spg: 1,
      misura: () => staysOnFloor(-15, 2),
      aperto: 'differenza voluta, ci si stacca: i sensori di spinta fermano solo sui muri cardinali (Milestone 9, punto 1.2)',
    },
  ]);

  /** Eroe sulla retta di `ramp(angle)` (modalità pavimento), `gap` px più in alto; dopo un passo a `gsp` è a terra? */
  function staysOnRamp(angle: number, gap: number, gsp: number): number {
    const { p, t } = onGround(angle, { gsp });
    p.y -= gap;
    p.step(NO_INPUT, t);
    return p.grounded ? 1 : 0;
  }

  /** Muro pieno a destra di X0 (parete) o soffitto pieno sopra BASE; l'eroe ci corre attaccato a `gap` px. */
  function staysOnWall(kind: 'parete' | 'soffitto', gap: number, gsp: number): number {
    const t = new TerrainMap(96, 64, new TileRegistry());
    for (let tx = 0; tx < t.width; tx++) {
      for (let ty = 0; ty < t.height; ty++) {
        if (kind === 'parete' ? tx * T >= X0 : ty * T < BASE) t.setTile(tx, ty, TILE.DIRT_FULL);
      }
    }
    const p = new Player(X0, BASE, 'sonic');
    p.grounded = true;
    p.gsp = gsp;
    if (kind === 'parete') {
      p.angle = 64;
      p.x = X0 - p.heightRadius - gap;
    } else {
      p.angle = 128;
      p.y = BASE + p.heightRadius + gap;
    }
    p.mode = angleToMode(p.angle);
    p.step(NO_INPUT, t);
    return p.grounded ? 1 : 0;
  }

  // La velocità che conta è quella lungo l'asse del sensore: in pendenza |xsp| è minore di |gsp| (a 45° e gsp 6, xsp
  // 4,24: tolleranza 8, non 10); sulla parete conta ysp, sul soffitto xsp.
  table([
    { regola: 'pendenza di 45°, gsp 6: 9 px sopra la retta si resta', spg: 1, misura: () => staysOnRamp(32, 9, 6) },
    { regola: 'pendenza di 45°, gsp 6: 10 px sopra ci si stacca (|xsp| + 4, non |gsp| + 4)', spg: 0, misura: () => staysOnRamp(32, 10, 6) },
    { regola: 'parete, gsp 5 (ysp −5): a 8 px si resta (conta ysp, non xsp)', spg: 1, misura: () => staysOnWall('parete', 8, 5) },
    { regola: 'parete, gsp 5: a 10 px ci si stacca', spg: 0, misura: () => staysOnWall('parete', 10, 5) },
    { regola: 'soffitto, gsp 5 (xsp −5): a 8 px si resta (conta xsp, non ysp)', spg: 1, misura: () => staysOnWall('soffitto', 8, 5) },
    { regola: 'soffitto, gsp 5: a 10 px ci si stacca', spg: 0, misura: () => staysOnWall('soffitto', 10, 5) },
  ]);

  it('portata: un suolo da 16 a 32 px sotto i piedi vale come nessun blocco, a qualsiasi velocità', () => {
    // SPG «Solid Tiles»: le distanze da 16 a 32 (fino alla fine del secondo blocco) contano come «nessun blocco». Il
    // sensore del motore le restituisce trovate, ma ogni soglia che le usa (aggancio fino a 14, atterraggio e muri sotto
    // 0, oggetti fino a 13) le scarta.
    for (let drop = 15; drop <= 32; drop++) for (const v of [0.5, 6, 16, -16]) expect(staysOnFloor(drop, v), `${drop} px a ${v}`).toBe(0);
  });

  it('gli oggetti che camminano seguono il pavimento solo fra −13 e 13 px (SPG, rifiuto della distanza)', () => {
    // Un Motobug arriva a un gradino alto (o profondo) `step` px: lo segue se è entro 13 px, altrimenti resta alla sua
    // altezza (e oltre un vuoto vero non scende).
    const follow = (step: number): boolean => {
      const reg = new TileRegistry();
      const t = new TerrainMap(96, 64, reg);
      const surface = BASE - step;
      const row = Math.floor(surface / T);
      const local = surface - row * T;
      const mask = new Uint8Array(T * T);
      for (let y = local; y < T; y++) for (let x = 0; x < T; x++) mask[y * T + x] = 1;
      const id = local === 0 ? TILE.DIRT_FULL : reg.registerCustomTile(mask, 0);
      for (let tx = 0; tx < t.width; tx++) {
        const r0 = tx < 50 ? BASE / T : row;
        if (tx < 50) t.setTile(tx, r0, TILE.DIRT_FULL);
        else t.setTile(tx, row, id);
        for (let ty = (tx < 50 ? r0 : row) + 1; ty < t.height; ty++) t.setTile(tx, ty, TILE.DIRT_FULL);
      }
      const objs = new LevelObjects();
      const y0 = BASE - 14;
      objs.enemies.push({ x: 46 * T, y: y0, startX: 46 * T, startY: y0, vx: 1, patrolRange: 400, kind: 'motobug', alive: true, phase: 0 });
      const far = new Player(5 * T, 10 * T, 'sonic');
      const state = freshState();
      for (let f = 0; f < 120; f++) objs.update(far, t, state);
      const m = objs.enemies[0];
      return Math.abs(m.y - (y0 - step)) < 0.5;
    };
    expect(follow(13)).toBe(true);
    expect(follow(-13)).toBe(true);
    expect(follow(14)).toBe(false);
    expect(follow(-14)).toBe(false);
  });
});

describe('Knuckles: la scivolata oltre un bordo (Milestone 9, punto 1.3)', () => {
  it('scivolando oltre un bordo si cade come dopo una planata lasciata, senza attaccare, e atterrando ci si ferma', () => {
    // Come Orbinaut Framework (release_glide nella scivolata a terra quando il suolo è oltre 14 px): stato di caduta
    // della planata, velocità orizzontale invariata; i nemici lo colpiscono; atterrando in piano la velocità è 0.
    for (const gsp of [2, 5, -5]) {
      const t = new TerrainMap(96, 64, new TileRegistry());
      const dir = Math.sign(gsp);
      for (let tx = 0; tx < t.width; tx++) {
        // Mensola alta fino al bordo in X0, pavimento 10 tile più in basso oltre il bordo
        const ledge = dir > 0 ? tx * T < X0 : tx * T >= X0;
        for (let ty = ledge ? BASE / T : BASE / T + 10; ty < t.height; ty++) t.setTile(tx, ty, TILE.DIRT_FULL);
      }
      const p = new Player(X0 - dir * 4, BASE - 19, 'knuckles');
      p.grounded = true;
      p.glideSliding = true;
      p.gsp = gsp;
      const hold = { ...NO_INPUT, jumpHeld: true };
      let n = 0;
      while (p.grounded && n < 60) n++, p.step(hold, t);
      expect(p.grounded, `gsp ${gsp}`).toBe(false);
      expect(p.glideSliding, `gsp ${gsp}`).toBe(false);
      expect(p.glideFalling, `gsp ${gsp}`).toBe(true);
      expect(p.isAttacking, `gsp ${gsp}`).toBe(false);
      // La velocità orizzontale resta quella della scivolata, frenata di 0,125 a fotogramma (lasciando la planata in aria
      // invece si riduce a un quarto)
      expect(p.xsp, `gsp ${gsp}`).toBeCloseTo(gsp - dir * 0.125 * n, 6);
      while (!p.grounded && n < 200) n++, p.step(hold, t);
      expect(p.grounded, `gsp ${gsp}`).toBe(true);
      expect(p.y + p.heightRadius, `gsp ${gsp}`).toBeCloseTo(BASE + 10 * T, 0);
      expect(p.gsp, `gsp ${gsp}`).toBe(0);
      expect(p.glideSliding || p.glideFalling || p.gliding, `gsp ${gsp}`).toBe(false);
    }
  });

  it('scivolata oltre un bordo: il salto premuto subito dopo non fa saltare (niente tempo di coyote) né planare', () => {
    const t = new TerrainMap(96, 64, new TileRegistry());
    for (let tx = 0; tx < t.width; tx++) {
      for (let ty = tx * T < X0 ? BASE / T : BASE / T + 10; ty < t.height; ty++) t.setTile(tx, ty, TILE.DIRT_FULL);
    }
    const p = new Player(X0 - 4, BASE - 19, 'knuckles');
    p.grounded = true;
    p.glideSliding = true;
    p.gsp = 5;
    let n = 0;
    while (p.grounded && n < 60) n++, p.step({ ...NO_INPUT, jumpHeld: true }, t);
    expect(p.grounded).toBe(false);
    for (let f = 0; f < 6; f++) {
      const press = f % 2 === 0;
      p.step({ ...NO_INPUT, jumpPressed: press, jumpHeld: press }, t);
      expect(p.ysp, `fotogramma ${f}`).toBeGreaterThan(0);
      expect(p.gliding || p.jumping, `fotogramma ${f}`).toBe(false);
    }
  });
});

describe('Tails: spinta del volo e trasporto (Milestone 9, punto 1.4)', () => {
  /** Tails in volo nel cielo vuoto, con velocità verticale `ysp`; `presses` sono i fotogrammi in cui preme il salto. */
  function flight(ysp: number, presses: number[], frames: number, set?: (p: Player) => void): number[] {
    const { p, t } = inAir(0, ysp, { character: 'tails' });
    p.flying = true;
    p.flyTimer = PHYS.TAILS_FLY_FRAMES;
    set?.(p);
    const out: number[] = [];
    for (let f = 0; f < frames; f++) {
      const press = presses.includes(f);
      p.step({ ...NO_INPUT, jumpPressed: press, jumpHeld: press }, t);
      out.push(p.ysp);
    }
    return out;
  }

  // Orbinaut Framework (ascend_timer fino a 31): una pressione spinge al più 30 fotogrammi, anche se la salita non ha
  // ancora superato 1; la SPG non lo dice. Da 4 si scende così a 4 − 30 × 0,125 = 0,25, poi torna la gravità del volo.
  table([
    { regola: 'una pressione spinge al più 30 fotogrammi: da 4 si arriva a 0,25', spg: 0.25, misura: () => Math.min(...flight(4, [0], 60)) },
    { regola: 'premere ancora durante la spinta non la allunga', spg: 0.25, misura: () => Math.min(...flight(4, [0, 10, 20], 60)) },
    { regola: 'finita la spinta torna la gravità 0,03125', spg: 0.25 + 0.03125, misura: () => flight(4, [0], 31)[30] },
    { regola: 'da ferma la spinta finisce appena la salita supera 1, come prima (9 fotogrammi: −1,125)', spg: -1.125, misura: () => Math.min(...flight(0, [0], 20)) },
    {
      regola: 'sott\'acqua chi porta qualcuno non spinge',
      spg: 0.03125 * 5,
      misura: () => flight(0, [0], 5, (p) => ((p.underwater = true), (p.carryingPartner = true)))[4],
    },
  ]);

  /** Sonic in aria a (300, 200) e Tails in volo con il centro spostato di (dx, dy) da lui. */
  function pair(dx: number, dy: number): { sonic: Player; sk: TailsSidekick; t: TerrainMap } {
    const t = new TerrainMap(60, 40);
    const sonic = new Player(300, 200, 'sonic');
    sonic.grounded = false;
    sonic.jumping = true;
    sonic.ysp = 1;
    const sk = new TailsSidekick(300, 200);
    sk.player.x = 300 - dx;
    sk.player.y = 200 - dy;
    sk.player.grounded = false;
    sk.player.flying = true;
    sk.player.flyTimer = PHYS.TAILS_FLY_FRAMES;
    return { sonic, sk, t };
  }

  it('Tails in volo prende chi gli arriva sotto i piedi: fra 32 e 48 px sotto, a meno di 16 di lato (S3K)', () => {
    const caught = (dx: number, dy: number) => {
      const { sonic, sk, t } = pair(dx, dy);
      sk.step(sonic, NO_INPUT, t, false);
      return sk.carryingLeader;
    };
    for (const [dx, dy] of [[0, 32], [0, 47], [15, 40], [-15, 40]]) expect(caught(dx, dy), `${dx}, ${dy}`).toBe(true);
    for (const [dx, dy] of [[0, 31], [0, 48], [16, 40], [-16, 40]]) expect(caught(dx, dy), `${dx}, ${dy}`).toBe(false);
  });

  it('portando Sonic Tails vola con la fisica del volo: gravità 0,03125, spinta, velocità massima dell\'aria', () => {
    const { sonic, sk, t } = pair(0, 40);
    sk.step(sonic, NO_INPUT, t, false);
    expect(sk.carryingLeader).toBe(true);
    sk.player.ysp = 0;
    sk.step(sonic, NO_INPUT, t, false);
    expect(sk.player.ysp).toBeCloseTo(0.03125, 6);
    expect(sonic.ysp).toBeCloseTo(0.03125, 6);
    // Spinta: una pressione porta la velocità verticale a −1 (8 fotogrammi da 0)
    let minYsp = 0;
    for (let f = 0; f < 20; f++) {
      const press = f === 0;
      sk.step(sonic, { ...NO_INPUT, jumpPressed: press, jumpHeld: press }, t, false);
      minYsp = Math.min(minYsp, sk.player.ysp);
    }
    expect(minYsp).toBeLessThan(-0.99);
    expect(minYsp).toBeGreaterThan(-1.2);
    // A destra si arriva alla velocità massima dell'aria (6), non più a 2,8
    for (let f = 0; f < 120; f++) {
      sk.step(sonic, { ...NO_INPUT, right: true, jumpPressed: f % 20 === 0, jumpHeld: f % 20 === 0 }, t, false);
    }
    expect(sk.carryingLeader).toBe(true);
    expect(sk.player.xsp).toBeCloseTo(PHYS.TOP, 6);
    expect(sonic.xsp).toBeCloseTo(PHYS.TOP, 6);
  });

  it('chiamato con Su + Salto, Tails ferma la caduta e porta la salita al più a −1; tiene la velocità orizzontale', () => {
    // Il fotogramma della presa Tails vola già: alla velocità data si aggiunge la gravità del volo
    for (const [ysp, expected] of [[6, 0], [-0.5, -0.5], [-6, -1]] as const) {
      const { sonic, sk, t } = pair(200, 200);
      sonic.ysp = ysp;
      sonic.xsp = 7;
      sk.step(sonic, { ...NO_INPUT, up: true, jumpPressed: true, jumpHeld: true }, t, false);
      expect(sk.carryingLeader).toBe(true);
      expect(sk.player.ysp, String(ysp)).toBeCloseTo(expected + PHYS.TAILS_FLY_GRV, 6);
      expect(sk.player.xsp).toBe(7);
      expect(sk.player.flyTimer).toBe(PHYS.TAILS_FLY_FRAMES - 1);
    }
  });

  it('saltando via (Giù + Salto) Sonic ha −4 e ±2 nella direzione tenuta; Tails lo riprende solo dopo 18 fotogrammi', () => {
    const { sonic, sk, t } = pair(0, 40);
    sk.step(sonic, NO_INPUT, t, false);
    expect(sk.carryingLeader).toBe(true);
    sk.step(sonic, { ...NO_INPUT, down: true, right: true, jumpPressed: true, jumpHeld: true }, t, false);
    expect(sk.carryingLeader).toBe(false);
    expect(sonic.ysp).toBe(PHYS.JMP_RELEASE);
    expect(sonic.xsp).toBe(2);
    expect(sonic.jumping).toBe(true);
    // Rimesso subito sotto i piedi di Tails: non lo prende finché non passano 18 fotogrammi
    let firstCatch = -1;
    for (let f = 1; f <= 30 && firstCatch < 0; f++) {
      sonic.x = sk.player.x;
      sonic.y = sk.player.y + 40;
      sk.player.flying = true;
      sk.player.grounded = false;
      sk.step(sonic, NO_INPUT, t, false);
      if (sk.carryingLeader) firstCatch = f;
    }
    expect(firstCatch).toBe(18);
  });

  /** Tails in volo che ha appena preso Sonic: Sonic arriva 33 px sotto Tails e la presa lo porta alle mani, in (x, y). */
  function carrying(t: TerrainMap, x: number, y: number): { sonic: Player; sk: TailsSidekick } {
    const sonic = new Player(x, y + 2, 'sonic');
    sonic.grounded = false;
    sonic.jumping = true;
    const sk = new TailsSidekick(x, y);
    sk.player.x = x;
    sk.player.y = y - 31;
    sk.player.grounded = false;
    sk.player.flying = true;
    sk.player.flyTimer = PHYS.TAILS_FLY_FRAMES;
    sk.step(sonic, NO_INPUT, t, false);
    expect(sk.carryingLeader).toBe(true);
    expect(sonic.y).toBe(y);
    return { sonic, sk };
  }
  /** Un passo di gioco dei due: Sonic (portato non si muove da sé), poi Tails. */
  function both(sonic: Player, sk: TailsSidekick, t: TerrainMap, input: InputState): void {
    sonic.step(input, t);
    sk.step(sonic, input, t, false);
  }

  it('portato contro un muro basso o più sottile del passo, Sonic non ci entra né lo attraversa e Tails lo lascia', () => {
    // Il muro arriva 12 px sopra i piedi di Sonic (7 sotto il centro), Tails vola a destra a 6 e spinge: prima solo il
    // centro di Sonic guardava i muri, e i piedi li attraversavano
    for (const kind of ['solid', 'lrb_only'] as const) {
      for (const w of [2, 6, 16]) {
        for (let phase = 0; phase < 16; phase++) {
          const reg = new TileRegistry();
          const t = new TerrainMap(96, 64, reg);
          const mask = new Uint8Array(T * T);
          for (let y = 0; y < T; y++) for (let x = 0; x < w; x++) mask[y * T + x] = 1;
          const id = reg.registerCustomTile(mask, 0, 'checkered_wall', false, true, kind);
          for (let ty = 20; ty < 64; ty++) t.setTile(40, ty, id);
          const wallX = 40 * T;
          const top = 20 * T;
          const { sonic, sk } = carrying(t, wallX - 14 - phase, top - 7);
          sk.player.xsp = 6;
          let inside = 0;
          // Fino al fotogramma in cui Tails lo lascia: dopo si muove da solo, con la sua fisica
          for (let f = 0; f < 30 && sk.carryingLeader; f++) {
            const press = f === 0;
            both(sonic, sk, t, { ...NO_INPUT, right: true, jumpPressed: press, jumpHeld: press });
            const overlapX = sonic.x + sonic.widthRadius > wallX + 1 && sonic.x - sonic.widthRadius < wallX + w - 1;
            if (overlapX && sonic.y + sonic.heightRadius > top + 1) inside++;
          }
          const what = `${kind}, ${w} px, ${phase}`;
          expect(inside, what).toBe(0);
          expect(sonic.x, what).toBeLessThan(wallX);
          expect(sk.carryingLeader, what).toBe(false);
        }
      }
    }
  });

  it('portato giù in un blocco lrb_only, Sonic lo attraversa come da solo, senza spinte di lato, e si posa sotto', () => {
    const t = new TerrainMap(96, 64, new TileRegistry());
    const lrb = new TileRegistry().registerCustomTile(new Uint8Array(T * T).fill(1), 0, 'checkered_wall', false, true, 'lrb_only');
    for (let tx = 30; tx <= 50; tx++) {
      for (let ty = 20; ty <= 30; ty++) t.setTile(tx, ty, lrb);
      t.setTile(tx, 40, TILE.DIRT_FULL);
    }
    const x0 = 40 * T + 8;
    const { sonic, sk } = carrying(t, x0, 20 * T - 30);
    sk.player.ysp = 2;
    for (let f = 0; f < 200 && sk.carryingLeader; f++) {
      both(sonic, sk, t, NO_INPUT);
      expect(sonic.x, `fotogramma ${f}`).toBe(x0);
    }
    expect(sk.carryingLeader).toBe(false);
    expect(sonic.grounded).toBe(true);
    expect(sonic.y + sonic.heightRadius).toBe(40 * T);
  });

  it('Su + Salto non chiama Tails se sopra Sonic non c\'è posto per lui (46 px sopra il centro)', () => {
    const called = (gap: number) => {
      const t = new TerrainMap(60, 40);
      for (let tx = 0; tx < 60; tx++) t.setTile(tx, 10, TILE.DIRT_FULL);
      const sonic = new Player(300, 11 * T + gap, 'sonic');
      sonic.grounded = false;
      sonic.jumping = true;
      const sk = new TailsSidekick(100, 30 * T);
      sk.step(sonic, { ...NO_INPUT, up: true, jumpPressed: true, jumpHeld: true }, t, false);
      return sk.carryingLeader;
    };
    expect(called(30)).toBe(false);
    expect(called(45)).toBe(false);
    expect(called(46)).toBe(true);
  });

  it('lasciato in altro modo (atterrando), Sonic non viene ripreso per 60 fotogrammi', () => {
    const t = new TerrainMap(60, 40);
    for (let tx = 0; tx < 60; tx++) t.setTile(tx, 20, TILE.DIRT_FULL);
    const { sonic, sk } = carrying(t, 300, 20 * T - 19 - 6);
    sk.player.ysp = 1;
    for (let f = 0; f < 30 && sk.carryingLeader; f++) both(sonic, sk, t, NO_INPUT);
    expect(sk.carryingLeader).toBe(false);
    expect(sonic.grounded).toBe(true);
    let firstCatch = -1;
    for (let f = 1; f <= 80 && firstCatch < 0; f++) {
      sk.player.x = 300;
      sk.player.y = 100;
      sk.player.flying = true;
      sk.player.grounded = false;
      sonic.x = 300;
      sonic.y = 140;
      sonic.grounded = false;
      sk.step(sonic, NO_INPUT, t, false);
      if (sk.carryingLeader) firstCatch = f;
    }
    expect(firstCatch).toBe(60);
  });

  it('saltando via in acqua Sonic ha −2; senza direzione tiene la velocità orizzontale del volo', () => {
    const jumpOff = { ...NO_INPUT, down: true, jumpPressed: true, jumpHeld: true };
    {
      const { sonic, sk, t } = pair(0, 40);
      sk.step(sonic, NO_INPUT, t, false);
      sonic.underwater = true;
      sk.step(sonic, jumpOff, t, false);
      expect(sonic.ysp).toBe(PHYS.UNDERWATER_JMP_RELEASE);
    }
    {
      const { sonic, sk, t } = pair(0, 40);
      sk.step(sonic, NO_INPUT, t, false);
      sk.player.xsp = 3.5;
      sk.step(sonic, NO_INPUT, t, false);
      const before = sonic.xsp;
      expect(before).toBeCloseTo(3.5, 6);
      sk.step(sonic, jumpOff, t, false);
      expect(sonic.xsp).toBe(before);
      expect(sonic.ysp).toBe(PHYS.JMP_RELEASE);
    }
  });

  it('stanco, Tails che porta Sonic non spinge più: scende con la gravità del volo', () => {
    const { sonic, sk, t } = pair(0, 40);
    sk.step(sonic, NO_INPUT, t, false);
    sk.player.flyTimer = 1;
    sk.player.ysp = 0;
    sk.step(sonic, NO_INPUT, t, false);
    expect(sk.player.flyTired).toBe(true);
    for (let f = 1; f <= 20; f++) {
      const press = f % 5 === 0;
      sk.step(sonic, { ...NO_INPUT, jumpPressed: press, jumpHeld: press }, t, false);
      expect(sk.player.ysp).toBeCloseTo((f + 1) * PHYS.TAILS_FLY_GRV, 6);
    }
    expect(sk.carryingLeader).toBe(true);
  });

  it('la spinta del volo non resta accesa dopo l\'atterraggio', () => {
    const t = new TerrainMap(64, 64);
    for (let tx = 0; tx < 64; tx++) t.setTile(tx, 30, TILE.DIRT_FULL);
    const p = new Player(300, 30 * T - 15 - 8, 'tails');
    p.grounded = false;
    p.flying = true;
    p.flyTimer = PHYS.TAILS_FLY_FRAMES;
    p.ysp = 3;
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    expect(p.flyLift).toBe(true);
    for (let f = 0; f < 10 && !p.grounded; f++) p.step(NO_INPUT, t);
    expect(p.grounded).toBe(true);
    p.step(NO_INPUT, t);
    expect(p.flyLift).toBe(false);
    expect(p.flyLiftFrames).toBe(0);
  });
});

describe('Insta-Shield e volo di Tails contro nemici, monitor e proiettili (Milestone 9, punto 1.5)', () => {
  /** Sonic in palla in aria, in (x, y), con l'Insta-Shield acceso o no. */
  function spinning(x: number, y: number, shield: boolean): Player {
    const p = new Player(x, y, 'sonic');
    p.grounded = false;
    p.jumping = true;
    p.rolling = true;
    p.widthRadius = 7;
    p.heightRadius = 14;
    if (shield) p.instaShieldTimer = 10;
    return p;
  }
  /** Tails in volo in (x, y). */
  function flyingTails(x: number, y: number): Player {
    const p = new Player(x, y, 'tails');
    p.grounded = false;
    p.flying = true;
    p.flyTimer = PHYS.TAILS_FLY_FRAMES;
    return p;
  }
  /** Un Motobug fermo in (300, EY), appoggiato al pavimento (il suo sensore è 14 px sotto il centro). */
  const EY = 26 * T - 14;
  /** Restituisce se il Motobug è ancora vivo dopo un aggiornamento degli oggetti con `p`. */
  function motobugSurvives(p: Player): boolean {
    const t = new TerrainMap(60, 40);
    for (let tx = 0; tx < 60; tx++) t.setTile(tx, 26, TILE.DIRT_FULL);
    const objects = new LevelObjects();
    objects.enemies.push({ x: 300, y: EY, startX: 300, startY: EY, vx: 0, patrolRange: 0, kind: 'motobug', alive: true, phase: 0 });
    objects.update(p, t, freshState());
    expect(objects.enemies[0].y).toBe(EY);
    return objects.enemies[0].alive;
  }

  // La SPG: con l'Insta-Shield la scatola dell'eroe diventa di raggio 24; senza, 8 per il raggio d'altezza − 3. Gli
  // oggetti aggiungono la differenza alla loro prova (prima 10 o 12 px, a mano in ogni oggetto).
  table([
    { regola: 'Insta-Shield: in orizzontale la scatola cresce di 24 − 8 = 16 px', spg: 16, misura: () => spinning(0, 0, true).attackReachX },
    { regola: 'Insta-Shield: in verticale, in palla, di 24 − (14 − 3) = 13 px', spg: 13, misura: () => spinning(0, 0, true).attackReachY },
    {
      regola: 'Insta-Shield: in verticale, in piedi, di 24 − (19 − 3) = 8 px',
      spg: 8,
      misura: () => {
        const p = new Player(0, 0, 'sonic');
        p.instaShieldTimer = 10;
        return p.attackReachY;
      },
    },
    { regola: 'senza Insta-Shield la scatola non cresce', spg: 0, misura: () => spinning(0, 0, false).attackReachX + spinning(0, 0, false).attackReachY },
  ]);

  it('con l\'Insta-Shield un Motobug si abbatte fino a 16 px oltre il contatto di lato e 13 sopra, non oltre', () => {
    // Contatto con il Motobug: |dx| < raggio + 15, |dy| < raggio d'altezza + 13
    const side = 7 + 15 + 16;
    expect(motobugSurvives(spinning(300 + side - 1, EY, true))).toBe(false);
    expect(motobugSurvives(spinning(300 - side + 1, EY, true))).toBe(false);
    expect(motobugSurvives(spinning(300 + side, EY, true))).toBe(true);
    expect(motobugSurvives(spinning(300 + side - 1, EY, false))).toBe(true);
    const above = 14 + 13 + 13;
    expect(motobugSurvives(spinning(300, EY - above + 1, true))).toBe(false);
    expect(motobugSurvives(spinning(300, EY - above, true))).toBe(true);
  });

  it('con l\'Insta-Shield un monitor si rompe fino a 16 px oltre il contatto, e un proiettile si ferma nella scatola grande', () => {
    const t = new TerrainMap(60, 40);
    const broken = (dx: number) => {
      const objects = new LevelObjects();
      objects.monitors.push({ x: 300, y: 400, kind: 'ring', broken: false });
      objects.update(spinning(300 + dx, 400 - 15, true), t, freshState());
      return objects.monitors[0].broken;
    };
    expect(broken(7 + 14 + 16 - 1)).toBe(true);
    expect(broken(7 + 14 + 16)).toBe(false);
    const stopped = (dx: number) => {
      const objects = new LevelObjects();
      objects.projectiles.push({ x: 300 + dx, y: 300, vx: 0, vy: 0, life: 30, radius: 6 });
      const p = spinning(300, 300, true);
      objects.update(p, t, freshState());
      return objects.projectiles[0]?.deflected === true && !p.hurt;
    };
    expect(stopped(7 + 6 + 16 - 1)).toBe(true);
    expect(stopped(7 + 6 + 16 + 1)).toBe(false);
  });

  it('lasciando la liana la mossa dello scudo torna disponibile, come dopo ogni salto (Milestone 9, blocco 5)', () => {
    const t = new TerrainMap(60, 40);
    const p = spinning(300, 200, false);
    p.shieldUsed = true;
    p.attachToVine(3, 0);
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    expect(p.vineHold).toBeNull();
    expect(p.shieldUsed).toBe(false);
    expect(p.instaShieldTimer).toBe(0);
    // la pressione dopo è l'Insta-Shield
    p.step(NO_INPUT, t);
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    expect(p.instaShieldTimer).toBeGreaterThan(0);
  });

  it('un colpo fermato rimbalza via dall\'eroe a 8 px per frame e non ferisce più; quello che ferisce sparisce (Milestone 9, blocco 5)', () => {
    const t = new TerrainMap(60, 40);
    const shot = (dx: number, dy: number) => ({ x: 300 + dx, y: 300 + dy, vx: -2, vy: 0, gravity: 0.2, homing: 0.1, life: 200, radius: 6 });
    const objects = new LevelObjects();
    objects.projectiles.push(shot(12, 0));
    const p = spinning(300, 300, true);
    objects.update(p, t, freshState());
    const pr = objects.projectiles[0];
    // via dall'eroe: verso destra, con la sola velocità del rimbalzo
    expect(Math.hypot(pr.vx, pr.vy)).toBeCloseTo(DEFLECT_SPEED, 9);
    expect(pr.vx).toBeGreaterThan(7.9);
    const { x, y, vx, vy } = pr;
    // né gravità né inseguimento lo riportano indietro, e un altro eroe sulla sua strada non si fa male
    p.instaShieldTimer = 0;
    p.x = x + vx * 5;
    p.y = y;
    for (let f = 0; f < 10; f++) objects.update(p, t, freshState());
    expect(pr.x).toBeCloseTo(x + vx * 10, 6);
    expect(pr.y).toBeCloseTo(y + vy * 10, 6);
    expect(p.hurt).toBe(false);
    for (let f = 0; f < DEFLECT_FRAMES; f++) objects.update(p, t, freshState());
    expect(objects.projectiles).toHaveLength(0);

    // esattamente sull'eroe: va in su
    objects.projectiles.push({ x: 300, y: 300, vx: 0, vy: 0, life: 30 });
    objects.update(spinning(300, 300, true), t, freshState());
    expect(objects.projectiles[0]).toMatchObject({ deflected: true, vx: 0, vy: -DEFLECT_SPEED });
    objects.projectiles.length = 0;

    // senza niente che lo fermi: ferisce e sparisce
    objects.projectiles.push(shot(8, 0));
    const hit = spinning(300, 300, false);
    objects.update(hit, t, freshState());
    expect(hit.hurt).toBe(true);
    expect(objects.projectiles).toHaveLength(0);
  });

  it('con l\'Insta-Shield un boss a cerchio si colpisce fino a 16 px oltre il contatto di lato e 13 sopra (Milestone 9, blocco 5)', () => {
    const t = new TerrainMap(200, 40);
    const hits = (kind: 'eggmobile_flame' | 'eggmobile_laser', reach: number, dx: number, dy: number, shield: boolean) => {
      const boss: BossObj = {
        name: 'PROVA', kind, x: 1600, y: 200, homeX: 1600, homeY: 200, arenaMinX: 1400, arenaMaxX: 1824, triggerX: 1500,
        hp: 8, maxHp: 8, spikeCount: 0, spikeOrbitAngle: 0, state: 'sleeping', hurtTimer: 0, attackTimer: 0, defeatTimer: 0,
      } as unknown as BossObj;
      resetBoss(boss);
      boss.state = 'active';
      const objects = new LevelObjects();
      objects.boss = boss;
      // un passo per sapere dove il boss si muove, poi l'eroe alla distanza voluta dalla sua posizione nuova
      const probe = structuredClone(boss);
      const other = new LevelObjects();
      other.boss = probe;
      other.update(spinning(1600 + 150, 100, false), t, freshState());
      const p = spinning(probe.x + Math.sign(dx) * (reach + Math.abs(dx)), probe.y + Math.sign(dy) * (reach + Math.abs(dy)), shield);
      if (dx === 0) p.x = probe.x;
      if (dy === 0) p.y = probe.y;
      objects.update(p, t, freshState());
      return boss.hp < 8;
    };
    // Contatto senza Insta-Shield: raggio 32 (o 30) + 7
    for (const [kind, reach] of [['eggmobile_flame', 39], ['eggmobile_laser', 39]] as const) {
      expect(hits(kind, reach, 14, 0, true), `${kind} di lato`).toBe(true);
      expect(hits(kind, reach, 18, 0, true), `${kind} di lato, oltre`).toBe(false);
      expect(hits(kind, reach, 0, -11, true), `${kind} sopra`).toBe(true);
      expect(hits(kind, reach, 0, -15, true), `${kind} sopra, oltre`).toBe(false);
      expect(hits(kind, reach, 2, 0, false), `${kind} senza`).toBe(false);
    }
  });

  it('con l\'Insta-Shield un nemico dei plugin si abbatte fino a 16 px oltre il contatto; uno corazzato non ferisce', () => {
    const create = (armored: boolean) => (x: number, y: number) => ({ x, y, vx: 0, vy: 0, alive: true, armored, data: {} });
    registerBadnikPlugin({ kind: 'prova_punto_15', label: 'Prova', hitboxRadius: 8, create: create(false), step: () => {} });
    registerBadnikPlugin({ kind: 'prova_punto_15_corazzato', label: 'Prova', hitboxRadius: 8, create: create(true), step: () => {} });
    try {
      const t = new TerrainMap(60, 40);
      const after = (kind: string, p: Player) => {
        const objects = new LevelObjects();
        const b = objects.addPluginBadnik(kind, 300, 300);
        objects.update(new Player(3000, 300, 'sonic'), t, freshState());
        objects.update(p, t, freshState());
        return b.inst!;
      };
      // Contatto con un nemico dei plugin: |dx| < raggio + 8, |dy| < raggio d'altezza + 8
      const side = 7 + 8 + 16;
      expect(after('prova_punto_15', spinning(300 + side - 1, 300, true)).alive).toBe(false);
      expect(after('prova_punto_15', spinning(300 + side, 300, true)).alive).toBe(true);
      const above = 14 + 8 + 13;
      expect(after('prova_punto_15', spinning(300, 300 - above + 1, true)).alive).toBe(false);
      expect(after('prova_punto_15', spinning(300, 300 - above, true)).alive).toBe(true);
      // Un corazzato non si abbatte, ma a contatto durante l'Insta-Shield non ferisce: l'eroe è invincibile (SPG)
      for (const shield of [true, false]) {
        const p = spinning(304, 300, shield);
        expect(after('prova_punto_15_corazzato', p).alive).toBe(true);
        expect(p.hurt, `Insta-Shield ${shield}`).toBe(!shield);
      }
    } finally {
      clearCustomPlugins();
    }
  });

  it('Tails in volo abbatte il nemico e ferma il proiettile che lo toccano da sopra, in 90°; di lato lo feriscono', () => {
    // Da sopra, a 45° o più in alto: il nemico cade e Tails non si fa male
    for (const [dx, dy] of [[0, -20], [10, -10], [-10, -10], [12, -12]]) {
      const p = flyingTails(300 - dx, EY - dy);
      expect(motobugSurvives(p), `${dx}, ${dy}`).toBe(false);
      expect(p.hurt, `${dx}, ${dy}`).toBe(false);
    }
    // Di lato, sopra il centro ma fuori dallo spicchio, o da sotto: Tails si fa male
    // (A 13, −12 e alla stessa altezza del centro è fuori dallo spicchio)
    for (const [dx, dy] of [[16, -8], [-16, -8], [13, -12], [10, 0], [0, 10]]) {
      const p = flyingTails(300 - dx, EY - dy);
      expect(motobugSurvives(p), `${dx}, ${dy}`).toBe(true);
      expect(p.hurt, `${dx}, ${dy}`).toBe(true);
    }
    const t = new TerrainMap(60, 40);
    const projectile = (dx: number, dy: number) => {
      const objects = new LevelObjects();
      objects.projectiles.push({ x: 300 + dx, y: 300 + dy, vx: 0, vy: 0, life: 30, radius: 6 });
      const p = flyingTails(300, 300);
      objects.update(p, t, freshState());
      return p.hurt;
    };
    expect(projectile(0, -12)).toBe(false);
    expect(projectile(8, -10)).toBe(false);
    expect(projectile(12, -4)).toBe(true);
  });
});
