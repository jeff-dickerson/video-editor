import React from 'react';
import { Editor, BaseEditor } from 'slate';
import { ReactEditor } from 'slate-react';
import './EditorToolbar.css';

interface EditorToolbarProps {
  editor: BaseEditor & ReactEditor;
  disabled?: boolean;
  currentVideoTime?: number;
}

// Check if the format is currently active
const isMarkActive = (editor: Editor, format: string) => {
  const marks = Editor.marks(editor);
  return marks ? marks[format as keyof typeof marks] === true : false;
};

// Toggle a formatting mark
const toggleMark = (editor: Editor, format: string) => {
  const isActive = isMarkActive(editor, format);
  
  if (isActive) {
    Editor.removeMark(editor, format);
  } else {
    Editor.addMark(editor, format, true);
  }
};

// Add a timestamp at the current selection
const formatTimestamp = (editor: Editor, timestamp: number) => {
  Editor.addMark(editor, 'timestamp', timestamp);
};

// Helper to format timestamp as MM:SS
const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const EditorToolbar: React.FC<EditorToolbarProps> = ({ 
  editor, 
  disabled = false,
  currentVideoTime = 0
}) => {
  // Handle keyboard shortcuts
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      
      // Check for ctrl/cmd key combinations
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'b': // Bold
            e.preventDefault();
            toggleMark(editor, 'bold');
            break;
          case 'i': // Italic
            e.preventDefault();
            toggleMark(editor, 'italic');
            break;
          case 'u': // Underline
            e.preventDefault();
            toggleMark(editor, 'underline');
            break;
          case 't': // Timestamp
            e.preventDefault();
            formatTimestamp(editor, currentVideoTime);
            break;
        }
      }
    };

    // Add event listener
    document.addEventListener('keydown', handleKeyDown);
    
    // Clean up
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [editor, disabled, currentVideoTime]);
  
  return (
    <div className="editor-toolbar">
      <button
        className={`toolbar-button ${isMarkActive(editor, 'bold') ? 'active' : ''}`}
        onClick={() => toggleMark(editor, 'bold')}
        disabled={disabled}
        title="Bold (Ctrl+B)"
      >
        <span className="toolbar-icon">B</span>
      </button>
      
      <button
        className={`toolbar-button ${isMarkActive(editor, 'italic') ? 'active' : ''}`}
        onClick={() => toggleMark(editor, 'italic')}
        disabled={disabled}
        title="Italic (Ctrl+I)"
      >
        <span className="toolbar-icon">I</span>
      </button>
      
      <button
        className={`toolbar-button ${isMarkActive(editor, 'underline') ? 'active' : ''}`}
        onClick={() => toggleMark(editor, 'underline')}
        disabled={disabled}
        title="Underline (Ctrl+U)"
      >
        <span className="toolbar-icon">U</span>
      </button>
      
      <div className="toolbar-divider"></div>
      
      <button
        className="toolbar-button"
        onClick={() => formatTimestamp(editor, currentVideoTime)}
        disabled={disabled}
        title={`Add timestamp (Ctrl+T) - ${formatTime(currentVideoTime)}`}
      >
        <span className="toolbar-icon">⏱</span>
      </button>
    </div>
  );
};

export default EditorToolbar; 