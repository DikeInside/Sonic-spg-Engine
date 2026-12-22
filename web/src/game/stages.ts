/// <reference types="vite/client" />
import { TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import { pluginMusicTrack, type MusicTrack } from './audio';
import { BiomeId, BiomeKey, baseBiome, isBuiltinBiome } from './biome';
import { getBiomePlugin } from './plugins';
import type { LevelData } from './levelEmeraldCoast';
import { SonicLevelJSON, deserializeLevel } from './levelSerializer';

export type BuiltInStageId =
  | 'act1'
  | 'act2'
  | 'ruins'
  | 'ruins2'
  | 'foundry'
  | 'foundry2'
  | 'glacier'
  | 'glacier2'
  | 'jungle'
  | 'jungle2'
  | 'desert'
  | 'desert2'
  | 'neon'
  | 'neon2'
  | 'fortress'
  | 'fortress2';

export interface StageInfo {
  id: BuiltInStageId;
  zone: string;
  zoneNumber: number;
  act: 1 | 2;
  biome: BiomeId;
  boss: string;
  /** Background music of the act. */
  music: MusicTrack;
  /** Data Select card: short title, subtitle and accent colour. */
  card: { title: string; sub: string; accent: string };
  build: () => LevelData;
}

const STAGE_JSON_MODULES = import.meta.glob<SonicLevelJSON>('./levels/*.json', {
  eager: true,
  import: 'default',
});

const stageJsonCache = new Map<BuiltInStageId, SonicLevelJSON>();
for (const [filePath, data] of Object.entries(STAGE_JSON_MODULES)) {
  const match = /\/([a-z0-9]+)\.json$/.exec(filePath);
  if (match) stageJsonCache.set(match[1] as BuiltInStageId, data);
}

/** Restituisce una copia del `SonicLevelJSON` caricato per un Act della campagna. */
export function getStageJSON(id: BuiltInStageId): SonicLevelJSON {
  const data = stageJsonCache.get(id);
  if (!data) throw new Error(`Act della campagna non trovato nei file JSON: ${id}`);
  return structuredClone(data);
}

/** Aggiorna in memoria il JSON di un Act (usato dall'Editor in sviluppo dopo il salvataggio su disco). */
export function updateStageJSON(id: BuiltInStageId, json: SonicLevelJSON): void {
  stageJsonCache.set(id, structuredClone(json));
}

if (import.meta.hot) {
  // Evita un ricaricamento completo della pagina quando un file `levels/*.json` cambia su disco,
  // aggiornando la cache in-place anche se la modifica avviene fuori dall'Editor.
  import.meta.hot.accept((next) => {
    if (!next || typeof next.getStageJSON !== 'function') return;
    for (const st of STAGES) {
      try {
        stageJsonCache.set(st.id, next.getStageJSON(st.id));
      } catch {
        /* ignora eventuali file mancanti durante salvataggi intermedi */
      }
    }
  });
}

/**
 * Every built-in stage in campaign order. The Level Select lists exactly this table,
 * so a new zone only has to be registered here to become selectable.
 */
export const STAGES: readonly StageInfo[] = [
  {
    id: 'act1', zone: 'EMERALD COAST', zoneNumber: 1, act: 1, biome: 'emerald', boss: 'EGGMOBILE WRECKER', music: 'stage',
    card: { title: 'ACT 1', sub: 'EMERALD', accent: '#2088ff' }, build: () => buildStage('act1'),
  },
  {
    id: 'act2', zone: 'EMERALD COAST', zoneNumber: 1, act: 2, biome: 'emerald', boss: 'GIGANORBI MK.II', music: 'stage2',
    card: { title: 'ACT 2', sub: 'SUNSET+H2O', accent: '#f06820' }, build: () => buildStage('act2'),
  },
  {
    id: 'ruins', zone: 'HYDRO RUINS', zoneNumber: 2, act: 1, biome: 'ruins', boss: 'EGGMOBILE HYDRO-MK.II', music: 'ruins',
    card: { title: 'RUINS 1', sub: 'ZONE 2 H2O', accent: '#8040e8' }, build: () => buildStage('ruins'),
  },
  {
    id: 'ruins2', zone: 'HYDRO RUINS', zoneNumber: 2, act: 2, biome: 'ruins', boss: 'EGGMOBILE POSEIDON', music: 'ruins2',
    card: { title: 'RUINS 2', sub: 'SKIM+LASER', accent: '#18a8b8' }, build: () => buildStage('ruins2'),
  },
  {
    id: 'foundry', zone: 'VOLCANO FOUNDRY', zoneNumber: 3, act: 1, biome: 'foundry', boss: 'EGGMOBILE INFERNO', music: 'foundry',
    card: { title: 'FOUNDRY', sub: 'ZONE 3 LAVA', accent: '#e85010' }, build: () => buildStage('foundry'),
  },
  {
    id: 'foundry2', zone: 'VOLCANO FOUNDRY', zoneNumber: 3, act: 2, biome: 'foundry', boss: 'EGGMOBILE VULCAN', music: 'foundry',
    card: { title: 'FOUNDRY 2', sub: 'LAVA RISE', accent: '#c02840' }, build: () => buildStage('foundry2'),
  },
  {
    id: 'glacier', zone: 'FROST GLACIER', zoneNumber: 4, act: 1, biome: 'ice', boss: 'EGGMOBILE FROST', music: 'glacier',
    card: { title: 'GLACIER 1', sub: 'ZONE 4 ICE', accent: '#58c8f0' }, build: () => buildStage('glacier'),
  },
  {
    id: 'glacier2', zone: 'FROST GLACIER', zoneNumber: 4, act: 2, biome: 'ice', boss: 'EGGMOBILE BLIZZARD', music: 'glacier2',
    card: { title: 'GLACIER 2', sub: 'BLIZZARD', accent: '#3080d0' }, build: () => buildStage('glacier2'),
  },
  {
    id: 'jungle', zone: 'VERDANT JUNGLE', zoneNumber: 5, act: 1, biome: 'jungle', boss: 'EGGMOBILE THORN', music: 'jungle',
    card: { title: 'JUNGLE 1', sub: 'ZONE 5 VINE', accent: '#3fa040' }, build: () => buildStage('jungle'),
  },
  {
    id: 'jungle2', zone: 'VERDANT JUNGLE', zoneNumber: 5, act: 2, biome: 'jungle', boss: 'EGGMOBILE MANTIS', music: 'jungle2',
    card: { title: 'JUNGLE 2', sub: 'MANTIS', accent: '#2f7a38' }, build: () => buildStage('jungle2'),
  },
  {
    id: 'desert', zone: 'MIRAGE DESERT', zoneNumber: 6, act: 1, biome: 'desert', boss: 'EGGMOBILE DRILL', music: 'desert',
    card: { title: 'DESERT 1', sub: 'ZONE 6 SAND', accent: '#e0a040' }, build: () => buildStage('desert'),
  },
  {
    id: 'desert2', zone: 'MIRAGE DESERT', zoneNumber: 6, act: 2, biome: 'desert', boss: 'EGGMOBILE PHARAOH', music: 'desert2',
    card: { title: 'DESERT 2', sub: 'PHARAOH', accent: '#c07828' }, build: () => buildStage('desert2'),
  },
  {
    id: 'neon', zone: 'NEON METROPOLIS', zoneNumber: 7, act: 1, biome: 'neon', boss: 'EGGMOBILE DISCO', music: 'neon',
    card: { title: 'NEON 1', sub: 'ZONE 7 CITY', accent: '#ff4ad8' }, build: () => buildStage('neon'),
  },
  {
    id: 'neon2', zone: 'NEON METROPOLIS', zoneNumber: 7, act: 2, biome: 'neon', boss: 'EGGMOBILE PINBALL', music: 'neon2',
    card: { title: 'NEON 2', sub: 'PINBALL', accent: '#8a40ff' }, build: () => buildStage('neon2'),
  },
  {
    id: 'fortress', zone: 'ORBITAL FORTRESS', zoneNumber: 8, act: 1, biome: 'fortress', boss: 'EGGMOBILE GUARDIAN', music: 'fortress',
    card: { title: 'FORTRESS 1', sub: 'ZONE 8 ORB', accent: '#7a8094' }, build: () => buildStage('fortress'),
  },
  {
    id: 'fortress2', zone: 'ORBITAL FORTRESS', zoneNumber: 8, act: 2, biome: 'fortress', boss: 'EGGMOBILE OMEGA', music: 'fortress2',
    card: { title: 'FORTRESS 2', sub: 'FINAL BOSS', accent: '#c02020' }, build: () => buildStage('fortress2'),
  },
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

/**
 * Music of a biome's act: the built-in stage that uses it (custom levels follow their biome). Il bioma di un plugin
 * suona la sua `defaultMusic` (una traccia di serie o una musica di un plugin), altrimenti quella del suo `base`.
 */
export function musicForBiome(biome: BiomeKey | undefined, act: number, theme?: 'morning' | 'sunset'): MusicTrack {
  if (biome && !isBuiltinBiome(biome)) {
    const own = pluginMusicTrack(getBiomePlugin(biome)?.defaultMusic);
    if (own) return own;
  }
  const b = baseBiome(biome);
  if (b === 'emerald') return theme === 'sunset' || act === 2 ? 'stage2' : 'stage';
  const same = STAGES.filter((s) => s.biome === b);
  return (same.find((s) => s.act === act) ?? same[0])?.music ?? 'stage';
}

/** Stages offered by the zone card of the Data Select (every act after Emerald Coast). */
export function zonePickStages(): BuiltInStageId[] {
  return STAGES.filter((s) => s.zoneNumber >= 2).map((s) => s.id);
}

/** Data Select zone card: Tab jumps to the next zone (same act when it exists). */
export function nextZonePick(id: BuiltInStageId): BuiltInStageId {
  const picks = STAGES.filter((s) => s.zoneNumber >= 2);
  const cur = stageInfo(id);
  const zones = [...new Set(picks.map((s) => s.zoneNumber))];
  const nextZone = zones[(zones.indexOf(cur.zoneNumber) + 1) % zones.length];
  const inZone = picks.filter((s) => s.zoneNumber === nextZone);
  return (inZone.find((s) => s.act === cur.act) ?? inZone[0]).id;
}

/** Data Select zone card: Up/Down switches between Act 1 and Act 2 of the same zone. */
export function otherActPick(id: BuiltInStageId): BuiltInStageId {
  const cur = stageInfo(id);
  const other = STAGES.find((s) => s.zoneNumber === cur.zoneNumber && s.act !== cur.act);
  return other ? other.id : id;
}

/** Costruisce un Act della campagna caricandolo dal suo file JSON in `web/src/game/levels/<id>.json`. */
export function buildStage(id: BuiltInStageId): LevelData {
  const info = stageInfo(id);
  return deserializeLevel(getStageJSON(info.id));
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
