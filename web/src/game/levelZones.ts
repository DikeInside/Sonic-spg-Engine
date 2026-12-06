import { LevelData } from './levelEmeraldCoast';
import { CourseSpec, buildCourse } from './levelKit';

/**
 * Zones 4–8 of the campaign, two distinct long-form acts each (~560–680 tiles, 9.000–11.000 px).
 * Every Zone & Act has its own elevation arc, pacing, terrain rhythm, and set-pieces:
 * - Glacier: Ice Cap downhill rollercoasters (Act 1) vs sub-glacial crystal tunnels & alpine climbs (Act 2)
 * - Jungle:  Canopy bridges & vine canyons (Act 1) vs stormy terraced temple climb & root tunnels (Act 2)
 * - Desert:  Sweeping 14° sand dunes & canyon oases (Act 1) vs sunken pyramid tunnels & treasure vaults (Act 2)
 * - Neon:    Pinball highway & bumper halls (Act 1) vs rain-swept skyscraper rooftop run & sky loops (Act 2)
 * - Fortress:Low-G hull climbs & orbital bridges (Act 1) vs crimson reactor core gauntlet & Omega Finale (Act 2)
 */

// ---------------------------------------------------------------------------
// ZONE 4: FROST GLACIER
// ---------------------------------------------------------------------------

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
    { k: 'run', len: 20, enemies: 2, monitor: 'ring' },
    { k: 'piece', piece: 'ice_runway' },
    // Ice Cap-style soaring alpine climb -> high-altitude loop -> exhilarating icy plunge!
    { k: 'climb', rise: 10, monitor: 'shoes' },
    { k: 'loop' },
    { k: 'plunge', drop: 10, icy: true },
    { k: 'checkpoint' },
    { k: 'rollercoaster', waves: 2, amp: 3, icy: true },
    { k: 'split', len: 70, giantRing: true, valley: 'ice_runway', style: 'bridges' },
    { k: 'bridge_canyon', len: 52, pendulums: false, monitor: 'bubble' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'ice_steps' },
    { k: 'mountain', height: 9, tunnel: false, monitor: 'ring' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 22, enemies: 2, dash: true },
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
    { k: 'mountain', height: 10, tunnel: true, monitor: 'lightning' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'bridge_canyon', len: 54, pendulums: true, monitor: 'ring' },
    { k: 'split', len: 68, giantRing: true, valley: 'ice_runway', style: 'canopy' },
    { k: 'piece', piece: 'ice_runway' },
    { k: 'checkpoint' },
    { k: 'climb', rise: 12, monitor: 'invincibility' },
    { k: 'rollercoaster', waves: 2, amp: 3, icy: true },
    { k: 'plunge', drop: 12, icy: true },
    { k: 'bumper_hall', len: 38, monitor: 'bubble' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 20, enemies: 2, monitor: 'ring' },
    { k: 'boss' },
  ],
};

// ---------------------------------------------------------------------------
// ZONE 5: VERDANT JUNGLE
// ---------------------------------------------------------------------------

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
    { k: 'rollercoaster', waves: 2, amp: 3 },
    { k: 'piece', piece: 'vine_gap' },
    { k: 'checkpoint' },
    { k: 'bridge_canyon', len: 56, pendulums: true, monitor: 'shoes' },
    { k: 'loop' },
    { k: 'split', len: 72, giantRing: true, style: 'canopy' },
    { k: 'mountain', height: 10, tunnel: true, monitor: 'ring' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'vine_chain' },
    { k: 'climb', rise: 10 },
    { k: 'run', len: 26, enemies: 2, monitor: 'flame', dash: true },
    { k: 'loop' },
    { k: 'plunge', drop: 10 },
    { k: 'checkpoint' },
    { k: 'run', len: 20, enemies: 1, monitor: 'ring' },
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
    { k: 'climb', rise: 12, monitor: 'bubble' },
    { k: 'bridge_canyon', len: 52, pendulums: true },
    { k: 'plunge', drop: 12 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'vine_gap' },
    { k: 'mountain', height: 11, tunnel: true, monitor: 'shoes' },
    { k: 'split', len: 72, giantRing: true, style: 'pendulum' },
    { k: 'checkpoint' },
    { k: 'rollercoaster', waves: 3, amp: 3 },
    { k: 'piece', piece: 'vine_gap' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 22, enemies: 2, monitor: 'ring', dash: true },
    { k: 'boss' },
  ],
};

