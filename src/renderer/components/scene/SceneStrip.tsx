/**
 * Scene strip: one tile per scene (storyboard style). Click seeks to the
 * scene start; each tile exposes a layout picker, text-layer editing, and
 * merge-into-previous. Boundaries are created from the toolbar (split at
 * playhead) or by pressing "/" on a selected word in the transcript.
 */

import React, { useState } from 'react';
import { Layer, SceneSpan, TextLayerProps } from '../../../shared/types/scenes';
import { LAYOUT_PRESETS } from '../../services/scenes';
import './SceneStrip.css';

interface SceneStripProps {
  spans: SceneSpan[];
  activeSceneId: string | null;
  words: { word: string }[];
  onSeek: (sourceTime: number) => void;
  onApplyLayout: (sceneId: string, layoutId: string) => void;
  onMerge: (sceneId: string) => void;
  onUpdateTextLayer: (sceneId: string, layerId: string, text: string) => void;
}

function sceneTitle(span: SceneSpan, words: { word: string }[]): string {
  if (span.scene.label) return span.scene.label;
  const preview = words
    .slice(span.wordStart, Math.min(span.wordEnd, span.wordStart + 5))
    .map((w) => w.word)
    .join(' ');
  return preview || 'Empty scene';
}

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

const SceneStrip: React.FC<SceneStripProps> = ({
  spans,
  activeSceneId,
  words,
  onSeek,
  onApplyLayout,
  onMerge,
  onUpdateTextLayer,
}) => {
  const [editing, setEditing] = useState<{ sceneId: string; layer: Layer } | null>(null);
  const [draft, setDraft] = useState('');

  if (spans.length === 0) return null;

  const startEdit = (sceneId: string, layer: Layer) => {
    setEditing({ sceneId, layer });
    setDraft((layer.props as TextLayerProps).text);
  };

  const commitEdit = () => {
    if (editing) {
      onUpdateTextLayer(editing.sceneId, editing.layer.id, draft);
    }
    setEditing(null);
  };

  return (
    <div className="scene-strip" data-testid="scene-strip">
      {spans.map((span, i) => {
        const active = span.scene.id === activeSceneId;
        const textLayers = span.scene.layers.filter((l) => l.kind === 'text');
        return (
          <div
            key={span.scene.id}
            className={`scene-tile ${active ? 'active' : ''}`}
            onClick={() => onSeek(span.sourceStart)}
          >
            <div className="scene-tile-header">
              <span className="scene-index">{i + 1}</span>
              <span className="scene-time">
                {clock(span.virtualStart)}–{clock(span.virtualEnd)}
              </span>
              {i > 0 && (
                <button
                  className="scene-merge"
                  title="Merge into previous scene"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMerge(span.scene.id);
                  }}
                >
                  ⇤
                </button>
              )}
            </div>
            <div className="scene-tile-title">{sceneTitle(span, words)}</div>
            <select
              className="scene-layout"
              value={span.scene.layout ?? 'plain'}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onApplyLayout(span.scene.id, e.target.value)}
            >
              {LAYOUT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            {textLayers.length > 0 && (
              <div className="scene-text-layers">
                {textLayers.map((layer) =>
                  editing && editing.layer.id === layer.id ? (
                    <input
                      key={layer.id}
                      autoFocus
                      value={draft}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={commitEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitEdit();
                        if (e.key === 'Escape') setEditing(null);
                      }}
                    />
                  ) : (
                    <button
                      key={layer.id}
                      className="scene-text-chip"
                      title={`Edit ${layer.role} text`}
                      onClick={(e) => {
                        e.stopPropagation();
                        startEdit(span.scene.id, layer);
                      }}
                    >
                      {(layer.props as TextLayerProps).text || `(${layer.role})`}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default SceneStrip;
