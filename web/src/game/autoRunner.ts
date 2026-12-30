/**
 * Il giocatore automatico comune a test ed editor (Milestone 8, punto 9): tiene destra, salta i monitor, riprova dove
 * si blocca. Prima stava in `tests/kit.ts`; ora l'editor lo usa per disegnare la strada percorsa. Nessun DOM.
 */
import { type CharacterId, type InputState, Player } from '../engine/player';
import type { LevelData } from './levelEmeraldCoast';
import { StageSim, type StageState } from './stageSim';

/** Nessun tasto premuto. */
export const NO_INPUT: InputState = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };

/** Stato di una partita per i test di oggetti e gimmick: anelli a scelta, rinascita in (respawnX, respawnY). */
export function freshState(rings = 20, respawnX = 64, respawnY = 390): StageState {
  return { score: 0, rings, lives: 3, nextLifeRings: 100, timeFrames: 0, respawnX, respawnY, actClear: false };
}

/** Prima riga non vuota della colonna `tx` (strato A), cercando da `from` in giù; l'altezza del livello se non c'è. */
export function firstSolid(level: LevelData, tx: number, from = 0): number {
  let ty = from;
  while (ty < level.terrain.height && level.terrain.getTileDefAt(tx, ty, 0).kind === 'empty') ty++;
  return ty;
}

export interface BotOptions {
  character?: CharacterId;
  /** Fotogrammi fermi prima di partire: i gimmick a tempo trovano l'eroe in un altro momento. */
  delay?: number;
  /** Punto di partenza (anche punto di rinascita); se manca, la partenza dell'Act. */
  from?: { x: number; y: number };
  /** Arrivo esplicito. Altrimenti si cerca l'arena del boss, il fine Act o il bordo di una mappa senza obiettivi. */
  until?: (p: Player) => boolean;
  maxFrames?: number;
  /** Dopo tante morti il giro si ferma. */
  maxDeaths?: number;
  /** Tentativi falliti prima di saltare avanti di 256 px (Infinity: mai, ritenta finché il tempo lo permette). */
  warpAfter?: number;
  /** Niente lo colpisce: prova la geometria del livello. */
  invulnerable?: boolean;
  /** Salta i monitor che ha davanti (di serie sì); se no ci sbatte contro e li rompe con lo spindash. */
  jumpMonitors?: boolean;
  /** Anelli tenuti fissi a ogni fotogramma (e alla rinascita). */
  rings?: number;
  /** Prima di ogni passo, per le misure del test. */
  beforeStep?: (sim: StageSim, f: number) => void;
  /** Dopo ogni passo (prima di un'eventuale rinascita). */
  afterStep?: (sim: StageSim, f: number) => void;
}

export interface BotRun {
  sim: StageSim;
  reached: boolean;
  /** Fotogramma dell'arrivo, o dell'ultimo giocato. */
  frames: number;
  deaths: number;
  /** Salti avanti di 256 px dopo otto tentativi falliti. */
  warps: number;
  /** Dove si è bloccato e ha dovuto riprovare. */
  stalls: number[];
}

/**
 * Il giocatore automatico dei test: tiene destra, salta i monitor che ha davanti, si stacca dalle liane quando oscillano
 * in avanti; salta solo da terra (non vola e non plana). Se resta fermo 45 fotogrammi prova a turno lo spindash, il
 * salto e una rincorsa all'indietro; dopo otto tentativi (`warpAfter`) salta avanti di 256 px (e lo conta). Se la strada lo
 * riporta indietro di due schermi (uno scivolo verso un pozzo) non è un blocco: per tre volte riparte da lì come se niente
 * fosse, poi ricomincia solo il conto dei tentativi, così un giro senza uscita si vede dai blocchi. Gli anelli non finiscono;
 * se muore (cadendo, schiacciato, o colpito senza anelli) rinasce al segnapunti e lo conta.
 */
