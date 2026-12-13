import type { BuiltInStageId } from '../game/stages';
import type { SonicLevelJSON } from '../game/levelSerializer';
import { sanitizeLevelJSON } from '../game/levelValidation';

/** Endpoint del server Vite in sviluppo (`apply: 'serve'`) per salvare un Act della campagna su disco. */
export const CAMPAIGN_DEV_SAVE_ENDPOINT = '/__dev/save-stage';

/** Limite massimo del body JSON accettato dall'endpoint di salvataggio in sviluppo (4 MB). */
export const MAX_DEV_SAVE_BYTES = 4 * 1024 * 1024;

/** Elenco esatto e chiuso degli id ammessi per i 16 Act della campagna (impedisce qualsiasi path traversal). */
export const CAMPAIGN_STAGE_IDS: readonly BuiltInStageId[] = [
  'act1',
  'act2',
  'ruins',
  'ruins2',
  'foundry',
  'foundry2',
  'glacier',
  'glacier2',
  'jungle',
  'jungle2',
  'desert',
  'desert2',
  'neon',
  'neon2',
  'fortress',
  'fortress2',
] as const;

const VALID_STAGE_ID_SET = new Set<string>(CAMPAIGN_STAGE_IDS);

export function isCampaignStageId(v: unknown): v is BuiltInStageId {
  return typeof v === 'string' && VALID_STAGE_ID_SET.has(v);
}

/**
 * Formatta un `SonicLevelJSON` della campagna in modo compatto ma leggibile nei diff Git:
 * una chiave top-level per riga, con gli array (es. `solidRuns`, `rings`) compatti su una riga.
 */
export function formatCampaignLevelJSON(json: SonicLevelJSON): string {
  const entries = Object.entries(json).filter(([, v]) => v !== undefined);
  const lines = entries.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{\n${lines.join(',\n')}\n}\n`;
}

export type CampaignSaveValidation =
  | { ok: true; id: BuiltInStageId; level: SonicLevelJSON; text: string }
  | { ok: false; status: number; error: string };

/** Valida il payload `{ id, level }` ricevuto dall'Editor prima di scrivere `web/src/game/levels/<id>.json`. */
export function validateCampaignSavePayload(raw: unknown): CampaignSaveValidation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, status: 400, error: 'Payload JSON non valido' };
  }
  const rec = raw as Record<string, unknown>;
  if (!isCampaignStageId(rec.id)) {
    return { ok: false, status: 400, error: 'ID Act della campagna sconosciuto' };
  }
  const clean = sanitizeLevelJSON(rec.level);
  if (!clean) {
    return { ok: false, status: 400, error: 'Livello SonicLevelJSON non valido' };
  }
  const text = formatCampaignLevelJSON(clean);
  if (new TextEncoder().encode(text).length > MAX_DEV_SAVE_BYTES) {
    return { ok: false, status: 413, error: 'Livello troppo grande' };
  }
  return { ok: true, id: rec.id, level: clean, text };
}
