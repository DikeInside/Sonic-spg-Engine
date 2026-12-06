/**
 * Zone biomes. Each biome picks its own terrain textures, object skins,
 * parallax background, music and editor defaults.
 */
export type BiomeId = 'emerald' | 'ruins' | 'foundry';

export const BIOME_IDS: readonly BiomeId[] = ['emerald', 'ruins', 'foundry'];

export const BIOME_LABELS: Record<BiomeId, string> = {
  emerald: '🌴 EMERALD',
  ruins: '🏛 RUINS',
  foundry: '🌋 FOUNDRY',
};

/** Tolerant parser for saved / shared levels (unknown values fall back to Emerald). */
export function parseBiome(v: unknown): BiomeId {
  return v === 'ruins' || v === 'foundry' ? v : 'emerald';
}

export function nextBiome(b: BiomeId | undefined): BiomeId {
  const i = BIOME_IDS.indexOf(b ?? 'emerald');
  return BIOME_IDS[(i + 1) % BIOME_IDS.length];
}
