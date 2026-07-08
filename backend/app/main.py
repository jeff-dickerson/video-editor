"""Vid Studio sidecar — local FastAPI server spawned by the Electron main
process. Binds 127.0.0.1 only; the port is passed by Electron (--port) so it
never collides.

Run standalone for development:
    uvicorn app.main:app --host 127.0.0.1 --port 8642
"""

from __future__ import annotations

import os
from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from . import __version__
from .captions import build_cues, to_srt, to_vtt
from .edl import Word, detect_gaps, kept_ranges, source_to_virtual, virtual_duration
from .fillers import classification_prompt, detect_fillers, parse_classification
from .jobs import manager
from .media import export_ranges, find_binary, nvenc_available, probe, remux_recording
from .overlays import Overlay, build_overlay_filters
from .providers import OllamaProvider, ProviderError, get_provider
from .transcription import engine

app = FastAPI(title="Vid Studio Sidecar", version=__version__)


# ----------------------------------------------------------------- schemas
class WordIn(BaseModel):
    word: str
    start: float
    end: float
    speaker: Optional[str] = None
    excluded: bool = False
    confidence: Optional[float] = None
    id: Optional[str] = None


class TranscribeReq(BaseModel):
    path: str
    model: str = "large-v3"
    language: Optional[str] = None
    backend: Optional[str] = None  # whisperx | faster-whisper | mock
    verbatim: bool = False  # CrisperWhisper: keep um/uh for filler detection
    diarize: bool = False


class EdlReq(BaseModel):
    words: list[WordIn]
    duration: float
    gap_exclusions: list[tuple[float, float]] = Field(default_factory=list)


class GapsReq(BaseModel):
    words: list[WordIn]
    threshold: float = 1.0
    duration: Optional[float] = None
    keep: float = 0.15  # breathing room preserved on each side of a cut


class FillersReq(BaseModel):
    words: list[WordIn]
    extra_terms: list[str] = Field(default_factory=list)
    classify: bool = False  # run low-confidence candidates through an LLM
    provider: str = "ollama"
    model: str = "llama3.1:8b"
    api_key: Optional[str] = None
    base_url: Optional[str] = None


class OverlayIn(BaseModel):
    kind: str  # text | shape
    start: float  # virtual (post-edit) seconds
    end: float
    x: float
    y: float
    w: float
    h: float
    z: int = 0
    text: str = ""
    font_size: float = 0.05
    color: str = "#ffffff"
    align: str = "center"
    bold: bool = False
    opacity: float = 1.0


class ExportReq(BaseModel):
    input: str
    output: str
    words: list[WordIn]
    duration: float
    gap_exclusions: list[tuple[float, float]] = Field(default_factory=list)
    mode: str = "accurate"  # accurate (re-encode) | fast (stream-copy)
    audio_fade: float = 0.02
    overlays: list[OverlayIn] = Field(default_factory=list)


class CaptionsReq(BaseModel):
    words: list[WordIn]
    duration: float
    gap_exclusions: list[tuple[float, float]] = Field(default_factory=list)
    format: str = "srt"  # srt | vtt


class ChatReq(BaseModel):
    messages: list[dict]
    provider: str = "ollama"
    model: str = "llama3.1:8b"
    temperature: float = 0.3
    max_tokens: int = 2048
    api_key: Optional[str] = None
    base_url: Optional[str] = None


def _words(items: list[WordIn]) -> list[Word]:
    return [Word.from_dict(w.model_dump()) for w in items]


# ------------------------------------------------------------------ routes
@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "version": __version__,
        "pid": os.getpid(),
        "asr_backends": engine.available_backends(),
        "ffmpeg": bool(find_binary("ffmpeg")),
        "ffprobe": bool(find_binary("ffprobe")),
        "nvenc": nvenc_available(),
    }


@app.get("/probe")
def probe_media(path: str) -> dict:
    try:
        return probe(path)
    except (RuntimeError, OSError) as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/transcribe")
def transcribe(req: TranscribeReq) -> dict:
    if not os.path.exists(req.path):
        raise HTTPException(status_code=404, detail=f"file not found: {req.path}")

    def run(job):
        def progress(p: float, stage: str) -> None:
            job.progress, job.stage = p, stage

        return engine.transcribe(
            req.path, model_size=req.model, language=req.language,
            backend=req.backend, verbatim=req.verbatim, diarize=req.diarize,
            progress=progress,
        )

    return {"job_id": manager.submit("transcribe", run).id}


