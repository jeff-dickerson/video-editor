/**
 * DOM compositor for scene layers: renders the active scene's text/image/
 * shape layers absolutely positioned over the video preview. Fractional
 * layer rects scale with the container, so preview matches export (which
 * renders the same rects via ffmpeg filters) at any size.
 */

import React from 'react';
import {
  ImageLayerProps,
  Layer,
  SceneSpan,
  ShapeLayerProps,
  TextLayerProps,
} from '../../../shared/types/scenes';
import { toMediaUrl } from '../../services/mediaUrl';
import './SceneOverlay.css';

interface SceneOverlayProps {
  span: SceneSpan | null;
  /** Rendered height of the video area in px, to convert fractional font sizes. */
  containerHeight: number;
  /** When set, clicking a text layer opens it for editing. */
  onEditTextLayer?: (layer: Layer) => void;
}

const SceneOverlay: React.FC<SceneOverlayProps> = ({
  span,
  containerHeight,
  onEditTextLayer,
}) => {
  if (!span || span.scene.layers.length === 0) return null;

  const layers = span.scene.layers.slice().sort((a, b) => a.z - b.z);

  return (
    <div className="scene-overlay" data-testid="scene-overlay">
      {layers.map((layer) => {
        const style: React.CSSProperties = {
          left: `${layer.rect.x * 100}%`,
          top: `${layer.rect.y * 100}%`,
          width: `${layer.rect.w * 100}%`,
          height: `${layer.rect.h * 100}%`,
          zIndex: layer.z,
        };
        if (layer.kind === 'shape') {
          const props = layer.props as ShapeLayerProps;
          return (
            <div
              key={layer.id}
              className="scene-layer shape"
              style={{ ...style, background: props.color, opacity: props.opacity }}
            />
          );
        }
        if (layer.kind === 'image') {
          const props = layer.props as ImageLayerProps;
          return (
            <img
              key={layer.id}
              className="scene-layer image"
              style={{ ...style, objectFit: props.fit }}
              src={toMediaUrl(props.path)}
              alt=""
            />
          );
        }
        const props = layer.props as TextLayerProps;
        return (
          <div
            key={layer.id}
            className={`scene-layer text ${onEditTextLayer ? 'editable' : ''}`}
            style={{
              ...style,
              color: props.color,
              background: props.background,
              textAlign: props.align,
              fontWeight: props.bold ? 700 : 400,
              fontSize: `${Math.max(8, props.fontSize * containerHeight)}px`,
            }}
            onClick={onEditTextLayer ? () => onEditTextLayer(layer) : undefined}
            title={onEditTextLayer ? 'Click to edit text' : undefined}
          >
            {props.text}
          </div>
        );
      })}
    </div>
  );
};

export default SceneOverlay;
