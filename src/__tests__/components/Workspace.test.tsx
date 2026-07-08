import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Workspace from '../../renderer/components/Workspace';

// Mock the API
const mockApi = {
  handleVideoFile: jest.fn(),
  showOpenDialog: jest.fn(),
  transcribeVideo: jest.fn(),
  onTranscriptionProgress: jest.fn(),
  onTranscriptionComplete: jest.fn(),
  onTranscriptionError: jest.fn(),
};

Object.defineProperty(global.window, 'api', {
  value: mockApi,
  writable: true
});

describe('Workspace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders workspace with video and transcript sections', () => {
    render(<Workspace />);
    
    expect(screen.getByText('Open Video')).toBeInTheDocument();
    expect(screen.getByText('Transcribe')).toBeInTheDocument();
  });

  it('disables transcribe button when no video is loaded', () => {
    render(<Workspace />);
    
    const transcribeButton = screen.getByText('Transcribe');
    expect(transcribeButton).toBeDisabled();
  });

  it('shows error banner when error occurs', async () => {
    // Mock API to reject
    const mockError = new Error('Test error');
    mockApi.handleVideoFile.mockRejectedValue(mockError);
    mockApi.showOpenDialog.mockResolvedValue('/test/video.mp4');

    render(<Workspace />);
    
    const openButton = screen.getByText('Open Video');
    fireEvent.click(openButton);

    await waitFor(() => {
      expect(screen.getByText('Test error')).toBeInTheDocument();
    });
  });

  it('can dismiss error banner', async () => {
    // Mock API to reject
    const mockError = new Error('Test error');
    mockApi.handleVideoFile.mockRejectedValue(mockError);
    mockApi.showOpenDialog.mockResolvedValue('/test/video.mp4');

    render(<Workspace />);
    
    const openButton = screen.getByText('Open Video');
    fireEvent.click(openButton);

    await waitFor(() => {
      expect(screen.getByText('Test error')).toBeInTheDocument();
    });

    // Click dismiss button
    const dismissButton = screen.getByText('×');
    fireEvent.click(dismissButton);

    expect(screen.queryByText('Test error')).not.toBeInTheDocument();
  });

  it('handles transcription errors', async () => {
    // Mock successful file load, but failed transcription
    mockApi.handleVideoFile.mockResolvedValue({});
    mockApi.showOpenDialog.mockResolvedValue('/test/video.mp4');
    mockApi.transcribeVideo.mockRejectedValue(new Error('Transcription failed'));

    render(<Workspace />);
    
    // Load a video first
    const openButton = screen.getByText('Open Video');
    fireEvent.click(openButton);

    await waitFor(() => {
      const transcribeButton = screen.getByText('Transcribe');
      expect(transcribeButton).not.toBeDisabled();
    });

    // Try to transcribe
    const transcribeButton = screen.getByText('Transcribe');
    fireEvent.click(transcribeButton);

    await waitFor(() => {
      expect(screen.getByText('Transcription failed')).toBeInTheDocument();
    });
  });
}); 