@app.get("/jobs/{job_id}")
def job_status(job_id: str) -> dict:
    job = manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="unknown job")
    return job.to_dict()


@app.post("/jobs/{job_id}/cancel")
def job_cancel(job_id: str) -> dict:
    return {"cancelled": manager.cancel(job_id)}


@app.post("/asr/unload")
def unload_asr() -> dict:
    """Free ASR VRAM before running a large local LLM."""
    engine.unload()
    return {"unloaded": True}


@app.post("/edl/kept-ranges")
def edl_kept_ranges(req: EdlReq) -> dict:
    kept = kept_ranges(_words(req.words), req.duration, req.gap_exclusions)
    return {"kept": kept, "virtual_duration": virtual_duration(kept)}


@app.post("/detect/gaps")
def gaps(req: GapsReq) -> dict:
    return {"gaps": detect_gaps(_words(req.words), req.threshold, req.duration, req.keep)}


@app.post("/detect/fillers")
def fillers(req: FillersReq) -> dict:
    words = _words(req.words)
    candidates = detect_fillers(words, set(req.extra_terms))
    if req.classify:
        low = [c for c in candidates if c["confidence"] == "low"]
        if low:
            prompt = classification_prompt(words, low)
            try:
                provider = get_provider(req.provider, req.api_key, req.base_url)
                reply = provider.chat(
                    [{"role": "user", "content": prompt}], req.model, temperature=0.0
                )
                decided = {id(c): d for c, d in zip(low, parse_classification(reply, low))}
                candidates = [decided.get(id(c), c) for c in candidates]
            except ProviderError as e:
                # Classification is best-effort: return heuristics + the error.
                return {"candidates": candidates, "classify_error": str(e)}
        for c in candidates:
            c.setdefault("verdict", "REMOVE" if c["confidence"] == "high" else "KEEP")
    return {"candidates": candidates}


@app.post("/export")
def export(req: ExportReq) -> dict:
    if not os.path.exists(req.input):
        raise HTTPException(status_code=404, detail=f"file not found: {req.input}")
    kept = kept_ranges(_words(req.words), req.duration, req.gap_exclusions)
    if not kept:
        raise HTTPException(status_code=400, detail="all content is excluded")

    overlay_filters = build_overlay_filters(
        [Overlay.from_dict(o.model_dump()) for o in req.overlays]
    )

    def run(job):
        def progress(p: float, stage: str) -> None:
            job.progress, job.stage = p, stage

        return export_ranges(
            req.input, req.output, kept, mode=req.mode,
            audio_fade=req.audio_fade,
            overlay_filters=overlay_filters or None,
            progress_cb=progress,
        )

    return {"job_id": manager.submit("export", run).id, "ranges": len(kept)}


class RemuxReq(BaseModel):
    input: str
    final_ext: str = "mp4"


@app.post("/media/remux")
def media_remux(req: RemuxReq) -> dict:
    """Fix a MediaRecorder capture's container (duration/cues) in place."""
    if not os.path.exists(req.input):
        raise HTTPException(status_code=404, detail=f"file not found: {req.input}")
    try:
        return remux_recording(req.input, req.final_ext)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/captions")
def captions(req: CaptionsReq) -> dict:
    words = _words(req.words)
    kept = kept_ranges(words, req.duration, req.gap_exclusions)
    cues = build_cues(words, kept)
    text = to_vtt(cues) if req.format == "vtt" else to_srt(cues)
    return {"format": req.format, "cues": len(cues), "content": text}


@app.post("/ai/chat")
def ai_chat(req: ChatReq) -> dict:
    try:
        provider = get_provider(req.provider, req.api_key, req.base_url)
        reply = provider.chat(req.messages, req.model, req.temperature, req.max_tokens)
        return {"content": reply}
    except ProviderError as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/ai/ollama/models")
def ollama_models() -> dict:
    try:
        return {"models": OllamaProvider().list_models()}
    except ProviderError as e:
        return {"models": [], "error": str(e)}


def main() -> None:
    import argparse

    import uvicorn

    parser = argparse.ArgumentParser(description="Vid Studio sidecar")
    parser.add_argument("--port", type=int, default=8642)
    args = parser.parse_args()
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="info")


if __name__ == "__main__":
    main()
