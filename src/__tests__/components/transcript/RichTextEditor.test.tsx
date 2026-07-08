import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { createEditor, BaseEditor } from 'slate';
import { withReact, ReactEditor } from 'slate-react';
import { withHistory, HistoryEditor } from 'slate-history';
import RichTextEditor from '../../../renderer/components/transcript/RichTextEditor';

// Define our custom editor type
type CustomEditor = BaseEditor & ReactEditor & HistoryEditor;

// Mock slate, slate-react, and slate-history
jest.mock('slate', () => {
  const actual = jest.requireActual('slate');
  return {
    ...actual,
    createEditor: jest.fn().mockReturnValue({
      children: [],
      selection: null,
      addMark: jest.fn(),
      removeMark: jest.fn(),
      select: jest.fn(),
    }),
    Editor: {
      addMark: jest.fn(),
      removeMark: jest.fn(),
      select: jest.fn(),
    },
  };
});

jest.mock('slate-react', () => {
  const actual = jest.requireActual('slate-react');
  return {
    ...actual,
    withReact: jest.fn().mockImplementation((editor) => ({
      ...editor,
      addMark: jest.fn(),
      removeMark: jest.fn(),
    })),
    Slate: ({ children }: { children: React.ReactNode }) => <div data-testid="slate">{children}</div>,
    Editable: ({ 
      placeholder, 
      readOnly, 
      className 
    }: { 
      placeholder: string, 
      readOnly: boolean, 
      className: string 
    }) => (
      <div 
        data-testid="editable" 
        data-placeholder={placeholder} 
        data-readonly={readOnly ? 'true' : 'false'}
        className={className}
      >
        Editable content
      </div>
    ),
  };
});

jest.mock('slate-history', () => {
  const actual = jest.requireActual('slate-history');
  return {
    ...actual,
    withHistory: jest.fn().mockImplementation((editor) => ({
      ...editor,
      history: { undos: [], redos: [] },
    })),
  };
});

describe('RichTextEditor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders with default props', () => {
    render(<RichTextEditor />);
    
    // Check for slate and editable components
    expect(screen.getByTestId('slate')).toBeInTheDocument();
    expect(screen.getByTestId('editable')).toBeInTheDocument();
    
    // Check default placeholder
    expect(screen.getByTestId('editable')).toHaveAttribute(
      'data-placeholder',
      'Enter text here...'
    );
    
    // Should be editable by default (not readonly)
    expect(screen.getByTestId('editable')).toHaveAttribute('data-readonly', 'false');
  });

  it('applies custom className', () => {
    render(<RichTextEditor className="custom-editor" />);
    
    // Check if custom class is applied
    expect(screen.getByTestId('slate').parentElement).toHaveClass('rich-text-editor');
    expect(screen.getByTestId('slate').parentElement).toHaveClass('custom-editor');
  });

  it('sets readOnly mode when specified', () => {
    render(<RichTextEditor readOnly={true} />);
    
    // Check if editor is set to readonly
    expect(screen.getByTestId('editable')).toHaveAttribute('data-readonly', 'true');
  });

  it('uses custom placeholder when provided', () => {
    const customPlaceholder = 'Type transcript here...';
    render(<RichTextEditor placeholder={customPlaceholder} />);
    
    // Check custom placeholder
    expect(screen.getByTestId('editable')).toHaveAttribute(
      'data-placeholder',
      customPlaceholder
    );
  });

  it('calls onTimestampClick when a timestamp is clicked', () => {
    const handleTimestampClick = jest.fn();
    const { container } = render(
      <RichTextEditor onTimestampClick={handleTimestampClick} />
    );
    
    // Create a mock timestamp element
    const timestampElement = document.createElement('span');
    timestampElement.className = 'timestamp-text';
    timestampElement.setAttribute('data-timestamp', '120.5');
    
    const editorElement = container.querySelector('.rich-text-editor');
    if (editorElement) {
      editorElement.appendChild(timestampElement);
      
      // Click the timestamp
      fireEvent.click(timestampElement);
      
      // Check if handler was called with correct timestamp
      expect(handleTimestampClick).toHaveBeenCalledWith(120.5);
    }
  });

  it('does not call onTimestampClick when clicking non-timestamp elements', () => {
    const handleTimestampClick = jest.fn();
    const { container } = render(
      <RichTextEditor onTimestampClick={handleTimestampClick} />
    );
    
    // Click the editor (not a timestamp)
    const editorElement = container.querySelector('.rich-text-editor');
    if (editorElement) {
      fireEvent.click(editorElement);
      
      // Check that handler was not called
      expect(handleTimestampClick).not.toHaveBeenCalled();
    }
  });
}); 