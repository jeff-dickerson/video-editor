import {
  cameraConstraints,
  desktopAudioConstraints,
  desktopVideoConstraints,
  micConstraints,
  mixAudioTracks,
  pickMimeType,
  QUALITY_PRESETS,
} from '../../renderer/services/recorderConfig';

const high = QUALITY_PRESETS.find((p) => p.id === 'high')!;
const ultra = QUALITY_PRESETS.find((p) => p.id === 'ultra')!;

describe('pickMimeType', () => {
  it('prefers h264 for video and remuxes to mp4', () => {
    const pick = pickMimeType('screen', (m) => m.includes('h264'));
    expect(pick.mimeType).toContain('h264');
    expect(pick.finalExt).toBe('mp4');
  });

  it('falls back to vp9 in webm', () => {
    const pick = pickMimeType('screen', (m) => m.includes('vp9'));
    expect(pick.mimeType).toContain('vp9');
    expect(pick.finalExt).toBe('webm');
  });

  it('audio mode uses opus webm', () => {
    const pick = pickMimeType('audio', () => true);
    expect(pick.mimeType).toBe('audio/webm;codecs=opus');
  });

  it('degrades gracefully when nothing is supported', () => {
    const pick = pickMimeType('camera', () => false);
    expect(pick.mimeType).toBe('');
    expect(pick.ext).toBe('webm');
  });
});

describe('constraints', () => {
  it('desktop video carries the source id and preset caps', () => {
    const c = desktopVideoConstraints('screen:1:0', high) as {
      mandatory: Record<string, unknown>;
    };
    expect(c.mandatory.chromeMediaSourceId).toBe('screen:1:0');
    expect(c.mandatory.maxWidth).toBe(1920);
    expect(c.mandatory.maxFrameRate).toBe(30);
  });

  it('ultra preset does not cap resolution', () => {
    const c = desktopVideoConstraints('screen:1:0', ultra) as {
      mandatory: Record<string, unknown>;
    };
    expect(c.mandatory.maxWidth).toBeUndefined();
    expect(c.mandatory.maxFrameRate).toBe(60);
  });

  it('desktop audio requests loopback capture', () => {
    const c = desktopAudioConstraints() as { mandatory: Record<string, unknown> };
    expect(c.mandatory.chromeMediaSource).toBe('desktop');
  });

  it('camera and mic honor device ids', () => {
    expect(cameraConstraints('cam1', high).deviceId).toEqual({ exact: 'cam1' });
    expect(micConstraints('mic1').deviceId).toEqual({ exact: 'mic1' });
    expect(micConstraints(undefined).deviceId).toBeUndefined();
  });
});

describe('mixAudioTracks', () => {
  const streamWithAudio = (n: number) =>
    ({ getAudioTracks: () => new Array(n).fill({}) } as unknown as MediaStream);

  it('returns null when no stream has audio', () => {
    expect(mixAudioTracks([streamWithAudio(0)])).toBeNull();
  });

  it('mixes all audio-bearing streams into one destination track', () => {
    const connected: unknown[] = [];
    const mixedTrack = { id: 'mixed' };
    const fakeContext = {
      createMediaStreamDestination: () => ({
        stream: { getAudioTracks: () => [mixedTrack] },
      }),
      createMediaStreamSource: (s: unknown) => ({
        connect: (dest: unknown) => connected.push([s, dest]),
      }),
    } as unknown as AudioContext;

    const result = mixAudioTracks(
      [streamWithAudio(1), streamWithAudio(0), streamWithAudio(1)],
      () => fakeContext
    );
    expect(result?.track).toBe(mixedTrack);
    expect(connected).toHaveLength(2); // only the two audio-bearing streams
  });
});
