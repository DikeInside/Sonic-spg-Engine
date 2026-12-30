/**
 * Attrezzi comuni dei test: tasti, stato di partenza, passo di gioco e giocatore automatico. Il passo è `StageSim`,
 * lo stesso del gioco: un test nuovo usa questi invece di rifarli (AGENTS.md).
 */
import { Player, type InputState } from '../src/engine/player';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { StageSim, type StageState } from '../src/game/stageSim';
import { freshState } from '../src/game/autoRunner';
import type { MenuData, MenuSettings } from '../src/game/menuPages';

export { NO_INPUT, firstSolid, freshState, runBot } from '../src/game/autoRunner';
export type { BotOptions, BotRun } from '../src/game/autoRunner';

/** Una simulazione per eroe (e livello): la stessa per tutti i passi di una prova. */
const sims = new WeakMap<Player, StageSim>();

/**
 * Un fotogramma del gioco vero per l'eroe `p`: fisica, acqua, oggetti, caduta fuori dal mondo. La prima chiamata per un
 * eroe decide il suo stato; passarne un altro dopo è un errore (la simulazione lo ignorerebbe).
 */
export function frame(level: LevelData, p: Player, input: InputState, state?: StageState): StageSim {
  let sim = sims.get(p);
  if (!sim || sim.level !== level) {
    sim = new StageSim({ level, player: p, state: state ?? freshState() });
    sims.set(p, sim);
  } else if (state && state !== sim.state) {
    throw new Error('frame(): questo eroe gioca già con un altro stato');
  }
  sim.step(input);
  return sim;
}

/** Dati del menu di chi apre il gioco la prima volta, con le differenze che servono alla prova. */
export function menuData(changes: Partial<Omit<MenuData, 'settings'>> = {}, settings: Partial<MenuSettings> = {}): MenuData {
  return {
    settings: {
      heroChoice: 'sonic_tails', musicVolume: 0.7, sfxVolume: 0.8, dropDash: true, peelOut: true, coyote: true, jumpBuffer: true,
      timeAttackGhost: true, crtScanlines: false, aspect43: false, debugMode: false, emeralds: 0, ...settings,
    },
    reduceFlashes: false, save: null, records: {}, bestBossRushFrames: null, hasCustomLevel: false, startAtBoss: false, superTest: false,
    ...changes,
  };
}
