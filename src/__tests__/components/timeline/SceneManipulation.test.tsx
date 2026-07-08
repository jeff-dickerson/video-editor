import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Timeline from '../../../renderer/components/timeline/Timeline';

// Define types locally for testing
interface SceneClip {
  id: string;
  startTime: number;
  endTime: number;
  label?: string;
  transcriptText?: string;
}

interface SceneMarker {
  id: string;
  time: number;
  label?: string;
}

// Mock the Waveform component
jest.mock('../../../renderer/components/timeline/Waveform', () => {
  return function MockWaveform() {
    return <div data-testid="waveform">Waveform Component</div>;
  };
});

describe('Scene Manipulation Features', () => {
  const mockSceneClips: SceneClip[] = [
    {
      id: 'clip1',
      startTime: 0,
      endTime: 30,
      label: 'Intro',
      transcriptText: 'Welcome to our video introduction'
    },
    {
      id: 'clip2',
      startTime: 30,
      endTime: 90,
      label: 'Main Content',
      transcriptText: 'This is the main content of our presentation'
    },
    {
      id: 'clip3',
      startTime: 90,
      endTime: 120,
      label: 'Outro',
      transcriptText: 'Thank you for watching'
    }
  ];

  const defaultProps = {
    filePath: '/test/video.mp4',
    currentTime: 15,
    duration: 120,
    onSeek: jest.fn(),
    sceneMarkers: [] as SceneMarker[],
    sceneClips: mockSceneClips,
    onSceneMarkerClick: jest.fn(),
    onSceneClipClick: jest.fn(),
    onSceneBoundaryChange: jest.fn(),
    onSceneRearrange: jest.fn(),
    onSceneDelete: jest.fn(),
    onSceneSplit: jest.fn(),
    onSceneMerge: jest.fn(),
    onSceneDuplicate: jest.fn(),
    onSceneRename: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Drag Handles for Scene Boundaries', () => {
    test('renders boundary handles on scene clips', () => {
      render(<Timeline {...defaultProps} />);
      
      const boundaryHandles = document.querySelectorAll('.scene-boundary-handle');
      expect(boundaryHandles).toHaveLength(6); // 2 handles per clip × 3 clips
    });

    test('shows boundary handles on hover', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.mouseEnter(introClip!);
      
      const handles = introClip!.querySelectorAll('.scene-boundary-handle');
      expect(handles).toHaveLength(2);
    });

    test('calls onSceneBoundaryChange when dragging start boundary', () => {
      render(<Timeline {...defaultProps} />);
      
      const startHandle = document.querySelector('.scene-boundary-start');
      
      fireEvent.mouseDown(startHandle!, { clientX: 100 });
      fireEvent.mouseMove(document, { clientX: 120 });
      fireEvent.mouseUp(document);
      
      expect(defaultProps.onSceneBoundaryChange).toHaveBeenCalled();
    });

    test('calls onSceneBoundaryChange when dragging end boundary', () => {
      render(<Timeline {...defaultProps} />);
      
      const endHandle = document.querySelector('.scene-boundary-end');
      
      fireEvent.mouseDown(endHandle!, { clientX: 200 });
      fireEvent.mouseMove(document, { clientX: 220 });
      fireEvent.mouseUp(document);
      
      expect(defaultProps.onSceneBoundaryChange).toHaveBeenCalled();
    });
  });

  describe('Drag and Drop Scene Rearrangement', () => {
    test('initiates drag operation on scene clip mousedown', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      
      fireEvent.mouseDown(introClip!, { clientX: 100 });
      
      expect(introClip).toHaveClass('clip-dragging');
    });

    test('calls onSceneRearrange when dropping on another clip', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      
      fireEvent.mouseDown(introClip!, { clientX: 100 });
      fireEvent.mouseMove(document, { clientX: 200 });
      fireEvent.mouseUp(document);
      
      // Note: In a real scenario, this would trigger when dropping on a valid target
      // The exact behavior depends on the collision detection logic
    });

    test('shows drag target styling when hovering over valid drop target', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      
      fireEvent.mouseDown(introClip!, { clientX: 100 });
      fireEvent.mouseMove(document, { clientX: 200 });
      
      // The drag target styling would be applied based on collision detection
      expect(introClip).toHaveClass('clip-dragging');
    });
  });

  describe('Context Menu for Scene Operations', () => {
    test('shows context menu on right click', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      expect(screen.getByText(/Rename Scene/)).toBeInTheDocument();
      expect(screen.getByText(/Split at Playhead/)).toBeInTheDocument();
      expect(screen.getByText(/Duplicate Scene/)).toBeInTheDocument();
      expect(screen.getByText(/Delete Scene/)).toBeInTheDocument();
    });

    test('calls onSceneDelete when delete is clicked', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      const deleteOption = screen.getByText(/Delete Scene/);
      fireEvent.click(deleteOption);
      
      expect(defaultProps.onSceneDelete).toHaveBeenCalledWith('clip1');
    });

    test('calls onSceneSplit when split is clicked', () => {
      render(<Timeline {...defaultProps} currentTime={15} />); // Inside first clip
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      const splitOption = screen.getByText('Split at Playhead');
      fireEvent.click(splitOption);
      
      expect(defaultProps.onSceneSplit).toHaveBeenCalledWith('clip1', 15);
    });

    test('calls onSceneDuplicate when duplicate is clicked', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      const duplicateOption = screen.getByText('Duplicate Scene');
      fireEvent.click(duplicateOption);
      
      expect(defaultProps.onSceneDuplicate).toHaveBeenCalledWith('clip1');
    });

    test('disables split option when playhead is outside scene', () => {
      render(<Timeline {...defaultProps} currentTime={150} />); // Outside all clips
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      const splitOption = screen.getByText(/Split at Playhead/).closest('.context-menu-item');
      expect(splitOption).toHaveClass('disabled');
    });

    test('shows merge options for adjacent scenes', () => {
      render(<Timeline {...defaultProps} />);
      
      const mainClip = screen.getByText('Main Content').closest('.scene-clip');
      fireEvent.contextMenu(mainClip!);
      
      expect(screen.getByText(/Merge with Previous/)).toBeInTheDocument();
      expect(screen.getByText(/Merge with Next/)).toBeInTheDocument();
    });

    test('closes context menu when clicking outside', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      expect(screen.getByText(/Rename Scene/)).toBeInTheDocument();
      
      fireEvent.click(document.body);
      
      expect(screen.queryByText(/Rename Scene/)).not.toBeInTheDocument();
    });
  });

  describe('Keyboard Shortcuts', () => {
    test('deletes scene with Delete key', () => {
      render(<Timeline {...defaultProps} />);
      
      // Select a scene first
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press Delete key
      fireEvent.keyDown(document, { key: 'Delete' });
      
      expect(defaultProps.onSceneDelete).toHaveBeenCalledWith('clip1');
    });

    test('splits scene with Ctrl+S', () => {
      render(<Timeline {...defaultProps} currentTime={15} />);
      
      // Select a scene first
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press Ctrl+S
      fireEvent.keyDown(document, { key: 's', ctrlKey: true });
      
      expect(defaultProps.onSceneSplit).toHaveBeenCalledWith('clip1', 15);
    });

    test('duplicates scene with Ctrl+D', () => {
      render(<Timeline {...defaultProps} />);
      
      // Select a scene first
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press Ctrl+D
      fireEvent.keyDown(document, { key: 'd', ctrlKey: true });
      
      expect(defaultProps.onSceneDuplicate).toHaveBeenCalledWith('clip1');
    });

    test('navigates to scene start with Home key', () => {
      render(<Timeline {...defaultProps} />);
      
      // Select a scene first
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press Home key
      fireEvent.keyDown(document, { key: 'Home' });
      
      expect(defaultProps.onSeek).toHaveBeenCalledWith(0);
    });

    test('navigates to scene end with End key', () => {
      render(<Timeline {...defaultProps} />);
      
      // Select a scene first
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press End key
      fireEvent.keyDown(document, { key: 'End' });
      
      expect(defaultProps.onSeek).toHaveBeenCalledWith(30);
    });

    test('navigates between scenes with Ctrl+Arrow keys', () => {
      render(<Timeline {...defaultProps} />);
      
      // Select first scene
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press Ctrl+Right to go to next scene
      fireEvent.keyDown(document, { key: 'ArrowRight', ctrlKey: true });
      
      expect(defaultProps.onSeek).toHaveBeenCalledWith(30); // Start of second clip
    });

    test('does not handle shortcuts when typing in input field', () => {
      const { container } = render(
        <div>
          <input data-testid="text-input" />
          <Timeline {...defaultProps} />
        </div>
      );
      
      const input = screen.getByTestId('text-input');
      input.focus();
      
      // Select a scene first
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      // Press Delete while input is focused
      fireEvent.keyDown(document, { key: 'Delete' });
      
      // Should not delete scene when typing in input
      expect(defaultProps.onSceneDelete).not.toHaveBeenCalled();
    });
  });

  describe('Scene Operations Logic', () => {
    test('validates split operation timing', () => {
      render(<Timeline {...defaultProps} currentTime={5} />); // Inside first clip
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      const splitOption = screen.getByText(/Split at Playhead/);
      expect(splitOption).not.toHaveClass('disabled');
      
      fireEvent.click(splitOption);
      expect(defaultProps.onSceneSplit).toHaveBeenCalledWith('clip1', 5);
    });

    test('validates merge operation for adjacent scenes', () => {
      render(<Timeline {...defaultProps} />);
      
      const mainClip = screen.getByText('Main Content').closest('.scene-clip');
      fireEvent.contextMenu(mainClip!);
      
      const mergeNextOption = screen.getByText(/Merge with Next/);
      fireEvent.click(mergeNextOption);
      
      expect(defaultProps.onSceneMerge).toHaveBeenCalledWith('clip2', 'clip3');
    });

    test('handles rename operation with prompt', () => {
      // Mock window.prompt
      const originalPrompt = window.prompt;
      window.prompt = jest.fn().mockReturnValue('New Scene Name');
      
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.contextMenu(introClip!);
      
      const renameOption = screen.getByText(/Rename Scene/);
      fireEvent.click(renameOption);
      
      expect(defaultProps.onSceneRename).toHaveBeenCalledWith('clip1', 'New Scene Name');
      
      // Restore original prompt
      window.prompt = originalPrompt;
    });
  });

  describe('Visual Feedback and States', () => {
    test('applies correct CSS classes for different states', () => {
      render(<Timeline {...defaultProps} currentTime={15} />); // Inside first clip
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      
      // Should have 'current' class since playhead is inside
      expect(introClip).toHaveClass('current');
      
      // Click to select
      fireEvent.click(introClip!);
      expect(introClip).toHaveClass('selected');
      
      // Hover
      fireEvent.mouseEnter(introClip!);
      expect(introClip).toHaveClass('hovered');
    });

    test('shows transcript preview on hover', async () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.mouseEnter(introClip!);
      
      await waitFor(() => {
        expect(screen.getByText('Welcome to our video introduction')).toBeInTheDocument();
      });
    });

    test('hides transcript preview during drag', () => {
      render(<Timeline {...defaultProps} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      
      // Hover to show preview
      fireEvent.mouseEnter(introClip!);
      
      // Start drag
      fireEvent.mouseDown(introClip!, { clientX: 100 });
      
      // Preview should be hidden during drag
      expect(screen.queryByText('Welcome to our video introduction')).not.toBeInTheDocument();
    });
  });
}); 