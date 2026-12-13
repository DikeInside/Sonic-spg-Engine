import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { LevelData } from './levelEmeraldCoast';
import { SonicLevelJSON, deserializeLevel, encodeSolidRLE, serializeLevel } from './levelSerializer';
import { LEVEL_LIMITS, sanitizeLevelJSON } from './levelValidation';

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
 * Restringendo la mappa in larghezza o in altezza, toglie gli oggetti rimasti oltre il bordo
 * destro o inferiore (irraggiungibili). Se sparisce il boss, il cartello di fine atto torna
 * visibile (o viene creato), così il livello resta completabile.
 */
function dropObjectsOutside(
  snap: SonicLevelJSON,
  limitX: number,
  limitY: number,
  terrain: TerrainMap
): ResizeReport {
  let removed = 0;
  const keep = <T>(arr: T[], x: (o: T) => number, y?: (o: T) => number): T[] => {
    const kept = arr.filter((o) => x(o) < limitX && (y === undefined || y(o) < limitY));
    removed += arr.length - kept.length;
    return kept;
  };
  const keepOpt = <T>(arr: T[] | undefined, x: (o: T) => number, y?: (o: T) => number): T[] | undefined =>
    arr ? keep(arr, x, y) : arr;

  snap.rings = keep(snap.rings, (o) => o.x, (o) => o.y);
  snap.springs = keep(snap.springs, (o) => o.x, (o) => o.y);
  snap.dashPads = keep(snap.dashPads, (o) => o.x, (o) => o.y);
  snap.spikes = keep(snap.spikes, (o) => o.x, (o) => o.y);
  snap.monitors = keep(snap.monitors, (o) => o.x, (o) => o.y);
  snap.checkpoints = keep(snap.checkpoints, (o) => o.x, (o) => o.y);
  snap.rocks = keep(snap.rocks, (o) => o.x, (o) => o.y);
  snap.breakableWalls = keep(snap.breakableWalls, (o) => o.x, (o) => o.y);
  snap.bridges = keep(snap.bridges, (o) => o.x, (o) => o.y);
  snap.movingPlatforms = keep(snap.movingPlatforms, (o) => o.baseX, (o) => o.baseY);
  snap.enemies = keep(snap.enemies, (o) => o.startX, (o) => o.startY);
  snap.scenery = keep(snap.scenery, (o) => o.x, (o) => o.y);
  snap.bumpers = keepOpt(snap.bumpers, (o) => o.x, (o) => o.y);
  snap.pushBlocks = keepOpt(snap.pushBlocks, (o) => o.x, (o) => o.y);
  snap.collapsingLedges = keepOpt(snap.collapsingLedges, (o) => o.x, (o) => o.y);
  snap.swingingPlatforms = keepOpt(snap.swingingPlatforms, (o) => o.pivotX, (o) => o.pivotY);
  snap.speedTubes = keepOpt(snap.speedTubes, (o) => o.x, (o) => o.y);
  snap.giantRings = keepOpt(snap.giantRings, (o) => o.x, (o) => o.y);
  snap.airBubblers = keepOpt(snap.airBubblers, (o) => o.x, (o) => o.y);
  snap.conveyors = keepOpt(snap.conveyors, (o) => o.x, (o) => o.y);
  snap.flameJets = keepOpt(snap.flameJets, (o) => o.x, (o) => o.y);
  snap.iceSheets = keepOpt(snap.iceSheets, (o) => o.x, (o) => o.y);
  snap.vines = keepOpt(snap.vines, (o) => o.pivotX, (o) => o.pivotY);
  snap.quicksands = keepOpt(snap.quicksands, (o) => o.x, (o) => o.y);
  snap.neonPlatforms = keepOpt(snap.neonPlatforms, (o) => o.x, (o) => o.y);
  snap.gravityZones = keepOpt(snap.gravityZones, (o) => o.x);
  snap.pluginBadniks = keepOpt(snap.pluginBadniks, (o) => o.x, (o) => o.y);
  snap.pluginGimmicks = keepOpt(snap.pluginGimmicks, (o) => o.x, (o) => o.y);

  if (snap.capsule && (snap.capsule.x >= limitX || snap.capsule.y >= limitY)) {
    snap.capsule = null;
    removed++;
  }

  let bossRemoved = false;
  if (snap.boss) {
    if (snap.boss.homeX >= limitX || snap.boss.triggerX >= limitX || snap.boss.homeY >= limitY) {
      snap.boss = null;
      bossRemoved = true;
      removed++;
    } else {
      snap.boss.arenaMaxX = Math.min(snap.boss.arenaMaxX, limitX);
    }
  }

  if (bossRemoved) {
    if (snap.signpost) {
      snap.signpost.hidden = false;
    } else {
      const tx = Math.max(0, Math.floor(limitX / TILE_SIZE) - 14);
      const groundY = surfaceYAt(terrain, tx);
      if (groundY !== null) snap.signpost = { x: tx * TILE_SIZE, y: groundY, groundY };
    }
  }
  return { removed, bossRemoved };
}

