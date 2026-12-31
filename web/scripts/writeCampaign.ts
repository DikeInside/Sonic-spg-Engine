import { CAMPAIGN_STAGE_IDS, validateCampaignSavePayload } from '../src/build/campaignDevSave';
import { serializeLevel } from '../src/game/levelSerializer';
import { buildCampaign } from './campaign';

// Nessuna scrittura implicita. Le modifiche salvate dall'editor vanno riportate nel disegno prima di rigenerarlo.
const fs = await import('node:fs/promises' as string);
const { env } = await import('node:process' as string);
const target = env.CAMPAIGN_WRITE;
if (target !== 'all' && !CAMPAIGN_STAGE_IDS.includes(target)) {
  throw new Error('Indicare CAMPAIGN_WRITE con un id di Act o all per riscrivere tutta la campagna.');
}
for (const id of CAMPAIGN_STAGE_IDS) {
  if (target !== 'all' && target !== id) continue;
  const result = validateCampaignSavePayload({ id, level: serializeLevel(buildCampaign(id)) });
  if (!result.ok) throw new Error(id + ' ' + result.error);
  await fs.writeFile(new URL('../src/game/levels/' + id + '.json', import.meta.url), result.text);
  console.log(id, result.level.width, result.text.length);
}
