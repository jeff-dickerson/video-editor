import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AiPanel from '../../../renderer/components/ai/AiPanel';
import { EdlWord } from '../../../shared/types/edl';

const words: EdlWord[] = [
  { id: 'w1', word: 'hello', start: 0.5, end: 0.9, excluded: false },
  { id: 'w2', word: 'secret', start: 1.0, end: 1.2, excluded: true },
  { id: 'w3', word: 'world', start: 1.4, end: 1.8, excluded: false },
];

const sidecar = window.api.sidecar as jest.Mocked<typeof window.api.sidecar>;

beforeEach(() => {
  jest.clearAllMocks();
  sidecar.ollamaModels.mockResolvedValue({ models: ['llama3.1:8b', 'qwen2.5:14b'] });
  sidecar.aiChat.mockResolvedValue({ content: 'A fine summary.' });
});

describe('AiPanel', () => {
  it('loads Ollama models into the model picker', async () => {
    render(<AiPanel words={words} onClose={jest.fn()} />);
    await waitFor(() => {
      expect(screen.getByText('qwen2.5:14b')).toBeInTheDocument();
    });
  });

  it('runs summarize through the provider abstraction and shows output', async () => {
    render(<AiPanel words={words} onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('Summarize'));
    await waitFor(() => {
      expect(screen.getByText('A fine summary.')).toBeInTheDocument();
    });
    expect(sidecar.aiChat).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'ollama' })
    );
  });

  it('sends only kept words to the model', async () => {
    render(<AiPanel words={words} onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('Summarize'));
    await waitFor(() => expect(sidecar.aiChat).toHaveBeenCalled());
    const payload = sidecar.aiChat.mock.calls[0][0] as { messages: { content: string }[] };
    const userMessage = payload.messages[1].content;
    expect(userMessage).toContain('hello');
    expect(userMessage).toContain('world');
    expect(userMessage).not.toContain('secret');
  });

  it('shows a warning when Ollama is unreachable', async () => {
    sidecar.ollamaModels.mockResolvedValue({ models: [], error: 'connection refused' });
    render(<AiPanel words={words} onClose={jest.fn()} />);
    await waitFor(() => {
      expect(screen.getByText(/Ollama unreachable/)).toBeInTheDocument();
    });
  });

  it('surfaces provider errors', async () => {
    sidecar.aiChat.mockRejectedValue(new Error('model not found'));
    render(<AiPanel words={words} onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('Title ideas'));
    await waitFor(() => {
      expect(screen.getByText(/model not found/)).toBeInTheDocument();
    });
  });

  it('close button calls onClose', async () => {
    const onClose = jest.fn();
    render(<AiPanel words={words} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Close AI panel'));
    expect(onClose).toHaveBeenCalled();
  });
});
