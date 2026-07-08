/**
 * Typed renderer-side client for the local Python sidecar, over the
 * window.api.sidecar IPC bridge. Long-running work (transcribe, export) is
 * job-based: submit → poll with progress callbacks.
 */

import { EdlDocument, EdlWord, FillerCandidate, SidecarJob, TimeRange } from '../../shared/types/edl';
import {
  SceneSpan,
  ShapeLayerProps,
  TextLayerProps,
} from '../../shared/types/scenes';

export interface TranscribeOptions {
  model?: string;
  language?: string;
  backend?: 'whisperx' | 'faster-whisper' | 'mock';
  verbatim?: boolean;
  diarize?: boolean;
}

export interface TranscribeResult {
  backend: string;
  language: string;
  text: string;
  words: EdlWord[];
  segments: unknown[];
}

export type ProgressListener = (progress: number, stage: string) => void;

const POLL_MS = 500;

async function pollJob(jobId: string, onProgress?: ProgressListener): Promise<unknown> {
  // Poll until the job leaves queued/running; sidecar jobs run on threads.
  for (;;) {
    const job = (await window.api.sidecar.job(jobId)) as SidecarJob;
    onProgress?.(job.progress, job.stage);
    if (job.status === 'done') return job.result;
    if (job.status === 'error') throw new Error(job.error ?? 'sidecar job failed');
    if (job.status === 'cancelled') throw new Error('cancelled');
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

export async function transcribeMedia(
  path: string,
  options: TranscribeOptions = {},
  onProgress?: ProgressListener
): Promise<TranscribeResult> {
  const { job_id } = await window.api.sidecar.transcribe({ path, ...options });
  return (await pollJob(job_id, onProgress)) as TranscribeResult;
}

export interface ExportOverlay {
  kind: 'text' | 'shape';
  start: number; // virtual (post-edit) seconds
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  text?: string;
  font_size?: number;
  color?: string;
  align?: string;
  bold?: boolean;
  opacity?: number;
}

/** Flatten scene layers into virtual-time-windowed overlay specs for export. */
export function overlaysFromScenes(spans: SceneSpan[]): ExportOverlay[] {
  const overlays: ExportOverlay[] = [];
  for (const span of spans) {
    for (const layer of span.scene.layers) {
      const common = {
        start: span.virtualStart,
        end: span.virtualEnd,
        ...layer.rect,
        z: layer.z,
      };
      if (layer.kind === 'text') {
        const props = layer.props as TextLayerProps;
        overlays.push({
          kind: 'text',
          ...common,
          text: props.text,
          font_size: props.fontSize,
          color: props.color,
          align: props.align,
          bold: props.bold,
        });
      } else if (layer.kind === 'shape') {
        const props = layer.props as ShapeLayerProps;
        overlays.push({
          kind: 'shape',
          ...common,
          color: props.color,
          opacity: props.opacity,
        });
      }
      // image layers are preview-only for now (not burned into exports)
    }
  }
  return overlays;
}

export async function exportComposition(
  doc: EdlDocument,
  outputPath: string,
  mode: 'accurate' | 'fast' = 'accurate',
  onProgress?: ProgressListener,
  overlays: ExportOverlay[] = []
): Promise<{ output: string }> {
  const { job_id } = await window.api.sidecar.export({
    input: doc.mediaPath,
    output: outputPath,
    words: doc.words,
    duration: doc.duration,
    gap_exclusions: doc.gapExclusions,
    mode,
    overlays,
  });
  return (await pollJob(job_id, onProgress)) as { output: string };
}

export async function detectFillerCandidates(
  words: EdlWord[],
  opts: { classify?: boolean; provider?: string; model?: string } = {}
): Promise<{ candidates: FillerCandidate[]; classifyError?: string }> {
  const res = await window.api.sidecar.detectFillers({ words, ...opts });
  return {
    candidates: res.candidates as FillerCandidate[],
    classifyError: res.classify_error,
  };
}

export async function detectSilenceGaps(
  words: EdlWord[],
  threshold: number,
  duration?: number,
  keep = 0.15
): Promise<TimeRange[]> {
  const res = await window.api.sidecar.detectGaps({ words, threshold, duration, keep });
  return res.gaps as TimeRange[];
}

export async function generateCaptions(
  doc: EdlDocument,
  format: 'srt' | 'vtt'
): Promise<string> {
  const res = await window.api.sidecar.captions({
    words: doc.words,
    duration: doc.duration,
    gap_exclusions: doc.gapExclusions,
    format,
  });
  return res.content;
}
