/**
 * Zone biomes. Each biome picks its own terrain textures, object skins,
 * parallax background, music and editor defaults.
 */
export type BiomeId = 'emerald' | 'ruins' | 'foundry' | 'ice' | 'jungle' | 'desert' | 'neon' | 'fortress';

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

/** Tolerant parser for saved / shared levels (unknown values fall back to Emerald). */
export function parseBiome(v: unknown): BiomeId {
  return typeof v === 'string' && (BIOME_IDS as readonly string[]).includes(v) ? (v as BiomeId) : 'emerald';
}

export function nextBiome(b: BiomeId | undefined): BiomeId {
  const i = BIOME_IDS.indexOf(b ?? 'emerald');
  return BIOME_IDS[(i + 1) % BIOME_IDS.length];
}
