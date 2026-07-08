"""Word-timed, non-destructive edit decision list (EDL).

Every word carries `start`/`end` timestamps into the *source* media.
Deleting text never touches the media: it flips `excluded` on words (or adds
explicit gap exclusions), and the composition is defined by the remaining
"kept" ranges. Playback and export both consume `kept_ranges()`; the mapping
between the *virtual* (edited) timeline and *source* time is pure interval
arithmetic, so the renderer mirrors these functions 1:1 in TypeScript
(src/renderer/services/edl.ts). Keep the two implementations in sync.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Optional

# Two excluded words separated by less than this are cut as one span, so no
# audible sliver of audio survives between two deleted words.
DEFAULT_JOIN_GAP = 0.35


@dataclass
class Word:
    word: str
    start: float
    end: float
    speaker: Optional[str] = None
    excluded: bool = False
    confidence: Optional[float] = None
    id: Optional[str] = None

    @staticmethod
    def from_dict(d: dict) -> "Word":
        return Word(
            word=d.get("word") or d.get("text") or "",
            start=float(d["start"]),
            end=float(d["end"]),
            speaker=d.get("speaker"),
            excluded=bool(d.get("excluded", False)),
            confidence=d.get("confidence"),
            id=d.get("id"),
        )

    def to_dict(self) -> dict:
        out = {
            "word": self.word,
            "start": self.start,
            "end": self.end,
            "excluded": self.excluded,
        }
        if self.speaker is not None:
            out["speaker"] = self.speaker
        if self.confidence is not None:
            out["confidence"] = self.confidence
        if self.id is not None:
            out["id"] = self.id
        return out


def merge_intervals(
    intervals: Iterable[tuple[float, float]], epsilon: float = 0.0
) -> list[tuple[float, float]]:
    """Merge overlapping intervals; intervals closer than `epsilon` also merge."""
    items = sorted((s, e) for s, e in intervals if e > s)
    merged: list[tuple[float, float]] = []
    for s, e in items:
        if merged and s <= merged[-1][1] + epsilon:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    return merged


def excluded_intervals(
    words: list[Word],
    gap_exclusions: Iterable[tuple[float, float]] = (),
    join_gap: float = DEFAULT_JOIN_GAP,
) -> list[tuple[float, float]]:
    """Source-time intervals removed from the composition.

    Consecutive excluded words merge across the silence between them unless a
    kept word sits in that silence.
    """
    ordered = sorted(words, key=lambda w: w.start)
    spans: list[tuple[float, float]] = []
    prev_excluded_end: Optional[float] = None
    for w in ordered:
        if w.excluded:
            if (
                spans
                and prev_excluded_end is not None
                and w.start - prev_excluded_end <= join_gap
            ):
                spans[-1] = (spans[-1][0], max(spans[-1][1], w.end))
            else:
                spans.append((w.start, w.end))
            prev_excluded_end = w.end
        else:
            # A kept word breaks the chain of merged deletions.
            prev_excluded_end = None
    spans.extend((s, e) for s, e in gap_exclusions if e > s)
    return merge_intervals(spans)


def kept_ranges(
    words: list[Word],
    duration: float,
    gap_exclusions: Iterable[tuple[float, float]] = (),
    join_gap: float = DEFAULT_JOIN_GAP,
    min_range: float = 0.05,
) -> list[tuple[float, float]]:
    """Complement of the excluded intervals over [0, duration].

    Ranges shorter than `min_range` are dropped: they are inaudible and break
    frame-accurate cutting.
    """
    excluded = excluded_intervals(words, gap_exclusions, join_gap)
    kept: list[tuple[float, float]] = []
    cursor = 0.0
    for s, e in excluded:
        s, e = max(0.0, s), min(duration, e)
        if s > cursor:
            kept.append((cursor, s))
        cursor = max(cursor, e)
    if cursor < duration:
        kept.append((cursor, duration))
    return [(s, e) for s, e in kept if e - s >= min_range]


def virtual_duration(kept: list[tuple[float, float]]) -> float:
    return sum(e - s for s, e in kept)


def virtual_to_source(t: float, kept: list[tuple[float, float]]) -> float:
    """Map a time on the edited timeline to source-media time."""
    if not kept:
        return 0.0
    remaining = max(0.0, t)
    for s, e in kept:
        span = e - s
        if remaining < span:
            return s + remaining
        remaining -= span
    return kept[-1][1]


def source_to_virtual(t: float, kept: list[tuple[float, float]]) -> float:
    """Map source-media time to the edited timeline.

    Times inside an excluded span map to the virtual time of the next kept
    range (i.e. where playback would resume).
    """
    acc = 0.0
    for s, e in kept:
        if t < s:
            return acc
        if t < e:
            return acc + (t - s)
        acc += e - s
    return acc


def detect_gaps(
    words: list[Word],
    threshold: float,
    duration: Optional[float] = None,
    keep: float = 0.0,
) -> list[tuple[float, float]]:
    """Silences longer than `threshold` between adjacent words ("shorten word
    gaps"). `keep` seconds of breathing room are preserved on each side of the
    cut. Leading/trailing silence is included when `duration` is given.
    """
    ordered = sorted((w for w in words if not w.excluded), key=lambda w: w.start)
    gaps: list[tuple[float, float]] = []

    def add(start: float, end: float) -> None:
        start, end = start + keep, end - keep
        if end - start > 0:
            gaps.append((start, end))

    if ordered:
        if ordered[0].start > threshold:
            add(0.0, ordered[0].start)
        for a, b in zip(ordered, ordered[1:]):
            if b.start - a.end > threshold:
                add(a.end, b.start)
        if duration is not None and duration - ordered[-1].end > threshold:
            add(ordered[-1].end, duration)
    elif duration is not None and duration > threshold:
        add(0.0, duration)
    return gaps
