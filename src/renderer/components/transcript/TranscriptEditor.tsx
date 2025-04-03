import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createEditor, Descendant, Editor, Range, Point } from 'slate';
import { withReact, ReactEditor } from 'slate-react';
import { withHistory, HistoryEditor } from 'slate-history';
import RichTextEditor from './RichTextEditor';
import EditorToolbar from './EditorToolbar';
import SceneManager from '../scene/SceneManager';
import { 
  TranscriptResult, 
  transcriptToSlateWithTimestamps,
  findTimestampForPosition,
  findWordAtTimestamp
} from './TranscriptUtils';
import './TranscriptEditor.css';

// Define custom editor type with onKeyDown handler
type CustomEditor = ReactEditor & HistoryEditor & {
  onKeyDown?: (event: React.KeyboardEvent) => void;
};

interface TranscriptEditorProps {
  text?: string;
  isLoading?: boolean;
  onTextChange?: (text: string) => void;
  currentVideoTime?: number;
  onJumpToTime?: (time: number) => void;
  onCreateScene?: (timestamp: number) => void;
  autoScroll?: boolean;
}

interface TranscriptionProgress {
  phase: 'extracting' | 'transcribing' | 'processing';
  progress: number;
  message?: string;
}

const TranscriptEditor: React.FC<TranscriptEditorProps> = ({
  text,
  isLoading = false,
  onTextChange,
  currentVideoTime = 0,
  onJumpToTime,
  onCreateScene,
  autoScroll = true
}) => {
  const [transcriptionProgress, setTranscriptionProgress] = useState<TranscriptionProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcriptResult, setTranscriptResult] = useState<TranscriptResult | null>(null);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const scrollTimeoutRef = useRef<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  
  // Create and memoize the editor instance
  const editor = useMemo(() => {
    const baseEditor = withHistory(withReact(createEditor())) as CustomEditor;
    
    // Add custom handler for slash key to create scene boundaries
    const { onKeyDown } = baseEditor;
    
    baseEditor.onKeyDown = (event: React.KeyboardEvent) => {
      if (event.key === '/' && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        
        // Insert scene marker at current selection and create a new scene
        if (baseEditor.selection) {
          // Get timestamp at cursor position
          let timestamp = currentVideoTime;
          
          if (transcriptResult) {
            // If we have transcript result with timestamps, try to get the timestamp
            // from the cursor position in the text
            const path = baseEditor.selection.focus.path;
            const offset = baseEditor.selection.focus.offset;
            const node = Editor.node(baseEditor, path);
            
            // Calculate position in the full text
            const point = { path, offset };
            const start = Editor.start(baseEditor, []);
            const range = { anchor: start, focus: point };
            const fullText = baseEditor.getFragment();
            
            // Try to find timestamp at the cursor position in transcript
            const cursorPosition = Range.start(baseEditor.selection);
            const textBefore = Editor.string(baseEditor, {
              anchor: Editor.start(baseEditor, []),
              focus: cursorPosition
            });
            
            const positionTimestamp = findTimestampForPosition(
              transcriptResult,
              textBefore.length
            );
            
            if (positionTimestamp !== null) {
              timestamp = positionTimestamp;
            }
          }
          
          // Create scene at timestamp
          handleCreateScene(timestamp);
          
          // Insert scene marker at cursor
          Editor.insertText(baseEditor, `[SCENE: ${formatTime(timestamp)}] `);
          return;
        }
      }
      
      // Call the original onKeyDown handler
      if (onKeyDown) {
        onKeyDown(event);
      }
    };
    
    return baseEditor;
  }, [currentVideoTime, transcriptResult]);

  // Handle text change
  const handleTextChange = (newText: string) => {
    onTextChange?.(newText);
  };
  
  // Handle timestamp click
  const handleTimestampClick = useCallback((timestamp: number) => {
    onJumpToTime?.(timestamp);
  }, [onJumpToTime]);
  
  // Handle scene creation
  const handleCreateScene = (timestamp: number) => {
    if (onCreateScene) {
      onCreateScene(timestamp);
    } else {
      try {
        // Get the text from the editor and create scene
        const text = editor.children
          .map(n => Editor.string(editor, [editor.children.indexOf(n)]))
          .join('\n');
        
        SceneManager.createSceneAt(timestamp, text);
      } catch (error) {
        console.error('Failed to create scene:', error);
      }
    }
  };

  // Handle scrolling in the transcript content
  const handleScroll = () => {
    // Mark user as scrolling
    setIsUserScrolling(true);
    
    // Reset the timeout if it exists
    if (scrollTimeoutRef.current) {
      window.clearTimeout(scrollTimeoutRef.current);
    }
    
    // Set a timeout to reset after 5 seconds of no scrolling
    scrollTimeoutRef.current = window.setTimeout(() => {
      setIsUserScrolling(false);
    }, 5000);
  };

  // Set up event listeners for transcription
  useEffect(() => {
    const handleProgress = (_event: any, progress: TranscriptionProgress) => {
      setTranscriptionProgress(progress);
      setError(null);
    };

    const handleComplete = (_event: any, result: TranscriptResult) => {
      setTranscriptionProgress(null);
      setTranscriptResult(result);
      
      // Also pass the plain text up to the parent component
      if (onTextChange && result.text) {
        onTextChange(result.text);
      }
    };

    const handleError = (_event: any, errorMessage: string) => {
      setTranscriptionProgress(null);
      setError(errorMessage);
    };

    // Register event listeners
    window.api.onTranscriptionProgress?.(handleProgress);
    window.api.onTranscriptionComplete?.(handleComplete);
    window.api.onTranscriptionError?.(handleError);

    // Clean up
    return () => {
      // Note: Electron doesn't provide a way to remove listeners directly,
      // but this won't cause issues unless the component is repeatedly mounted/unmounted
      if (scrollTimeoutRef.current) {
        window.clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [onTextChange]);

  // Create the editor value based on the transcript result or plain text
  const initialValue = useMemo(() => {
    if (transcriptResult) {
      // If we have a structured transcript result with timestamps, use it
      return transcriptToSlateWithTimestamps(transcriptResult);
    } else if (text) {
      // Otherwise, use the plain text
      return [{ type: 'paragraph' as const, children: [{ text }] }];
    }
    return [{ type: 'paragraph' as const, children: [{ text: '' }] }];
  }, [transcriptResult, text]);

  // Highlight the current word based on video playback time
  useEffect(() => {
    if (!currentVideoTime || !transcriptResult || !editor) return;
    
    const wordAtTimestamp = findWordAtTimestamp(transcriptResult, currentVideoTime);
    if (wordAtTimestamp && autoScroll && !isUserScrolling) {
      // In the RichTextEditor component, we've implemented auto-scrolling
      // to the currently highlighted word
    }
  }, [currentVideoTime, transcriptResult, editor, autoScroll, isUserScrolling]);

  // Format progress for display
  const formatProgress = () => {
    if (!transcriptionProgress) return null;

    const percentage = Math.round(transcriptionProgress.progress * 100);
    
    return (
      <div className="transcription-progress">
        <div className="progress-bar">
          <div 
            className="progress-bar-fill" 
            style={{ width: `${percentage}%` }}
          ></div>
        </div>
        <div className="progress-info">
          <span className="progress-phase">{transcriptionProgress.phase}</span>
          <span className="progress-percentage">{percentage}%</span>
        </div>
        {transcriptionProgress.message && (
          <p className="progress-message">{transcriptionProgress.message}</p>
        )}
      </div>
    );
  };

  return (
    <div className="transcript-editor">
      <div className="transcript-toolbar">
        {!isLoading && !transcriptionProgress && (
          <EditorToolbar 
            editor={editor} 
            disabled={isLoading || !!transcriptionProgress} 
            currentVideoTime={currentVideoTime}
          />
        )}
        {(isLoading || transcriptionProgress) && (
          <button 
            className="cancel-button"
            onClick={() => window.api.cancelTranscription?.()}
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="transcript-error">
          <p>Error: {error}</p>
        </div>
      )}

      {isLoading || transcriptionProgress ? formatProgress() : null}

      <div 
        className="transcript-content" 
        ref={contentRef}
        onScroll={handleScroll}
      >
        {!isLoading && !transcriptionProgress ? (
          <RichTextEditor
            initialValue={initialValue}
            onChange={handleTextChange}
            readOnly={isLoading || !!transcriptionProgress}
            placeholder="Transcript will appear here after processing video"
            onTimestampClick={handleTimestampClick}
            currentVideoTime={currentVideoTime}
            highlightCurrentWord={true}
          />
        ) : (
          <div className="placeholder">
            <p>Processing transcript...</p>
          </div>
        )}
      </div>
      
      <div className="transcript-help">
        <kbd>/</kbd> Create scene boundary at current position
        <span className="help-separator">•</span>
        <kbd>Ctrl+A</kbd> Toggle auto-scroll
        {isUserScrolling && (
          <span className="auto-scroll-notice">
            • Auto-scroll paused. Will resume in a few seconds.
          </span>
        )}
      </div>
    </div>
  );
};

// Helper to format time as MM:SS
const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export default TranscriptEditor; 