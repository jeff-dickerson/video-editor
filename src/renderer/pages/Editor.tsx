import React, { useState, useEffect } from 'react';
import Header from '../components/header/Header';
import VideoPlayer from '../components/video/VideoPlayer';
import TranscriptEditor from '../components/transcript/TranscriptEditor';
import Timeline from '../components/timeline/Timeline';
import MultiTrackTimeline from '../components/timeline/MultiTrackTimeline';
import SceneRail from '../components/scene/SceneRail';
import SceneManager, { Scene } from '../components/scene/SceneManager';
import MediaBrowser from '../components/media/MediaBrowser';
import { TimelineProvider } from '../contexts/TimelineContext';
import { useMedia, MediaItem } from '../contexts/MediaContext';
import { transcribeMedia } from '../services/SidecarClient';
import { useTimeline } from '../contexts/TimelineContext';
import { TrackClip } from '../../shared/types/timeline';

interface MultiTrackTimelineWrapperProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
}

const MultiTrackTimelineWrapper: React.FC<MultiTrackTimelineWrapperProps> = ({
  currentTime,
  duration,
  onSeek
}) => {
  const { updateClip, selectClip } = useTimeline();

  const handleClipSelect = (clipId: string) => {
    selectClip(clipId);
  };

  const handleClipUpdate = (trackId: string, clipId: string, updates: Partial<TrackClip>) => {
    updateClip(trackId, clipId, updates);
  };

  return (
    <MultiTrackTimeline
      currentTime={currentTime}
      duration={duration}
      onSeek={onSeek}
      onClipSelect={handleClipSelect}
      onClipUpdate={handleClipUpdate}
    />
  );
};
import '../styles/Editor.css';
import { Link } from 'react-router-dom';

