import type { BuiltInStageId } from './stages';
import type { RunKind } from './stageSim';
import type { LevelData } from './levelEmeraldCoast';
import { serializeLevel } from './levelSerializer';

// V1 comprendeva anche partenze dal boss. V2 usava gli stessi id, ma i percorsi
// precedenti. La versione riguarda solo i risultati, non Continua o gli slot.
const CAMPAIGN_VERSION = 'v3';
const TIDE_VERSION = 'v3.1';

function routeVersion(id: BuiltInStageId) {
  return id === 'act1' ? TIDE_VERSION : CAMPAIGN_VERSION;
}

const recordsKey = (version: string) => `sonic3_records_${version}`;

interface RunMode extends RunKind {
  /** Solo NUOVA PARTITA e CONTINUA possono scrivere il salvataggio di Avventura. */
  adventure?: boolean;
  atBoss?: boolean;
  editor?: boolean;
  /** Prova iniziata in un altro Act della stessa partita. */
  practice?: boolean;
}

export interface RunResults {
  adventure: boolean;
  practice: boolean;
  stage: BuiltInStageId | null;
  ghost: string | null;
}

/** Identificatore compatto del livello iniziale. Due mappe con lo stesso nome possono essere diverse. */
function customGhostKey(level: LevelData): string {
  const json = serializeLevel(level);
  if (json.signpost) json.signpost.hidden ??= false;
  const text = JSON.stringify(json);
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b, 33) ^ c;
  }
  return `custom:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
}

/** Si decide una volta all'ingresso, prima che cambino anelli, oggetti e terreno. */
export function runResults(level: BuiltInStageId | LevelData, mode: RunMode): RunResults {
  if (mode.practice || mode.atBoss || mode.bossRush || mode.superTest || mode.editor || mode.fromPoint) {
    return { adventure: false, practice: true, stage: null, ghost: null };
  }
  if (typeof level === 'string') {
    return { adventure: mode.adventure === true, practice: false, stage: level, ghost: `full:${routeVersion(level)}:${level}` };
  }
  return { adventure: false, practice: false, stage: null, ghost: customGhostKey(level) };
}

export interface StageRecord {
  bestScore: number;
  bestTimeFrames: number;
  /** Solo nei menu, per corse su percorsi precedenti o con partenza incerta. */
  legacy?: true;
}

type SavedRecords = Partial<Record<BuiltInStageId, StageRecord>>;

function isRecord(value: unknown): value is StageRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<StageRecord>;
  return typeof r.bestScore === 'number' && Number.isSafeInteger(r.bestScore) && r.bestScore >= 0 &&
    typeof r.bestTimeFrames === 'number' && Number.isSafeInteger(r.bestTimeFrames) && r.bestTimeFrames > 0;
}

function readTable(version: string): SavedRecords {
  try {
    const raw = localStorage.getItem(recordsKey(version));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed).flatMap(([id, value]) => {
        if (!isRecord(value)) return [];
        const { bestScore, bestTimeFrames } = value;
        return [[id, { bestScore, bestTimeFrames }] as const];
      });
      return Object.fromEntries(entries);
    }
  } catch {
    // Lo spazio del browser può essere disabilitato o contenere JSON incompleto.
  }
  return {};
}

/** Fino alla prima corsa sul nuovo Act si mostra l'ultimo storico disponibile, senza scriverci. */
export function loadRecords(): SavedRecords {
  const records = { ...readTable('v1'), ...readTable('v2') };
  for (const record of Object.values(records)) if (record) record.legacy = true;
  Object.assign(records, readTable(CAMPAIGN_VERSION));
  // Solo Emerald Coast 1 è cambiato. Il menu può mostrare il tempo v3
  // come storico senza modificare la tabella usata dagli altri quindici Act.
  if (records.act1) records.act1.legacy = true;
  const coast = readTable(TIDE_VERSION).act1;
  if (coast) records.act1 = coast;
  return records;
}

/** Il massimo dei punti e il minimo del tempo possono appartenere a due partite diverse. */
export function saveRecord(stageId: BuiltInStageId, score: number, timeFrames: number): void {
  if (!isRecord({ bestScore: score, bestTimeFrames: timeFrames })) return;
  const version = routeVersion(stageId);
  const records = readTable(version);
  const old = records[stageId];
  if (old && score <= old.bestScore && timeFrames >= old.bestTimeFrames) return;
  records[stageId] = {
    bestScore: Math.max(score, old?.bestScore ?? 0),
    bestTimeFrames: Math.min(timeFrames, old?.bestTimeFrames ?? timeFrames),
  };
  try {
    localStorage.setItem(recordsKey(version), JSON.stringify(records));
  } catch {
    // Anche se lo spazio è esaurito si può passare all'Act seguente.
  }
}
