/**
 * Scene operations over the word-timed EDL. Scenes are anchored to word
 * indices (script position); their time spans are always *derived* from the
 * current EDL so word cuts and restores never desynchronize the composition.
 */

import { EdlWord, TimeRange } from '../../shared/types/edl';
import {
  Layer,
  LayerRole,
  Scene,
  SceneSpan,
  TextLayerProps,
} from '../../shared/types/scenes';
import { sourceToVirtual } from './edl';

let layerSeq = 0;
const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(layerSeq++).toString(36)}`;

/** Ensure the scene list is sorted and covers the script from word 0. */
export function normalizeScenes(scenes: Scene[]): Scene[] {
  const sorted = scenes
    .slice()
    .sort((a, b) => a.startWordIndex - b.startWordIndex)
    // Two boundaries on the same word collapse into the later-created one.
    .filter((s, i, arr) => i === 0 || s.startWordIndex !== arr[i - 1].startWordIndex);
  if (sorted.length === 0 || sorted[0].startWordIndex !== 0) {
    sorted.unshift({ id: newId('scene'), startWordIndex: 0, layers: [] });
  }
  return sorted;
}

/** Resolve scenes to concrete word/time spans against the current EDL. */
export function resolveScenes(
  scenes: Scene[],
  words: EdlWord[],
  kept: TimeRange[]
): SceneSpan[] {
  if (words.length === 0) return [];
  const ordered = normalizeScenes(scenes);
  const spans: SceneSpan[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const wordStart = Math.min(ordered[i].startWordIndex, words.length - 1);
    const wordEnd = i + 1 < ordered.length
      ? Math.min(ordered[i + 1].startWordIndex, words.length)
      : words.length;
    if (wordEnd <= wordStart) continue;
    const sourceStart = words[wordStart].start;
    const sourceEnd = words[wordEnd - 1].end;
    spans.push({
      scene: ordered[i],
      wordStart,
      wordEnd,
      sourceStart,
      sourceEnd,
      virtualStart: sourceToVirtual(sourceStart, kept),
      virtualEnd: sourceToVirtual(sourceEnd, kept),
    });
  }
  return spans;
}

/** The scene under a source-media time, for preview compositing. */
export function sceneAtSourceTime(spans: SceneSpan[], t: number): SceneSpan | null {
  for (let i = spans.length - 1; i >= 0; i--) {
    if (t >= spans[i].sourceStart) return spans[i];
  }
  return spans[0] ?? null;
}

/** Insert a scene boundary at the word containing/nearest a source time. */
export function splitSceneAtTime(
  scenes: Scene[],
  words: EdlWord[],
  sourceTime: number
): Scene[] {
  let index = words.findIndex(
    (w) => !w.excluded && sourceTime >= w.start && sourceTime < w.end
  );
  if (index < 0) {
    index = words.findIndex((w) => !w.excluded && w.start >= sourceTime);
  }
  if (index <= 0) return normalizeScenes(scenes); // boundary at 0 already exists
  return splitSceneAtWord(scenes, index);
}

export function splitSceneAtWord(scenes: Scene[], wordIndex: number): Scene[] {
  const normalized = normalizeScenes(scenes);
  if (normalized.some((s) => s.startWordIndex === wordIndex)) return normalized;
  return normalizeScenes([
    ...normalized,
    { id: newId('scene'), startWordIndex: wordIndex, layers: [] },
  ]);
}

/** Remove a boundary: the scene merges into its predecessor (layers kept there). */
export function mergeSceneIntoPrevious(scenes: Scene[], sceneId: string): Scene[] {
  const normalized = normalizeScenes(scenes);
  const idx = normalized.findIndex((s) => s.id === sceneId);
  if (idx <= 0) return normalized; // first scene has no predecessor
  return normalized.filter((s) => s.id !== sceneId);
}

export function updateSceneLayers(
  scenes: Scene[],
  sceneId: string,
  layers: Layer[]
): Scene[] {
  return scenes.map((s) => (s.id === sceneId ? { ...s, layers } : s));
}

// --------------------------------------------------------------- layouts

const text = (
  role: LayerRole,
  rect: Layer['rect'],
  props: Partial<TextLayerProps>,
  z: number
): Layer => ({
  id: newId('layer'),
  kind: 'text',
  role,
  rect,
  z,
  props: {
    text: props.text ?? '',
    fontSize: props.fontSize ?? 0.05,
    color: props.color ?? '#ffffff',
    background: props.background,
    align: props.align ?? 'center',
    bold: props.bold,
  },
});

export interface LayoutPreset {
  id: string;
  label: string;
  /** Placeholder layers created when the layout is applied. */
  build: () => Layer[];
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  { id: 'plain', label: 'Plain (no layers)', build: () => [] },
  {
    id: 'title-card',
    label: 'Title Card',
    build: () => [
      {
        id: newId('layer'),
        kind: 'shape',
        role: 'background',
        rect: { x: 0, y: 0, w: 1, h: 1 },
        z: 0,
        props: { shape: 'rectangle', color: '#101014', opacity: 0.85 },
      },
      text('title', { x: 0.1, y: 0.35, w: 0.8, h: 0.18 },
        { text: 'Title', fontSize: 0.1, bold: true }, 1),
      text('subtitle', { x: 0.15, y: 0.56, w: 0.7, h: 0.1 },
        { text: 'Subtitle', fontSize: 0.045, color: '#c9c9d1' }, 2),
    ],
  },
  {
    id: 'lower-third',
    label: 'Lower Third',
    build: () => [
      {
        id: newId('layer'),
        kind: 'shape',
        role: 'background',
        rect: { x: 0.05, y: 0.78, w: 0.6, h: 0.14 },
        z: 0,
        props: { shape: 'rectangle', color: '#101014', opacity: 0.7 },
      },
      text('title', { x: 0.07, y: 0.79, w: 0.56, h: 0.07 },
        { text: 'Name', fontSize: 0.05, align: 'left', bold: true }, 1),
      text('subtitle', { x: 0.07, y: 0.86, w: 0.56, h: 0.05 },
        { text: 'Role', fontSize: 0.032, align: 'left', color: '#c9c9d1' }, 2),
    ],
  },
  {
    id: 'headline',
    label: 'Headline',
    build: () => [
      text('title', { x: 0.1, y: 0.06, w: 0.8, h: 0.12 },
        { text: 'Headline', fontSize: 0.07, bold: true }, 1),
    ],
  },
];

export function applyLayout(scenes: Scene[], sceneId: string, layoutId: string): Scene[] {
  const preset = LAYOUT_PRESETS.find((p) => p.id === layoutId);
  if (!preset) return scenes;
  return scenes.map((s) =>
    s.id === sceneId ? { ...s, layout: layoutId, layers: preset.build() } : s
  );
}
