import type { TerrainMap } from '../engine/terrain';
import type { BiomeKey } from './biome';
import type { LevelObjects } from './objects';

export interface LoopPlacement {
  centerTx: number;
  bottomFloorTy: number;
  radiusTiles: number;
}

export interface LevelData {
  name: string;
  zoneName: string;
  actNumber: 1 | 2;
  biome?: BiomeKey;
  theme?: 'morning' | 'sunset';
  /** Optional underwater surface Y in world pixels (triggers authentic Mega Drive underwater physics!) */
  waterLevelY?: number;
  terrain: TerrainMap;
  objects: LevelObjects;
  loops?: LoopPlacement[];
  spawnX: number;
  spawnY: number;
}

/** Emerald Coast Act 1: il livello pilota della Milestone 7 (levelEmeraldCoastAct1.ts). */
export { buildEmeraldCoastAct1 } from './levelEmeraldCoastAct1';
