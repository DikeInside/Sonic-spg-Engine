/**
 * Modular Plugin API for extending Sonic SPG Engine with custom Biomes, Badniks, and Gimmicks
 * in standalone files without modifying core engine modules.
 */
import type { Player, TerrainMap } from '../engine';
import type { BiomeStyle } from '../gfx/biomeStyle';

export interface BiomePlugin {
  id: string;
  label: string;
  /** Visual tile/platform/bridge style used by renderer & editor previews. */
  style: BiomeStyle;
  /** Default soundtrack key or custom URL. */
  defaultMusic?: string;
}

export interface BadnikPluginContext {
  player: Player;
  terrain: TerrainMap;
  tick: number;
  damagePlayer: (sourceX: number, isSpike?: boolean) => void;
  awardScore: (points: number, x: number, y: number) => void;
}

export interface BadnikInstance {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  data: Record<string, unknown>;
}

export interface BadnikPlugin {
  kind: string;
  label: string;
  hitboxRadius: number;
  create: (x: number, y: number, config?: Record<string, unknown>) => BadnikInstance;
  step: (inst: BadnikInstance, ctx: BadnikPluginContext) => void;
}

export interface GimmickPluginContext {
  player: Player;
  terrain: TerrainMap;
  tick: number;
}

export interface GimmickInstance {
  x: number;
  y: number;
  data: Record<string, unknown>;
}

export interface GimmickPlugin {
  kind: string;
  label: string;
  create: (x: number, y: number, config?: Record<string, unknown>) => GimmickInstance;
  step: (inst: GimmickInstance, ctx: GimmickPluginContext) => void;
}

const biomeRegistry = new Map<string, BiomePlugin>();
const badnikRegistry = new Map<string, BadnikPlugin>();
const gimmickRegistry = new Map<string, GimmickPlugin>();

function assertValidId(id: string, kind: string): void {
  if (!/^[a-z0-9_-]{2,40}$/.test(id)) {
    throw new Error(`Invalid ${kind} plugin id "${id}": use 2-40 lowercase letters, digits, '-' or '_'.`);
  }
}

export function registerBiomePlugin(plugin: BiomePlugin): void {
  assertValidId(plugin.id, 'biome');
  biomeRegistry.set(plugin.id, plugin);
}

export function unregisterBiomePlugin(id: string): boolean {
  return biomeRegistry.delete(id);
}

export function getBiomePlugin(id: string): BiomePlugin | undefined {
  return biomeRegistry.get(id);
}

export function registerBadnikPlugin(plugin: BadnikPlugin): void {
  assertValidId(plugin.kind, 'badnik');
  badnikRegistry.set(plugin.kind, plugin);
}

export function unregisterBadnikPlugin(kind: string): boolean {
  return badnikRegistry.delete(kind);
}

export function getBadnikPlugin(kind: string): BadnikPlugin | undefined {
  return badnikRegistry.get(kind);
}

export function registerGimmickPlugin(plugin: GimmickPlugin): void {
  assertValidId(plugin.kind, 'gimmick');
  gimmickRegistry.set(plugin.kind, plugin);
}

export function unregisterGimmickPlugin(kind: string): boolean {
  return gimmickRegistry.delete(kind);
}

export function getGimmickPlugin(kind: string): GimmickPlugin | undefined {
  return gimmickRegistry.get(kind);
}

export function listPlugins(): { biomes: string[]; badniks: string[]; gimmicks: string[] } {
  return {
    biomes: [...biomeRegistry.keys()],
    badniks: [...badnikRegistry.keys()],
    gimmicks: [...gimmickRegistry.keys()],
  };
}

export function clearCustomPlugins(): void {
  biomeRegistry.clear();
  badnikRegistry.clear();
  gimmickRegistry.clear();
}
