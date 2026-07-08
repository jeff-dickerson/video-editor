import { EdlWord, TimeRange } from '../../shared/types/edl';
import { Scene, TextLayerProps } from '../../shared/types/scenes';
import { keptRanges } from '../../renderer/services/edl';
import {
  applyLayout,
  LAYOUT_PRESETS,
  mergeSceneIntoPrevious,
  normalizeScenes,
  resolveScenes,
  sceneAtSourceTime,
  splitSceneAtTime,
  splitSceneAtWord,
} from '../../renderer/services/scenes';

let n = 0;
const w = (word: string, start: number, end: number, excluded = false): EdlWord => ({
  id: `w${n++}`,
  word,
  start,
  end,
  excluded,
});

const words = [
  w('intro', 0.0, 1.0),
  w('words', 1.2, 2.0),
  w('main', 3.0, 4.0),
  w('content', 4.2, 5.0),
  w('outro', 8.0, 9.0),
];
const kept: TimeRange[] = keptRanges(words, 10);
const scene = (id: string, startWordIndex: number): Scene => ({ id, startWordIndex, layers: [] });

describe('normalizeScenes', () => {
  it('creates a covering first scene when none starts at word 0', () => {
    const out = normalizeScenes([scene('a', 2)]);
    expect(out).toHaveLength(2);
    expect(out[0].startWordIndex).toBe(0);
    expect(out[1].id).toBe('a');
  });

  it('sorts and dedupes boundaries', () => {
    const out = normalizeScenes([scene('b', 3), scene('a', 0), scene('c', 3)]);
    expect(out.map((s) => s.startWordIndex)).toEqual([0, 3]);
  });
});

describe('resolveScenes', () => {
  it('derives word and time spans from the EDL', () => {
    const spans = resolveScenes([scene('a', 0), scene('b', 2)], words, kept);
    expect(spans).toHaveLength(2);
    expect(spans[0].wordStart).toBe(0);
    expect(spans[0].wordEnd).toBe(2);
    expect(spans[0].sourceStart).toBe(0.0);
    expect(spans[0].sourceEnd).toBe(2.0);
    expect(spans[1].sourceStart).toBe(3.0);
    expect(spans[1].sourceEnd).toBe(9.0);
  });

  it('virtual spans shrink when words are cut', () => {
    const cut = words.map((x, i) => (i < 2 ? { ...x, excluded: true } : x));
    const cutKept = keptRanges(cut, 10);
    const spans = resolveScenes([scene('a', 0), scene('b', 2)], cut, cutKept);
    // scene b starts at "main" (source 3.0); with intro cut, that's virtual 1.0
    // (only [2.0,3.0) of source remains before it: 0→2.0 excluded merges words 0-1)
    expect(spans[1].virtualStart).toBeCloseTo(spans[1].sourceStart - 2.0, 5);
  });

  it('returns empty for an empty transcript', () => {
    expect(resolveScenes([scene('a', 0)], [], kept)).toEqual([]);
  });
});

describe('splitting and merging', () => {
  it('splitSceneAtWord adds a boundary once', () => {
    const once = splitSceneAtWord([scene('a', 0)], 2);
    const twice = splitSceneAtWord(once, 2);
    expect(once).toHaveLength(2);
    expect(twice).toHaveLength(2);
  });

  it('splitSceneAtTime anchors to the word containing the time', () => {
    const out = splitSceneAtTime([scene('a', 0)], words, 3.5); // inside "main"
    expect(out.map((s) => s.startWordIndex)).toEqual([0, 2]);
  });

  it('splitSceneAtTime in a gap anchors to the next word', () => {
    const out = splitSceneAtTime([scene('a', 0)], words, 6.0); // gap before outro
    expect(out.map((s) => s.startWordIndex)).toEqual([0, 4]);
  });

  it('split at time 0 is a no-op', () => {
    expect(splitSceneAtTime([scene('a', 0)], words, 0.2)).toHaveLength(1);
  });

  it('mergeSceneIntoPrevious removes the boundary but never the first scene', () => {
    const scenes = normalizeScenes([scene('a', 0), scene('b', 2)]);
    expect(mergeSceneIntoPrevious(scenes, 'b')).toHaveLength(1);
    expect(mergeSceneIntoPrevious(scenes, 'a')).toHaveLength(2);
  });
});

describe('sceneAtSourceTime', () => {
  const spans = resolveScenes([scene('a', 0), scene('b', 2)], words, kept);

  it('finds the scene owning a time', () => {
    expect(sceneAtSourceTime(spans, 0.5)?.scene.id).toBe('a');
    expect(sceneAtSourceTime(spans, 5.0)?.scene.id).toBe('b');
  });

  it('times before the first word fall into the first scene', () => {
    expect(sceneAtSourceTime(spans, 0)?.scene.id).toBe('a');
  });
});

describe('layouts', () => {
  it('applyLayout replaces layers with the preset placeholders', () => {
    const scenes = [scene('a', 0)];
    const out = applyLayout(scenes, 'a', 'lower-third');
    expect(out[0].layout).toBe('lower-third');
    expect(out[0].layers.length).toBeGreaterThan(0);
    const title = out[0].layers.find((l) => l.role === 'title');
    expect(title).toBeDefined();
    expect((title!.props as TextLayerProps).text).toBe('Name');
  });

  it('every preset builds valid fractional rects', () => {
    for (const preset of LAYOUT_PRESETS) {
      for (const layer of preset.build()) {
        expect(layer.rect.x).toBeGreaterThanOrEqual(0);
        expect(layer.rect.y).toBeGreaterThanOrEqual(0);
        expect(layer.rect.x + layer.rect.w).toBeLessThanOrEqual(1);
        expect(layer.rect.y + layer.rect.h).toBeLessThanOrEqual(1);
      }
    }
  });
});
