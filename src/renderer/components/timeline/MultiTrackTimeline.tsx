import React, { useState, useRef, useCallback, DragEvent } from 'react';
import { useTimeline } from '../../contexts/TimelineContext';
import { TimelineTrack, TrackClip, TrackType, getClipDuration } from '../../../shared/types/timeline';
import './MultiTrackTimeline.css';

interface MultiTrackTimelineProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  onClipSelect?: (clipId: string) => void;
  onClipUpdate?: (trackId: string, clipId: string, updates: Partial<TrackClip>) => void;
}

const MultiTrackTimeline: React.FC<MultiTrackTimelineProps> = ({
  currentTime,
  duration,
  onSeek,
  onClipSelect,
  onClipUpdate
}) => {
  const {
    tracks,
    selectedClipId,
    addTrack,
    removeTrack,
    updateTrack,
    addMediaClip,
    selectClip,
    getClipById
  } = useTimeline();

  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [timelineWidth, setTimelineWidth] = useState<number>(0);
  const [expandedTracks, setExpandedTracks] = useState<Set<string>>(new Set());
  const [draggingClip, setDraggingClip] = useState<{
    clipId: string;
    trackId: string;
    startX: number;
    startTime: number;
  } | null>(null);
  
  const timelineRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const getTimelineWidth = () => {
    if (!timelineRef.current) return 1000;
    return timelineRef.current.clientWidth * zoomLevel;
  };

  const timeToPosition = useCallback((time: number) => {
    const width = getTimelineWidth();
    if (duration <= 0) return 0;
    return (time / duration) * width;
  }, [duration, zoomLevel]);

  const positionToTime = useCallback((position: number) => {
    const width = getTimelineWidth();
    if (width <= 0) return 0;
    return (position / width) * duration;
  }, [duration, zoomLevel]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleTimelineClick = (e: React.MouseEvent) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left + (containerRef.current?.scrollLeft || 0);
    onSeek(positionToTime(x));
  };

  const handleAddTrack = (type: TrackType) => {
    const typeNames = {
      video: 'Video Track',
      audio: 'Audio Track',
      image: 'Image Track',
      overlay: 'Overlay Track'
    };
    addTrack(type, typeNames[type]);
  };

  const handleTrackToggle = (trackId: string) => {
    setExpandedTracks(prev => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
      } else {
        next.add(trackId);
      }
      return next;
    });
  };

  const handleTrackVisibilityToggle = (trackId: string, visible: boolean) => {
    updateTrack(trackId, { visible });
  };

  const handleClipClick = (clipId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    selectClip(clipId);
    onClipSelect?.(clipId);
  };

  const handleClipDragStart = (clip: TrackClip, e: React.MouseEvent) => {
    e.preventDefault();
    setDraggingClip({
      clipId: clip.id,
      trackId: clip.trackId,
      startX: e.clientX,
      startTime: clip.startTime
    });
    document.addEventListener('mousemove', handleClipDragMove);
    document.addEventListener('mouseup', handleClipDragEnd);
  };

  const handleClipDragMove = useCallback((e: MouseEvent) => {
    if (!draggingClip || !timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const deltaX = e.clientX - draggingClip.startX;
    const deltaTime = positionToTime(deltaX);
    const newStartTime = Math.max(0, draggingClip.startTime + deltaTime);
    
    onClipUpdate?.(draggingClip.trackId, draggingClip.clipId, { startTime: newStartTime });
  }, [draggingClip, positionToTime, onClipUpdate]);

  const handleClipDragEnd = useCallback(() => {
    setDraggingClip(null);
    document.removeEventListener('mousemove', handleClipDragMove);
    document.removeEventListener('mouseup', handleClipDragEnd);
  }, []);

  const handleDrop = useCallback((trackId: string, e: DragEvent) => {
    e.preventDefault();
    const track = tracks.find(t => t.id === trackId);
    if (!track) return;

    const rect = (e.target as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const dropTime = positionToTime(x);

    const mediaData = e.dataTransfer.getData('application/json');
    if (mediaData) {
      try {
        const media = JSON.parse(mediaData);
        addMediaClip(
          trackId,
          media.type,
          media.name,
          dropTime,
          media.duration || 5,
          media.path,
          media.id
        );
      } catch (err) {
        console.error('Failed to parse dropped media:', err);
      }
    }
  }, [tracks, positionToTime, addMediaClip]);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  const getTrackIcon = (type: TrackType): string => {
    const icons: Record<TrackType, string> = {
      video: '🎬',
      audio: '🎵',
      image: '🖼️',
      overlay: '📝'
    };
    return icons[type] || '📄';
  };

  const renderClip = (clip: TrackClip, track: TimelineTrack) => {
    const isSelected = selectedClipId === clip.id;
    const isDragging = draggingClip?.clipId === clip.id;
    const width = timeToPosition(clip.endTime) - timeToPosition(clip.startTime);

    return (
      <div
        key={clip.id}
        className={`timeline-clip ${isSelected ? 'selected' : ''} ${isDragging ? 'dragging' : ''} type-${clip.type}`}
        style={{
          left: `${timeToPosition(clip.startTime)}px`,
          width: `${Math.max(width, 20)}px`
        }}
        onClick={(e) => handleClipClick(clip.id, e)}
        onMouseDown={(e) => handleClipDragStart(clip, e)}
      >
        <div className="clip-content">
          <span className="clip-name">{clip.name}</span>
          <span className="clip-duration">{formatTime(getClipDuration(clip))}</span>
        </div>
        <div className="clip-handle left" />
        <div className="clip-handle right" />
      </div>
    );
  };

  const renderTrack = (track: TimelineTrack, index: number) => {
    const isExpanded = expandedTracks.has(track.id);

    return (
      <div
        key={track.id}
        className={`timeline-track ${!track.visible ? 'hidden' : ''} ${track.locked ? 'locked' : ''}`}
        onDrop={(e) => handleDrop(track.id, e)}
        onDragOver={handleDragOver}
      >
        <div className="track-header" onClick={() => handleTrackToggle(track.id)}>
          <span className="track-expand">{isExpanded ? '▼' : '▶'}</span>
          <span className="track-icon">{getTrackIcon(track.type)}</span>
          <span className="track-name">{track.name}</span>
          <span className="track-clip-count">{track.clips.length} clips</span>
          <div className="track-controls">
            <button
              className={`track-btn visibility ${track.visible ? 'active' : ''}`}
              onClick={(e) => { e.stopPropagation(); handleTrackVisibilityToggle(track.id, !track.visible); }}
              title={track.visible ? 'Hide track' : 'Show track'}
            >
              {track.visible ? '👁️' : '👁️‍🗨️'}
            </button>
            <button
              className="track-btn remove"
              onClick={(e) => { e.stopPropagation(); removeTrack(track.id); }}
              title="Remove track"
            >
              ✕
            </button>
          </div>
        </div>
        {isExpanded && (
          <div className="track-content" style={{ height: `${track.height}px` }}>
            <div className="track-timeline">
              {track.clips.map(clip => renderClip(clip, track))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="multi-track-timeline">
      <div className="timeline-toolbar">
        <div className="zoom-controls">
          <button onClick={() => setZoomLevel(z => Math.max(0.5, z - 0.25))}>−</button>
          <span>{Math.round(zoomLevel * 100)}%</span>
          <button onClick={() => setZoomLevel(z => Math.min(4, z + 0.25))}>+</button>
        </div>
        <div className="add-track-buttons">
          <button onClick={() => handleAddTrack('video')}>+ Video</button>
          <button onClick={() => handleAddTrack('audio')}>+ Audio</button>
          <button onClick={() => handleAddTrack('image')}>+ Image</button>
          <button onClick={() => handleAddTrack('overlay')}>+ Overlay</button>
        </div>
      </div>
      
      <div className="timeline-tracks-header">
        <div className="time-ruler">
          {Array.from({ length: Math.ceil(duration / 10) + 1 }, (_, i) => (
            <div
              key={i}
              className="time-mark"
              style={{ left: `${timeToPosition(i * 10)}px` }}
            >
              {formatTime(i * 10)}
            </div>
          ))}
        </div>
      </div>
      
      <div className="timeline-tracks" ref={containerRef}>
        <div
          className="timeline-main"
          ref={timelineRef}
          onClick={handleTimelineClick}
          style={{ width: `${getTimelineWidth()}px` }}
        >
          {tracks.map((track, index) => renderTrack(track, index))}
          
          <div
            className="playhead"
            style={{ left: `${timeToPosition(currentTime)}px` }}
          >
            <div className="playhead-line" />
          </div>
        </div>
      </div>
      
      {tracks.length === 0 && (
        <div className="timeline-empty">
          <p>No tracks yet. Add a track to get started.</p>
          <p className="hint">You can also drag media from the Media Library to create tracks.</p>
        </div>
      )}
    </div>
  );
};

export default MultiTrackTimeline;