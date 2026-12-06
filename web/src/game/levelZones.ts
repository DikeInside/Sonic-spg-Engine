import { LevelData } from './levelEmeraldCoast';
import { CourseSpec, buildCourse } from './levelKit';

/**
 * Zones 4–8 of the campaign, two acts each, built with the course kit (levelKit.ts).
 * Every act keeps the High / Mid / Low routes, two 360° loops, at most one Giant Ring
 * (on the high route of a split) and ends in a one-screen boss arena:
 * Act 1 drops the signpost, Act 2 opens the Animal Capsule.
 */

export const GLACIER_ACT1: CourseSpec = {
  name: 'FROST GLACIER ACT 1',
  zoneName: 'FROST GLACIER',
  act: 1,
  biome: 'ice',
  props: ['pine_snow', 'ice_crystal'],
  enemies: ['crabmeat', 'buzzbomber', 'motobug', 'newtron'],
  boss: 'eggmobile_frost',
  segments: [
    { k: 'start', len: 24 },
    { k: 'run', len: 28, enemies: 2, monitor: 'ring' },
    { k: 'piece', piece: 'ice_runway' },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'split', len: 68, giantRing: true, valley: 'ice_runway' },
    { k: 'run', len: 22, enemies: 1, monitor: 'bubble' },
    { k: 'piece', piece: 'ice_steps' },
    { k: 'checkpoint' },
    { k: 'hill', len: 30 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'ring' },
    { k: 'boss' },
  ],
};

export const GLACIER_ACT2: CourseSpec = {
  name: 'FROST GLACIER ACT 2',
  zoneName: 'FROST GLACIER',
  act: 2,
  biome: 'ice',
  props: ['ice_crystal', 'pine_snow'],
  enemies: ['newtron', 'crabmeat', 'buzzbomber', 'motobug'],
  boss: 'eggmobile_blizzard',
  segments: [
    { k: 'start', len: 20 },
    { k: 'piece', piece: 'ice_steps' },
    { k: 'run', len: 24, enemies: 2, monitor: 'lightning' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'split', len: 64, giantRing: true, valley: 'ice_runway' },
    { k: 'piece', piece: 'ice_runway' },
    { k: 'checkpoint' },
    { k: 'hill', len: 28 },
    { k: 'split', len: 56, valley: 'ice_runway' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'ring' },
    { k: 'boss' },
  ],
};

export const JUNGLE_ACT1: CourseSpec = {
  name: 'VERDANT JUNGLE ACT 1',
  zoneName: 'VERDANT JUNGLE',
  act: 1,
  biome: 'jungle',
  props: ['jungle_fern', 'jungle_totem'],
  enemies: ['motobug', 'coconuts', 'crabmeat', 'buzzbomber'],
  boss: 'eggmobile_thorn',
  segments: [
    { k: 'start', len: 24 },
    { k: 'run', len: 26, enemies: 2, monitor: 'ring' },
    { k: 'piece', piece: 'vine_gap' },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'split', len: 66, giantRing: true },
    { k: 'piece', piece: 'vine_chain' },
    { k: 'checkpoint' },
    { k: 'hill', len: 30 },
    { k: 'run', len: 22, enemies: 2, monitor: 'shoes' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 16, enemies: 1, monitor: 'ring' },
    { k: 'boss' },
  ],
};

export const JUNGLE_ACT2: CourseSpec = {
  name: 'VERDANT JUNGLE ACT 2',
  zoneName: 'VERDANT JUNGLE',
  act: 2,
  biome: 'jungle',
  props: ['jungle_totem', 'jungle_fern'],
  enemies: ['coconuts', 'crabmeat', 'buzzbomber', 'motobug'],
  boss: 'eggmobile_mantis',
  segments: [
    { k: 'start', len: 20 },
    { k: 'piece', piece: 'vine_chain' },
    { k: 'run', len: 24, enemies: 2, monitor: 'bubble' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'vine_gap' },
    { k: 'split', len: 70, giantRing: true },
    { k: 'checkpoint' },
    { k: 'hill', len: 32 },
    { k: 'piece', piece: 'vine_gap' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'ring' },
    { k: 'boss' },
  ],
};

export const DESERT_ACT1: CourseSpec = {
  name: 'MIRAGE DESERT ACT 1',
  zoneName: 'MIRAGE DESERT',
  act: 1,
  biome: 'desert',
  props: ['cactus', 'obelisk'],
  enemies: ['crabmeat', 'sol', 'motobug', 'buzzbomber'],
  boss: 'eggmobile_drill',
  segments: [
    { k: 'start', len: 24 },
    { k: 'piece', piece: 'sand_pit' },
    { k: 'run', len: 26, enemies: 2, monitor: 'ring' },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'split', len: 66, giantRing: true, valley: 'sand_pit' },
    { k: 'piece', piece: 'sand_steps' },
    { k: 'checkpoint' },
    { k: 'hill', len: 30 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'flame' },
    { k: 'boss' },
  ],
};

