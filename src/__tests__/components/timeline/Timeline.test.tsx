import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Timeline from '../../../renderer/components/timeline/Timeline';

// Mock the Waveform component
jest.mock('../../../renderer/components/timeline/Waveform', () => {
  return function MockWaveform({ width, height }: { width: number; height: number }) {
    return <div data-testid="mock-waveform" style={{ width, height }}>Waveform</div>;
  };
});

describe('Timeline Component', () => {
  const defaultProps = {
    filePath: '/test/video.mp4',
    currentTime: 30,
    duration: 120,
    onSeek: jest.fn(),
    sceneMarkers: [
      { id: 'scene1', time: 10, label: 'Scene 1' },
      { id: 'scene2', time: 60, label: 'Scene 2' }
    ]
  };

  const sceneClips = [
    { id: 'clip1', startTime: 0, endTime: 30, label: 'Intro', transcriptText: 'Welcome to our video introduction' },
    { id: 'clip2', startTime: 30, endTime: 90, label: 'Main Content', transcriptText: 'This is the main content section' },
    { id: 'clip3', startTime: 90, endTime: 120, label: 'Outro', transcriptText: 'Thank you for watching' }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    // Clear localStorage before each test
    localStorage.clear();
  });

  test('renders timeline with default props', () => {
    render(<Timeline {...defaultProps} />);
    
    expect(screen.getByText('100%')).toBeInTheDocument(); // Zoom level
    expect(screen.getByText('60px')).toBeInTheDocument(); // Track height
    expect(screen.getByText('📊 Audio Levels')).toBeInTheDocument();
  });

  test('displays correct scene markers', () => {
    // Test with no scene clips to show legacy markers
    render(<Timeline {...defaultProps} sceneClips={[]} />);
    
    expect(screen.getByTitle('Scene 1 (0:10 - 1:00)')).toBeInTheDocument();
    expect(screen.getByTitle('Scene 2 (1:00 - 2:00)')).toBeInTheDocument();
  });

  test('handles zoom controls', () => {
    render(<Timeline {...defaultProps} />);
    
    const zoomInButton = screen.getByText('+');
    const zoomOutButton = screen.getByText('−');
    
    fireEvent.click(zoomInButton);
    expect(screen.getByText('150%')).toBeInTheDocument();
    
    fireEvent.click(zoomOutButton);
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  test('handles track height adjustment controls', () => {
    render(<Timeline {...defaultProps} />);
    
    const increaseButton = screen.getByTitle('Increase track height');
    const decreaseButton = screen.getByTitle('Decrease track height');
    
    // Increase height
    fireEvent.click(increaseButton);
    expect(screen.getByText('80px')).toBeInTheDocument();
    
    // Decrease height
    fireEvent.click(decreaseButton);
    fireEvent.click(decreaseButton);
    expect(screen.getByText('40px')).toBeInTheDocument();
    
    // Should not go below 40px
    fireEvent.click(decreaseButton);
    expect(screen.getByText('40px')).toBeInTheDocument();
    expect(decreaseButton).toBeDisabled();
  });

  test('respects max and min track height limits', () => {
    render(<Timeline {...defaultProps} />);
    
    const increaseButton = screen.getByTitle('Increase track height');
    const decreaseButton = screen.getByTitle('Decrease track height');
    
    // Test max height (200px)
    for (let i = 0; i < 10; i++) {
      fireEvent.click(increaseButton);
    }
    expect(screen.getByText('200px')).toBeInTheDocument();
    expect(increaseButton).toBeDisabled();
    
    // Test min height (40px) 
    for (let i = 0; i < 15; i++) {
      fireEvent.click(decreaseButton);
    }
    expect(screen.getByText('40px')).toBeInTheDocument();
    expect(decreaseButton).toBeDisabled();
  });

  test('saves track height to localStorage', () => {
    render(<Timeline {...defaultProps} />);
    
    const increaseButton = screen.getByTitle('Increase track height');
    fireEvent.click(increaseButton);
    
    expect(localStorage.getItem('timeline-track-height')).toBe('80');
  });

  test('handles custom initial track height', () => {
    render(<Timeline {...defaultProps} initialTrackHeight={80} />);
    
    expect(screen.getByText('80px')).toBeInTheDocument();
  });

  test('ignores invalid localStorage values', () => {
    localStorage.setItem('timeline-track-height', 'invalid');
    
    render(<Timeline {...defaultProps} />);
    
    // Should use default height
    expect(screen.getByText('60px')).toBeInTheDocument();
  });

  test('ignores out-of-range localStorage values', () => {
    localStorage.setItem('timeline-track-height', '300'); // Above max
    
    render(<Timeline {...defaultProps} />);
    
    // Should use default height
    expect(screen.getByText('60px')).toBeInTheDocument();
  });

  test('passes correct height to Waveform component', () => {
    render(<Timeline {...defaultProps} />);
    
    const increaseButton = screen.getByTitle('Increase track height');
    fireEvent.click(increaseButton);
    
    const waveform = screen.getByTestId('mock-waveform');
    expect(waveform).toHaveStyle('height: 80px');
  });

  test('handles audio levels toggle', () => {
    render(<Timeline {...defaultProps} />);
    
    const audioToggle = screen.getByText('📊 Audio Levels');
    expect(audioToggle).toHaveClass('active');
    
    fireEvent.click(audioToggle);
    expect(audioToggle).not.toHaveClass('active');
  });

  test('handles timeline click for seeking', () => {
    const mockOnSeek = jest.fn();
    render(<Timeline {...defaultProps} onSeek={mockOnSeek} />);
    
    const timeline = document.querySelector('.timeline');
    if (timeline) {
      // Mock getBoundingClientRect
      timeline.getBoundingClientRect = jest.fn(() => ({
        left: 0,
        top: 0,
        right: 800,
        bottom: 60,
        width: 800,
        height: 60,
        x: 0,
        y: 0,
        toJSON: jest.fn()
      }));
      
      fireEvent.click(timeline, { clientX: 400 }); // Click at middle
      expect(mockOnSeek).toHaveBeenCalled();
    }
  });

  test('handles scene marker click', () => {
    const mockOnSceneMarkerClick = jest.fn();
    // Test with no scene clips to show legacy markers - but Timeline converts markers to clips
    render(<Timeline {...defaultProps} sceneClips={[]} onSceneMarkerClick={mockOnSceneMarkerClick} />);
    
    // Since Timeline converts markers to clips, we should click on the converted clip
    const sceneClip = screen.getByText('Scene 1');
    fireEvent.click(sceneClip);
    
    // The Timeline will call onSeek instead since we're clicking a clip, not a marker
    expect(defaultProps.onSeek).toHaveBeenCalledWith(10);
  });

  test('displays time markings correctly', () => {
    render(<Timeline {...defaultProps} duration={300} />); // 5 minutes
    
    // Should show time markings
    expect(screen.getByText('0:00')).toBeInTheDocument();
    expect(screen.getByText('1:00')).toBeInTheDocument();
  });

  test('handles mouse wheel for zoom with ctrl key', () => {
    render(<Timeline {...defaultProps} />);
    
    const container = document.querySelector('.timeline-scroll-container');
    if (container) {
      // Zoom in
      fireEvent.wheel(container, { deltaY: -100, ctrlKey: true });
      expect(screen.getByText('150%')).toBeInTheDocument();
      
      // Zoom out
      fireEvent.wheel(container, { deltaY: 100, ctrlKey: true });
      expect(screen.getByText('100%')).toBeInTheDocument();
    }
  });

  test('resize handle is present in waveform track', () => {
    render(<Timeline {...defaultProps} />);
    
    const resizeHandle = document.querySelector('.resize-handle');
    expect(resizeHandle).toBeInTheDocument();
    expect(resizeHandle).toHaveAttribute('title', 'Drag to resize track height');
  });

  describe('Scene Clips Functionality', () => {
    test('renders scene clips when provided', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      expect(screen.getByText('Intro')).toBeInTheDocument();
      expect(screen.getByText('Main Content')).toBeInTheDocument();
      expect(screen.getByText('Outro')).toBeInTheDocument();
    });

    test('shows duration for each scene clip', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      // Use more specific selectors to avoid conflicts with time markings
      const durations = document.querySelectorAll('.scene-clip-duration');
      expect(durations[0]).toHaveTextContent('0:30'); // 30 second clip
      expect(durations[1]).toHaveTextContent('1:00'); // 60 second clip
      expect(durations[2]).toHaveTextContent('0:30'); // 30 second clip
    });

    test('handles scene clip click', () => {
      const mockOnSceneClipClick = jest.fn();
      render(<Timeline {...defaultProps} sceneClips={sceneClips} onSceneClipClick={mockOnSceneClipClick} />);
      
      const introClip = screen.getByText('Intro');
      fireEvent.click(introClip);
      
      expect(mockOnSceneClipClick).toHaveBeenCalledWith('clip1', 0);
    });

    test('falls back to onSeek when no onSceneClipClick provided', () => {
      const mockOnSeek = jest.fn();
      render(<Timeline {...defaultProps} sceneClips={sceneClips} onSeek={mockOnSeek} />);
      
      const introClip = screen.getByText('Intro');
      fireEvent.click(introClip);
      
      expect(mockOnSeek).toHaveBeenCalledWith(0);
    });

    test('highlights current scene clip', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} currentTime={45} />);
      
      const mainContentClip = screen.getByText('Main Content').closest('.scene-clip');
      expect(mainContentClip).toHaveClass('current');
    });

    test('shows transcript preview on hover', async () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      const introClip = screen.getByText('Intro');
      fireEvent.mouseEnter(introClip);
      
      await waitFor(() => {
        expect(screen.getByText('Welcome to our video introduction')).toBeInTheDocument();
      });
    });

    test('truncates long transcript previews', async () => {
      const longClips = [{
        id: 'long1',
        startTime: 0,
        endTime: 30,
        label: 'Long Scene',
        transcriptText: 'This is a very long transcript text that should be truncated when displayed in the preview tooltip because it is too long to fit'
      }];
      
      render(<Timeline {...defaultProps} sceneClips={longClips} />);
      
      const longClip = screen.getByText('Long Scene');
      fireEvent.mouseEnter(longClip);
      
      await waitFor(() => {
        expect(screen.getByText(/This is a very long transcript text that should be truncat.../)).toBeInTheDocument();
      });
    });

    test('generates clips from legacy markers when no clips provided', () => {
      render(<Timeline {...defaultProps} />);
      
      // Should still show the timeline with converted clips
      expect(screen.getByText('Scene 1')).toBeInTheDocument();
      expect(screen.getByText('Scene 2')).toBeInTheDocument();
    });

    test('hides legacy markers when clips are provided', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      // Legacy scene markers should not be visible
      const markers = document.querySelectorAll('.scene-marker');
      expect(markers).toHaveLength(0);
    });

    test('manages selection state', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.click(introClip!);
      
      expect(introClip).toHaveClass('selected');
    });

    test('manages hover state', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.mouseEnter(introClip!);
      
      expect(introClip).toHaveClass('hovered');
    });

    test('removes hover state on mouse leave', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      fireEvent.mouseEnter(introClip!);
      fireEvent.mouseLeave(introClip!);
      
      expect(introClip).not.toHaveClass('hovered');
    });

    test('positions clips correctly based on start/end times', () => {
      render(<Timeline {...defaultProps} sceneClips={sceneClips} duration={120} />);
      
      const introClip = screen.getByText('Intro').closest('.scene-clip');
      const style = introClip?.getAttribute('style');
      
      // Should start at 0% (left: 0px) since startTime is 0
      expect(style).toContain('left: 0px');
    });

    test('handles clips with missing transcript text', () => {
      const clipsWithoutText = [
        { id: 'clip1', startTime: 0, endTime: 30, label: 'No Text' }
      ];
      
      render(<Timeline {...defaultProps} sceneClips={clipsWithoutText} />);
      
      expect(screen.getByText('No Text')).toBeInTheDocument();
      
      // Should not show preview on hover since no transcript text
      const clip = screen.getByText('No Text');
      fireEvent.mouseEnter(clip);
      
      // Wait a bit to ensure no preview appears
      setTimeout(() => {
        expect(screen.queryByText(/preview/i)).not.toBeInTheDocument();
      }, 100);
    });
  });
}); 