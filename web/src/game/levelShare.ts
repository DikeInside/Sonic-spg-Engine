import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { SonicLevelJSON, deserializeLevel, encodeSolidRLE, serializeLevel } from './levelSerializer';
import { sanitizeLevelJSON } from './levelValidation';

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Un link più lungo di così non è un livello dell'editor. */
const MAX_SHARE_CODE_CHARS = 3_000_000;
/** Tetto del JSON decompresso: un link piccolo non deve gonfiarsi fino a esaurire la memoria. */
const MAX_LEVEL_JSON_BYTES = 4 * 1024 * 1024;

async function streamTransform(
  input: Uint8Array,
  stream: TransformStream<Uint8Array, Uint8Array>,
  maxBytes = Number.POSITIVE_INFINITY
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  writer.write(input).catch(() => {});
  writer.close().catch(() => {});

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
      if (total > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new Error('decompressed level too large');
      }
    }
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.length;
  }
  return merged;
}

/**
 * Compresses a portable SonicLevelJSON into a compact URL-hash safe string!
 * Uses native CompressionStream('deflate-raw') when available (`z:` prefix),
 * falling back cleanly to UTF-8 base64url (`j:` prefix).
 */
export async function encodeLevelToShareCode(json: SonicLevelJSON): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(json));
  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await streamTransform(
        raw,
        new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>
      );
      return `z:${bytesToBase64Url(compressed)}`;
    } catch {
      // Fallback to uncompressed base64url
    }
  }
  return `j:${bytesToBase64Url(raw)}`;
}

/** Decodes a share code (`z:...` or `j:...`) back into a validated, sanitized SonicLevelJSON. */
export async function decodeLevelFromShareCode(code: string): Promise<SonicLevelJSON | null> {
  try {
    const trimmed = code.trim();
    if (trimmed.length > MAX_SHARE_CODE_CHARS) return null;
    let rawBytes: Uint8Array;
    if (trimmed.startsWith('z:')) {
      if (typeof DecompressionStream === 'undefined') return null;
      const comp = base64UrlToBytes(trimmed.slice(2));
      rawBytes = await streamTransform(
        comp,
        new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
        MAX_LEVEL_JSON_BYTES
      );
    } else if (trimmed.startsWith('j:')) {
      rawBytes = base64UrlToBytes(trimmed.slice(2));
    } else {
      rawBytes = base64UrlToBytes(trimmed);
    }
    if (rawBytes.length > MAX_LEVEL_JSON_BYTES) return null;
    return sanitizeLevelJSON(JSON.parse(new TextDecoder().decode(rawBytes)));
  } catch {
    return null;
  }
}

/**
 * Pure Box-Fill tool for the Level Editor!
 * - `erase=false`: fills top row with GRASS_FLAT (or DIRT_FULL if directly under solid terrain)
 *   and all lower rows with DIRT_FULL.
 * - `erase=true`: clears all solid tiles in the rectangle to EMPTY.
 * Returns count of modified tiles.
 */
export function applyBoxFill(
  level: LevelData,
  tx1: number,
  ty1: number,
  tx2: number,
  ty2: number,
  erase: boolean
): number {
  const t = level.terrain;
  const minX = Math.max(0, Math.min(tx1, tx2));
  const maxX = Math.min(t.width - 1, Math.max(tx1, tx2));
  const minY = Math.max(0, Math.min(ty1, ty2));
  const maxY = Math.min(t.height - 1, Math.max(ty1, ty2));

  let changed = 0;
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (erase) {
        if (t.solid[ty * t.width + tx] !== TILE.EMPTY) {
          t.setTile(tx, ty, TILE.EMPTY, 'solid');
          changed++;
        }
      } else {
        const tileAboveSolid = ty > 0 && t.solid[(ty - 1) * t.width + tx] !== TILE.EMPTY;
        const tileId = ty === minY && !tileAboveSolid ? TILE.GRASS_FLAT : TILE.DIRT_FULL;
        t.setTile(tx, ty, tileId, 'solid');
        changed++;
      }
    }
  }
  return changed;
}