/**
 * Interpreta una stringa inserita nell'editor per le dimensioni della mappa:
 * accetta `"600x60"`, `"600×60"`, `"600 60"`, `"600,60"` oppure un solo numero `"600"` (cambia solo la larghezza).
 * Restituisce `null` se la stringa non è valida.
 */
export function parseLevelSizeInput(
  raw: string,
  currentWidth: number,
  currentHeight: number
): { width: number; height: number } | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const parts = cleaned.split(/[x×,\s]+/i).filter(Boolean);
  if (parts.length === 1) {
    const w = Number(parts[0]);
    if (!Number.isFinite(w) || w <= 0) return null;
    return {
      width: Math.max(LEVEL_LIMITS.levelWidth[0], Math.min(LEVEL_LIMITS.levelWidth[1], Math.round(w))),
      height: currentHeight,
    };
  }
  if (parts.length === 2) {
    const w = Number(parts[0]);
    const h = Number(parts[1]);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
    return {
      width: Math.max(LEVEL_LIMITS.levelWidth[0], Math.min(LEVEL_LIMITS.levelWidth[1], Math.round(w))),
      height: Math.max(LEVEL_LIMITS.levelHeight[0], Math.min(LEVEL_LIMITS.levelHeight[1], Math.round(h))),
    };
  }
  return null;
}

/**
 * Ridimensiona liberamente larghezza (`40..2048`) e altezza (`20..256`) del livello in tile,
 * conservando terreno, customTiles, strati A/B/FG manuali, loop, switcher e oggetti che restano dentro.
 * Allargando a destra stende il pavimento piatto sulle nuove colonne; restringendo rimuove gli oggetti fuori bordo.
 */
