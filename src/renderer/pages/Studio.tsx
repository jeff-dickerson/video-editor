/**
 * Studio — the transcript-driven editing workflow (Descript core loop):
 * open media → local transcription (sidecar) → edit by deleting words →
 * virtual playback that skips cuts → filler/silence tools → export.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AiPanel from '../components/ai/AiPanel';
import RecordPanel from '../components/record/RecordPanel';
import SceneOverlay from '../components/scene/SceneOverlay';
import SceneStrip from '../components/scene/SceneStrip';
import WordTranscript from '../components/transcript/WordTranscript';
import { useVirtualPlayback } from '../hooks/useVirtualPlayback';
import { keptRangesForDoc, restoreAll, setExcluded, virtualDuration } from '../services/edl';
import {
  applyLayout,
  mergeSceneIntoPrevious,
  resolveScenes,
  sceneAtSourceTime,
  splitSceneAtTime,
  splitSceneAtWord,
  updateSceneLayers,
} from '../services/scenes';
import {
  detectFillerCandidates,
  detectSilenceGaps,
  exportComposition,
  generateCaptions,
  overlaysFromScenes,
  transcribeMedia,
} from '../services/SidecarClient';
import { toMediaUrl } from '../services/mediaUrl';
import { EdlDocument, EdlWord, FillerCandidate } from '../../shared/types/edl';
import { Scene, TextLayerProps } from '../../shared/types/scenes';
import '../styles/Studio.css';

function withSuffix(p: string, suffix: string): string {
  const dot = p.lastIndexOf('.');
  return dot > 0 ? `${p.slice(0, dot)}${suffix}${p.slice(dot)}` : `${p}${suffix}`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  return `${m}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
}

const Studio: React.FC = () => {
  const mediaRef = useRef<HTMLVideoElement>(null);
  const [doc, setDoc] = useState<EdlDocument | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [gapThreshold, setGapThreshold] = useState(1.0);
  const [fillerReview, setFillerReview] = useState<FillerCandidate[] | null>(null);
  const [checkedFillers, setCheckedFillers] = useState<Set<number>>(new Set());
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showRecordPanel, setShowRecordPanel] = useState(false);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const playerAreaRef = useRef<HTMLDivElement>(null);
  const [playerHeight, setPlayerHeight] = useState(0);

  const kept = useMemo(() => (doc ? keptRangesForDoc(doc) : []), [doc]);
  const playback = useVirtualPlayback(mediaRef, kept);

  const sceneSpans = useMemo(
    () => (doc && doc.words.length > 0 ? resolveScenes(scenes, doc.words, kept) : []),
    [scenes, doc, kept]
  );
  const activeScene = useMemo(
    () => sceneAtSourceTime(sceneSpans, playback.sourceTime),
    [sceneSpans, playback.sourceTime]
  );

  useEffect(() => {
    const el = playerAreaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setPlayerHeight(el.clientHeight));
    observer.observe(el);
    setPlayerHeight(el.clientHeight);
    return () => observer.disconnect();
  }, [doc]);

  const run = useCallback(async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    setNotice(null);
    setProgress(0);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  const openPath = useCallback(
    async (path: string) => {
      await run('Loading media', async () => {
        let duration = 0;
        try {
          duration = (await window.api.sidecar.probe(path)).duration;
        } catch {
          // fall back to the <video> element's duration once metadata loads
        }
        setDoc({ mediaPath: path, duration, words: [], gapExclusions: [] });
        setFillerReview(null);
        setScenes([]);
      });
    },
    [run]
  );

  const openMedia = useCallback(async () => {
    const path = await window.api.showOpenDialog?.();
    if (!path) return;
    await openPath(path);
  }, [openPath]);

  const handleRecordingComplete = useCallback(
    (filePath: string) => {
      setShowRecordPanel(false);
      void openPath(filePath).then(() => {
        setNotice(`Recording saved: ${filePath} — press Transcribe to edit by text`);
      });
    },
    [openPath]
  );

  const handleLoadedMetadata = useCallback(() => {
    const el = mediaRef.current;
    if (el && Number.isFinite(el.duration)) {
      setDoc((d) => (d && d.duration === 0 ? { ...d, duration: el.duration } : d));
    }
  }, []);

  const transcribe = useCallback(async () => {
    if (!doc) return;
    await run('Transcribing', async () => {
      const result = await transcribeMedia(doc.mediaPath, {}, (p, stage) => {
        setProgress(p);
        setBusy(`Transcribing — ${stage}`);
      });
      setDoc((d) =>
        d
          ? { ...d, words: result.words, language: result.language, backend: result.backend }
          : d
      );
      setScenes([]); // scene anchors are word indices; a new transcript resets them
      setNotice(`Transcribed ${result.words.length} words (${result.backend})`);
    });
  }, [doc, run]);

  const handleSetExcluded = useCallback((ids: string[], excluded: boolean) => {
    setDoc((d) => (d ? setExcluded(d, new Set(ids), excluded) : d));
  }, []);

  const handleWordClick = useCallback(
    (word: EdlWord) => playback.seekSource(word.start),
    [playback]
  );

  const findFillers = useCallback(async () => {
    if (!doc) return;
    await run('Finding filler words', async () => {
      const { candidates, classifyError } = await detectFillerCandidates(doc.words, {
        classify: true,
      });
      setFillerReview(candidates);
      setCheckedFillers(
        new Set(
          candidates
            .map((c, i) => ({ c, i }))
            .filter(({ c }) => c.confidence === 'high' || c.verdict === 'REMOVE')
            .map(({ i }) => i)
        )
      );
      if (classifyError) {
        setNotice(`Heuristics only (LLM unavailable: ${classifyError})`);
      }
      if (candidates.length === 0) setNotice('No filler words found');
    });
  }, [doc, run]);

  const applyFillers = useCallback(() => {
    if (!doc || !fillerReview) return;
    const ids = new Set<string>();
    fillerReview.forEach((c, i) => {
      if (!checkedFillers.has(i)) return;
      c.indices.forEach((wordIndex) => {
        const w = doc.words[wordIndex];
        if (w) ids.add(w.id);
      });
    });
    setDoc(setExcluded(doc, ids, true));
    setFillerReview(null);
    setNotice(`Removed ${ids.size} filler word${ids.size === 1 ? '' : 's'}`);
  }, [doc, fillerReview, checkedFillers]);

  const shortenGaps = useCallback(async () => {
    if (!doc) return;
    await run('Detecting silences', async () => {
      const gaps = await detectSilenceGaps(doc.words, gapThreshold, doc.duration);
      if (gaps.length === 0) {
        setNotice(`No pauses longer than ${gapThreshold}s`);
        return;
      }
      setDoc((d) => (d ? { ...d, gapExclusions: [...d.gapExclusions, ...gaps] } : d));
      setNotice(`Shortened ${gaps.length} pause${gaps.length === 1 ? '' : 's'}`);
    });
  }, [doc, gapThreshold, run]);

  const handleRestoreAll = useCallback(() => {
    setDoc((d) => (d ? restoreAll(d) : d));
    setNotice('Restored all removed media');
  }, []);

  // ------------------------------------------------------------- scenes
  const handleSplitScene = useCallback(() => {
    if (!doc || doc.words.length === 0) return;
    setScenes((prev) => splitSceneAtTime(prev, doc.words, playback.sourceTime));
  }, [doc, playback.sourceTime]);

  const handleSplitSceneAtWord = useCallback((wordIndex: number) => {
    setScenes((prev) => splitSceneAtWord(prev, wordIndex));
  }, []);

  const handleMergeScene = useCallback((sceneId: string) => {
    setScenes((prev) => mergeSceneIntoPrevious(prev, sceneId));
  }, []);

  const handleApplyLayout = useCallback((sceneId: string, layoutId: string) => {
    setScenes((prev) => applyLayout(prev, sceneId, layoutId));
  }, []);

  const handleUpdateTextLayer = useCallback(
    (sceneId: string, layerId: string, textValue: string) => {
      setScenes((prev) => {
        const scene = prev.find((s) => s.id === sceneId);
        if (!scene) return prev;
        const layers = scene.layers.map((l) =>
          l.id === layerId && l.kind === 'text'
            ? { ...l, props: { ...(l.props as TextLayerProps), text: textValue } }
            : l
        );
        return updateSceneLayers(prev, sceneId, layers);
      });
    },
    []
  );

  const doExport = useCallback(async () => {
    if (!doc) return;
    const output = withSuffix(doc.mediaPath, '.edited');
    const overlays = overlaysFromScenes(sceneSpans);
    await run('Exporting', async () => {
      const res = await exportComposition(
        doc,
        output,
        'accurate',
        (p, stage) => {
          setProgress(p);
          setBusy(`Exporting — ${stage}`);
        },
        overlays
      );
      setNotice(`Exported to ${res.output}`);
    });
  }, [doc, sceneSpans, run]);

  const downloadCaptions = useCallback(async () => {
    if (!doc) return;
    await run('Generating captions', async () => {
      const srt = await generateCaptions(doc, 'srt');
      const blob = new Blob([srt], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'captions.srt';
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }, [doc, run]);

  const excludedCount = doc ? doc.words.filter((w) => w.excluded).length : 0;
  const hasTranscript = !!doc && doc.words.length > 0;

  return (
    <div className="studio-page">
      <header className="studio-header">
        <h1>Vid Studio</h1>
        <nav>
          <Link to="/classic">Classic Editor</Link>
          <Link to="/settings">Settings</Link>
        </nav>
      </header>

      <div className="studio-toolbar">
        <button onClick={openMedia} disabled={!!busy}>Open Media…</button>
        <button
          className="record-button"
          onClick={() => setShowRecordPanel((v) => !v)}
          disabled={!!busy}
        >
          ● Record
        </button>
        <button onClick={transcribe} disabled={!doc || !!busy}>Transcribe</button>
        <button onClick={findFillers} disabled={!hasTranscript || !!busy}>Remove Fillers…</button>
        <span className="gap-control">
          <button onClick={shortenGaps} disabled={!hasTranscript || !!busy}>Shorten Gaps</button>
          <input
            type="number"
            min={0.3}
            step={0.1}
            value={gapThreshold}
            onChange={(e) => setGapThreshold(parseFloat(e.target.value) || 1)}
            title="Remove pauses longer than this (seconds)"
          />
          s
        </span>
        <button onClick={handleRestoreAll} disabled={!doc || (excludedCount === 0 && !doc?.gapExclusions.length)}>
          Restore Removed
        </button>
        <label className="toggle">
          <input
            type="checkbox"
            checked={showRemoved}
            onChange={(e) => setShowRemoved(e.target.checked)}
          />
          Show removed
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(e) => setAutoScroll(e.target.checked)}
          />
          Auto-scroll
        </label>
        <span className="spacer" />
        <button onClick={() => setShowAiPanel((v) => !v)} disabled={!hasTranscript}>
          AI Tools
        </button>
        <button onClick={downloadCaptions} disabled={!hasTranscript || !!busy}>Captions (.srt)</button>
        <button className="primary" onClick={doExport} disabled={!hasTranscript || !!busy}>
          Export
        </button>
      </div>

      {(busy || error || notice) && (
        <div className={`studio-status ${error ? 'error' : ''}`}>
          {busy && (
            <>
              <span>{busy}</span>
              <progress value={progress} max={1} />
            </>
          )}
          {error && <span>Error: {error}</span>}
          {!busy && !error && notice && <span>{notice}</span>}
        </div>
      )}

      <div className="studio-body">
        <div className="studio-player">
          {doc ? (
            <div className="player-area" ref={playerAreaRef}>
              <video
                ref={mediaRef}
                src={toMediaUrl(doc.mediaPath)}
                onLoadedMetadata={handleLoadedMetadata}
              />
              <SceneOverlay span={activeScene} containerHeight={playerHeight} />
            </div>
          ) : (
            <div className="player-placeholder">Open a media file to begin</div>
          )}
          <div className="playback-bar">
            <button onClick={playback.toggle} disabled={!doc}>
              {playback.isPlaying ? '⏸' : '▶'}
            </button>
            <input
              type="range"
              min={0}
              max={playback.virtualDuration || 0}
              step={0.01}
              value={Math.min(playback.virtualTime, playback.virtualDuration || 0)}
              onChange={(e) => playback.seekVirtual(parseFloat(e.target.value))}
              disabled={!doc}
            />
            <span className="clock">
              {formatClock(playback.virtualTime)} / {formatClock(virtualDuration(kept))}
            </span>
            {doc && excludedCount + doc.gapExclusions.length > 0 && (
              <span className="cut-info">
                −{formatClock(doc.duration - virtualDuration(kept))} cut
              </span>
            )}
            <button
              onClick={handleSplitScene}
              disabled={!hasTranscript}
              title="Start a new scene at the playhead (or press / on a word)"
            >
              ⧉ Split Scene
            </button>
          </div>
          {sceneSpans.length > 0 && (
            <SceneStrip
              spans={sceneSpans}
              activeSceneId={activeScene?.scene.id ?? null}
              words={doc?.words ?? []}
              onSeek={playback.seekSource}
              onApplyLayout={handleApplyLayout}
              onMerge={handleMergeScene}
              onUpdateTextLayer={handleUpdateTextLayer}
            />
          )}
        </div>

        <div className="studio-transcript">
          <WordTranscript
            words={doc?.words ?? []}
            currentSourceTime={playback.sourceTime}
            showRemoved={showRemoved}
            autoScroll={autoScroll && playback.isPlaying}
            onWordClick={handleWordClick}
            onSetExcluded={handleSetExcluded}
            onSplitSceneAtWord={handleSplitSceneAtWord}
          />
        </div>

        {showRecordPanel && (
          <RecordPanel
            onComplete={handleRecordingComplete}
            onClose={() => setShowRecordPanel(false)}
          />
        )}

        {showAiPanel && doc && (
          <AiPanel words={doc.words} onClose={() => setShowAiPanel(false)} />
        )}

        {fillerReview && (
          <div className="filler-review">
            <h3>Filler words ({fillerReview.length})</h3>
            <p className="hint">Review before removing — uncheck any you want to keep.</p>
            <ul>
              {fillerReview.map((c, i) => (
                <li key={`${c.start}-${i}`}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checkedFillers.has(i)}
                      onChange={(e) => {
                        setCheckedFillers((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(i);
                          else next.delete(i);
                          return next;
                        });
                      }}
                    />
                    <span className="filler-text">“{c.text}”</span>
                    <button
                      className="link"
                      onClick={() => playback.seekSource(c.start)}
                      title="Play from here"
                    >
                      {formatClock(c.start)}
                    </button>
                    <span className={`badge ${c.confidence}`}>{c.confidence}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="filler-actions">
              <button className="primary" onClick={applyFillers} disabled={checkedFillers.size === 0}>
                Remove {checkedFillers.size} selected
              </button>
              <button onClick={() => setFillerReview(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Studio;