export interface ResizeReport {
  /** Oggetti tolti perché finiti oltre il nuovo bordo destro. */
  removed: number;
  /** Il boss era oltre il bordo: tolto, e il cartello di fine atto torna visibile. */
  bossRemoved: boolean;
}

/** Prima riga solida dall'alto nella colonna `tx`, in pixel; null se la colonna è vuota. */
function surfaceYAt(terrain: TerrainMap, tx: number): number | null {
  for (let ty = 0; ty < terrain.height; ty++) {
    if (terrain.solid[ty * terrain.width + tx] !== TILE.EMPTY) return ty * TILE_SIZE;
  }
  return null;
}

/**
 * Restringendo la mappa, toglie gli oggetti rimasti oltre il bordo destro (irraggiungibili).
 * Se sparisce il boss, il cartello di fine atto torna visibile (o viene creato), così il livello
 * resta completabile.
 */
function dropObjectsBeyond(snap: SonicLevelJSON, limitPx: number, terrain: TerrainMap): ResizeReport {
  let removed = 0;
  const keep = <T>(arr: T[], x: (o: T) => number): T[] => {
    const kept = arr.filter((o) => x(o) < limitPx);
    removed += arr.length - kept.length;
    return kept;
  };
  const keepOpt = <T>(arr: T[] | undefined, x: (o: T) => number): T[] | undefined =>
    arr ? keep(arr, x) : arr;

  snap.rings = keep(snap.rings, (o) => o.x);
  snap.springs = keep(snap.springs, (o) => o.x);
  snap.dashPads = keep(snap.dashPads, (o) => o.x);
  snap.spikes = keep(snap.spikes, (o) => o.x);
  snap.monitors = keep(snap.monitors, (o) => o.x);
  snap.checkpoints = keep(snap.checkpoints, (o) => o.x);
  snap.rocks = keep(snap.rocks, (o) => o.x);
  snap.breakableWalls = keep(snap.breakableWalls, (o) => o.x);
  snap.bridges = keep(snap.bridges, (o) => o.x);
  snap.movingPlatforms = keep(snap.movingPlatforms, (o) => o.baseX);
  snap.enemies = keep(snap.enemies, (o) => o.startX);
  snap.scenery = keep(snap.scenery, (o) => o.x);
  snap.bumpers = keepOpt(snap.bumpers, (o) => o.x);
  snap.pushBlocks = keepOpt(snap.pushBlocks, (o) => o.x);
  snap.collapsingLedges = keepOpt(snap.collapsingLedges, (o) => o.x);
  snap.swingingPlatforms = keepOpt(snap.swingingPlatforms, (o) => o.pivotX);
  snap.speedTubes = keepOpt(snap.speedTubes, (o) => o.x);
  snap.giantRings = keepOpt(snap.giantRings, (o) => o.x);
  snap.airBubblers = keepOpt(snap.airBubblers, (o) => o.x);
  snap.conveyors = keepOpt(snap.conveyors, (o) => o.x);
  snap.flameJets = keepOpt(snap.flameJets, (o) => o.x);
  snap.iceSheets = keepOpt(snap.iceSheets, (o) => o.x);
  snap.vines = keepOpt(snap.vines, (o) => o.pivotX);
  snap.quicksands = keepOpt(snap.quicksands, (o) => o.x);
  snap.neonPlatforms = keepOpt(snap.neonPlatforms, (o) => o.x);
  snap.gravityZones = keepOpt(snap.gravityZones, (o) => o.x);
  snap.pluginBadniks = keepOpt(snap.pluginBadniks, (o) => o.x);
  snap.pluginGimmicks = keepOpt(snap.pluginGimmicks, (o) => o.x);

  if (snap.capsule && snap.capsule.x >= limitPx) {
    snap.capsule = null;
    removed++;
  }

  let bossRemoved = false;
  if (snap.boss) {
    if (snap.boss.homeX >= limitPx || snap.boss.triggerX >= limitPx) {
      snap.boss = null;
      bossRemoved = true;
      removed++;
    } else {
      snap.boss.arenaMaxX = Math.min(snap.boss.arenaMaxX, limitPx);
    }
  }

  if (bossRemoved) {
    if (snap.signpost) {
      snap.signpost.hidden = false;
    } else {
      const tx = Math.max(0, Math.floor(limitPx / TILE_SIZE) - 14);
      const groundY = surfaceYAt(terrain, tx);
      if (groundY !== null) snap.signpost = { x: tx * TILE_SIZE, y: groundY, groundY };
    }
  }
  return { removed, bossRemoved };
}

