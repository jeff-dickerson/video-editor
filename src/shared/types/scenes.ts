/**
 * Scenes & layers — the composition system on top of the word-timed EDL.
 *
 * Script-anchored semantics: a scene is a slice of the *script*, so boundaries are
 * anchored to word indices (not raw timestamps). Cutting or restoring words
 * shifts a scene's time span automatically but never its script position.
 * Layers (text/image/shape) stack inside a scene and are NOT part of the
 * transcript track; role-based layouts place them into placeholder positions.
 */

export type LayerKind = 'text' | 'image' | 'shape';

/** Role tags used by layouts to decide placement. */
export type LayerRole = 'title' | 'subtitle' | 'graphic' | 'background' | 'free';

/** Fractional rectangle (0..1 of composition width/height). */
export interface LayerRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextLayerProps {
  text: string;
  /** Font size as a fraction of composition height (0.05 = 5%). */
  fontSize: number;
  color: string;
  background?: string;
  align: 'left' | 'center' | 'right';
  bold?: boolean;
}

export interface ImageLayerProps {
  /** Absolute path of the image file. */
  path: string;
  fit: 'contain' | 'cover' | 'fill';
}

export interface ShapeLayerProps {
  shape: 'rectangle';
  color: string;
  opacity: number;
}

export interface Layer {
  id: string;
  kind: LayerKind;
  role: LayerRole;
  rect: LayerRect;
  /** Stacking order within the scene (higher = on top). */
  z: number;
  props: TextLayerProps | ImageLayerProps | ShapeLayerProps;
}

export interface Scene {
  id: string;
  /**
   * Index of the first word (in EdlDocument.words) belonging to this scene.
   * The scene ends where the next scene starts (or at the last word).
   * Index 0 must always be covered by the first scene.
   */
  startWordIndex: number;
  label?: string;
  layout?: string;
  layers: Layer[];
}

/** A scene resolved against the current EDL: concrete time spans. */
export interface SceneSpan {
  scene: Scene;
  /** First/last word indices (inclusive start, exclusive end). */
  wordStart: number;
  wordEnd: number;
  /** Source-media time span (start of first word → end of last word). */
  sourceStart: number;
  sourceEnd: number;
  /** Span on the edited (virtual) timeline. */
  virtualStart: number;
  virtualEnd: number;
}
