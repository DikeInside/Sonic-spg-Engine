import { BiomeId } from '../game/biome';
import { getBiomePlugin } from '../game/plugins';
import { pluginStyle } from './biomeImages';
import { ZONE_BIOMES, ZONE_PALETTES, ZoneBiome, zoneSpriteNames } from './zoneArt';

/** Per-biome skins shared by the game renderer and the level editor previews. */
export interface BiomeStyle {
  /** 128x128 repeating texture for solid ground. */
  stoneTex: string;
  /** 128xN surface strip drawn over walkable tops. */
  topTex: string;
  /** How many px the surface strip sticks out above the tile top. */
  topOffset: number;
  bridge: string;
  movingPlatform: string;
  swingChain: string;
  swingDeck: string;
  breakWall: string;
  breakWallFrame: number;
  pushBlock: string;
  /** Dark under-edge of floating platforms. */
  edgeDark: string;
  /** Platform body colour when the texture is not loaded yet. */
  platformFallback: string;
  /** Checker fallback colours [light, dark] (RGB) when the texture is not loaded yet. */
  fallback: [[number, number, number], [number, number, number]];
  /** Bright rim on loop-curve tiles without a surface strip (RGB). */
  loopEdge: [number, number, number];
}

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Skins of the procedural Zones 4-8 (see zoneArt.ts). */
function zoneStyle(b: ZoneBiome): BiomeStyle {
  const P = ZONE_PALETTES[b];
  const n = zoneSpriteNames(b);
  return {
    stoneTex: n.stone,
    topTex: n.top,
    topOffset: 4,
    bridge: n.bridge,
    movingPlatform: n.platform,
    swingChain: 'spr_platform_swing_tsz_chain',
    swingDeck: n.platform,
    breakWall: n.wall,
    breakWallFrame: 0,
    pushBlock: n.block,
    edgeDark: P.mortar,
    platformFallback: P.block,
    fallback: [hexRgb(P.blockHi), hexRgb(P.block)],
    loopEdge: hexRgb(P.surface[1]),
  };
}

export const BIOME_STYLE: Record<BiomeId, BiomeStyle> = {
  emerald: {
    stoneTex: 'ehz_dirt_128',
    topTex: 'ehz_grass_128',
    topOffset: 5,
    bridge: 'spr_bridge_ehz',
    movingPlatform: 'spr_platform_ehz',
    swingChain: 'spr_platform_swing_ghz_chain',
    swingDeck: 'spr_platform_swing_ghz_platform',
    breakWall: 'spr_breakable_wall_ghz',
    breakWallFrame: 1,
    pushBlock: 'spr_pushable_block',
    edgeDark: '#381404',
    platformFallback: '#8c4414',
    fallback: [
      [180, 92, 20],
      [120, 52, 20],
    ],
    loopEdge: [244, 188, 64],
  },
  ruins: {
    stoneTex: 'ruins_stone_128',
    topTex: 'ruins_top_128',
    topOffset: 4,
    bridge: 'spr_bridge_log_tsz',
    movingPlatform: 'spr_platform_tsz',
    swingChain: 'spr_platform_swing_tsz_chain',
    swingDeck: 'spr_platform_swing_tsz_platform',
    breakWall: 'spr_breakable_wall_tsz',
    breakWallFrame: 0,
    pushBlock: 'spr_pushable_block_tsz',
    edgeDark: '#12102c',
    platformFallback: '#246874',
    fallback: [
      [48, 118, 136],
      [30, 82, 98],
    ],
    loopEdge: [236, 202, 108],
  },
  foundry: {
    stoneTex: 'foundry_stone_128',
    topTex: 'foundry_top_128',
    topOffset: 4,
    bridge: 'spr_bridge_foundry',
    movingPlatform: 'spr_platform_foundry',
    swingChain: 'spr_platform_swing_tsz_chain',
    swingDeck: 'spr_platform_swing_tsz_platform',
    breakWall: 'spr_breakable_wall_foundry',
    breakWallFrame: 0,
    pushBlock: 'spr_pushable_block_foundry',
    edgeDark: '#0e0608',
    platformFallback: '#3a2428',
    fallback: [
      [64, 40, 42],
      [40, 26, 30],
    ],
    loopEdge: [255, 140, 24],
  },
  ...(Object.fromEntries(ZONE_BIOMES.map((b) => [b, zoneStyle(b)])) as Record<ZoneBiome, BiomeStyle>),
};

export function biomeStyle(biome: BiomeId | string | undefined): BiomeStyle {
  if (!biome) return BIOME_STYLE.emerald;
  if (Object.prototype.hasOwnProperty.call(BIOME_STYLE, biome)) return BIOME_STYLE[biome as BiomeId];
  const plugin = getBiomePlugin(biome);
  return plugin ? pluginStyle(plugin) : BIOME_STYLE.emerald;
}
