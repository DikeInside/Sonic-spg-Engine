import { TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import { BiomeId } from './biome';
import { LevelData, buildEmeraldCoastAct1 } from './levelEmeraldCoast';
import { buildEmeraldCoastAct2 } from './levelEmeraldCoastAct2';
import { buildHydroRuinsAct1 } from './levelHydroRuins';
import { buildHydroRuinsAct2 } from './levelHydroRuinsAct2';
import { buildVolcanoFoundryAct1 } from './levelVolcanoFoundry';
import { buildVolcanoFoundryAct2 } from './levelVolcanoFoundryAct2';

export type BuiltInStageId = 'act1' | 'act2' | 'ruins' | 'ruins2' | 'foundry' | 'foundry2';

export interface StageInfo {
  id: BuiltInStageId;
  zone: string;
  zoneNumber: number;
  act: 1 | 2;
  biome: BiomeId;
  boss: string;
  build: () => LevelData;
}

/**
 * Every built-in stage in campaign order. The Level Select lists exactly this table,
 * so a new zone only has to be registered here to become selectable.
 */
export const STAGES: readonly StageInfo[] = [
  { id: 'act1', zone: 'EMERALD COAST', zoneNumber: 1, act: 1, biome: 'emerald', boss: 'EGGMOBILE WRECKER', build: buildEmeraldCoastAct1 },
  { id: 'act2', zone: 'EMERALD COAST', zoneNumber: 1, act: 2, biome: 'emerald', boss: 'GIGANORBI MK.II', build: buildEmeraldCoastAct2 },
  { id: 'ruins', zone: 'HYDRO RUINS', zoneNumber: 2, act: 1, biome: 'ruins', boss: 'EGGMOBILE HYDRO-MK.II', build: buildHydroRuinsAct1 },
  { id: 'ruins2', zone: 'HYDRO RUINS', zoneNumber: 2, act: 2, biome: 'ruins', boss: 'EGGMOBILE POSEIDON', build: buildHydroRuinsAct2 },
  { id: 'foundry', zone: 'VOLCANO FOUNDRY', zoneNumber: 3, act: 1, biome: 'foundry', boss: 'EGGMOBILE INFERNO', build: buildVolcanoFoundryAct1 },
  { id: 'foundry2', zone: 'VOLCANO FOUNDRY', zoneNumber: 3, act: 2, biome: 'foundry', boss: 'EGGMOBILE VULCAN', build: buildVolcanoFoundryAct2 },
];

/**
 * Campaign flow after an act's tally: a seamless run into the zone's Act 2,
 * a fade into the next zone, or the ending after the last act.
 */
export type NextStep = { kind: 'seamless' | 'fade'; stage: BuiltInStageId } | { kind: 'ending' };

export function nextCampaignStep(id: BuiltInStageId): NextStep {
  const i = STAGES.findIndex((s) => s.id === id);
  const next = i >= 0 ? STAGES[i + 1] : undefined;
  if (!next) return { kind: 'ending' };
  return { kind: next.zoneNumber === STAGES[i].zoneNumber ? 'seamless' : 'fade', stage: next.id };
}

export function stageInfo(id: BuiltInStageId): StageInfo {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export function buildStage(id: BuiltInStageId): LevelData {
  return stageInfo(id).build();
}

export type LevelSelectRow =
  | { kind: 'stage'; stage: StageInfo }
  | { kind: 'special' }
  | { kind: 'bonus' }
  | { kind: 'hero' }
  | { kind: 'start' }
  | { kind: 'super' };

/** Rows of the Level Select screen: every stage, the two extra stages, then the run options. */
export const LEVEL_SELECT_ROWS: readonly LevelSelectRow[] = [
  ...STAGES.map((stage): LevelSelectRow => ({ kind: 'stage', stage })),
  { kind: 'special' },
  { kind: 'bonus' },
  { kind: 'hero' },
  { kind: 'start' },
  { kind: 'super' },
];

/** Same offset the hand-built acts use between the floor surface and the spawn point. */
const SPAWN_ABOVE_FLOOR = 22;

/**
 * A spawn point just before the boss trigger line, standing on the arena floor:
 * walking right from here wakes the boss and locks the camera on its 1-screen arena.
 */
export function bossStartPoint(level: LevelData): { x: number; y: number } | null {
  const b = level.objects.boss;
  if (!b) return null;
  const t = level.terrain;
  const x = Math.max(b.arenaMinX + 16, Math.min(b.triggerX - 32, b.arenaMaxX - 16));
  const tx = Math.max(0, Math.min(t.width - 1, Math.floor(x / TILE_SIZE)));
  for (let ty = Math.max(0, Math.floor(b.homeY / TILE_SIZE)); ty < t.height; ty++) {
    if (t.solid[ty * t.width + tx] !== TILE.EMPTY) {
      return { x, y: ty * TILE_SIZE - SPAWN_ABOVE_FLOOR };
    }
  }
  return null;
}

/** Moves the level's spawn (and therefore every respawn) to the boss start point. */
export function moveSpawnToBoss(level: LevelData): boolean {
  const p = bossStartPoint(level);
  if (!p) return false;
  level.spawnX = p.x;
  level.spawnY = p.y;
  return true;
}
