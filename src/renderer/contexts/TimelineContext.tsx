import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import {
  TimelineTrack,
  TrackClip,
  createTrack,
  createClip,
  TrackType
} from '../../shared/types/timeline';

interface TimelineContextType {
  tracks: TimelineTrack[];
  duration: number;
  selectedClipId: string | null;
  addTrack: (type: TrackType, name: string) => void;
  removeTrack: (trackId: string) => void;
  updateTrack: (trackId: string, updates: Partial<TimelineTrack>) => void;
  addClip: (trackId: string, clip: TrackClip) => void;
  removeClip: (trackId: string, clipId: string) => void;
  updateClip: (trackId: string, clipId: string, updates: Partial<TrackClip>) => void;
  moveClip: (fromTrackId: string, toTrackId: string, clipId: string, newStartTime: number) => void;
  selectClip: (clipId: string | null) => void;
  setDuration: (duration: number) => void;
  addMediaClip: (
    trackId: string,
    type: 'video' | 'audio' | 'image',
    name: string,
    startTime: number,
    duration: number,
    sourcePath?: string,
    mediaId?: string
  ) => void;
  getTrackById: (trackId: string) => TimelineTrack | undefined;
  getClipById: (clipId: string) => { track: TimelineTrack; clip: TrackClip } | undefined;
}

const TimelineContext = createContext<TimelineContextType | undefined>(undefined);

export const TimelineProvider: React.FC<{
  children: ReactNode;
  initialDuration?: number;
  initialTracks?: TimelineTrack[];
}> = ({ children, initialDuration = 0, initialTracks = [] }) => {
  const [tracks, setTracks] = useState<TimelineTrack[]>(initialTracks);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  const addTrack = useCallback((type: TrackType, name: string) => {
    const track = createTrack(type, name);
    setTracks(prev => [...prev, track]);
  }, []);

  const removeTrack = useCallback((trackId: string) => {
    setTracks(prev => prev.filter(t => t.id !== trackId));
  }, []);

  const updateTrack = useCallback((trackId: string, updates: Partial<TimelineTrack>) => {
    setTracks(prev => prev.map(track =>
      track.id === trackId ? { ...track, ...updates } : track
    ));
  }, []);

  const addClip = useCallback((trackId: string, clip: TrackClip) => {
    setTracks(prev => prev.map(track =>
      track.id === trackId
        ? { ...track, clips: [...track.clips, clip] }
        : track
    ));
  }, []);

  const removeClip = useCallback((trackId: string, clipId: string) => {
    setTracks(prev => prev.map(track =>
      track.id === trackId
        ? { ...track, clips: track.clips.filter(c => c.id !== clipId) }
        : track
    ));
    if (selectedClipId === clipId) {
      setSelectedClipId(null);
    }
  }, [selectedClipId]);

  const updateClip = useCallback((trackId: string, clipId: string, updates: Partial<TrackClip>) => {
    setTracks(prev => prev.map(track =>
      track.id === trackId
        ? {
            ...track,
            clips: track.clips.map(clip =>
              clip.id === clipId ? { ...clip, ...updates } : clip
            )
          }
        : track
    ));
  }, []);

  const moveClip = useCallback((
    fromTrackId: string,
    toTrackId: string,
    clipId: string,
    newStartTime: number
  ) => {
    setTracks(prev => {
      const fromTrack = prev.find(t => t.id === fromTrackId);
      const clip = fromTrack?.clips.find(c => c.id === clipId);
      if (!clip) return prev;

      const updatedClip = { ...clip, trackId: toTrackId, startTime: newStartTime };

      return prev.map(track => {
        if (track.id === fromTrackId && track.id === toTrackId) {
          return {
            ...track,
            clips: track.clips.map(c => c.id === clipId ? updatedClip : c)
          };
        }
        if (track.id === fromTrackId) {
          return { ...track, clips: track.clips.filter(c => c.id !== clipId) };
        }
        if (track.id === toTrackId) {
          return { ...track, clips: [...track.clips, updatedClip] };
        }
        return track;
      });
    });
  }, []);

  const selectClip = useCallback((clipId: string | null) => {
    setSelectedClipId(clipId);
  }, []);

  const addMediaClip = useCallback((
    trackId: string,
    type: 'video' | 'audio' | 'image',
    name: string,
    startTime: number,
    duration: number,
    sourcePath?: string,
    mediaId?: string
  ) => {
    const clip = createClip(trackId, type, name, startTime, startTime + duration, sourcePath, mediaId);
    addClip(trackId, clip);
  }, [addClip]);

  const getTrackById = useCallback((trackId: string) => {
    return tracks.find(t => t.id === trackId);
  }, [tracks]);

  const getClipById = useCallback((clipId: string) => {
    for (const track of tracks) {
      const clip = track.clips.find(c => c.id === clipId);
      if (clip) {
        return { track, clip };
      }
    }
    return undefined;
  }, [tracks]);

  const contextValue: TimelineContextType = {
    tracks,
    duration,
    selectedClipId,
    addTrack,
    removeTrack,
    updateTrack,
    addClip,
    removeClip,
    updateClip,
    moveClip,
    selectClip,
    setDuration,
    addMediaClip,
    getTrackById,
    getClipById
  };

  return (
    <TimelineContext.Provider value={contextValue}>
      {children}
    </TimelineContext.Provider>
  );
};

export const useTimeline = (): TimelineContextType => {
  const context = useContext(TimelineContext);
  if (context === undefined) {
    throw new Error('useTimeline must be used within a TimelineProvider');
  }
  return context;
};

export default TimelineContext;