import type { MonitorKind } from './objects';
import { BOSS_PRESETS } from './editorOps';
import type { SonicLevelJSON } from './levelSerializer';

/**
 * Controllo dei livelli che arrivano da fuori: link `#level=`, file `.sonic.json` importati,
 * livello personalizzato e slot salvati nel browser. Un livello costruito ad arte o rovinato
 * non deve poter bloccare la scheda, mandare in errore il caricamento o creare un boss immortale.
 *
 * Gli errori di struttura scartano il livello (null); i valori fuori misura vengono riportati
 * negli stessi limiti dell'editor; gli oggetti con coordinate non valide o tipo sconosciuto
 * vengono tolti.
 */

export const LEVEL_LIMITS = {
  /** Oggetti massimi per ciascun elenco (anelli, nemici, molle…). */
  maxObjectsPerList: 4000,
  maxLoops: 64,
  /** L'editor e la campagna usano solo anelli di raggio 8: altri raggi diventano muri impercorribili. */
  loopRadius: [8, 8],
  bridgeLogs: [4, 24],
  bossHp: [1, 64],
  bossChain: [2, 7],
  bossSpikes: [0, 6],
  swingLinks: [2, 9],
  /** Larghezze, lunghezze e altezze degli oggetti, in pixel. */
  objectSize: [0, 4096],
  nameLength: 40,
  /** Nodi JSON massimi da visitare: oltre, il livello è considerato ostile. */
  maxJsonNodes: 400_000,
} as const;

type EnemyKind = SonicLevelJSON['enemies'][number]['kind'];

// Record completi: se si aggiunge un tipo nuovo, TypeScript chiede di elencarlo anche qui.
const ENEMY_KINDS: Record<EnemyKind, true> = {
  motobug: true,
  buzzbomber: true,
  chopper: true,
  crabmeat: true,
  coconuts: true,
  newtron: true,
  sol: true,
  masher: true,
};

const MONITOR_KINDS: Record<MonitorKind, true> = {
  ring: true,
  shoes: true,
  flame: true,
  bubble: true,
  lightning: true,
  invincibility: true,
};

/** Elenchi di oggetti e i campi di posizione che devono essere numeri veri. */
export const OBJECT_LISTS: Readonly<Record<string, readonly string[]>> = {
  rings: ['x', 'y'],
  springs: ['x', 'y'],
  dashPads: ['x', 'y'],
  spikes: ['x', 'y'],
  monitors: ['x', 'y'],
  checkpoints: ['x', 'y'],
  bumpers: ['x', 'y'],
  pushBlocks: ['x', 'y'],
  rocks: ['x', 'y'],
  breakableWalls: ['x', 'y'],
  bridges: ['x', 'y'],
  movingPlatforms: ['baseX', 'baseY'],
  collapsingLedges: ['x', 'y'],
  swingingPlatforms: ['pivotX', 'pivotY'],
  speedTubes: ['x', 'y'],
  giantRings: ['x', 'y'],
  airBubblers: ['x', 'y'],
  conveyors: ['x', 'y'],
  flameJets: ['x', 'y'],
  iceSheets: ['x', 'y'],
  vines: ['pivotX', 'pivotY'],
  quicksands: ['x', 'y'],
  neonPlatforms: ['x', 'y'],
  gravityZones: ['x'],
  enemies: ['startX', 'startY'],
  pluginBadniks: ['x', 'y'],
  pluginGimmicks: ['x', 'y'],
  scenery: ['x', 'y'],
};

/** Stessa regola dei nomi dei plugin in `plugins.ts`. */
const PLUGIN_KIND = /^[a-z0-9_-]{2,40}$/;
const PLUGIN_CONFIG_KEY = /^[A-Za-z0-9_]{1,32}$/;
const MAX_PLUGIN_CONFIG_KEYS = 16;

/**
 * Oggetti dei plugin: il tipo deve essere un nome valido (anche se quel plugin qui non è
 * registrato: resterà fermo), i parametri solo numeri con nomi semplici.
 */
function sanitizePluginObjects(list: JsonRecord[]): JsonRecord[] {
  return list
    .filter((o) => typeof o.kind === 'string' && PLUGIN_KIND.test(o.kind))
    .map((o) => {
      const config: Record<string, number> = {};
      if (isRecord(o.config)) {
        for (const [k, v] of Object.entries(o.config)) {
          if (Object.keys(config).length >= MAX_PLUGIN_CONFIG_KEYS) break;
          if (PLUGIN_CONFIG_KEY.test(k) && isFiniteNumber(v)) config[k] = v;
        }
      }
      return { kind: o.kind, x: o.x, y: o.y, config };
    });
}

/** Campi di misura degli oggetti (larghezze, lunghezze) riportati in `objectSize`. */
const SIZE_FIELDS = ['width', 'w', 'h', 'height', 'length'] as const;

type JsonRecord = Record<string, unknown>;

function isRecord(v: unknown): v is JsonRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clampInt(v: unknown, [min, max]: readonly [number, number], fallback: number): number {
  const n = isFiniteNumber(v) ? Math.round(v) : fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanText(v: unknown, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const t = v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, LEVEL_LIMITS.nameLength);
  return t || fallback;
}

/**
 * Ogni numero deve essere finito (JSON.parse trasforma `1e999` in Infinity) e la struttura
 * non può essere smisurata. Visita iterativa: niente ricorsione da far traboccare.
 */