export function runBot(level: LevelData, options: BotOptions = {}): BotRun {
  const o = level.objects;
  const rings = options.rings ?? 50;
  const sx = options.from?.x ?? level.spawnX;
  const sy = options.from?.y ?? level.spawnY;
  const p = new Player(sx, sy, options.character ?? 'sonic');
  const sim = new StageSim({ level, player: p, state: { ...freshState(rings, sx, sy) } });
  const rightEdge = level.terrain.pixelWidth - 16; // limite del centro dell'eroe in Player.step
  const until = options.until ?? ((q: Player) => {
    if (o.boss) return q.x >= o.boss.triggerX;
    if (o.signpost || o.capsule) return sim.state.actClear;
    return q.x >= rightEdge;
  });
  const maxFrames = options.maxFrames ?? 20000;
  const maxDeaths = options.maxDeaths ?? 5;
  const warpAfter = options.warpAfter ?? 8;
  const run: BotRun = { sim, reached: false, frames: 0, deaths: 0, warps: 0, stalls: [] };
  const script: InputState[] = Array.from({ length: options.delay ?? 0 }, () => ({ ...NO_INPUT }));
  const NO = NO_INPUT;
  let bestX = p.x;
  let stuck = 0;
  let attempt = 0;
  let carriedBack = 0; // tentativi già fatti l'ultima volta che era due schermi indietro
  let freshStarts = 3; // volte in cui, riportato indietro, può ripartire da capo
  for (let f = 0; f < maxFrames && run.deaths <= maxDeaths; f++) {
    run.frames = f;
    if (options.invulnerable) p.invulnTimer = Math.max(p.invulnTimer, 2);
    sim.state.rings = rings;
    let inp: InputState = { ...NO, right: true };
    if (script.length > 0) {
      inp = script.shift()!;
      if (inp.jumpPressed && !p.grounded) inp = { ...inp, jumpPressed: false };
    } else if (p.vineHold) {
      inp = { ...NO, right: true, jumpPressed: p.vineHold.vx > 2.4, jumpHeld: true };
    } else if (
      // Un monitor davanti si salta; se il salto non basta (Knuckles salta più basso) si passa ai tentativi qui sotto
      options.jumpMonitors !== false &&
      p.grounded &&
      stuck <= 45 &&
      o.monitors.some((m) => !m.broken && m.x - p.x > 8 && m.x - p.x < 20 + Math.abs(p.gsp) * 6 && Math.abs(m.y - (p.y + p.heightRadius)) < 12)
    ) {
      inp = { ...NO, right: true, jumpPressed: true, jumpHeld: true };
      for (let i = 0; i < 24; i++) script.push({ ...NO, right: true, jumpHeld: true });
    }
    options.beforeStep?.(sim, f);
    sim.step(inp);
    options.afterStep?.(sim, f);
    if (p.dead) {
      run.deaths++;
      sim.respawn(rings);
    } else if (until(p)) {
      run.reached = true;
      break;
    }
    if (bestX - p.x > 848 && !p.dead) {
      carriedBack = run.stalls.length;
      if (freshStarts > 0) {
        freshStarts--;
        bestX = p.x;
        stuck = attempt = 0;
      }
    }
    if (p.x > bestX + 4) {
      bestX = p.x;
      stuck = 0;
      attempt = 0;
    } else if (attempt >= warpAfter && run.stalls.length - carriedBack >= warpAfter && p.grounded && bestX < rightEdge) {
      const nx = Math.min(bestX + 256, rightEdge);
      p.x = nx;
      p.y = firstSolid(level, Math.floor(nx / 16)) * 16 - p.heightRadius - 1;
      p.xsp = p.ysp = p.gsp = 0;
      bestX = nx;
      attempt = stuck = 0;
      run.warps++;
    } else if (++stuck > 45 && script.length === 0 && p.grounded) {
      stuck = 0;
      attempt++;
      run.stalls.push(Math.round(p.x));
      if (attempt % 3 === 0) {
        for (let i = 0; i < 50; i++) script.push({ ...NO, left: true });
        for (let i = 0; i < 20; i++) script.push({ ...NO });
      } else if (attempt % 3 === 1) {
        script.push({ ...NO, right: true });
        for (let i = 0; i < 4; i++) script.push({ ...NO, down: true });
        for (let r = 0; r < 4; r++) {
          script.push({ ...NO, down: true, jumpPressed: true, jumpHeld: true });
          script.push({ ...NO, down: true }, { ...NO, down: true });
        }
      } else {
        script.push({ ...NO, right: true, jumpPressed: true, jumpHeld: true });
        for (let i = 0; i < 40; i++) script.push({ ...NO, right: true, jumpHeld: true });
      }
    }
  }
  return run;
}
