/**
 * Recording state machine: builds capture streams (screen/camera/audio, with
 * optional mic mixed into screen recordings), drives MediaRecorder, and
 * streams chunks to the main process so long takes never accumulate in
 * renderer memory. On stop, the raw webm is remuxed by the sidecar into a
 * seekable .mp4/.webm and the final path is handed to the caller.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cameraConstraints,
  desktopAudioConstraints,
  desktopVideoConstraints,
  micConstraints,
  mixAudioTracks,
  pickMimeType,
  QualityPreset,
  RecordingMode,
} from '../services/recorderConfig';

const CHUNK_MS = 1000;

export interface RecorderOptions {
  mode: RecordingMode;
  /** desktopCapturer source id (screen mode). */
  sourceId?: string;
  /** Include system (loopback) audio with screen capture. */
  systemAudio?: boolean;
  /** Include the microphone. */
  mic?: boolean;
  micDeviceId?: string;
  cameraDeviceId?: string;
  preset: QualityPreset;
}

export interface RecorderState {
  status: 'idle' | 'starting' | 'recording' | 'finalizing';
  elapsed: number;
  error: string | null;
  /** Live preview stream (video modes). */
  previewStream: MediaStream | null;
}

export interface Recorder extends RecorderState {
  start: (opts: RecorderOptions) => Promise<void>;
  /** Stops and resolves with the finalized file path. */
  stop: () => Promise<string | null>;
  cancel: () => Promise<void>;
}

export function useRecorder(): Recorder {
  const [status, setStatus] = useState<RecorderState['status']>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recordingIdRef = useRef<string | null>(null);
  const finalExtRef = useRef('webm');
  const pendingWrites = useRef<Promise<unknown>>(Promise.resolve());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupStreams = useCallback(() => {
    for (const s of streamsRef.current) {
      s.getTracks().forEach((t) => t.stop());
    }
    streamsRef.current = [];
    audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
    setPreviewStream(null);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cleanupStreams, [cleanupStreams]);

  const start = useCallback(async (opts: RecorderOptions) => {
    setError(null);
    setElapsed(0);
    setStatus('starting');
    try {
      const streams: MediaStream[] = [];
      let videoTrack: MediaStreamTrack | null = null;

      if (opts.mode === 'screen') {
        if (!opts.sourceId) throw new Error('no screen source selected');
        const desktop = await navigator.mediaDevices.getUserMedia({
          video: desktopVideoConstraints(opts.sourceId, opts.preset),
          // System audio must be requested together with desktop video.
          audio: opts.systemAudio ? desktopAudioConstraints() : false,
        } as MediaStreamConstraints);
        streams.push(desktop);
        videoTrack = desktop.getVideoTracks()[0] ?? null;
      } else if (opts.mode === 'camera') {
        const cam = await navigator.mediaDevices.getUserMedia({
          video: cameraConstraints(opts.cameraDeviceId, opts.preset),
        });
        streams.push(cam);
        videoTrack = cam.getVideoTracks()[0] ?? null;
      }

      if (opts.mic || opts.mode === 'audio') {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: micConstraints(opts.micDeviceId),
        });
        streams.push(mic);
      }

      streamsRef.current = streams;

      // One output stream: chosen video track + all audio mixed to one track.
      const output = new MediaStream();
      if (videoTrack) output.addTrack(videoTrack);
      const mixed = mixAudioTracks(streams);
      if (mixed) {
        output.addTrack(mixed.track);
        audioCtxRef.current = mixed.context;
      }
      if (output.getTracks().length === 0) {
        throw new Error('nothing to record (no video or audio tracks)');
      }

      const { mimeType, ext, finalExt } = pickMimeType(
        opts.mode,
        (m) => MediaRecorder.isTypeSupported(m)
      );
      finalExtRef.current = finalExt;

      const { id } = await window.api.recording.begin({
        prefix: opts.mode === 'audio' ? 'Audio' : opts.mode === 'camera' ? 'Camera' : 'Screen',
        ext,
      });
      recordingIdRef.current = id;

      const recorder = new MediaRecorder(output, {
        mimeType: mimeType || undefined,
        videoBitsPerSecond: opts.preset.videoBitsPerSecond,
        audioBitsPerSecond: opts.preset.audioBitsPerSecond,
      });
      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size === 0) return;
        // Serialize writes so chunks land in order.
        pendingWrites.current = pendingWrites.current.then(async () => {
          const buf = await e.data.arrayBuffer();
          await window.api.recording.append(id, buf);
        });
      };
      recorder.start(CHUNK_MS);
      recorderRef.current = recorder;

      if (videoTrack) setPreviewStream(output);
      timerRef.current = setInterval(() => setElapsed((t) => t + 1), 1000);
      setStatus('recording');
    } catch (e) {
      cleanupStreams();
      if (recordingIdRef.current) {
        await window.api.recording.discard(recordingIdRef.current).catch(() => undefined);
        recordingIdRef.current = null;
      }
      setStatus('idle');
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }, [cleanupStreams]);

  const stop = useCallback(async (): Promise<string | null> => {
    const recorder = recorderRef.current;
    const id = recordingIdRef.current;
    if (!recorder || !id) return null;
    setStatus('finalizing');

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    recorderRef.current = null;
    cleanupStreams();
    await pendingWrites.current; // flush queued chunk writes
    const { filePath } = await window.api.recording.end(id);
    recordingIdRef.current = null;

    // Remux: MediaRecorder webm lacks duration/cues; sidecar rewrites the
    // container (h264 → .mp4) so playback and seeking behave.
    let finalPath = filePath;
    try {
      const res = await window.api.sidecar.remux({
        input: filePath,
        final_ext: finalExtRef.current,
      });
      finalPath = (res as { output: string }).output;
    } catch (e) {
      console.warn('remux failed, using raw recording:', e);
    }
    setStatus('idle');
    return finalPath;
  }, [cleanupStreams]);

  const cancel = useCallback(async () => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
    }
    cleanupStreams();
    await pendingWrites.current;
    if (recordingIdRef.current) {
      await window.api.recording.discard(recordingIdRef.current).catch(() => undefined);
      recordingIdRef.current = null;
    }
    setStatus('idle');
    setElapsed(0);
  }, [cleanupStreams]);

  return { status, elapsed, error, previewStream, start, stop, cancel };
}
