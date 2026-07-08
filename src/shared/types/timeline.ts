export type TrackType = 'video' | 'audio' | 'image' | 'overlay';

export interface TrackClip {
  id: string;
  trackId: string;
  mediaId?: string;
  sourcePath?: string;
  type: 'video' | 'audio' | 'image';
  name: string;
  startTime: number;
  endTime: number;
  trimStart: number;
  trimEnd: number;
  position: number;
  opacity: number;
  volume: number;
  zIndex: number;
  transition?: TrackTransition;
}

export interface TrackTransition {
  type: 'fade' | 'dissolve' | 'wipe' | 'slide';
  duration: number;
  direction?: 'in' | 'out';
}

export interface TimelineTrack {
  id: string;
  type: TrackType;
  name: string;
  clips: TrackClip[];
  height: number;
  visible: boolean;
  locked: boolean;
  muted: boolean;
  volume: number;
}

export interface TimelineState {
  tracks: TimelineTrack[];
  duration: number;
  currentTime: number;
}

export function createTrack(type: TrackType, name: string, height: number = 60): TimelineTrack {
  return {
    id: `track-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type,
    name,
    clips: [],
    height,
    visible: true,
    locked: false,
    muted: false,
    volume: 1
  };
}

export function createClip(
  trackId: string,
  type: 'video' | 'audio' | 'image',
  name: string,
  startTime: number,
  endTime: number,
  sourcePath?: string,
  mediaId?: string
): TrackClip {
  return {
    id: `clip-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    trackId,
    mediaId,
    sourcePath,
    type,
    name,
    startTime,
    endTime,
    trimStart: 0,
    trimEnd: 0,
    position: 0,
    opacity: 1,
    volume: 1,
    zIndex: 0
  };
}

export function getClipDuration(clip: TrackClip): number {
  return clip.endTime - clip.startTime - clip.trimStart - clip.trimEnd;
}

export function isTimeInClip(time: number, clip: TrackClip): boolean {
  return time >= clip.startTime && time < clip.endTime;
}

export function getClipAtTime(time: number, clips: TrackClip[]): TrackClip | undefined {
  return clips.find(clip => isTimeInClip(time, clip));
}