export const DESERT_ACT2: CourseSpec = {
  name: 'MIRAGE DESERT ACT 2',
  zoneName: 'MIRAGE DESERT',
  act: 2,
  biome: 'desert',
  props: ['obelisk', 'cactus'],
  enemies: ['sol', 'crabmeat', 'buzzbomber', 'motobug'],
  boss: 'eggmobile_pharaoh',
  segments: [
    { k: 'start', len: 20 },
    { k: 'piece', piece: 'sand_steps' },
    { k: 'run', len: 24, enemies: 2, monitor: 'lightning' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'split', len: 70, giantRing: true, valley: 'sand_pit' },
    { k: 'piece', piece: 'sand_pit' },
    { k: 'hill', len: 30 },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'sand_steps' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'ring' },
    { k: 'boss' },
  ],
};

export const NEON_ACT1: CourseSpec = {
  name: 'NEON METROPOLIS ACT 1',
  zoneName: 'NEON METROPOLIS',
  act: 1,
  biome: 'neon',
  props: ['neon_lamp', 'neon_sign'],
  enemies: ['newtron', 'buzzbomber', 'motobug', 'sol'],
  boss: 'eggmobile_disco',
  segments: [
    { k: 'start', len: 24 },
    { k: 'run', len: 26, enemies: 2, monitor: 'ring' },
    { k: 'piece', piece: 'neon_bridge' },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'split', len: 66, giantRing: true },
    { k: 'piece', piece: 'neon_tower' },
    { k: 'checkpoint' },
    { k: 'hill', len: 30 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'bubble' },
    { k: 'boss' },
  ],
};

export const NEON_ACT2: CourseSpec = {
  name: 'NEON METROPOLIS ACT 2',
  zoneName: 'NEON METROPOLIS',
  act: 2,
  biome: 'neon',
  props: ['neon_sign', 'neon_lamp'],
  enemies: ['sol', 'newtron', 'buzzbomber', 'motobug'],
  boss: 'eggmobile_pinball',
  segments: [
    { k: 'start', len: 20 },
    { k: 'piece', piece: 'neon_tower' },
    { k: 'piece', piece: 'neon_bridge' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'split', len: 70, giantRing: true },
    { k: 'piece', piece: 'neon_bridge' },
    { k: 'hill', len: 30 },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'lightning' },
    { k: 'boss' },
  ],
};

export const FORTRESS_ACT1: CourseSpec = {
  name: 'ORBITAL FORTRESS ACT 1',
  zoneName: 'ORBITAL FORTRESS',
  act: 1,
  biome: 'fortress',
  props: ['fortress_pylon', 'fortress_antenna'],
  enemies: ['crabmeat', 'sol', 'newtron', 'buzzbomber'],
  boss: 'eggmobile_guardian',
  segments: [
    { k: 'start', len: 24 },
    { k: 'run', len: 24, enemies: 2, monitor: 'ring' },
    { k: 'piece', piece: 'grav_wall' },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'split', len: 66, giantRing: true },
    { k: 'piece', piece: 'laser_hall' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'grav_gap' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'lightning' },
    { k: 'boss' },
  ],
};

export const FORTRESS_ACT2: CourseSpec = {
  name: 'ORBITAL FORTRESS ACT 2',
  zoneName: 'ORBITAL FORTRESS',
  act: 2,
  biome: 'fortress',
  props: ['fortress_antenna', 'fortress_pylon'],
  enemies: ['newtron', 'buzzbomber', 'sol', 'crabmeat'],
  boss: 'eggmobile_omega',
  segments: [
    { k: 'start', len: 20 },
    { k: 'piece', piece: 'laser_hall' },
    { k: 'piece', piece: 'grav_gap' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'split', len: 70, giantRing: true },
    { k: 'piece', piece: 'grav_wall' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'laser_hall' },
    { k: 'hill', len: 30 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 18, enemies: 1, monitor: 'invincibility' },
    { k: 'boss' },
  ],
};

export const ZONE_COURSES = {
  glacier: GLACIER_ACT1,
  glacier2: GLACIER_ACT2,
  jungle: JUNGLE_ACT1,
  jungle2: JUNGLE_ACT2,
  desert: DESERT_ACT1,
  desert2: DESERT_ACT2,
  neon: NEON_ACT1,
  neon2: NEON_ACT2,
  fortress: FORTRESS_ACT1,
  fortress2: FORTRESS_ACT2,
} as const;

export type ZoneCourseId = keyof typeof ZONE_COURSES;

export const buildGlacierAct1 = (): LevelData => buildCourse(GLACIER_ACT1);
export const buildGlacierAct2 = (): LevelData => buildCourse(GLACIER_ACT2);
export const buildJungleAct1 = (): LevelData => buildCourse(JUNGLE_ACT1);
export const buildJungleAct2 = (): LevelData => buildCourse(JUNGLE_ACT2);
export const buildDesertAct1 = (): LevelData => buildCourse(DESERT_ACT1);
export const buildDesertAct2 = (): LevelData => buildCourse(DESERT_ACT2);
export const buildNeonAct1 = (): LevelData => buildCourse(NEON_ACT1);
export const buildNeonAct2 = (): LevelData => buildCourse(NEON_ACT2);
export const buildFortressAct1 = (): LevelData => buildCourse(FORTRESS_ACT1);
export const buildFortressAct2 = (): LevelData => buildCourse(FORTRESS_ACT2);
