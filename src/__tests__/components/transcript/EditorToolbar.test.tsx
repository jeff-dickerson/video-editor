import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { createEditor, BaseEditor } from 'slate';
import { withReact, ReactEditor } from 'slate-react';
import EditorToolbar from '../../../renderer/components/transcript/EditorToolbar';

// Define the editor type
type CustomEditor = BaseEditor & ReactEditor;

// Mock slate-react functions
jest.mock('slate-react', () => {
  const actual = jest.requireActual('slate-react');
  return {
    ...actual,
    withReact: jest.fn().mockImplementation((editor) => ({
      ...editor,
      addMark: jest.fn(),
      removeMark: jest.fn(),
    })),
  };
});

// Mock slate functions
jest.mock('slate', () => {
  const actual = jest.requireActual('slate');
  return {
    ...actual,
    Editor: {
      ...actual.Editor,
      marks: jest.fn().mockReturnValue({}),
      addMark: jest.fn(),
      removeMark: jest.fn(),
    },
    createEditor: jest.fn().mockReturnValue({
      addMark: jest.fn(),
      removeMark: jest.fn(),
    }),
  };
});

describe('EditorToolbar', () => {
  let editor: CustomEditor;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Create a new editor for each test
    editor = withReact(createEditor()) as CustomEditor;
  });

  it('renders toolbar with all buttons', () => {
    render(<EditorToolbar editor={editor} />);
    
    // Check if all buttons are rendered
    expect(screen.getByTitle(/Bold/)).toBeInTheDocument();
    expect(screen.getByTitle(/Italic/)).toBeInTheDocument();
    expect(screen.getByTitle(/Underline/)).toBeInTheDocument();
    expect(screen.getByTitle(/Add timestamp/)).toBeInTheDocument();
  });

  it('disables all buttons when disabled prop is true', () => {
    render(<EditorToolbar editor={editor} disabled={true} />);
    
    // Check if all buttons are disabled
    expect(screen.getByTitle(/Bold/)).toBeDisabled();
    expect(screen.getByTitle(/Italic/)).toBeDisabled();
    expect(screen.getByTitle(/Underline/)).toBeDisabled();
    expect(screen.getByTitle(/Add timestamp/)).toBeDisabled();
  });

  it('calls toggleMark when formatting buttons are clicked', () => {
    const { Editor } = require('slate');
    
    render(<EditorToolbar editor={editor} />);
    
    // Click the bold button
    fireEvent.click(screen.getByTitle(/Bold/));
    expect(Editor.addMark).toHaveBeenCalledWith(editor, 'bold', true);
    
    // Click the italic button
    fireEvent.click(screen.getByTitle(/Italic/));
    expect(Editor.addMark).toHaveBeenCalledWith(editor, 'italic', true);
    
    // Click the underline button
    fireEvent.click(screen.getByTitle(/Underline/));
    expect(Editor.addMark).toHaveBeenCalledWith(editor, 'underline', true);
  });

  it('calls formatTimestamp when timestamp button is clicked', () => {
    const { Editor } = require('slate');
    const currentVideoTime = 120; // 2 minutes
    
    render(<EditorToolbar editor={editor} currentVideoTime={currentVideoTime} />);
    
    // Click the timestamp button
    fireEvent.click(screen.getByTitle(/Add timestamp/));
    expect(Editor.addMark).toHaveBeenCalledWith(editor, 'timestamp', currentVideoTime);
  });

  it('shows the correct timestamp in the button tooltip', () => {
    const currentVideoTime = 125; // 2:05
    
    render(<EditorToolbar editor={editor} currentVideoTime={currentVideoTime} />);
    
    // Check if the tooltip contains the formatted time
    expect(screen.getByTitle(/Add timestamp/)).toHaveAttribute(
      'title',
      expect.stringContaining('2:05')
    );
  });
}); 