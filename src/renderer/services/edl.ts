/**
 * Renderer-side EDL math — the TypeScript mirror of backend/app/edl.py.
 * Keep the two implementations in sync: playback uses this module for
 * frame-rate decisions every tick, while export re-derives the same kept
 * ranges in Python.
 */

import { EdlDocument, EdlWord, TimeRange } from '../../shared/types/edl';

/** Two excluded words closer than this merge into one cut (no audio sliver). */
export const DEFAULT_JOIN_GAP = 0.35;
/** Kept ranges shorter than this are dropped (inaudible, breaks cutting). */
export const MIN_RANGE = 0.05;

export function mergeIntervals(intervals: TimeRange[], epsilon = 0): TimeRange[] {
  const items = intervals
    .filter(([s, e]) => e > s)
    .slice()
    .sort((a, b) => a[0] - b[0]);
  const merged: TimeRange[] = [];
  for (const [s, e] of items) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1] + epsilon) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }
  return merged;
}

export function excludedIntervals(
  words: EdlWord[],
  gapExclusions: TimeRange[] = [],
  joinGap = DEFAULT_JOIN_GAP
): TimeRange[] {
  const ordered = words.slice().sort((a, b) => a.start - b.start);
  const spans: TimeRange[] = [];
  let prevExcludedEnd: number | null = null;
  for (const w of ordered) {
    if (w.excluded) {
      const last = spans[spans.length - 1];
      if (last && prevExcludedEnd !== null && w.start - prevExcludedEnd <= joinGap) {
        last[1] = Math.max(last[1], w.end);
      } else {
        spans.push([w.start, w.end]);
      }
      prevExcludedEnd = w.end;
    } else {
      // A kept word breaks the chain of merged deletions.
      prevExcludedEnd = null;
    }
  }
  for (const [s, e] of gapExclusions) {
    if (e > s) spans.push([s, e]);
  }
  return mergeIntervals(spans);
}

export function keptRanges(
  words: EdlWord[],
  duration: number,
  gapExclusions: TimeRange[] = [],
  joinGap = DEFAULT_JOIN_GAP,
  minRange = MIN_RANGE
): TimeRange[] {
  const excluded = excludedIntervals(words, gapExclusions, joinGap);
  const kept: TimeRange[] = [];
  let cursor = 0;
  for (let [s, e] of excluded) {
    s = Math.max(0, s);
    e = Math.min(duration, e);
    if (s > cursor) kept.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < duration) kept.push([cursor, duration]);
  return kept.filter(([s, e]) => e - s >= minRange);
}

export function keptRangesForDoc(doc: EdlDocument): TimeRange[] {
  return keptRanges(doc.words, doc.duration, doc.gapExclusions);
}

export function virtualDuration(kept: TimeRange[]): number {
  return kept.reduce((acc, [s, e]) => acc + (e - s), 0);
}

/** Map a time on the edited timeline to source-media time. */
export function virtualToSource(t: number, kept: TimeRange[]): number {
  if (kept.length === 0) return 0;
  let remaining = Math.max(0, t);
  for (const [s, e] of kept) {
    const span = e - s;
    if (remaining < span) return s + remaining;
    remaining -= span;
  }
  return kept[kept.length - 1][1];
}

/**
 * Map source-media time to the edited timeline. Times inside an excluded
 * span map to where playback resumes (start of the next kept range).
 */
export function sourceToVirtual(t: number, kept: TimeRange[]): number {
  let acc = 0;
  for (const [s, e] of kept) {
    if (t < s) return acc;
    if (t < e) return acc + (t - s);
    acc += e - s;
  }
  return acc;
}

/** The kept range containing source time t, or null if t is excluded. */
export function keptRangeAt(t: number, kept: TimeRange[]): TimeRange | null {
  for (const range of kept) {
    if (t >= range[0] && t < range[1]) return range;
  }
  return null;
}

/** Start of the next kept range at/after source time t, or null at the end. */
export function nextKeptStart(t: number, kept: TimeRange[]): number | null {
  for (const [s, e] of kept) {
    if (t < s) return s;
    if (t < e) return t;
  }
  return null;
}

/** Index of the (kept) word under a source time, for karaoke highlight. */
export function wordIndexAtTime(words: EdlWord[], t: number): number {
  let candidate = -1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.excluded) continue;
    if (t >= w.start && t < w.end) return i;
    if (w.start <= t) candidate = i;
  }
  return candidate;
}

/** Silences longer than threshold between adjacent kept words. */
export function detectGaps(
  words: EdlWord[],
  threshold: number,
  duration?: number,
  keep = 0
): TimeRange[] {
  const ordered = words
    .filter((w) => !w.excluded)
    .slice()
    .sort((a, b) => a.start - b.start);
  const gaps: TimeRange[] = [];
  const add = (start: number, end: number) => {
    if (end - keep - (start + keep) > 0) gaps.push([start + keep, end - keep]);
  };
  if (ordered.length > 0) {
    if (ordered[0].start > threshold) add(0, ordered[0].start);
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].start - ordered[i - 1].end > threshold) {
        add(ordered[i - 1].end, ordered[i].start);
      }
    }
    if (duration !== undefined && duration - ordered[ordered.length - 1].end > threshold) {
      add(ordered[ordered.length - 1].end, duration);
    }
  } else if (duration !== undefined && duration > threshold) {
    add(0, duration);
  }
  return gaps;
}

/** New doc with the given word ids toggled to `excluded`. */
export function setExcluded(doc: EdlDocument, ids: Set<string>, excluded: boolean): EdlDocument {
  return {
    ...doc,
    words: doc.words.map((w) => (ids.has(w.id) ? { ...w, excluded } : w)),
  };
}

/** Restore everything: clear all word exclusions and gap cuts. */
export function restoreAll(doc: EdlDocument): EdlDocument {
  return {
    ...doc,
    gapExclusions: [],
    words: doc.words.map((w) => (w.excluded ? { ...w, excluded: false } : w)),
  };
}
