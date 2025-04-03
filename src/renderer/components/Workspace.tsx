import React, { useState } from 'react';
import VideoPlayer from './video/VideoPlayer';
import TranscriptEditor from './transcript/TranscriptEditor';
import './Workspace.css';

const Workspace: React.FC = () => {
  const [videoFile, setVideoFile] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptText, setTranscriptText] = useState<string>('');
  const [currentVideoTime, setCurrentVideoTime] = useState<number>(0);
  
  // Handle file selection
  const handleSelectFile = (filePath: string) => {
    setVideoFile(filePath);
    setTranscriptText('');
  };
  
  // Handle transcription start
  const handleTranscribe = () => {
    if (!videoFile) return;
    
    setIsTranscribing(true);
    window.api.transcribeVideo?.(videoFile, 'auto')
      .catch(error => {
        console.error('Transcription error:', error);
        setIsTranscribing(false);
      });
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
      <div className="workspace-content">
        <div className="video-section">
          <VideoPlayer 
            src={videoFile} 
            onTimeUpdate={handleTimeUpdate}
          />
          <div className="video-controls">
            <button onClick={() => window.api.showOpenDialog?.().then(handleSelectFile)}>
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
          <TranscriptEditor 
            text={transcriptText}
            isLoading={isTranscribing}
            onTextChange={handleTranscriptChange}
            currentVideoTime={currentVideoTime}
          />
        </div>
      </div>
    </div>
  );
};

export default Workspace; 