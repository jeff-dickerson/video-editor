/**
 * Word-timed, non-destructive edit decision list (EDL) — shared between the
 * Electron main process, the renderer, and (conceptually) the Python sidecar
 * (backend/app/edl.py). Every word maps to a source-media time range;
 * deleting text flips `excluded` instead of touching the media.
 */

export interface EdlWord {
  /** Stable identity for React keys and undo bookkeeping. */
  id: string;
  word: string;
  /** Source-media time range in seconds. */
  start: number;
  end: number;
  speaker?: string;
  confidence?: number;
  /** True = removed from the composition (still restorable). */
  excluded: boolean;
}

/** [start, end) in source-media seconds. */
export type TimeRange = [number, number];

export interface EdlDocument {
  /** Absolute path of the source media file. */
  mediaPath: string;
  /** Source media duration in seconds. */
  duration: number;
  words: EdlWord[];
  /** Explicit silence cuts ("shorten word gaps"), in source time. */
  gapExclusions: TimeRange[];
  language?: string;
  /** ASR backend that produced the words (whisperx | faster-whisper | mock). */
  backend?: string;
}

export interface FillerCandidate {
  indices: number[];
  text: string;
  start: number;
  end: number;
  confidence: 'high' | 'low';
  reason: string;
  verdict?: 'REMOVE' | 'KEEP';
}

export interface SidecarJob {
  id: string;
  kind: string;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  stage: string;
  result: unknown;
  error: string | null;
}
