import React, { useState, useEffect } from 'react';
import './Timeline.css';

interface SceneMarker {
  id: string;
  time: number;
  label?: string;
}

interface SimpleTimelineProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  sceneMarkers: SceneMarker[];
  onSceneMarkerClick?: (id: string, time: number) => void;
}

const SimpleTimeline: React.FC<SimpleTimelineProps> = ({
  currentTime,
  duration,
  onSeek,
  sceneMarkers,
  onSceneMarkerClick
}) => {
  const [zoom, setZoom] = useState<number>(1);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<string | null>(null);
  
  useEffect(() => {
    console.log('SimpleTimeline component mounted');
    console.log('Props received:', { currentTime, duration, sceneMarkers });
    
    try {
      // Validate props
      if (typeof duration !== 'number' || isNaN(duration)) {
        throw new Error('Invalid duration value');
      }
      
      if (typeof currentTime !== 'number' || isNaN(currentTime)) {
        throw new Error('Invalid currentTime value');
      }
      
      setIsInitialized(true);
    } catch (error) {
      console.error('SimpleTimeline initialization error:', error);
      setErrorState(`Failed to initialize: ${error instanceof Error ? error.message : String(error)}`);
    }
    
    return () => {
      console.log('SimpleTimeline component unmounted');
    };
  }, [currentTime, duration, sceneMarkers]);
  
  // Generate time markings based on duration
  const generateTimeMarkings = () => {
    if (duration <= 0) return [];
    
    try {
      const markings = [];
      const step = getTimeStep();
      const totalMarks = Math.ceil(duration / step);
      
      for (let i = 0; i <= totalMarks; i++) {
        const time = i * step;
        if (time <= duration) {
          markings.push({
            time,
            label: formatTime(time)
          });
        }
      }
      
      return markings;
    } catch (error) {
      console.error('Error generating time markings:', error);
      return [];
    }
  };
  
  // Determine appropriate time step based on duration
  const getTimeStep = () => {
    if (duration > 3600) return 300; // 5 min intervals for > 1 hour
    if (duration > 1800) return 120; // 2 min intervals for > 30 min
    if (duration > 600) return 60;   // 1 min intervals for > 10 min
    if (duration > 300) return 30;   // 30 sec intervals for > 5 min
    if (duration > 60) return 10;    // 10 sec intervals for > 1 min
    return 5;                        // 5 sec intervals for short clips
  };
  
  // Format time as MM:SS or HH:MM:SS
  const formatTime = (seconds: number) => {
    try {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = Math.floor(seconds % 60);
      
      if (h > 0) {
        return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
      }
      
      return `${m}:${s.toString().padStart(2, '0')}`;
    } catch (error) {
      console.error('Error formatting time:', error);
      return '0:00';
    }
  };
  
  // Calculate position percentage from time
  const timeToPosition = (time: number) => {
    if (duration <= 0) return 0;
    return (time / duration) * 100;
  };
  
  // Handle clicking on timeline to seek
  const handleTimelineClick = (e: React.MouseEvent) => {
    if (duration <= 0) return;
    
    try {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickPosition = (e.clientX - rect.left) / rect.width;
      const seekTime = clickPosition * duration;
      
      console.log(`Timeline clicked at position ${clickPosition}, seeking to ${seekTime} seconds`);
      onSeek(Math.max(0, Math.min(duration, seekTime)));
    } catch (error) {
      console.error('Error handling timeline click:', error);
      setErrorState(`Click error: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  
  // Handle scene marker click
  const handleSceneMarkerClick = (id: string, time: number, e: React.MouseEvent) => {
    try {
      e.stopPropagation();
      
      console.log(`Scene marker clicked: ${id} at ${time} seconds`);
      if (onSceneMarkerClick) {
        onSceneMarkerClick(id, time);
      } else {
        onSeek(time);
      }
    } catch (error) {
      console.error('Error handling scene marker click:', error);
      setErrorState(`Marker click error: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  
  // Zoom controls
  const handleZoomIn = () => {
    console.log('Zooming in');
    setZoom(prev => Math.min(prev + 0.5, 3));
  };
  
  const handleZoomOut = () => {
    console.log('Zooming out');
    setZoom(prev => Math.max(prev - 0.5, 1));
  };
  
  // Handle errors
  if (errorState) {
    return (
      <div style={{
        padding: '20px',
        backgroundColor: '#ffebee',
        border: '1px solid #f44336',
        borderRadius: '4px',
        margin: '20px 0',
        color: '#d32f2f'
      }}>
        <h3>Timeline Error</h3>
        <p>{errorState}</p>
        <p>Props: {JSON.stringify({ currentTime, duration, markersCount: sceneMarkers.length })}</p>
      </div>
    );
  }
  
  // Display loading state if not initialized
  if (!isInitialized) {
    return (
      <div style={{
        padding: '20px',
        backgroundColor: '#e3f2fd',
        border: '1px solid #bbdefb',
        borderRadius: '4px',
        margin: '20px 0',
        color: '#1976d2'
      }}>
        <h3>Initializing Timeline...</h3>
        <p>Please wait while the timeline is being prepared.</p>
      </div>
    );
  }
  
  return (
    <div className="timeline-container">
      {/* Zoom controls */}
      <div className="zoom-controls">
        <button className="zoom-button" onClick={handleZoomOut} disabled={zoom <= 1}>
          −
        </button>
        <span className="zoom-level">{Math.round(zoom * 100)}%</span>
        <button className="zoom-button" onClick={handleZoomIn} disabled={zoom >= 3}>
          +
        </button>
      </div>
      
      {/* Debug info */}
      <div style={{ 
        fontSize: '10px', 
        backgroundColor: 'rgba(0,0,0,0.05)', 
        padding: '5px', 
        marginBottom: '5px',
        fontFamily: 'monospace' 
      }}>
        currentTime: {currentTime.toFixed(2)} | duration: {duration.toFixed(2)} | markers: {sceneMarkers.length} | zoom: {zoom.toFixed(1)}x
      </div>
      
      {/* Timeline */}
      <div className="timeline-wrapper">
        <div 
          className="simple-timeline" 
          onClick={handleTimelineClick}
          style={{ overflow: 'auto' }}
        >
          <div 
            className="timeline-content" 
            style={{ 
              width: `${zoom * 100}%`, 
              height: '100px', 
              position: 'relative',
              backgroundColor: '#f5f5f5',
              borderRadius: '4px' 
            }}
          >
            {/* Time markings */}
            {generateTimeMarkings().map((mark, index) => (
              <div 
                key={index} 
                className="time-marking"
                style={{ 
                  position: 'absolute',
                  left: `${timeToPosition(mark.time)}%`,
                  top: 0,
                  transform: 'translateX(-50%)'
                }}
              >
                <div style={{ width: '1px', height: '10px', backgroundColor: '#aaa' }}></div>
                <div style={{ fontSize: '10px', color: '#666', textAlign: 'center' }}>
                  {mark.label}
                </div>
              </div>
            ))}
            
            {/* Scene markers */}
            {sceneMarkers.map(marker => (
              <div 
                key={marker.id}
                className="scene-marker"
                style={{ 
                  position: 'absolute',
                  left: `${timeToPosition(marker.time)}%`,
                  top: '20px', 
                  bottom: 0,
                  transform: 'translateX(-50%)',
                  cursor: 'pointer'
                }}
                onClick={(e) => handleSceneMarkerClick(marker.id, marker.time, e)}
                title={marker.label || `Scene at ${formatTime(marker.time)}`}
              >
                <div style={{ 
                  width: '2px', 
                  height: '100%', 
                  backgroundColor: 'rgba(255, 150, 0, 0.8)'
                }}></div>
                {marker.label && (
                  <div style={{
                    position: 'absolute',
                    top: '0',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    fontSize: '10px',
                    backgroundColor: 'rgba(255, 150, 0, 0.9)',
                    color: 'white',
                    padding: '2px 6px',
                    borderRadius: '3px',
                    whiteSpace: 'nowrap'
                  }}>
                    {marker.label}
                  </div>
                )}
              </div>
            ))}
            
            {/* Playhead */}
            <div 
              className="playhead"
              style={{ 
                position: 'absolute',
                left: `${timeToPosition(currentTime)}%`,
                top: 0,
                bottom: 0,
                transform: 'translateX(-50%)',
                pointerEvents: 'none'
              }}
            >
              <div style={{ 
                width: '2px', 
                height: '100%', 
                backgroundColor: '#f00' 
              }}></div>
              <div style={{
                position: 'absolute',
                bottom: '-18px',
                left: '50%',
                transform: 'translateX(-50%)',
                backgroundColor: 'rgba(0, 0, 0, 0.7)',
                color: 'white',
                fontSize: '10px',
                padding: '2px 6px',
                borderRadius: '3px',
                whiteSpace: 'nowrap'
              }}>
                {formatTime(currentTime)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SimpleTimeline; 