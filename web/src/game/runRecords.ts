import type { BuiltInStageId } from './stages';

const RECORDS_KEY = 'sonic3_records_v1';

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
