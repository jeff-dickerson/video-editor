import React, { useEffect, useRef, useState } from 'react';
import './Waveform.css';

interface WaveformProps {
  filePath: string;
  width: number;
  height: number;
  color?: string;
  backgroundColor?: string;
  zoom?: number;
  onProcessingComplete?: () => void;
  showAudioLevels?: boolean;
  levelColors?: {
    quiet: string;
    medium: string;
    loud: string;
  };
}

const Waveform: React.FC<WaveformProps> = ({
  filePath,
  width,
  height,
  color = '#4a90e2',
  backgroundColor = 'transparent',
  zoom = 1,
  onProcessingComplete,
  showAudioLevels = true,
  levelColors = {
    quiet: 'rgba(76, 175, 80, 0.3)',   // Green for quiet sections
    medium: 'rgba(255, 193, 7, 0.3)',  // Amber for medium sections
    loud: 'rgba(244, 67, 54, 0.3)'     // Red for loud sections
  }
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const levelCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>([]);
  
  // Extract audio data from the media file
  useEffect(() => {
    if (!filePath) return;
    
    const processAudio = async () => {
      try {
        setIsProcessing(true);
        
        // Create audio context
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        
        // For video files, we need to extract audio first
        const audioElement = document.createElement('audio');
        audioElement.src = filePath;
        audioElement.crossOrigin = 'anonymous';
        
        // Wait for audio to be loaded
        await new Promise<void>((resolve, reject) => {
          audioElement.onloadedmetadata = () => resolve();
          audioElement.onerror = () => reject(new Error('Failed to load audio'));
          // Set a timeout in case the file doesn't load
          setTimeout(() => reject(new Error('Audio load timeout')), 10000);
        });
        
        // Create media element source
        const source = audioContext.createMediaElementSource(audioElement);
        
        // Create analyzer
        const analyzer = audioContext.createAnalyser();
        analyzer.fftSize = 2048;
        source.connect(analyzer);
        
        // Get time domain data
        const bufferLength = analyzer.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyzer.getByteTimeDomainData(dataArray);
        
        // Get duration and sample rate for later rendering
        const duration = audioElement.duration;
        const sampleRate = audioContext.sampleRate;
        
        // Fetch entire audio file and decode it
        const response = await fetch(filePath);
        const arrayBuffer = await response.arrayBuffer();
        const decodedBuffer = await audioContext.decodeAudioData(arrayBuffer);
        
        setAudioBuffer(decodedBuffer);
        
        // Calculate audio levels for visualization
        if (showAudioLevels) {
          const levels = calculateAudioLevels(decodedBuffer);
          setAudioLevels(levels);
        }
        
        setIsProcessing(false);
        
        if (onProcessingComplete) {
          onProcessingComplete();
        }
        
        // Clean up
        source.disconnect();
        audioContext.close();
      } catch (error) {
        console.error('Error processing audio:', error);
        setIsProcessing(false);
        
        // Generate a dummy waveform if we can't process the audio
        generateDummyWaveform();
        
        // Generate dummy levels too
        if (showAudioLevels) {
          setAudioLevels(generateDummyAudioLevels());
        }
      }
    };
    
    processAudio();
  }, [filePath, showAudioLevels]);
  
  // Calculate RMS (Root Mean Square) audio levels for level visualization
  const calculateAudioLevels = (buffer: AudioBuffer): number[] => {
    const channelData = buffer.getChannelData(0); // Use left channel
    const bufferLength = channelData.length;
    const segmentCount = Math.min(width, 500); // Reasonable number of segments
    const samplesPerSegment = Math.floor(bufferLength / segmentCount);
    
    const levels: number[] = [];
    
    for (let i = 0; i < segmentCount; i++) {
      const startSample = i * samplesPerSegment;
      const endSample = Math.min(startSample + samplesPerSegment, bufferLength);
      
      // Calculate RMS for this segment
      let sum = 0;
      for (let j = startSample; j < endSample; j++) {
        sum += channelData[j] * channelData[j];
      }
      
      const rms = Math.sqrt(sum / (endSample - startSample));
      levels.push(rms);
    }
    
    return levels;
  };
  
  // Generate dummy audio levels for fallback
  const generateDummyAudioLevels = (): number[] => {
    const segmentCount = Math.min(width, 500);
    const levels: number[] = [];
    
    for (let i = 0; i < segmentCount; i++) {
      // Create varied levels with some pattern
      const baseLevel = 0.3;
      const variation = Math.sin(i * 0.1) * 0.2 + Math.random() * 0.1;
      levels.push(Math.max(0, Math.min(1, baseLevel + variation)));
    }
    
    return levels;
  };
  
  // Render waveform when audio buffer is available or zoom changes
  useEffect(() => {
    if (!canvasRef.current || !audioBuffer) return;
    
    renderWaveform();
    
    if (showAudioLevels && levelCanvasRef.current && audioLevels.length > 0) {
      renderAudioLevels();
    }
  }, [audioBuffer, audioLevels, zoom, width, height, color, backgroundColor, showAudioLevels, levelColors]);
  
  // Render the waveform to canvas
  const renderWaveform = () => {
    if (!canvasRef.current || !audioBuffer) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Clear canvas
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
    
    // Get audio data
    const channelData = audioBuffer.getChannelData(0); // Get left channel data
    const bufferLength = channelData.length;
    
    // Calculate how many samples we need to skip based on zoom
    const skipFactor = Math.max(1, Math.floor(bufferLength / (width * zoom)));
    
    // Draw waveform
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    
    // Start in the middle
    const middle = height / 2;
    let x = 0;
    
    for (let i = 0; i < bufferLength; i += skipFactor) {
      if (x >= width) break;
      
      // Get sample value (-1 to 1) and scale to canvas height
      const value = channelData[i];
      const y = middle + (value * middle); // Scale to half the canvas height
      
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      
      x += (zoom * width) / (bufferLength / skipFactor);
    }
    
    ctx.stroke();
  };
  
  // Render audio level indicators
  const renderAudioLevels = () => {
    if (!levelCanvasRef.current || audioLevels.length === 0) return;
    
    const canvas = levelCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    const segmentWidth = width / audioLevels.length;
    
    audioLevels.forEach((level, index) => {
      const x = index * segmentWidth;
      
      // Determine color based on audio level
      let fillColor: string;
      if (level < 0.2) {
        fillColor = levelColors.quiet;
      } else if (level < 0.5) {
        fillColor = levelColors.medium;
      } else {
        fillColor = levelColors.loud;
      }
      
      // Draw level indicator as background bars
      ctx.fillStyle = fillColor;
      ctx.fillRect(x, 0, segmentWidth + 1, height);
      
      // Add intensity bars at the bottom for additional visual feedback
      const barHeight = Math.min(level * (height * 0.3), height * 0.3);
      const barY = height - barHeight;
      
      // More opaque bars for intensity
      ctx.fillStyle = fillColor.replace('0.3', '0.6'); 
      ctx.fillRect(x, barY, segmentWidth + 1, barHeight);
    });
  };
  
  // Generate a dummy waveform if we can't process the audio
  const generateDummyWaveform = () => {
    if (!canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Clear canvas
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
    
    // Draw a simple sine wave
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    
    const amplitude = height / 4;
    const frequency = 0.05;
    const middle = height / 2;
    
    for (let x = 0; x < width; x++) {
      // Use a few sine waves of different frequencies
      const y = middle + 
        amplitude * Math.sin(x * frequency) * 0.6 + 
        amplitude * Math.sin(x * frequency * 2) * 0.3 + 
        amplitude * Math.sin(x * frequency * 4) * 0.1;
      
      if (x === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    
    ctx.stroke();
  };
  
  return (
    <div className="waveform-container" style={{ width, height }}>
      {isProcessing && (
        <div className="waveform-loading">
          <span>Generating waveform...</span>
        </div>
      )}
      
      {/* Audio level indicators canvas (behind waveform) */}
      {showAudioLevels && (
        <canvas 
          ref={levelCanvasRef}
          width={width}
          height={height}
          className="audio-levels-canvas"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 1
          }}
        />
      )}
      
      {/* Main waveform canvas */}
      <canvas 
        ref={canvasRef}
        width={width}
        height={height}
        className={isProcessing ? 'processing' : ''}
        style={{
          position: 'relative',
          zIndex: 2
        }}
      />
      
      {/* Audio level legend */}
      {showAudioLevels && !isProcessing && (
        <div className="audio-level-legend">
          <div className="level-indicator">
            <div className="level-color quiet" style={{ backgroundColor: levelColors.quiet }}></div>
            <span>Quiet</span>
          </div>
          <div className="level-indicator">
            <div className="level-color medium" style={{ backgroundColor: levelColors.medium }}></div>
            <span>Medium</span>
          </div>
          <div className="level-indicator">
            <div className="level-color loud" style={{ backgroundColor: levelColors.loud }}></div>
            <span>Loud</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default Waveform; 