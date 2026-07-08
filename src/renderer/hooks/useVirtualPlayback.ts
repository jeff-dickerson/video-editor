/**
 * Virtual playback: drives an HTMLMediaElement so excluded EDL ranges are
 * skipped in real time. The media element always plays *source* time; this
 * hook watches it on a requestAnimationFrame loop (timeupdate is far too
 * coarse at ~250 ms) and, the instant playback enters an excluded span,
 * seeks to the start of the next kept range — or pauses at the end of the
 * last one. All reported times are in both clocks so the UI can show the
 * edited timeline while words highlight against source timestamps.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { TimeRange } from '../../shared/types/edl';
import {
  keptRangeAt,
  nextKeptStart,
  sourceToVirtual,
  virtualDuration,
  virtualToSource,
} from '../services/edl';

/** Seek this far before a cut boundary counts as "already past it". */
const BOUNDARY_EPSILON = 0.02;

export interface VirtualPlayback {
  /** Current position on the edited (virtual) timeline. */
  virtualTime: number;
  /** Current position in the source media. */
  sourceTime: number;
  /** Total duration of the edited timeline. */
  virtualDuration: number;
  isPlaying: boolean;
  /** Seek by edited-timeline position (scrubber). */
  seekVirtual: (t: number) => void;
  /** Seek by source position (word click); snaps into the nearest kept range. */
  seekSource: (t: number) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
}

export function useVirtualPlayback(
  mediaRef: React.RefObject<HTMLMediaElement | null>,
  kept: TimeRange[]
): VirtualPlayback {
  const [sourceTime, setSourceTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const keptRef = useRef(kept);
  keptRef.current = kept;

  // rAF skip loop — active only while playing.
  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return undefined;

    let raf = 0;
    const tick = () => {
      const ranges = keptRef.current;
      const t = media.currentTime;
      setSourceTime(t);
      if (!media.paused && ranges.length > 0) {
        const range = keptRangeAt(t, ranges);
        const atRangeEnd = range && range[1] - t <= BOUNDARY_EPSILON;
        if (!range || atRangeEnd) {
          const probe = atRangeEnd && range ? range[1] : t;
          const next = nextKeptStart(probe + BOUNDARY_EPSILON, ranges);
          if (next === null) {
            media.pause();
            media.currentTime = ranges[ranges.length - 1][1];
          } else if (next > t) {
            media.currentTime = next;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    media.addEventListener('play', onPlay);
    media.addEventListener('pause', onPause);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      media.removeEventListener('play', onPlay);
      media.removeEventListener('pause', onPause);
    };
  }, [mediaRef]);

  // If an edit removes the span we're parked in while paused, snap forward.
  useEffect(() => {
    const media = mediaRef.current;
    if (!media || media.paused || kept.length === 0) return;
    if (!keptRangeAt(media.currentTime, kept)) {
      const next = nextKeptStart(media.currentTime, kept);
      if (next !== null) media.currentTime = next;
    }
  }, [kept, mediaRef]);

  const seekSource = useCallback(
    (t: number) => {
      const media = mediaRef.current;
      if (!media) return;
      const ranges = keptRef.current;
      const target = keptRangeAt(t, ranges) ? t : nextKeptStart(t, ranges) ?? t;
      media.currentTime = target;
      setSourceTime(target);
    },
    [mediaRef]
  );

  const seekVirtual = useCallback(
    (t: number) => seekSource(virtualToSource(t, keptRef.current)),
    [seekSource]
  );

  const play = useCallback(() => {
    const media = mediaRef.current;
    if (!media) return;
    // Restarting from the end of the composition rewinds to the top.
    const ranges = keptRef.current;
    if (ranges.length > 0) {
      const end = ranges[ranges.length - 1][1];
      if (media.currentTime >= end - BOUNDARY_EPSILON) {
        media.currentTime = ranges[0][0];
      } else if (!keptRangeAt(media.currentTime, ranges)) {
        const next = nextKeptStart(media.currentTime, ranges);
        if (next !== null) media.currentTime = next;
      }
    }
    void media.play();
  }, [mediaRef]);

  const pause = useCallback(() => mediaRef.current?.pause(), [mediaRef]);
  const toggle = useCallback(() => {
    if (mediaRef.current?.paused) play();
    else pause();
  }, [mediaRef, play, pause]);

  return {
    virtualTime: sourceToVirtual(sourceTime, kept),
    sourceTime,
    virtualDuration: virtualDuration(kept),
    isPlaying,
    seekVirtual,
    seekSource,
    play,
    pause,
    toggle,
  };
}