function allNumbersFiniteAndBounded(root: unknown): boolean {
  const stack: unknown[] = [root];
  let visited = 0;
  while (stack.length > 0) {
    const v = stack.pop();
    if (++visited > LEVEL_LIMITS.maxJsonNodes) return false;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return false;
    } else if (Array.isArray(v)) {
      for (const item of v) stack.push(item);
    } else if (isRecord(v)) {
      for (const key of Object.keys(v)) stack.push(v[key]);
    }
  }
  return true;
}

/** Restituisce una copia del livello resa sicura, oppure null se non è un livello valido. */
export function sanitizeLevelJSON(raw: unknown): SonicLevelJSON | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  if (!allNumbersFiniteAndBounded(raw)) return null;
  if (!isFiniteNumber(raw.width) || !isFiniteNumber(raw.height)) return null;
  if (!isFiniteNumber(raw.spawnX) || !isFiniteNumber(raw.spawnY)) return null;

  const width = Math.floor(raw.width);
  const height = Math.floor(raw.height);
  const solidRuns = raw.solidRuns;
  if (!Array.isArray(solidRuns) || solidRuns.length > Math.max(1, width * height)) return null;
  for (const run of solidRuns) {
    if (!Array.isArray(run) || run.length !== 2) return null;
    const [tileId, count] = run;
    if (!Number.isInteger(tileId) || tileId < 0 || tileId > 0xffff) return null;
    if (!Number.isInteger(count) || count < 1) return null;
  }

  // Da qui si lavora su una copia: l'oggetto ricevuto resta com'era.
  const json = JSON.parse(JSON.stringify(raw)) as JsonRecord;

  for (const [key, coords] of Object.entries(OBJECT_LISTS)) {
    const list = json[key];
    if (list === undefined || list === null) {
      json[key] = [];
      continue;
    }
    if (!Array.isArray(list)) return null;
    json[key] = list
      .slice(0, LEVEL_LIMITS.maxObjectsPerList)
      .filter((o): o is JsonRecord => isRecord(o) && coords.every((c) => isFiniteNumber(o[c])))
      .map((o) => {
        for (const f of SIZE_FIELDS) {
          if (f in o) o[f] = clampInt(o[f], LEVEL_LIMITS.objectSize, 0);
        }
        return o;
      });
  }

  const loops = Array.isArray(json.loops) ? json.loops : [];
  json.loops = loops
    .filter(
      (l): l is JsonRecord =>
        isRecord(l) &&
        Number.isInteger(l.centerTx) &&
        Number.isInteger(l.bottomFloorTy) &&
        (l.centerTx as number) >= 0 &&
        (l.centerTx as number) < width &&
        (l.bottomFloorTy as number) >= 0 &&
        (l.bottomFloorTy as number) < height
    )
    .slice(0, LEVEL_LIMITS.maxLoops)
    .map((l) => ({ ...l, radiusTiles: clampInt(l.radiusTiles, LEVEL_LIMITS.loopRadius, 8) }));

  json.bridges = (json.bridges as JsonRecord[]).map((b) => ({
    ...b,
    logCount: clampInt(b.logCount, LEVEL_LIMITS.bridgeLogs, 12),
  }));
  json.enemies = (json.enemies as JsonRecord[]).filter(
    (e) => typeof e.kind === 'string' && Object.prototype.hasOwnProperty.call(ENEMY_KINDS, e.kind)
  );
  json.pluginBadniks = sanitizePluginObjects(json.pluginBadniks as JsonRecord[]);
  json.pluginGimmicks = sanitizePluginObjects(json.pluginGimmicks as JsonRecord[]);
  json.monitors = (json.monitors as JsonRecord[]).filter(
    (m) => typeof m.kind === 'string' && Object.prototype.hasOwnProperty.call(MONITOR_KINDS, m.kind)
  );
  json.swingingPlatforms = (json.swingingPlatforms as JsonRecord[]).map((s) => ({
    ...s,
    chainLinks: clampInt(s.chainLinks, LEVEL_LIMITS.swingLinks, 5),
  }));

  json.boss = sanitizeBoss(json.boss);
  json.name = cleanText(json.name, 'CUSTOM LEVEL');
  json.zoneName = cleanText(json.zoneName, 'CUSTOM ZONE');
  return json as unknown as SonicLevelJSON;
}

function sanitizeBoss(raw: unknown): JsonRecord | null {
  if (!isRecord(raw)) return null;
  const coords = ['homeX', 'homeY', 'arenaMinX', 'arenaMaxX', 'triggerX'];
  if (!coords.every((c) => isFiniteNumber(raw[c]))) return null;
  const boss: JsonRecord = { ...raw };
  if (boss.kind !== undefined && !(typeof boss.kind === 'string' && Object.prototype.hasOwnProperty.call(BOSS_PRESETS, boss.kind))) {
    boss.kind = undefined;
  }
  boss.name = cleanText(boss.name, 'BOSS');
  boss.maxHp = clampInt(boss.maxHp, LEVEL_LIMITS.bossHp, 8);
  boss.spikeCount = clampInt(boss.spikeCount, LEVEL_LIMITS.bossSpikes, 0);
  if (boss.chainLinks !== undefined) boss.chainLinks = clampInt(boss.chainLinks, LEVEL_LIMITS.bossChain, 4);
  boss.dropSignpostOnDefeat = Boolean(boss.dropSignpostOnDefeat);
  return boss;
}
