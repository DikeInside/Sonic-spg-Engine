import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import type { BuiltInStageId } from '../src/game/stages';
import { act1, act2, ruins, ruins2 } from './tides';
import { foundry, foundry2, fortress, fortress2 } from './machines';
import { glacier, glacier2, jungle, jungle2 } from './wild';
import { desert, desert2, neon, neon2 } from './mirages';

// Solo per l'officina e i test. Il gioco e l'editor continuano ad aprire i JSON.
const plans: Record<BuiltInStageId, () => LevelData> = {
  act1, act2, ruins, ruins2, foundry, foundry2, glacier, glacier2,
  jungle, jungle2, desert, desert2, neon, neon2, fortress, fortress2,
};

export function buildCampaign(id: BuiltInStageId): LevelData {
  registerBuiltinPlugins();
  return plans[id]();
}
