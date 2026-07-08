/**
 * Mirrors backend/tests/test_edl.py — the two EDL implementations must agree.
 */
import {
  detectGaps,
  excludedIntervals,
  keptRanges,
  keptRangeAt,
  mergeIntervals,
  nextKeptStart,
  restoreAll,
  setExcluded,
  sourceToVirtual,
  virtualDuration,
  virtualToSource,
  wordIndexAtTime,
} from '../../renderer/services/edl';
import { EdlDocument, EdlWord, TimeRange } from '../../shared/types/edl';

let nextId = 0;
const w = (word: string, start: number, end: number, excluded = false): EdlWord => ({
  id: `w${nextId++}`,
  word,
  start,
  end,
  excluded,
});

const sentence = () => [
  w('hello', 0.5, 0.9),
  w('um', 1.0, 1.2, true),
  w('world', 1.4, 1.8),
  w('this', 2.0, 2.3),
  w('is', 2.35, 2.5, true),
  w('a', 2.55, 2.6, true),
  w('test', 2.8, 3.2),
];
const DURATION = 4.0;

describe('mergeIntervals', () => {
  it('merges overlapping intervals', () => {
    expect(mergeIntervals([[0, 2], [1, 3], [5, 6]])).toEqual([[0, 3], [5, 6]]);
  });
  it('joins near intervals with epsilon', () => {
    expect(mergeIntervals([[0, 1], [1.2, 2]], 0.3)).toEqual([[0, 2]]);
  });
  it('drops empty/inverted intervals', () => {
    expect(mergeIntervals([[2, 2], [3, 1]])).toEqual([]);
  });
});

describe('excludedIntervals', () => {
  it('merges consecutive excluded words across small gaps', () => {
    const spans = excludedIntervals(sentence());
    expect(spans).toContainEqual([2.35, 2.6]);
    expect(spans).toContainEqual([1.0, 1.2]);
  });
  it('kept word breaks the merge chain', () => {
    const words = [w('x', 0, 0.5, true), w('keep', 0.6, 0.7), w('y', 0.8, 1.0, true)];
    expect(excludedIntervals(words)).toEqual([[0, 0.5], [0.8, 1.0]]);
  });
});

describe('keptRanges', () => {
  it('computes the complement of exclusions', () => {
    expect(keptRanges(sentence(), DURATION)).toEqual([
      [0.0, 1.0],
      [1.2, 2.35],
      [2.6, 4.0],
    ]);
  });
  it('returns full range when nothing is excluded', () => {
    expect(keptRanges([w('a', 0, 1)], 5)).toEqual([[0, 5]]);
  });
  it('returns empty when everything is excluded', () => {
    expect(keptRanges([w('a', 0, 5, true)], 5)).toEqual([]);
  });
  it('includes explicit gap exclusions', () => {
    const kept = keptRanges([w('a', 0, 1)], 5, [[3, 4]]);
    expect(kept).toEqual([[0, 3], [4, 5]]);
  });
});

describe('time mapping', () => {
  const kept: TimeRange[] = [[0, 1], [1.2, 2.35], [2.6, 4]];

  it('virtualDuration sums kept spans', () => {
    expect(virtualDuration(kept)).toBeCloseTo(3.55, 10);
  });
  it('roundtrips virtual→source→virtual', () => {
    for (const t of [0, 0.5, 1.1, 2.0, 3.5]) {
      expect(sourceToVirtual(virtualToSource(t, kept), kept)).toBeCloseTo(t, 9);
    }
  });
  it('maps into the second kept range', () => {
    expect(virtualToSource(1.5, kept)).toBeCloseTo(1.7, 9);
  });
  it('maps excluded source time to the resume point', () => {
    expect(sourceToVirtual(1.1, kept)).toBeCloseTo(1.0, 9);
  });
  it('clamps out-of-range input', () => {
    expect(virtualToSource(99, kept)).toBe(4);
    expect(virtualToSource(-1, kept)).toBe(0);
    expect(sourceToVirtual(99, kept)).toBeCloseTo(3.55, 9);
  });
  it('keptRangeAt / nextKeptStart', () => {
    expect(keptRangeAt(0.5, kept)).toEqual([0, 1]);
    expect(keptRangeAt(1.1, kept)).toBeNull();
    expect(nextKeptStart(1.1, kept)).toBe(1.2);
    expect(nextKeptStart(0.5, kept)).toBe(0.5);
    expect(nextKeptStart(4.5, kept)).toBeNull();
  });
});

describe('wordIndexAtTime', () => {
  it('finds the word containing t, skipping excluded', () => {
    const words = sentence();
    expect(wordIndexAtTime(words, 0.6)).toBe(0);
    expect(wordIndexAtTime(words, 1.5)).toBe(2);
    // t inside excluded "um": last kept word started before
    expect(wordIndexAtTime(words, 1.1)).toBe(0);
  });
});

describe('detectGaps', () => {
  it('finds long gaps with keep padding', () => {
    const words = [w('a', 0, 1), w('b', 3, 3.5)];
    expect(detectGaps(words, 1)).toEqual([[1, 3]]);
    expect(detectGaps(words, 1, undefined, 0.25)).toEqual([[1.25, 2.75]]);
  });
  it('excluded words do not shield gaps', () => {
    const words = [w('a', 0, 1), w('um', 2, 2.2, true), w('b', 4, 4.5)];
    expect(detectGaps(words, 1)).toEqual([[1, 4]]);
  });
  it('finds leading/trailing silence when duration given', () => {
    expect(detectGaps([w('a', 2, 2.5)], 1, 6)).toEqual([[0, 2], [2.5, 6]]);
  });
});

describe('document edits', () => {
  const doc = (): EdlDocument => ({
    mediaPath: '/x.mp4',
    duration: DURATION,
    words: sentence(),
    gapExclusions: [[3.5, 3.9]],
  });

  it('setExcluded flips only the given ids immutably', () => {
    const d = doc();
    const target = d.words[0].id;
    const next = setExcluded(d, new Set([target]), true);
    expect(next.words[0].excluded).toBe(true);
    expect(d.words[0].excluded).toBe(false);
    expect(next.words[2].excluded).toBe(false);
  });

  it('restoreAll clears word exclusions and gap exclusions', () => {
    const next = restoreAll(doc());
    expect(next.words.every((x) => !x.excluded)).toBe(true);
    expect(next.gapExclusions).toEqual([]);
  });
});