const Editor: React.FC = () => {
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>('');
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [currentVideoTime, setCurrentVideoTime] = useState<number>(0);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showMediaBrowser, setShowMediaBrowser] = useState<boolean>(false);
  const [useMultiTrack, setUseMultiTrack] = useState<boolean>(true);

  // Handle media selection from the media browser
  const handleMediaSelect = (item: MediaItem) => {
    if (item.type === 'video' || item.type === 'audio') {
      setVideoSrc(item.path);
      setError(null);
    }
  };

  useEffect(() => {
    // Set up event listeners for video loading
    const handleVideoLoaded = (event: any, filePath: string) => {
      setVideoSrc(filePath);
      setError(null);
    };

    const handleVideoError = (event: any, errorMessage: string) => {
      setError(errorMessage);
      setVideoSrc(null);
    };

    // Set up transcription event listeners
    const handleTranscriptionComplete = (event: any, result: any) => {
      setTranscript(result.text || '');
      setIsTranscribing(false);
    };

    const handleTranscriptionError = (event: any, errorMessage: string) => {
      setError(errorMessage);
      setIsTranscribing(false);
    };

    window.api.onVideoLoaded?.(handleVideoLoaded);
    window.api.onVideoError?.(handleVideoError);
    window.api.onTranscriptionComplete?.(handleTranscriptionComplete);
    window.api.onTranscriptionError?.(handleTranscriptionError);

    // Clean up listeners
    return () => {
      // Note: In a real app, you'd need to implement proper cleanup
      // of IPC listeners, but electron-forge's IPC wrapper doesn't
      // provide a direct way to remove listeners
    };
  }, []);

  // Initialize the scene manager when video duration changes
  useEffect(() => {
    if (videoDuration > 0) {
      SceneManager.setVideoDuration(videoDuration);
      setScenes(SceneManager.getScenes());
    }
  }, [videoDuration]);

  // Handle video duration change
  const handleDurationChange = (duration: number) => {
    setVideoDuration(duration);
  };
  
  // Handle video time updates
  const handleTimeUpdate = (currentTime: number) => {
    setCurrentVideoTime(currentTime);
  };

  // Handle play/pause state
  const handlePlayPauseChange = (playing: boolean) => {
    setIsPlaying(playing);
  };

  // Start transcription (local sidecar — WhisperX/faster-whisper on GPU)
  const handleTranscribe = async () => {
    if (!videoSrc) return;

    setIsTranscribing(true);
    setError(null);

    try {
      const result = await transcribeMedia(videoSrc);
      setTranscript(result.text || '');
    } catch (err) {
      console.error('Failed to transcribe:', err);
      setError(err instanceof Error ? err.message : 'Transcription failed');
    } finally {
      setIsTranscribing(false);
    }
  };

  // Handle transcript text changes
  const handleTranscriptChange = (text: string) => {
    setTranscript(text);
  };

  // Handle jumping to a specific time in the video
  const handleJumpToTime = (timestamp: number) => {
    if (!videoSrc) return;
    
    // Set the current time in the video element
    const videoElement = document.querySelector('video');
    if (videoElement) {
      videoElement.currentTime = timestamp;
      // Auto-play after jumping to time
      if (videoElement.paused) {
        videoElement.play().catch(err => console.error('Could not play video:', err));
      }
    }
    
    // Update the current time state
    setCurrentVideoTime(timestamp);
  };
  
  // Handle creating a new scene at a specific timestamp
  const handleCreateScene = (timestamp: number) => {
    try {
      SceneManager.createSceneAt(timestamp, transcript);
      setScenes(SceneManager.getScenes());
    } catch (error) {
      console.error('Failed to create scene:', error);
      setError(`Failed to create scene: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  
  // Handle clicking on a scene to jump to that scene
  const handleSceneClick = (sceneId: string) => {
    const scene = SceneManager.getSceneById(sceneId);
    if (scene) {
      handleJumpToTime(scene.startTime);
    }
  };

  // Toggle auto-scroll
  const handleToggleAutoScroll = () => {
    setAutoScroll(!autoScroll);
  };

  // Add keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+A to toggle auto-scroll
      if (e.ctrlKey && e.key === 'a') {
        e.preventDefault(); // Prevent default (select all)
        handleToggleAutoScroll();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [autoScroll]);

  // Handle scene marker click in timeline
  const handleSceneMarkerClick = (sceneId: string, time: number) => {
    handleJumpToTime(time);
  };

  // Handle seeking from timeline
  const handleTimelineSeek = (time: number) => {
    handleJumpToTime(time);
  };

  // Convert scenes to timeline clips with proper start/end times
  const getSceneClips = () => {
    return scenes.map((scene, index) => {
      const nextScene = scenes[index + 1];
      const endTime = nextScene ? nextScene.startTime : videoDuration;
      
      return {
        id: scene.id,
        startTime: scene.startTime,
        endTime: endTime,
        label: scene.transcriptText ? scene.transcriptText.substring(0, 30) + '...' : `Scene ${scene.id}`,
        transcriptText: scene.transcriptText
      };
    });
  };

  // Convert scenes to timeline markers (legacy fallback)
  const getSceneMarkers = () => {
    return scenes.map(scene => ({
      id: scene.id,
      time: scene.startTime,
      label: scene.transcriptText ? scene.transcriptText.substring(0, 30) + '...' : `Scene ${scene.id}`
    }));
  };

  // Handle scene clip click in timeline
  const handleSceneClipClick = (sceneId: string, startTime: number) => {
    handleJumpToTime(startTime);
    // Scene highlighting will be handled automatically by the components
    // based on current time and scene boundaries
  };

  return (
    <div className="app-container">
      <header className="editor-header">
        <h1>Vid Studio</h1>
        <nav className="main-nav">
          <button 
            className={`media-toggle ${showMediaBrowser ? 'active' : ''}`}
            onClick={() => setShowMediaBrowser(!showMediaBrowser)}
          >
            {showMediaBrowser ? 'Hide Media' : 'Show Media'}
          </button>
          <button 
            className={`media-toggle ${useMultiTrack ? 'active' : ''}`}
            onClick={() => setUseMultiTrack(!useMultiTrack)}
          >
            {useMultiTrack ? 'Simple Timeline' : 'Multi-Track'}
          </button>
          <Link to="/">Studio</Link>
          <Link to="/settings">Settings</Link>
          <Link to="/timeline-demo">Timeline Demo</Link>
          <Link to="/basic-demo">Basic Demo</Link>
        </nav>
      </header>
      
      <div className={`editor-content ${showMediaBrowser ? 'with-sidebar' : ''}`}>
        {showMediaBrowser && (
          <div className="media-sidebar">
            <MediaBrowser onSelectMedia={handleMediaSelect} />
          </div>
        )}
        <div className="main-content">
          <div className="video-player">
            <VideoPlayer 
              src={videoSrc || undefined} 
              onDurationChange={handleDurationChange}
              onTimeUpdate={handleTimeUpdate}
              onPlayPauseChange={handlePlayPauseChange}
            />
            <div className="video-controls-container">
              {videoSrc && !isTranscribing && (
                <button 
                  className="transcribe-button" 
                  onClick={handleTranscribe}
                >
                  Transcribe Video
                </button>
              )}
              <div className="sync-controls">
                <button 
                  className={`auto-scroll-toggle ${autoScroll ? 'active' : ''}`}
                  onClick={handleToggleAutoScroll}
                  title={autoScroll ? "Disable auto-scroll (Ctrl+A)" : "Enable auto-scroll (Ctrl+A)"}
                >
                  {autoScroll ? "Auto-scroll On" : "Auto-scroll Off"}
                </button>
              </div>
            </div>
            {error && (
              <div className="error-message">
                Error: {error}
              </div>
            )}
          </div>
          <div className="transcript-editor">
            <TranscriptEditor 
              text={transcript}
              isLoading={isTranscribing}
              onTextChange={handleTranscriptChange}
              currentVideoTime={currentVideoTime}
              onJumpToTime={handleJumpToTime}
              onCreateScene={handleCreateScene}
              autoScroll={autoScroll && isPlaying}
            />
          </div>
          <div className="scene-rail-container">
            <SceneRail 
              scenes={scenes}
              videoDuration={videoDuration}
              currentTime={currentVideoTime}
              onSceneClick={handleSceneClick}
              onAddScene={handleCreateScene}
            />
          </div>
          {/* Enhanced Timeline with scene clips */}
          <div className="timeline">
            {useMultiTrack ? (
              <TimelineProvider initialDuration={videoDuration}>
                <MultiTrackTimelineWrapper
                  currentTime={currentVideoTime}
                  duration={videoDuration}
                  onSeek={handleTimelineSeek}
                />
              </TimelineProvider>
            ) : (
              <Timeline 
                filePath={videoSrc || ''} 
                currentTime={currentVideoTime}
                duration={videoDuration}
                onSeek={handleTimelineSeek}
                sceneMarkers={getSceneMarkers()} // Legacy support
                sceneClips={getSceneClips()} // New scene clips functionality
                onSceneMarkerClick={handleSceneMarkerClick}
                onSceneClipClick={handleSceneClipClick}
                showAudioLevels={true}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Editor; 