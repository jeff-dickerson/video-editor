import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import './TimelineDemo.css';

// Import SimpleTimeline directly to simplify debugging
import SimpleTimeline from '../components/timeline/SimpleTimeline';

interface SceneMarker {
  id: string;
  time: number;
  label?: string;
}

const TimelineDemo: React.FC = () => {
  const [videoFile, setVideoFile] = useState<string>('');
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [componentLoaded, setComponentLoaded] = useState<boolean>(false);
  const [componentError, setComponentError] = useState<string | null>(null);

  // Sample scene markers
  const [sceneMarkers, setSceneMarkers] = useState<SceneMarker[]>([
    { id: '1', time: 15, label: 'Intro' },
    { id: '2', time: 45, label: 'Scene 1' },
    { id: '3', time: 120, label: 'Scene 2' },
    { id: '4', time: 180 }
  ]);

  useEffect(() => {
    console.log('TimelineDemo component mounted');
    setComponentLoaded(true);
    
    // Initialize with some sample data to avoid empty timeline
    if (duration === 0) {
      console.log('Initializing with sample duration');
      setDuration(300); // 5 minutes
    }
    
    // Error handling for window events
    const handleError = (event: ErrorEvent) => {
      console.error('Window error caught:', event.error);
      setComponentError(`Window error: ${event.message}`);
    };
    
    window.addEventListener('error', handleError);
    
    return () => {
      console.log('TimelineDemo component unmounted');
      window.removeEventListener('error', handleError);
    };
  }, [duration]);

  const handleFileSelect = () => {
    setIsLoading(true);
    setError(null);
    
    try {
      // Simulate file selection
      console.log('File selected (simulation)');
      const simulatedFile = '/path/to/sample/video.mp4';
      setVideoFile(simulatedFile);
      
      // Simulate video metadata loading
      console.log('Loading video metadata (simulation)');
      setTimeout(() => {
        setDuration(300); // 5 minutes in seconds
        setIsLoading(false);
      }, 1000);
    } catch (err) {
      console.error('Error selecting file:', err);
      setError(`Error selecting file: ${err instanceof Error ? err.message : String(err)}`);
      setIsLoading(false);
    }
  };

  const handleSeek = (time: number) => {
    console.log(`Seeking to ${time} seconds`);
    setCurrentTime(time);
  };

  const handleSceneMarkerClick = (id: string, time: number) => {
    console.log(`Scene marker clicked: ${id} at ${time} seconds`);
    setCurrentTime(time);
  };

  const simulatePlayback = () => {
    if (currentTime < duration) {
      setCurrentTime(prev => Math.min(prev + 1, duration));
    }
  };

  const addRandomSceneMarker = () => {
    const randomTime = Math.floor(Math.random() * duration);
    const newId = (sceneMarkers.length + 1).toString();
    
    setSceneMarkers(prev => [
      ...prev,
      { id: newId, time: randomTime, label: `Random ${newId}` }
    ]);
    
    console.log(`Added random scene marker at ${randomTime} seconds`);
  };

  const resetDemo = () => {
    setVideoFile('');
    setCurrentTime(0);
    setDuration(300);
    setIsLoading(false);
    setError(null);
    setComponentError(null);
    setSceneMarkers([
      { id: '1', time: 15, label: 'Intro' },
      { id: '2', time: 45, label: 'Scene 1' },
      { id: '3', time: 120, label: 'Scene 2' },
      { id: '4', time: 180 }
    ]);
    console.log('Demo reset to initial state');
  };

  return (
    <div className="timeline-demo-container">
      <nav style={{ marginBottom: '12px' }}>
        <Link to="/" style={{ color: '#4a9eff', textDecoration: 'none' }}>← Back to Studio</Link>
      </nav>
      <h1>Timeline Demo</h1>
      
      <div className="debug-info">
        <h3>Debug Information</h3>
        <p>Component Loaded: {componentLoaded ? 'Yes' : 'No'}</p>
        <p>Video Path: {videoFile || 'No video selected'}</p>
        <p>Duration: {duration} seconds</p>
        <p>Current Time: {currentTime.toFixed(2)} seconds</p>
        <p>Scene Markers: {sceneMarkers.length}</p>
        <p>Status: {isLoading ? 'Loading...' : error ? 'Error' : 'Ready'}</p>
        {error && <p className="error-message">Error: {error}</p>}
        {componentError && <p className="error-message">Component Error: {componentError}</p>}
      </div>
      
      <div className="controls">
        <button onClick={handleFileSelect} disabled={isLoading}>
          {isLoading ? 'Loading...' : 'Select Video (Simulated)'}
        </button>
        <button onClick={simulatePlayback} disabled={isLoading || currentTime >= duration}>
          Step Forward
        </button>
        <button onClick={addRandomSceneMarker} disabled={isLoading || duration <= 0}>
          Add Random Scene Marker
        </button>
        <button onClick={resetDemo} className="reset-button">
          Reset Demo
        </button>
      </div>
      
      {isLoading ? (
        <div className="loading">Loading video...</div>
      ) : error ? (
        <div className="error-placeholder">{error}</div>
      ) : (
        <div className="timeline-wrapper">
          <SimpleTimeline
            currentTime={currentTime}
            duration={duration}
            onSeek={handleSeek}
            sceneMarkers={sceneMarkers}
            onSceneMarkerClick={handleSceneMarkerClick}
          />
        </div>
      )}
    </div>
  );
};

export default TimelineDemo; 