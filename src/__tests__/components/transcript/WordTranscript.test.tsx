import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import WordTranscript from '../../../renderer/components/transcript/WordTranscript';
import { EdlWord } from '../../../shared/types/edl';

const words: EdlWord[] = [
  { id: 'w1', word: 'hello', start: 0.5, end: 0.9, excluded: false },
  { id: 'w2', word: 'um', start: 1.0, end: 1.2, excluded: false },
  { id: 'w3', word: 'world', start: 1.4, end: 1.8, excluded: false },
];

const renderTranscript = (overrides: Partial<React.ComponentProps<typeof WordTranscript>> = {}) => {
  const onWordClick = jest.fn();
  const onSetExcluded = jest.fn();
  render(
    <WordTranscript
      words={overrides.words ?? words}
      currentSourceTime={overrides.currentSourceTime ?? 0}
      showRemoved={overrides.showRemoved ?? false}
      autoScroll={false}
      onWordClick={onWordClick}
      onSetExcluded={onSetExcluded}
      {...overrides}
    />
  );
  return { onWordClick, onSetExcluded };
};

beforeAll(() => {
  // jsdom lacks scrollIntoView
  Element.prototype.scrollIntoView = jest.fn();
});

describe('WordTranscript', () => {
  it('shows empty state without words', () => {
    renderTranscript({ words: [] });
    expect(screen.getByText(/No transcript yet/)).toBeInTheDocument();
  });

  it('renders each word as a span', () => {
    renderTranscript();
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(screen.getByText('um')).toBeInTheDocument();
    expect(screen.getByText('world')).toBeInTheDocument();
  });

  it('click on a word reports it for seeking', () => {
    const { onWordClick } = renderTranscript();
    fireEvent.mouseDown(screen.getByText('world'));
    expect(onWordClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'w3' }));
  });

  it('Delete excludes the selected words', () => {
    const { onSetExcluded } = renderTranscript();
    fireEvent.mouseDown(screen.getByText('um'));
    fireEvent.keyDown(screen.getByTestId('word-transcript'), { key: 'Delete' });
    expect(onSetExcluded).toHaveBeenCalledWith(['w2'], true);
  });

  it('shift-click extends the selection before Delete', () => {
    const { onSetExcluded } = renderTranscript();
    fireEvent.mouseDown(screen.getByText('hello'));
    fireEvent.mouseDown(screen.getByText('world'), { shiftKey: true });
    fireEvent.keyDown(screen.getByTestId('word-transcript'), { key: 'Backspace' });
    expect(onSetExcluded).toHaveBeenCalledWith(
      expect.arrayContaining(['w1', 'w2', 'w3']),
      true
    );
  });

  it('hides excluded words unless showRemoved is on', () => {
    const excluded = words.map((w) => (w.id === 'w2' ? { ...w, excluded: true } : w));
    renderTranscript({ words: excluded });
    expect(screen.queryByText('um')).not.toBeInTheDocument();
  });

  it('shows excluded words struck-through in showRemoved mode and restores on click', () => {
    const excluded = words.map((w) => (w.id === 'w2' ? { ...w, excluded: true } : w));
    const { onSetExcluded } = renderTranscript({ words: excluded, showRemoved: true });
    const um = screen.getByText('um');
    expect(um.className).toContain('excluded');
    fireEvent.mouseDown(um);
    expect(onSetExcluded).toHaveBeenCalledWith(['w2'], false);
  });

  it('highlights the word containing the current source time', () => {
    renderTranscript({ currentSourceTime: 1.5 });
    expect(screen.getByText('world').className).toContain('active');
    expect(screen.getByText('hello').className).not.toContain('active');
  });
});
