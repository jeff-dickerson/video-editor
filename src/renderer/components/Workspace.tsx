import React, { useState } from 'react';
import VideoPlayer from './video/VideoPlayer';
import TranscriptEditor from './transcript/TranscriptEditor';
import ErrorBoundary from './common/ErrorBoundary';
import './Workspace.css';

const Workspace: React.FC = () => {
  const [videoFile, setVideoFile] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptText, setTranscriptText] = useState<string>('');
  const [currentVideoTime, setCurrentVideoTime] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  // Handle file selection
  const handleSelectFile = async (filePath: string) => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Handle the video file via IPC
      await window.api.handleVideoFile?.(filePath);
      
      setVideoFile(filePath);
      setTranscriptText('');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load video file';
      setError(errorMessage);
      console.error('Error loading video file:', err);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle transcription start
  const handleTranscribe = async () => {
    if (!videoFile) return;
    
    try {
      setIsTranscribing(true);
      setError(null);
      
      await window.api.transcribeVideo?.(videoFile, 'auto');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Transcription failed';
      setError(errorMessage);
      console.error('Transcription error:', err);
      setIsTranscribing(false);
    }
  };
  
  // Handle transcript text change
  const handleTranscriptChange = (text: string) => {
    setTranscriptText(text);
  };

  // Handle video time update
  const handleTimeUpdate = (currentTime: number) => {
    setCurrentVideoTime(currentTime);
  };

  return (
    <div className="workspace">
      {error && (
        <div className="error-banner">
          <span className="error-text">{error}</span>
          <button className="error-dismiss" onClick={() => setError(null)}>
            ×
          </button>
        </div>
      )}
      <div className="workspace-content">
        <div className="video-section">
          <ErrorBoundary fallback={<div>Error loading video player</div>}>
            <VideoPlayer 
              src={videoFile} 
              onTimeUpdate={handleTimeUpdate}
            />
          </ErrorBoundary>
          <div className="video-controls">
            <button onClick={async () => {
              try {
                const filePath = await window.api.showOpenDialog?.();
                if (filePath) {
                  await handleSelectFile(filePath);
                }
              } catch (err) {
                console.error('Error opening file dialog:', err);
              }
            }}>
              Open Video
            </button>
            <button 
              onClick={handleTranscribe}
              disabled={!videoFile || isTranscribing}
            >
              {isTranscribing ? 'Transcribing...' : 'Transcribe'}
            </button>
          </div>
        </div>
        <div className="transcript-section">
          <ErrorBoundary fallback={<div>Error loading transcript editor</div>}>
            <TranscriptEditor 
              text={transcriptText}
              isLoading={isTranscribing}
              onTextChange={handleTranscriptChange}
              currentVideoTime={currentVideoTime}
            />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};

export default Workspace; 