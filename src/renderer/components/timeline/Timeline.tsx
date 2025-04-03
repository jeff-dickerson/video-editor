import React from 'react';
import './Timeline.css';

interface TimelineProps {
  duration?: number; // in seconds
}

const Timeline: React.FC<TimelineProps> = ({ duration = 0 }) => {
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="timeline">
      <div className="timeline-toolbar">
        <button>Zoom In</button>
        <button>Zoom Out</button>
        <span className="time-display">
          {formatTime(0)} / {formatTime(duration)}
        </span>
      </div>
      <div className="timeline-content">
        {duration > 0 ? (
          <>
            <div className="timeline-ruler">
              {/* Ruler marks will be generated here */}
            </div>
            <div className="timeline-tracks">
              <div className="track">
                {/* Video track content */}
              </div>
              <div className="track">
                {/* Audio track content */}
              </div>
            </div>
          </>
        ) : (
          <div className="placeholder">
            <p>Timeline will be displayed when a video is loaded</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Timeline; 