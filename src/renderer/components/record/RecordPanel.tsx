/**
 * Recording panel: pick a source (screen/window with thumbnails, camera, or
 * audio-only), toggle mic/system audio, choose quality, live preview, record
 * with a timer, and hand the finalized file to the Studio on stop.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRecorder } from '../../hooks/useRecorder';
import { QUALITY_PRESETS, RecordingMode } from '../../services/recorderConfig';
import './RecordPanel.css';

interface ScreenSource {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  thumbnail: string;
}

interface RecordPanelProps {
  onComplete: (filePath: string) => void;
  onClose: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const RecordPanel: React.FC<RecordPanelProps> = ({ onComplete, onClose }) => {
  const recorder = useRecorder();
  const [mode, setMode] = useState<RecordingMode>('screen');
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [micDeviceId, setMicDeviceId] = useState<string | undefined>(undefined);
  const [cameraDeviceId, setCameraDeviceId] = useState<string | undefined>(undefined);
  const [micOn, setMicOn] = useState(true);
  const [systemAudio, setSystemAudio] = useState(true);
  const [presetId, setPresetId] = useState('high');
  const [busyError, setBusyError] = useState<string | null>(null);
  const previewRef = useRef<HTMLVideoElement>(null);

  const isRecording = recorder.status === 'recording';
  const isBusy = recorder.status === 'starting' || recorder.status === 'finalizing';

  // Screen sources + device lists
  useEffect(() => {
    window.api.recording
      .getSources()
      .then((list) => {
        setSources(list);
        if (list.length > 0) setSourceId((cur) => cur ?? list[0].id);
      })
      .catch((e) => setBusyError(e instanceof Error ? e.message : String(e)));
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        setMics(devices.filter((d) => d.kind === 'audioinput'));
        setCameras(devices.filter((d) => d.kind === 'videoinput'));
      })
      .catch(() => undefined);
  }, []);

  // Live preview
  useEffect(() => {
    if (previewRef.current) {
      previewRef.current.srcObject = recorder.previewStream;
    }
  }, [recorder.previewStream]);

  const handleStart = useCallback(async () => {
    setBusyError(null);
    const preset = QUALITY_PRESETS.find((p) => p.id === presetId) ?? QUALITY_PRESETS[0];
    try {
      await recorder.start({
        mode,
        sourceId: sourceId ?? undefined,
        systemAudio: mode === 'screen' && systemAudio,
        mic: micOn || mode === 'audio',
        micDeviceId,
        cameraDeviceId,
        preset,
      });
    } catch {
      // recorder.error carries the message
    }
  }, [recorder, mode, sourceId, systemAudio, micOn, micDeviceId, cameraDeviceId, presetId]);

  const handleStop = useCallback(async () => {
    const filePath = await recorder.stop();
    if (filePath) onComplete(filePath);
  }, [recorder, onComplete]);

  const handleCancel = useCallback(async () => {
    await recorder.cancel();
  }, [recorder]);

  return (
    <div className="record-panel" data-testid="record-panel">
      <div className="record-header">
        <h3>Record</h3>
        <button
          className="close"
          onClick={onClose}
          disabled={isRecording || isBusy}
          aria-label="Close record panel"
        >
          ✕
        </button>
      </div>

      {!isRecording && recorder.status !== 'finalizing' && (
        <>
          <div className="record-modes" role="radiogroup" aria-label="Recording source">
            {(['screen', 'camera', 'audio'] as RecordingMode[]).map((m) => (
              <button
                key={m}
                className={mode === m ? 'active' : ''}
                onClick={() => setMode(m)}
              >
                {m === 'screen' ? '🖥 Screen' : m === 'camera' ? '📷 Camera' : '🎙 Audio'}
              </button>
            ))}
          </div>

          {mode === 'screen' && (
            <div className="source-grid">
              {sources.map((s) => (
                <button
                  key={s.id}
                  className={`source-tile ${sourceId === s.id ? 'selected' : ''}`}
                  onClick={() => setSourceId(s.id)}
                  title={s.name}
                >
                  <img src={s.thumbnail} alt="" />
                  <span>{s.name}</span>
                </button>
              ))}
              {sources.length === 0 && <p className="hint">No screens found.</p>}
            </div>
          )}

          {mode === 'camera' && cameras.length > 0 && (
            <label className="record-field">
              Camera
              <select
                value={cameraDeviceId ?? ''}
                onChange={(e) => setCameraDeviceId(e.target.value || undefined)}
              >
                <option value="">Default</option>
                {cameras.map((c) => (
                  <option key={c.deviceId} value={c.deviceId}>
                    {c.label || 'Camera'}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="record-options">
            {mode !== 'audio' && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={micOn}
                  onChange={(e) => setMicOn(e.target.checked)}
                />
                Microphone
              </label>
            )}
            {(micOn || mode === 'audio') && mics.length > 0 && (
              <select
                value={micDeviceId ?? ''}
                onChange={(e) => setMicDeviceId(e.target.value || undefined)}
              >
                <option value="">Default mic</option>
                {mics.map((m) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label || 'Microphone'}
                  </option>
                ))}
              </select>
            )}
            {mode === 'screen' && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={systemAudio}
                  onChange={(e) => setSystemAudio(e.target.checked)}
                />
                System audio
              </label>
            )}
            {mode !== 'audio' && (
              <select value={presetId} onChange={(e) => setPresetId(e.target.value)}>
                {QUALITY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </>
      )}

      {(isRecording || recorder.previewStream) && (
        <div className="record-preview">
          <video ref={previewRef} autoPlay muted />
        </div>
      )}

      {(recorder.error || busyError) && (
        <p className="record-error">Error: {recorder.error || busyError}</p>
      )}

      <div className="record-actions">
        {!isRecording ? (
          <button
            className="record-start"
            onClick={handleStart}
            disabled={isBusy || (mode === 'screen' && !sourceId)}
          >
            {recorder.status === 'starting'
              ? 'Starting…'
              : recorder.status === 'finalizing'
                ? 'Finalizing…'
                : '● Start Recording'}
          </button>
        ) : (
          <>
            <span className="record-timer">
              <span className="rec-dot" /> {formatTimer(recorder.elapsed)}
            </span>
            <button className="record-stop" onClick={handleStop}>
              ■ Stop &amp; Use
            </button>
            <button onClick={handleCancel}>Discard</button>
          </>
        )}
      </div>
    </div>
  );
};

export default RecordPanel;