// ---------------------------------------------------------------------------
// ZONE 6: MIRAGE DESERT
// ---------------------------------------------------------------------------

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
    // Sweeping golden dunes rollercoaster (14° continuous desert waves!)
    { k: 'rollercoaster', waves: 3, amp: 3 },
    { k: 'checkpoint' },
    { k: 'loop' },
    { k: 'mountain', height: 10, tunnel: true, monitor: 'flame' },
    { k: 'split', len: 70, giantRing: true, valley: 'sand_pit', style: 'bridges' },
    { k: 'piece', piece: 'sand_steps' },
    { k: 'checkpoint' },
    { k: 'climb', rise: 10, monitor: 'ring' },
    { k: 'bridge_canyon', len: 50, pendulums: false },
    { k: 'plunge', drop: 10 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 22, enemies: 2, monitor: 'flame', dash: true },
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
    { k: 'mountain', height: 12, tunnel: true, monitor: 'lightning' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'bumper_hall', len: 42, monitor: 'ring' },
    { k: 'split', len: 72, giantRing: true, valley: 'sand_pit', style: 'pendulum' },
    { k: 'piece', piece: 'sand_pit' },
    { k: 'checkpoint' },
    { k: 'climb', rise: 12 },
    { k: 'rollercoaster', waves: 2, amp: 3 },
    { k: 'plunge', drop: 12 },
    { k: 'piece', piece: 'sand_steps' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 20, enemies: 2, monitor: 'ring' },
    { k: 'boss' },
  ],
};

// ---------------------------------------------------------------------------
// ZONE 7: NEON METROPOLIS
// ---------------------------------------------------------------------------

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
    { k: 'bumper_hall', len: 44, monitor: 'ring' },
    { k: 'piece', piece: 'neon_bridge' },
    { k: 'checkpoint' },
    { k: 'climb', rise: 12, monitor: 'shoes' },
    { k: 'loop' },
    { k: 'rollercoaster', waves: 2, amp: 3 },
    { k: 'plunge', drop: 12 },
    { k: 'split', len: 72, giantRing: true, style: 'canopy' },
    { k: 'piece', piece: 'neon_tower' },
    { k: 'checkpoint' },
    { k: 'mountain', height: 10, tunnel: true, monitor: 'bubble' },
    { k: 'bumper_hall', len: 40, monitor: 'lightning' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 20, enemies: 2, dash: true },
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
    { k: 'bumper_hall', len: 44, monitor: 'shoes' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'climb', rise: 14 },
    { k: 'bridge_canyon', len: 54, pendulums: true, monitor: 'lightning' },
    { k: 'plunge', drop: 14 },
    { k: 'split', len: 72, giantRing: true, style: 'pendulum' },
    { k: 'piece', piece: 'neon_bridge' },
    { k: 'checkpoint' },
    { k: 'rollercoaster', waves: 3, amp: 3 },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 22, enemies: 2, monitor: 'lightning', dash: true },
    { k: 'boss' },
  ],
};

// ---------------------------------------------------------------------------
// ZONE 8: ORBITAL FORTRESS
// ---------------------------------------------------------------------------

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
    { k: 'run', len: 22, enemies: 2, monitor: 'ring', dash: true },
    { k: 'piece', piece: 'grav_wall' },
    { k: 'checkpoint' },
    { k: 'climb', rise: 12, monitor: 'lightning' },
    { k: 'bridge_canyon', len: 54, pendulums: true },
    { k: 'loop' },
    { k: 'plunge', drop: 12 },
    { k: 'split', len: 72, giantRing: true, style: 'bridges' },
    { k: 'piece', piece: 'laser_hall' },
    { k: 'checkpoint' },
    { k: 'mountain', height: 11, tunnel: true, monitor: 'shoes' },
    { k: 'piece', piece: 'grav_gap' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 22, enemies: 2, monitor: 'lightning', dash: true },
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
    { k: 'climb', rise: 14, monitor: 'bubble' },
    { k: 'loop' },
    { k: 'rollercoaster', waves: 2, amp: 3 },
    { k: 'plunge', drop: 14 },
    { k: 'checkpoint' },
    { k: 'split', len: 74, giantRing: true, style: 'canopy' },
    { k: 'piece', piece: 'grav_wall' },
    { k: 'bumper_hall', len: 42, monitor: 'invincibility' },
    { k: 'checkpoint' },
    { k: 'piece', piece: 'laser_hall' },
    { k: 'mountain', height: 12, tunnel: true, monitor: 'lightning' },
    { k: 'loop' },
    { k: 'checkpoint' },
    { k: 'run', len: 24, enemies: 2, monitor: 'invincibility', dash: true },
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
