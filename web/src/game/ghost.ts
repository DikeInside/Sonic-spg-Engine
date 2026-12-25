import { CharacterId } from '../engine/player';

const GHOST_STORAGE_PREFIX = 'sonic3_ghost_v1_';

export interface GhostSample {
  x: number;
  y: number;
  facing: 1 | -1;
  sprite: string;
  frame: number;
  /** Rotazione nel piano, in radianti: le pendenze, i loop, il volo di Super Sonic. */
  angle: number;
  /** Giro attorno all'asse del cavatappi, in radianti. */
  roll: number;
}

/** Un fotogramma registrato; `angle` e `roll` solo se servono (le corse salvate prima non li hanno). */
type GhostFrame = [x: number, y: number, facing: 1 | -1, sprite: string, frame: number, angle?: number, roll?: number];

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Il campione da disegnare, o null se nel salvataggio è guasto: per quel fotogramma il fantasma non si vede. */
function toSample(raw: unknown): GhostSample | null {
  if (!Array.isArray(raw)) return null;
  const [x, y, facing, sprite, frame, angle, roll] = raw as unknown[];
  if (!isNumber(x) || !isNumber(y) || typeof sprite !== 'string' || !isNumber(frame)) return null;
  return { x, y, facing: facing === -1 ? -1 : 1, sprite, frame, angle: isNumber(angle) ? angle : 0, roll: isNumber(roll) ? roll : 0 };
}

export interface GhostRecording {
  stageKey: string;
  character: CharacterId;
  totalFrames: number;
  /** Recorded every 2 physics frames (30 Hz) to stay super compact in localStorage */
  samples: GhostFrame[];
}

export class GhostRecorder {
  private samples: GhostFrame[] = [];
  private activePlayback: GhostRecording | null = null;
  private stageKey: string | null = null;
  private character: CharacterId = 'sonic';

  /** null esclude la prova sia dalla registrazione sia dalla riproduzione. */
  startRun(stageKey: string | null, character: CharacterId): void {
    this.stageKey = stageKey;
    this.character = character;
    this.samples = [];
    this.activePlayback = stageKey === null ? null : loadGhost(stageKey);
  }

  recordFrame(timeFrames: number, x: number, y: number, facing: 1 | -1, sprite: string, frame: number, angle = 0, roll = 0): void {
    if (this.stageKey === null || timeFrames % 2 !== 0) return;
    if (this.samples.length > 7200) return; // cap at 4 minutes
    const sample: GhostFrame = [Math.round(x), Math.round(y), facing, sprite, frame];
    // Due decimali bastano: mezzo grado
    if (angle !== 0 || roll !== 0) sample.push(Math.round(angle * 100) / 100, Math.round(roll * 100) / 100);
    this.samples.push(sample);
  }

  getPlaybackSample(timeFrames: number): GhostSample | null {
    if (!this.activePlayback || this.activePlayback.samples.length === 0) return null;
    const idx = Math.floor(timeFrames / 2);
    if (idx < 0 || idx >= this.activePlayback.samples.length) return null;
    return toSample(this.activePlayback.samples[idx]);
  }

  hasGhost(): boolean {
    return this.activePlayback !== null && this.activePlayback.samples.length > 0;
  }

  getBestGhostFrames(): number | null {
    return this.activePlayback ? this.activePlayback.totalFrames : null;
  }

  finishRunAndMaybeSave(totalFrames: number): boolean {
    if (this.stageKey === null || this.samples.length < 10) return false;
    const existing = loadGhost(this.stageKey);
    if (existing && existing.totalFrames <= totalFrames) {
      return false;
    }
    const rec: GhostRecording = {
      stageKey: this.stageKey,
      character: this.character,
      totalFrames,
      samples: this.samples,
    };
    saveGhost(rec);
    this.activePlayback = rec;
    return true;
  }
}

export function saveGhost(rec: GhostRecording): void {
  try {
    localStorage.setItem(GHOST_STORAGE_PREFIX + rec.stageKey, JSON.stringify(rec));
  } catch {
    // ignore quota errors
  }
}

export function loadGhost(stageKey: string): GhostRecording | null {
  try {
    const raw = localStorage.getItem(GHOST_STORAGE_PREFIX + stageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GhostRecording;
    if (!parsed || !Array.isArray(parsed.samples)) return null;
    return parsed;
  } catch {
    return null;
  }
}
