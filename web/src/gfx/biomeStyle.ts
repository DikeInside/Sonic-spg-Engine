import { BiomeId } from '../game/biome';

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
};

export function biomeStyle(biome: BiomeId | undefined): BiomeStyle {
  return BIOME_STYLE[biome ?? 'emerald'];
}