export function resizeLevel(
  level: LevelData,
  newWidth: number,
  newHeight: number,
  report?: ResizeReport
): LevelData {
  const clampedW = Math.max(
    LEVEL_LIMITS.levelWidth[0],
    Math.min(LEVEL_LIMITS.levelWidth[1], Math.floor(newWidth))
  );
  const clampedH = Math.max(
    LEVEL_LIMITS.levelHeight[0],
    Math.min(LEVEL_LIMITS.levelHeight[1], Math.floor(newHeight))
  );
  const oldT = level.terrain;
  const newTerrain = new TerrainMap(clampedW, clampedH);

  const copyW = Math.min(oldT.width, clampedW);
  const copyH = Math.min(oldT.height, clampedH);
  for (let ty = 0; ty < copyH; ty++) {
    for (let tx = 0; tx < copyW; tx++) {
      newTerrain.solid[ty * clampedW + tx] = oldT.solid[ty * oldT.width + tx];
    }
  }

  // Se si allarga a destra, estende un pavimento piatto sulle nuove colonne così il tratto è subito giocabile.
  if (clampedW > oldT.width) {
    const groundTy = Math.max(2, Math.min(clampedH - 6, 26));
    for (let tx = oldT.width; tx < clampedW; tx++) {
      newTerrain.setTile(tx, groundTy, TILE.GRASS_FLAT, 'solid');
      for (let ty = groundTy + 1; ty < clampedH; ty++) {
        newTerrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
      }
    }
  }

  const snap = serializeLevel(level);
  const copyLayer = (target: 'planeA' | 'planeB' | 'fg'): Array<[number, number]> | undefined => {
    const out = new Uint16Array(clampedW * clampedH);
    let hasAny = false;
    const src = target === 'planeA' ? oldT.planeA : target === 'planeB' ? oldT.planeB : oldT.fgOverlay;
    for (let ty = 0; ty < copyH; ty++) {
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
  snap.height = clampedH;
  snap.solidRuns = encodeSolidRLE(newTerrain.solid);
  const nextA = copyLayer('planeA');
  const nextB = copyLayer('planeB');
  const nextFg = copyLayer('fg');
  if (nextA) snap.planeARuns = nextA;
  else delete snap.planeARuns;
  if (nextB) snap.planeBRuns = nextB;
  else delete snap.planeBRuns;
  if (nextFg) snap.fgRuns = nextFg;
  else delete snap.fgRuns;

  const limitX = clampedW * TILE_SIZE;
  const limitY = clampedH * TILE_SIZE;
  snap.spawnX = Math.min(snap.spawnX, limitX - 32);
  snap.spawnY = Math.min(snap.spawnY, limitY - 32);
  if (typeof snap.waterLevelY === 'number' && snap.waterLevelY >= limitY) {
    snap.waterLevelY = limitY - TILE_SIZE;
  }
  if (typeof snap.lavaLevelY === 'number' && snap.lavaLevelY >= limitY) {
    snap.lavaLevelY = limitY - TILE_SIZE;
  }
  if (snap.lavaRise) {
    if (snap.lavaRise.triggerX >= limitX) {
      snap.lavaRise = null;
    } else {
      snap.lavaRise.stopX = Math.min(snap.lavaRise.stopX, limitX);
      snap.lavaRise.topY = Math.min(snap.lavaRise.topY, limitY - TILE_SIZE * 2);
    }
  }

  snap.loops = snap.loops.filter(
    (l) => l.centerTx + l.radiusTiles < clampedW && l.bottomFloorTy < clampedH
  );
  if (snap.switchers) {
    snap.switchers = snap.switchers.filter((sw) => sw.x < limitX && sw.y < limitY);
    if (snap.switchers.length === 0) delete snap.switchers;
  }
  if (snap.signpost) {
    snap.signpost.x = Math.min(snap.signpost.x, limitX - 64);
    snap.signpost.y = Math.min(snap.signpost.y, limitY - 32);
    if (typeof snap.signpost.groundY === 'number') {
      snap.signpost.groundY = Math.min(snap.signpost.groundY, limitY - 32);
    }
  }

  const dropped = dropObjectsOutside(snap, limitX, limitY, newTerrain);
  if (report) {
    report.removed = dropped.removed;
    report.bossRemoved = dropped.bossRemoved;
  }

  return deserializeLevel(snap);
}

/** Ridimensiona la larghezza del livello (`40..2048` tile), lasciando invariata l'altezza. */
export function resizeLevelWidth(level: LevelData, newWidth: number, report?: ResizeReport): LevelData {
  return resizeLevel(level, newWidth, level.terrain.height, report);
}

/** Ridimensiona l'altezza del livello (`20..256` tile), lasciando invariata la larghezza. */
export function resizeLevelHeight(level: LevelData, newHeight: number, report?: ResizeReport): LevelData {
  return resizeLevel(level, level.terrain.width, newHeight, report);
}
