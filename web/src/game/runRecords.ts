import type { BuiltInStageId } from './stages';
import type { RunKind } from './stageSim';
import type { LevelData } from './levelEmeraldCoast';
import { serializeLevel } from './levelSerializer';

const RECORDS_KEY = 'sonic3_records_v1';

interface RunMode extends RunKind {
  atBoss?: boolean;
  editor?: boolean;
  /** Prova iniziata in un altro Act della stessa partita. */
  practice?: boolean;
}

export interface RunResults {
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
    return { practice: true, stage: null, ghost: null };
  }
  // Le vecchie chiavi senza prefisso potevano contenere anche partenze davanti al boss.
  if (typeof level === 'string') return { practice: false, stage: level, ghost: `full:${level}` };
  return { practice: false, stage: null, ghost: customGhostKey(level) };
}

export interface StageRecord {
  bestScore: number;
  bestTimeFrames: number;
}

type SavedRecords = Partial<Record<BuiltInStageId, StageRecord>>;

function isRecord(value: unknown): value is StageRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<StageRecord>;
  return typeof r.bestScore === 'number' && Number.isSafeInteger(r.bestScore) && r.bestScore >= 0 &&
    typeof r.bestTimeFrames === 'number' && Number.isSafeInteger(r.bestTimeFrames) && r.bestTimeFrames > 0;
}

export function loadRecords(): SavedRecords {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(Object.entries(parsed).filter(([, value]) => isRecord(value)));
    }
  } catch {
    // Lo spazio del browser può essere disabilitato o contenere JSON incompleto.
  }
  return {};
}

/** Il massimo dei punti e il minimo del tempo possono appartenere a due partite diverse. */
export function saveRecord(stageId: BuiltInStageId, score: number, timeFrames: number): void {
  if (!isRecord({ bestScore: score, bestTimeFrames: timeFrames })) return;
  const records = loadRecords();
  const old = records[stageId];
  if (old && score <= old.bestScore && timeFrames >= old.bestTimeFrames) return;
  records[stageId] = {
    bestScore: Math.max(score, old?.bestScore ?? 0),
    bestTimeFrames: Math.min(timeFrames, old?.bestTimeFrames ?? timeFrames),
  };
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Anche se lo spazio è esaurito si può passare all'Act seguente.
  }
}
