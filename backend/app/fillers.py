"""Filler-word detection over a word-timed transcript.

Two stages, mirroring how Descript behaves:
1. `detect_fillers` — heuristics surface candidates with a confidence tag.
   Unambiguous vocalizations ("um", "uh") are high confidence; context-
   dependent words ("like", "you know") are low confidence and should go
   through stage 2.
2. LLM classification (see routes in main.py) decides low-confidence
   candidates, e.g. "like" as hedge vs. "I like this tool".

The caller always shows a reviewable list before excluding anything.
"""

from __future__ import annotations

import re
from typing import Optional

from .edl import Word

# Pure vocalizations — filler in essentially any context.
ALWAYS_FILLER = {
    "um", "uh", "umm", "uhh", "uhm", "erm", "er", "ah", "hmm", "hm", "mmm",
    "mm", "eh", "huh",
}

# Filler only in some contexts; needs classification before removal.
CONTEXT_FILLER = {"like", "so", "well", "right", "okay", "actually", "basically", "literally", "anyway"}

# Multi-word fillers matched over consecutive words.
PHRASE_FILLERS = [
    ("you", "know"),
    ("i", "mean"),
    ("sort", "of"),
    ("kind", "of"),
]

_STRIP = re.compile(r"[^\w'-]+")


def _norm(token: str) -> str:
    return _STRIP.sub("", token).lower()


def detect_fillers(words: list[Word], extra_terms: Optional[set[str]] = None) -> list[dict]:
    """Return candidate fillers as dicts:
    {indices: [int], text, start, end, confidence: "high"|"low", reason}.
    Indices refer to positions in `words`. Excluded words are skipped.
    """
    extra = {t.lower() for t in (extra_terms or set())}
    out: list[dict] = []
    used: set[int] = set()

    norms = [_norm(w.word) for w in words]

    # Phrase fillers first so their words aren't double-reported.
    for first, second in PHRASE_FILLERS:
        for i in range(len(words) - 1):
            if i in used or i + 1 in used:
                continue
            if words[i].excluded or words[i + 1].excluded:
                continue
            if norms[i] == first and norms[i + 1] == second:
                # Adjacent in time as well as in text.
                if words[i + 1].start - words[i].end > 0.6:
                    continue
                used.update((i, i + 1))
                out.append({
                    "indices": [i, i + 1],
                    "text": f"{words[i].word} {words[i + 1].word}",
                    "start": words[i].start,
                    "end": words[i + 1].end,
                    "confidence": "low",
                    "reason": "phrase filler",
                })

    for i, w in enumerate(words):
        if i in used or w.excluded:
            continue
        n = norms[i]
        if n in ALWAYS_FILLER or n in extra:
            out.append({
                "indices": [i],
                "text": w.word,
                "start": w.start,
                "end": w.end,
                "confidence": "high",
                "reason": "vocalized filler",
            })
        elif n in CONTEXT_FILLER:
            out.append({
                "indices": [i],
                "text": w.word,
                "start": w.start,
                "end": w.end,
                "confidence": "low",
                "reason": "context-dependent",
            })

    out.sort(key=lambda c: c["start"])
    return out


def classification_prompt(words: list[Word], candidates: list[dict], context_window: int = 6) -> str:
    """Build the LLM prompt used to decide low-confidence candidates."""
    lines = [
        "You review transcript words flagged as possible filler words.",
        "For each numbered candidate, answer REMOVE if the word is a verbal",
        "filler/hedge carrying no meaning in context, or KEEP if it is a",
        "meaningful use. Reply with one line per candidate: '<n>: REMOVE' or",
        "'<n>: KEEP'. No other text.",
        "",
    ]
    for n, cand in enumerate(candidates, 1):
        lo = max(0, cand["indices"][0] - context_window)
        hi = min(len(words), cand["indices"][-1] + 1 + context_window)
        ctx = []
        for i in range(lo, hi):
            token = words[i].word
            if i in cand["indices"]:
                token = f"[[{token}]]"
            ctx.append(token)
        lines.append(f"{n}. ... {' '.join(ctx)} ...")
    return "\n".join(lines)


def parse_classification(reply: str, candidates: list[dict]) -> list[dict]:
    """Apply '<n>: REMOVE/KEEP' verdicts; unparsed candidates default to KEEP."""
    verdicts: dict[int, str] = {}
    for m in re.finditer(r"(\d+)\s*[:.)-]\s*(REMOVE|KEEP)", reply, re.IGNORECASE):
        verdicts[int(m.group(1))] = m.group(2).upper()
    results = []
    for n, cand in enumerate(candidates, 1):
        decided = dict(cand)
        decided["verdict"] = verdicts.get(n, "KEEP")
        results.append(decided)
    return results
