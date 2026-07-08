import React, { useState, useCallback, useRef, useEffect } from 'react';
import { toMediaUrl } from '../../services/mediaUrl';
import './VideoPlayer.css';

interface VideoPlayerProps {
  src: string | null | undefined;
  onTimeUpdate?: (currentTime: number) => void;
  onDurationChange?: (duration: number) => void;
  onPlayPauseChange?: (isPlaying: boolean) => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ 
  src, 
  onTimeUpdate,
  onDurationChange,
  onPlayPauseChange
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    const videoFile = files.find(file => 
      file.type.startsWith('video/') || 
      file.name.match(/\.(mp4|mov|avi|mkv)$/i)
    );

    if (videoFile) {
      window.api.handleVideoFile(videoFile.path);
    }
  }, []);

  // Handle play/pause
  const togglePlayPause = useCallback(() => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      const newPlayingState = !isPlaying;
      setIsPlaying(newPlayingState);
      onPlayPauseChange?.(newPlayingState);
    }
  }, [isPlaying, onPlayPauseChange]);

  // Handle volume change
  const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    if (videoRef.current) {
      videoRef.current.volume = newVolume;
    }
  }, []);

  // Handle seeking
  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  }, []);

  // Handle fullscreen
  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;

    if (!isFullscreen) {
      if (containerRef.current.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    }
  }, [isFullscreen]);

  // Handle frame-by-frame navigation
  const stepFrame = useCallback((forward: boolean) => {
    if (!videoRef.current) return;
    // Assuming 30fps, one frame is approximately 1/30 second
    const frameTime = 1/30;
    videoRef.current.currentTime += forward ? frameTime : -frameTime;
  }, []);

  // Video event handlers
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
      onTimeUpdate?.(video.currentTime);
    };

    const handleDurationChange = () => {
      setDuration(video.duration);
      onDurationChange?.(video.duration);
    };

    const handlePlay = () => {
      setIsPlaying(true);
      onPlayPauseChange?.(true);
    };
    
    const handlePause = () => {
      setIsPlaying(false);
      onPlayPauseChange?.(false);
    };
    
    const handleFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);

    // Add event listeners
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('durationchange', handleDurationChange);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    // Cleanup
    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('durationchange', handleDurationChange);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [onTimeUpdate, onDurationChange, onPlayPauseChange]);

  // Format time for display (MM:SS)
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div 
      ref={containerRef}
      className={`video-player ${isDragging ? 'dragging' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="video-container">
        {src ? (
          <video
            ref={videoRef}
            src={src ? toMediaUrl(src) : undefined}
            onLoadedMetadata={() => {
              if (videoRef.current) {
                setDuration(videoRef.current.duration);
              }
            }}
          />
        ) : (
          <div className="placeholder">
            <p>Drag & drop a video file here</p>
          </div>
        )}
      </div>
      
      {src && (
        <div className="video-controls">
          <button onClick={togglePlayPause}>
            {isPlaying ? '⏸️' : '▶️'}
          </button>
          
          <div className="time-display">
            {formatTime(currentTime)} / {formatTime(duration)}
          </div>
          
          <input
            type="range"
            className="seek-slider"
            min="0"
            max={duration}
            value={currentTime}
            onChange={handleSeek}
          />
          
          <div className="volume-control">
            <button onClick={() => setVolume(v => v === 0 ? 1 : 0)}>
              {volume === 0 ? '🔇' : '🔊'}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={volume}
              onChange={handleVolumeChange}
            />
          </div>
          
          <div className="frame-controls">
            <button onClick={() => stepFrame(false)}>⏪</button>
            <button onClick={() => stepFrame(true)}>⏩</button>
          </div>
          
          <button onClick={toggleFullscreen}>
            {isFullscreen ? '⤓' : '⤢'}
          </button>
        </div>
      )}
    </div>
  );
};

export default VideoPlayer; 