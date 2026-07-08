/**
 * Descript-style word transcript: every word is a clickable span bound to its
 * source time range.
 *  - click a word            → seek playback to word.start
 *  - select + Delete         → exclude words (non-destructive cut)
 *  - shift-click             → extend selection
 *  - excluded words          → hidden, or struck-through in "show removed" mode
 *  - karaoke highlight       → word containing the current source time
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EdlWord } from '../../../shared/types/edl';
import './WordTranscript.css';

/** Words further apart than this start a new paragraph block. */
const PARAGRAPH_GAP = 2.0;

interface WordTranscriptProps {
  words: EdlWord[];
  /** Current playback position in source time, for karaoke highlight. */
  currentSourceTime: number;
  showRemoved: boolean;
  autoScroll: boolean;
  onWordClick: (word: EdlWord) => void;
  /** Called with word ids to exclude (Delete) or restore (in showRemoved mode). */
  onSetExcluded: (ids: string[], excluded: boolean) => void;
  /** Pressing "/" with a selected word starts a new scene at that word. */
  onSplitSceneAtWord?: (wordIndex: number) => void;
}

interface Paragraph {
  key: string;
  speaker?: string;
  items: { word: EdlWord; index: number }[];
}

function buildParagraphs(words: EdlWord[]): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let current: Paragraph | null = null;
  let prev: EdlWord | null = null;
  words.forEach((word, index) => {
    const newSpeaker = prev && word.speaker !== prev.speaker;
    const bigGap = prev && word.start - prev.end > PARAGRAPH_GAP;
    if (!current || newSpeaker || bigGap) {
      current = { key: word.id, speaker: word.speaker, items: [] };
      paragraphs.push(current);
    }
    current.items.push({ word, index });
    prev = word;
  });
  return paragraphs;
}

const WordTranscript: React.FC<WordTranscriptProps> = ({
  words,
  currentSourceTime,
  showRemoved,
  autoScroll,
  onWordClick,
  onSetExcluded,
  onSplitSceneAtWord,
}) => {
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [anchorIndex, setAnchorIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLSpanElement>(null);

  const paragraphs = useMemo(() => buildParagraphs(words), [words]);

  // Karaoke highlight: the kept word whose span contains the playhead.
  const activeId = useMemo(() => {
    for (const w of words) {
      if (!w.excluded && currentSourceTime >= w.start && currentSourceTime < w.end) {
        return w.id;
      }
    }
    return null;
  }, [words, currentSourceTime]);

  useEffect(() => {
    if (autoScroll && activeRef.current) {
      activeRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeId, autoScroll]);

  const handleWordMouseDown = useCallback(
    (e: React.MouseEvent, word: EdlWord, index: number) => {
      e.preventDefault();
      if (e.shiftKey && anchorIndex !== null) {
        const [lo, hi] = [Math.min(anchorIndex, index), Math.max(anchorIndex, index)];
        setSelection(new Set(words.slice(lo, hi + 1).map((w) => w.id)));
      } else {
        setAnchorIndex(index);
        setSelection(new Set([word.id]));
        onWordClick(word);
      }
    },
    [anchorIndex, words, onWordClick]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.size > 0) {
        e.preventDefault();
        onSetExcluded(Array.from(selection), true);
        setSelection(new Set());
      } else if (e.key === '/' && anchorIndex !== null && onSplitSceneAtWord) {
        e.preventDefault();
        onSplitSceneAtWord(anchorIndex);
      }
    },
    [selection, onSetExcluded, anchorIndex, onSplitSceneAtWord]
  );

  const restoreWord = useCallback(
    (e: React.MouseEvent, word: EdlWord) => {
      e.preventDefault();
      e.stopPropagation();
      onSetExcluded([word.id], false);
    },
    [onSetExcluded]
  );

  if (words.length === 0) {
    return (
      <div className="word-transcript empty" data-testid="word-transcript">
        <p>No transcript yet. Open a media file and press Transcribe.</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="word-transcript"
      data-testid="word-transcript"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      role="textbox"
      aria-label="Transcript editor"
      aria-readonly="false"
    >
      {paragraphs.map((p) => (
        <p key={p.key} className="transcript-paragraph">
          {p.speaker && <span className="speaker-label">{p.speaker}: </span>}
          {p.items.map(({ word, index }) => {
            if (word.excluded && !showRemoved) return null;
            const classes = ['word'];
            if (word.id === activeId) classes.push('active');
            if (selection.has(word.id)) classes.push('selected');
            if (word.excluded) classes.push('excluded');
            return (
              <React.Fragment key={word.id}>
                <span
                  ref={word.id === activeId ? activeRef : undefined}
                  className={classes.join(' ')}
                  data-word-id={word.id}
                  onMouseDown={
                    word.excluded
                      ? (e) => restoreWord(e, word)
                      : (e) => handleWordMouseDown(e, word, index)
                  }
                  title={
                    word.excluded
                      ? 'Click to restore'
                      : `${word.start.toFixed(2)}s — click to play from here`
                  }
                >
                  {word.word}
                </span>{' '}
              </React.Fragment>
            );
          })}
        </p>
      ))}
    </div>
  );
};

export default WordTranscript;
