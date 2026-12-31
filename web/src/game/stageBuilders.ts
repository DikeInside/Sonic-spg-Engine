import { placeCampaignBadniks } from './campaignBadniks';
import type { LevelData } from './levelEmeraldCoast';
import { buildEmeraldCoastAct1 } from './levelEmeraldCoastAct1';
import { buildEmeraldCoastAct2 } from './levelEmeraldCoastAct2';
import { buildHydroRuinsAct1 } from './levelHydroRuins';
import { buildHydroRuinsAct2 } from './levelHydroRuinsAct2';
import { buildVolcanoFoundryAct1 } from './levelVolcanoFoundry';
import { buildVolcanoFoundryAct2 } from './levelVolcanoFoundryAct2';
import { deserializeLevel, serializeLevel, type SonicLevelJSON } from './levelSerializer';
import { sanitizeLevelJSON } from './levelValidation';
import {
  buildDesertAct1,
  buildDesertAct2,
  buildFortressAct1,
  buildFortressAct2,
  buildGlacierAct1,
  buildGlacierAct2,
  buildJungleAct1,
  buildJungleAct2,
  buildNeonAct1,
  buildNeonAct2,
} from './levelZones';
import type { BuiltInStageId } from './stages';

/**
 * Costruttori procedurali originali dei 16 Act (prima dei Badnik delle Zone di `campaignBadniks.ts`).
 * Il gioco a runtime carica invece i file JSON in `web/src/game/levels/*.json` tramite `stages.ts`:
 * questa tabella serve ai test storici (es. `campaignBadniks.test.ts`) e all'esportazione iniziale.
 */
export const RAW_STAGE_BUILDERS: Record<BuiltInStageId, () => LevelData> = {
  act1: buildEmeraldCoastAct1,
  act2: buildEmeraldCoastAct2,
  ruins: buildHydroRuinsAct1,
  ruins2: buildHydroRuinsAct2,
  foundry: buildVolcanoFoundryAct1,
  foundry2: buildVolcanoFoundryAct2,
  glacier: buildGlacierAct1,
  glacier2: buildGlacierAct2,
  jungle: buildJungleAct1,
  jungle2: buildJungleAct2,
  desert: buildDesertAct1,
  desert2: buildDesertAct2,
  neon: buildNeonAct1,
  neon2: buildNeonAct2,
  fortress: buildFortressAct1,
  fortress2: buildFortressAct2,
};

// Come per i JSON correnti, ogni simulazione parte da una copia indipendente.
const campaignV2 = new Map<BuiltInStageId, SonicLevelJSON>();

/** Ricostruisce la campagna v2 per le prove legate alle coordinate dei vecchi percorsi. */
export function buildCampaignV2Stage(id: BuiltInStageId): LevelData {
  let json = campaignV2.get(id);
  if (!json) {
    const level = RAW_STAGE_BUILDERS[id]();
    placeCampaignBadniks(id, level);
    const validated = sanitizeLevelJSON(serializeLevel(level));
    if (!validated) throw new Error(`Act non valido nella campagna v2: ${id}`);
    json = validated;
    campaignV2.set(id, json);
  }
  return deserializeLevel(structuredClone(json));
}
