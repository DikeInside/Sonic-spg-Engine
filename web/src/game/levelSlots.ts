import { ownWater } from '../gfx/biomeAtmosphere';
import { baseBiome } from './biome';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { SonicLevelJSON, deserializeLevel, serializeLevel } from './levelSerializer';
import { sanitizeLevelJSON } from './levelValidation';

/**
 * Level Editor v3 — multiple custom save slots in localStorage, each with a
 * small terrain thumbnail. The legacy single "custom level" key stays in use
 * for the Data Select EDITOR slot (it always plays the last saved level).
 */

export const SLOTS_STORAGE_KEY = 'sonic3_custom_slots_v1';
export const MAX_LEVEL_SLOTS = 8;

export interface LevelSlot {
  id: string;
  name: string;
  savedAt: number;
  /** PNG data URL (or '' when thumbnails are unavailable, e.g. in tests). */
  thumb: string;
  level: SonicLevelJSON;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export type SaveSlotResult =
  | { ok: true; slot: LevelSlot; created: boolean }
  | { ok: false; reason: 'full' | 'quota' | 'unavailable' };

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isSlot(v: unknown): v is LevelSlot {
  if (!v || typeof v !== 'object') return false;
  const s = v as Partial<LevelSlot>;
  return (
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    typeof s.savedAt === 'number' &&
    !!s.level &&
    (s.level as SonicLevelJSON).version === 1
  );
}

/** All slots, most recently saved first. Corrupt entries are skipped. */
export function listLevelSlots(storage: StorageLike | null = defaultStorage()): LevelSlot[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SLOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isSlot)
      .map((s) => ({ ...s, thumb: typeof s.thumb === 'string' ? s.thumb : '' }))
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

function writeSlots(storage: StorageLike, slots: LevelSlot[]): boolean {
  try {
    storage.setItem(SLOTS_STORAGE_KEY, JSON.stringify(slots));
    return true;
  } catch {
    return false;
  }
}

function newSlotId(now: number): string {
  return `${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * Save the level into `slotId` (overwrite) or into a new slot.
 * A new slot is refused when all MAX_LEVEL_SLOTS are taken.
 */
export function saveLevelSlot(
  level: LevelData,
  thumb: string,
  slotId: string | null,
  storage: StorageLike | null = defaultStorage(),
  now: number = Date.now()
): SaveSlotResult {
  if (!storage) return { ok: false, reason: 'unavailable' };
  const slots = listLevelSlots(storage);
  const existing = slotId ? slots.find((s) => s.id === slotId) : undefined;
  if (!existing && slots.length >= MAX_LEVEL_SLOTS) return { ok: false, reason: 'full' };

  const slot: LevelSlot = {
    id: existing?.id ?? newSlotId(now),
    name: level.name,
    savedAt: now,
    thumb,
    level: serializeLevel(level),
  };
  const next = existing ? slots.map((s) => (s.id === slot.id ? slot : s)) : [slot, ...slots];
  if (!writeSlots(storage, next)) return { ok: false, reason: 'quota' };
  return { ok: true, slot, created: !existing };
}

export function loadLevelSlot(id: string, storage: StorageLike | null = defaultStorage()): LevelData | null {
  const slot = listLevelSlots(storage).find((s) => s.id === id);
  if (!slot) return null;
  try {
    const json = sanitizeLevelJSON(slot.level);
    return json ? deserializeLevel(json) : null;
  } catch {
    return null;
  }
}

export function deleteLevelSlot(id: string, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  const slots = listLevelSlots(storage);
  const next = slots.filter((s) => s.id !== id);
  if (next.length === slots.length) return false;
  return writeSlots(storage, next);
}

/** Tiny side-view thumbnail of the terrain (sky, ground, water band, boss arena). */
export function renderLevelThumbnail(level: LevelData, width = 120, height = 30): string {
  if (typeof document === 'undefined') return '';
  try {
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const ctx = cv.getContext('2d');
    if (!ctx) return '';
    const t = level.terrain;
    const look = baseBiome(level.biome);
    const ruins = look === 'ruins';
    const foundry = look === 'foundry';
    const sunset = level.theme === 'sunset';
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, foundry ? '#1a0608' : ruins ? '#140c38' : sunset ? '#f86828' : '#2878f8');
    sky.addColorStop(1, foundry ? '#6a1a0c' : ruins ? '#3a2468' : sunset ? '#f8c050' : '#a8e0ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const sx = width / t.width;
    const sy = height / t.height;
    for (let tx = 0; tx < t.width; tx++) {
      for (let ty = 0; ty < t.height; ty++) {
        const id = t.solid[ty * t.width + tx];
        if (id === TILE.EMPTY) continue;
        const top = id === TILE.GRASS_FLAT || id === TILE.PLATFORM_GRASS;
        ctx.fillStyle = foundry
          ? top
            ? '#ffb020'
            : '#4a3036'
          : ruins
            ? top
              ? '#40c8a0'
              : '#2a6a70'
            : top
              ? '#38d840'
              : '#a85818';
        ctx.fillRect(Math.floor(tx * sx), Math.floor(ty * sy), Math.ceil(sx), Math.ceil(sy));
      }
    }
    if (level.waterLevelY !== undefined) {
      const wy = Math.floor((level.waterLevelY / t.pixelHeight) * height);
      ctx.fillStyle = ownWater(level.biome, sunset)?.color ?? 'rgba(32, 168, 255, 0.45)';
      ctx.fillRect(0, wy, width, height - wy);
    }
    if (level.objects.lavaLevelY !== null) {
      const ly = Math.floor((level.objects.lavaLevelY / t.pixelHeight) * height);
      ctx.fillStyle = '#ff6010';
      ctx.fillRect(0, ly, width, height - ly);
    }
    const boss = level.objects.boss;
    if (boss) {
      ctx.fillStyle = 'rgba(255, 56, 72, 0.55)';
      ctx.fillRect(Math.floor((boss.arenaMinX / t.pixelWidth) * width), 0, Math.max(2, Math.ceil(((boss.arenaMaxX - boss.arenaMinX) / t.pixelWidth) * width)), 3);
    }
    return cv.toDataURL('image/png');
  } catch {
    return '';
  }
}
