/**
 * Pure recording configuration logic (kept out of the hook so it's unit
 * testable): MIME negotiation, quality presets, and getUserMedia constraint
 * construction for Electron's desktop capture.
 */

export type RecordingMode = 'screen' | 'camera' | 'audio';

export interface QualityPreset {
  id: string;
  label: string;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
  width?: number;
  height?: number;
  frameRate?: number;
}

export const QUALITY_PRESETS: QualityPreset[] = [
  {
    id: 'high',
    label: 'High (1080p)',
    videoBitsPerSecond: 12_000_000,
    audioBitsPerSecond: 256_000,
    width: 1920,
    height: 1080,
    frameRate: 30,
  },
  {
    id: 'ultra',
    label: 'Ultra (source res, 60fps)',
    videoBitsPerSecond: 24_000_000,
    audioBitsPerSecond: 256_000,
    frameRate: 60,
  },
  {
    id: 'standard',
    label: 'Standard (720p)',
    videoBitsPerSecond: 6_000_000,
    audioBitsPerSecond: 192_000,
    width: 1280,
    height: 720,
    frameRate: 30,
  },
];

/**
 * Best supported container/codec, H.264 first: it remuxes losslessly to .mp4
 * (universal playback + stream-copy export), VP9 stays in .webm.
 */
export function pickMimeType(
  mode: RecordingMode,
  isSupported: (mime: string) => boolean
): { mimeType: string; ext: string; finalExt: string } {
  if (mode === 'audio') {
    const candidates = [
      { mimeType: 'audio/webm;codecs=opus', ext: 'webm', finalExt: 'webm' },
      { mimeType: 'audio/webm', ext: 'webm', finalExt: 'webm' },
    ];
    for (const c of candidates) if (isSupported(c.mimeType)) return c;
    return { mimeType: '', ext: 'webm', finalExt: 'webm' };
  }
  const candidates = [
    { mimeType: 'video/webm;codecs=h264,opus', ext: 'webm', finalExt: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm', finalExt: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm', finalExt: 'webm' },
    { mimeType: 'video/webm', ext: 'webm', finalExt: 'webm' },
  ];
  for (const c of candidates) if (isSupported(c.mimeType)) return c;
  return { mimeType: '', ext: 'webm', finalExt: 'webm' };
}

/** Video constraints for an Electron desktop-capture source. */
export function desktopVideoConstraints(
  sourceId: string,
  preset: QualityPreset
): MediaTrackConstraints {
  const mandatory: Record<string, unknown> = {
    chromeMediaSource: 'desktop',
    chromeMediaSourceId: sourceId,
    maxFrameRate: preset.frameRate ?? 30,
  };
  if (preset.width) {
    mandatory.maxWidth = preset.width;
    mandatory.maxHeight = preset.height;
  }
  return { mandatory } as MediaTrackConstraints;
}

/** System (loopback) audio for a desktop capture — Windows/ChromeOS only. */
export function desktopAudioConstraints(): MediaTrackConstraints {
  return { mandatory: { chromeMediaSource: 'desktop' } } as MediaTrackConstraints;
}

export function cameraConstraints(
  deviceId: string | undefined,
  preset: QualityPreset
): MediaTrackConstraints {
  return {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    width: preset.width ? { ideal: preset.width } : undefined,
    height: preset.height ? { ideal: preset.height } : undefined,
    frameRate: preset.frameRate ? { ideal: preset.frameRate } : undefined,
  };
}

export function micConstraints(deviceId: string | undefined): MediaTrackConstraints {
  return {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    echoCancellation: true,
    noiseSuppression: true,
    sampleRate: 48_000,
    channelCount: 1,
  };
}

/**
 * Merge audio tracks from several streams into one (mic + system audio) via
 * WebAudio. Returns the mixed track plus the context to close on stop.
 */
export function mixAudioTracks(
  streams: MediaStream[],
  audioContextFactory: () => AudioContext = () => new AudioContext({ sampleRate: 48_000 })
): { track: MediaStreamTrack; context: AudioContext } | null {
  const withAudio = streams.filter((s) => s.getAudioTracks().length > 0);
  if (withAudio.length === 0) return null;
  const context = audioContextFactory();
  const destination = context.createMediaStreamDestination();
  for (const stream of withAudio) {
    context.createMediaStreamSource(stream).connect(destination);
  }
  return { track: destination.stream.getAudioTracks()[0], context };
}