/**
 * Resizes a level's tile width, keeping terrain, loops and objects that still fit.
 * When expanding, extends a flat ground floor along the new columns so Sonic can run right away.
 * When shrinking, objects past the new right edge are removed (see `report`).
 */
export function resizeLevelWidth(level: LevelData, newWidth: number, report?: ResizeReport): LevelData {
  const clampedW = Math.max(120, Math.min(400, Math.floor(newWidth)));
  const oldT = level.terrain;
  const H = oldT.height;
  const newTerrain = new TerrainMap(clampedW, H);

  const copyW = Math.min(oldT.width, clampedW);
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < copyW; tx++) {
      newTerrain.solid[ty * clampedW + tx] = oldT.solid[ty * oldT.width + tx];
    }
  }

  // If expanding, extend flat ground at ty=26 so the new right wing is immediately playable
  if (clampedW > oldT.width) {
    const groundTy = Math.min(H - 6, 26);
    for (let tx = oldT.width; tx < clampedW; tx++) {
      newTerrain.setTile(tx, groundTy, TILE.GRASS_FLAT, 'solid');
      for (let ty = groundTy + 1; ty < H; ty++) {
        newTerrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
      }
    }
  }

  // Serialize & rebuild objects cleanly, clamping out-of-bounds loops/spawn/signpost/switchers
  const snap = serializeLevel(level);
  const copyLayer = (target: 'planeA' | 'planeB' | 'fg'): Array<[number, number]> | undefined => {
    const out = new Uint16Array(clampedW * H);
    let hasAny = false;
    const src = target === 'planeA' ? oldT.planeA : target === 'planeB' ? oldT.planeB : oldT.fgOverlay;
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < copyW; tx++) {
        const id = src[ty * oldT.width + tx];
        if (id !== TILE.EMPTY && !oldT.isLoopOwned(tx, ty, target)) {
          out[ty * clampedW + tx] = id;
          hasAny = true;
        }
      }
    }
    return hasAny ? encodeSolidRLE(out) : undefined;
  };
  snap.width = clampedW;
  snap.solidRuns = encodeSolidRLE(newTerrain.solid);
  const nextA = copyLayer('planeA');
  const nextB = copyLayer('planeB');
  const nextFg = copyLayer('fg');
  if (nextA) snap.planeARuns = nextA; else delete snap.planeARuns;
  if (nextB) snap.planeBRuns = nextB; else delete snap.planeBRuns;
  if (nextFg) snap.fgRuns = nextFg; else delete snap.fgRuns;

  const maxPx = clampedW * TILE_SIZE - 32;
  snap.spawnX = Math.min(snap.spawnX, maxPx);
  snap.loops = snap.loops.filter((l) => l.centerTx + l.radiusTiles < clampedW);
  if (snap.switchers) {
    snap.switchers = snap.switchers.filter((sw) => sw.x < clampedW * TILE_SIZE);
    if (snap.switchers.length === 0) delete snap.switchers;
  }
  if (snap.signpost) {
    snap.signpost.x = Math.min(snap.signpost.x, maxPx - 32);
  }
  const dropped = dropObjectsBeyond(snap, clampedW * TILE_SIZE, newTerrain);
  if (report) {
    report.removed = dropped.removed;
    report.bossRemoved = dropped.bossRemoved;
  }

  return deserializeLevel(snap);
}
