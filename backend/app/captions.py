"""SRT/VTT caption generation from kept words, remapped to the edited timeline.

Excluded words never appear; timestamps are virtual (post-edit) so captions
line up with the exported media.
"""

from __future__ import annotations

from .edl import Word, source_to_virtual

MAX_LINE_CHARS = 42
MAX_CUE_SECONDS = 5.0
MAX_CUE_GAP = 1.0


def build_cues(words: list[Word], kept: list[tuple[float, float]]) -> list[dict]:
    cues: list[dict] = []
    current: list[str] = []
    cue_start = cue_end = None
    prev_end = None

    def flush() -> None:
        nonlocal current, cue_start, cue_end
        if current and cue_start is not None:
            cues.append({"start": cue_start, "end": cue_end, "text": " ".join(current)})
        current, cue_start, cue_end = [], None, None

    for w in words:
        if w.excluded:
            continue
        vs = source_to_virtual(w.start, kept)
        ve = source_to_virtual(w.end, kept)
        if ve <= vs:
            continue
        line_len = len(" ".join(current + [w.word]))
        too_long = cue_start is not None and (
            line_len > MAX_LINE_CHARS or ve - cue_start > MAX_CUE_SECONDS
        )
        big_gap = prev_end is not None and vs - prev_end > MAX_CUE_GAP
        if too_long or big_gap:
            flush()
        if cue_start is None:
            cue_start = vs
        cue_end = ve
        current.append(w.word)
        prev_end = ve
    flush()
    return cues


def _ts(seconds: float, sep: str) -> str:
    ms = round(seconds * 1000)
    h, rem = divmod(ms, 3600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"


def to_srt(cues: list[dict]) -> str:
    blocks = []
    for i, c in enumerate(cues, 1):
        blocks.append(f"{i}\n{_ts(c['start'], ',')} --> {_ts(c['end'], ',')}\n{c['text']}\n")
    return "\n".join(blocks)


def to_vtt(cues: list[dict]) -> str:
    blocks = ["WEBVTT\n"]
    for c in cues:
        blocks.append(f"{_ts(c['start'], '.')} --> {_ts(c['end'], '.')}\n{c['text']}\n")
    return "\n".join(blocks)
