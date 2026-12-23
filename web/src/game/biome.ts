import { getBiomePlugin, listBiomePlugins } from './plugins';

/**
 * Zone biomes. Each biome picks its own terrain textures, object skins,
 * parallax background, music and editor defaults.
 */
export type BiomeId = 'emerald' | 'ruins' | 'foundry' | 'ice' | 'jungle' | 'desert' | 'neon' | 'fortress';

/**
 * Bioma di un livello: uno di serie o l'`id` di un plugin di bioma (Milestone 8, punto 13). L'id di un plugin che
 * non è registrato si conserva lo stesso: il livello si disegna come Emerald finché il plugin non c'è.
 */
export type BiomeKey = BiomeId | (string & {});

export const BIOME_IDS: readonly BiomeId[] = ['emerald', 'ruins', 'foundry', 'ice', 'jungle', 'desert', 'neon', 'fortress'];

export const BIOME_LABELS: Record<BiomeId, string> = {
  emerald: '🌴 EMERALD',
  ruins: '🏛 RUINS',
  foundry: '🌋 FOUNDRY',
  ice: '❄ GLACIER',
  jungle: '🌿 JUNGLE',
  desert: '🏜 DESERT',
  neon: '🌃 NEON',
  fortress: '🛰 FORTRESS',
};

/** Zone name a custom level gets when the editor switches to the biome. */
export const BIOME_ZONE_NAMES: Record<BiomeId, string> = {
  emerald: 'CUSTOM COAST',
  ruins: 'HYDRO RUINS',
  foundry: 'VOLCANO FOUNDRY',
  ice: 'FROST GLACIER',
  jungle: 'VERDANT JUNGLE',
  desert: 'MIRAGE DESERT',
  neon: 'NEON METROPOLIS',
  fortress: 'ORBITAL FORTRESS',
};

/** Editor toast shown when switching to the biome (with the zone gimmick to try). */
export const BIOME_HINTS: Record<BiomeId, string> = {
  emerald: 'BIOMA: EMERALD COAST',
  ruins: 'BIOMA: HYDRO RUINS (TEMPIO)',
  foundry: 'BIOMA: VOLCANO FOUNDRY (ATTIVA LA LAVA COL PULSANTE 🔥)',
  ice: 'BIOMA: FROST GLACIER (GIMMICK: GHIACCIO)',
  jungle: 'BIOMA: VERDANT JUNGLE (GIMMICK: LIANE)',
  desert: 'BIOMA: MIRAGE DESERT (GIMMICK: SABBIE MOBILI)',
  neon: 'BIOMA: NEON METROPOLIS (GIMMICK: PIATTAFORME NEON)',
  fortress: 'BIOMA: ORBITAL FORTRESS (GIMMICK: ANTI-G E LASER)',
};

/** Forma di un id di plugin (la stessa che `registerBiomePlugin` accetta). */
const PLUGIN_ID = /^[a-z0-9_-]{2,40}$/;

export function isBuiltinBiome(v: unknown): v is BiomeId {
  return typeof v === 'string' && (BIOME_IDS as readonly string[]).includes(v);
}

/**
 * Bioma letto da un livello salvato o condiviso: uno di serie, o l'id di un plugin di bioma (anche non registrato);
 * il resto diventa Emerald.
 */
export function parseBiome(v: unknown): BiomeKey {
  if (isBuiltinBiome(v)) return v;
  // Mai un nome che gli oggetti di JavaScript hanno già (`constructor`, `__proto__`): le tabelle lo troverebbero.
  return typeof v === 'string' && PLUGIN_ID.test(v) && !(v in Object.prototype) ? v : 'emerald';
}

/**
 * Bioma di serie da cui un bioma prende cielo, parallasse, meteo, scenografie, acqua e (se non ne ha una sua) la
 * musica: lui stesso se è di serie, il `base` di un plugin, Emerald per un plugin che manca.
 */
export function baseBiome(b: BiomeKey | undefined): BiomeId {
  if (!b) return 'emerald';
  if (isBuiltinBiome(b)) return b;
  const base = getBiomePlugin(b)?.base;
  return isBuiltinBiome(base) ? base : 'emerald';
}

/** Colori degli sbuffi di chi atterra o frena: neve, sabbia, braci, scintille, foglie. */
const BIOME_DUST: Record<BiomeId, readonly string[]> = {
  emerald: ['#9cf438', '#f0f8d0'],
  ruins: ['#88f0ff', '#e8c060'],
  foundry: ['#ff8c18', '#ffd860'],
  ice: ['#ffffff', '#80ecff'],
  jungle: ['#9cf438', '#28b030'],
  desert: ['#ffe484', '#dc8c2c'],
  neon: ['#ff24a4', '#24f4ff'],
  fortress: ['#d8e8f8', '#38ecff'],
};

/** Gli sbuffi di un bioma: i suoi se è di un plugin che ne ha, altrimenti quelli del bioma di serie da cui viene. */
export function biomeDust(b: BiomeKey | undefined): readonly string[] {
  return (b && !isBuiltinBiome(b) && getBiomePlugin(b)?.dust) || BIOME_DUST[baseBiome(b)];
}

/** Tutti i biomi che il pulsante dell'editor propone: quelli di serie, poi quelli dei plugin registrati. */
export function allBiomes(): BiomeKey[] {
  return [...BIOME_IDS, ...listBiomePlugins().map((p) => p.id).filter((id) => !isBuiltinBiome(id))];
}

export function nextBiome(b: BiomeKey | undefined): BiomeKey {
  const all = allBiomes();
  const i = all.indexOf(b ?? 'emerald');
  return all[(i + 1) % all.length];
}

/** Nome sul pulsante del bioma. */
export function biomeLabel(b: BiomeKey | undefined): string {
  if (!b) return BIOME_LABELS.emerald;
  if (isBuiltinBiome(b)) return BIOME_LABELS[b];
  const p = getBiomePlugin(b);
  return p ? `✦ ${String(p.label || p.id).toUpperCase()}` : `✦ ${b.toUpperCase()} (PLUGIN MANCANTE)`;
}

/** Nome della Zona che un livello prende passando al bioma. */
export function biomeZoneName(b: BiomeKey | undefined): string {
  if (!b) return BIOME_ZONE_NAMES.emerald;
  if (isBuiltinBiome(b)) return BIOME_ZONE_NAMES[b];
  const p = getBiomePlugin(b);
  return String(p?.zoneName || p?.label || b).toUpperCase();
}

/** Avviso dell'editor passando al bioma. */
export function biomeHint(b: BiomeKey | undefined): string {
  if (!b) return BIOME_HINTS.emerald;
  if (isBuiltinBiome(b)) return BIOME_HINTS[b];
  const p = getBiomePlugin(b);
  return p
    ? `BIOMA: ${String(p.label || p.id).toUpperCase()} (PLUGIN, SFONDO DI ${baseBiome(b).toUpperCase()})`
    : `BIOMA: ${b.toUpperCase()} (PLUGIN MANCANTE)`;
}
