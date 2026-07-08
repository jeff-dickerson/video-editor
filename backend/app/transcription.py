"""Local ASR with word-level timestamps.

Backend preference order:
1. whisperx  — faster-whisper ASR + wav2vec2 forced alignment (~±50 ms word
   timing) and optional pyannote diarization. The default when installed.
2. faster-whisper — CTranslate2 Whisper with its own word timestamps
   (attention-derived, looser timing) + built-in Silero VAD.
3. mock — deterministic fake words for UI development without GPU deps
   (ASR_BACKEND=mock or when nothing is installed and allow_mock is set).

Verbatim mode swaps in CrisperWhisper so "um"/"uh" survive transcription and
can be surfaced as filler candidates.

Blackwell (sm_120) note: requires torch>=2.7 cu128 + ctranslate2>=4.7.0 +
cuDNN 9.x — see backend/README.md. Models are loaded lazily and can be
unloaded via unload() to free VRAM before running a large Ollama model.
"""

from __future__ import annotations

import gc
import os
import threading
import uuid
from typing import Callable, Optional

ProgressCb = Optional[Callable[[float, str], None]]

CRISPER_WHISPER_MODEL = "nyrahealth/CrisperWhisper"


def _register_cuda_dlls() -> None:
    """Windows: CTranslate2 resolves cuDNN/cuBLAS via the DLL search path.
    The cu128 torch wheel bundles those DLLs in torch/lib — register that
    directory so faster-whisper works without a system CUDA install.
    (Linux equivalent: LD_LIBRARY_PATH pointing at the pip nvidia/*/lib dirs.)
    """
    if os.name != "nt":
        return
    try:
        import torch  # type: ignore

        lib = os.path.join(os.path.dirname(torch.__file__), "lib")
        if os.path.isdir(lib):
            os.add_dll_directory(lib)
            os.environ["PATH"] = lib + os.pathsep + os.environ.get("PATH", "")
    except ImportError:
        pass


def _device() -> tuple[str, str]:
    """(device, compute_type) — CUDA int8_float16 when available."""
    try:
        import torch  # type: ignore

        if torch.cuda.is_available():
            return "cuda", "float16"
    except ImportError:
        pass
    return "cpu", "int8"


class TranscriptionEngine:
    """Lazily-loaded, single-model-resident ASR engine (VRAM budget)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._model = None
        self._model_key: Optional[tuple] = None
        self._align_model = None
        self._align_meta = None
        self._align_lang: Optional[str] = None

    # ---------------------------------------------------------------- public
    def available_backends(self) -> list[str]:
        found = []
        for mod, name in (("whisperx", "whisperx"), ("faster_whisper", "faster-whisper")):
            try:
                __import__(mod)
                found.append(name)
            except ImportError:
                pass
        found.append("mock")
        return found

    def unload(self) -> None:
        """Free the ASR model (call before loading a 14B Ollama model)."""
        with self._lock:
            self._model = None
            self._model_key = None
            self._align_model = None
            self._align_meta = None
            self._align_lang = None
        gc.collect()
        try:
            import torch  # type: ignore

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except ImportError:
            pass

    def transcribe(
        self,
        path: str,
        model_size: str = "large-v3",
        language: Optional[str] = None,
        backend: Optional[str] = None,
        verbatim: bool = False,
        diarize: bool = False,
        progress: ProgressCb = None,
    ) -> dict:
        backend = backend or os.environ.get("ASR_BACKEND") or self._pick_backend()
        if verbatim and backend != "mock":
            model_size = CRISPER_WHISPER_MODEL
        if backend == "whisperx":
            return self._transcribe_whisperx(path, model_size, language, diarize, progress)
        if backend == "faster-whisper":
            return self._transcribe_faster_whisper(path, model_size, language, progress)
        if backend == "mock":
            return self._transcribe_mock(path, progress)
        raise ValueError(f"unknown ASR backend: {backend}")

    # -------------------------------------------------------------- backends
    def _pick_backend(self) -> str:
        backends = self.available_backends()
        for preferred in ("whisperx", "faster-whisper"):
            if preferred in backends:
                return preferred
        return "mock"

    def _transcribe_whisperx(
        self, path: str, model_size: str, language: Optional[str],
        diarize: bool, progress: ProgressCb,
    ) -> dict:
        _register_cuda_dlls()
        import whisperx  # type: ignore

        device, compute_type = _device()
        if progress:
            progress(0.05, "loading model")
        with self._lock:
            key = ("whisperx", model_size, device, compute_type)
            if self._model_key != key:
                self._model = whisperx.load_model(
                    model_size, device, compute_type=compute_type
                )
                self._model_key = key
            audio = whisperx.load_audio(path)
            if progress:
                progress(0.2, "transcribing")
            result = self._model.transcribe(audio, language=language, batch_size=8)
            lang = result["language"]
            if progress:
                progress(0.6, "aligning words")
            if self._align_lang != lang:
                self._align_model, self._align_meta = whisperx.load_align_model(
                    language_code=lang, device=device
                )
                self._align_lang = lang
            result = whisperx.align(
                result["segments"], self._align_model, self._align_meta,
                audio, device, return_char_alignments=False,
            )
            if diarize:
                if progress:
                    progress(0.8, "diarizing speakers")
                hf_token = os.environ.get("HF_TOKEN")
                diarizer = whisperx.DiarizationPipeline(use_auth_token=hf_token, device=device)
                result = whisperx.assign_word_speakers(diarizer(audio), result)
        if progress:
            progress(0.95, "formatting")
        return self._format_segments(result["segments"], lang, backend="whisperx")

    def _transcribe_faster_whisper(
        self, path: str, model_size: str, language: Optional[str], progress: ProgressCb,
    ) -> dict:
        _register_cuda_dlls()
        from faster_whisper import WhisperModel  # type: ignore

        device, compute_type = _device()
        if progress:
            progress(0.05, "loading model")
        with self._lock:
            key = ("faster-whisper", model_size, device, compute_type)
            if self._model_key != key:
                self._model = WhisperModel(model_size, device=device, compute_type=compute_type)
                self._model_key = key
            if progress:
                progress(0.2, "transcribing")
            segments_iter, info = self._model.transcribe(
                path, language=language, word_timestamps=True, vad_filter=True,
            )
            segments = []
            for seg in segments_iter:
                segments.append({
                    "start": seg.start,
                    "end": seg.end,
                    "text": seg.text,
                    "words": [
                        {"word": w.word.strip(), "start": w.start, "end": w.end,
                         "score": w.probability}
                        for w in (seg.words or [])
                    ],
                })
                if progress and info.duration:
                    progress(0.2 + 0.75 * min(1.0, seg.end / info.duration), "transcribing")
        return self._format_segments(segments, info.language, backend="faster-whisper")

    def _transcribe_mock(self, path: str, progress: ProgressCb) -> dict:
        """Deterministic fake transcript sized to the media duration."""
        try:
            from .media import probe

            duration = max(2.0, probe(path)["duration"])
        except Exception:
            duration = 30.0
        vocab = ("um so today we're uh going to talk about the you know word "
                 "timed edit decision list and how it uh drives playback").split()
        words = []
        t = 0.4
        i = 0
        while t < duration - 0.5:
            token = vocab[i % len(vocab)]
            wlen = 0.08 * max(2, len(token))
            words.append({"word": token, "start": round(t, 3),
                          "end": round(min(t + wlen, duration), 3), "score": 0.99})
            t += wlen + (0.9 if (i + 1) % 12 == 0 else 0.12)
            i += 1
        if progress:
            progress(0.9, "mock transcription")
        segments = [{
            "start": words[0]["start"] if words else 0.0,
            "end": words[-1]["end"] if words else duration,
            "text": " ".join(w["word"] for w in words),
            "words": words,
        }]
        return self._format_segments(segments, "en", backend="mock")

    # -------------------------------------------------------------- helpers
    @staticmethod
    def _format_segments(segments: list, language: str, backend: str) -> dict:
        """Normalize backend output to the app's word-EDL JSON shape."""
        out_segments = []
        flat_words = []
        for si, seg in enumerate(segments):
            seg_words = []
            for w in seg.get("words", []):
                if w.get("start") is None or w.get("end") is None:
                    continue  # unaligned tokens (numbers etc.) get folded into text only
                word = {
                    "id": str(uuid.uuid4()),
                    "word": (w.get("word") or "").strip(),
                    "start": round(float(w["start"]), 3),
                    "end": round(float(w["end"]), 3),
                    "excluded": False,
                }
                if w.get("speaker"):
                    word["speaker"] = w["speaker"]
                if w.get("score") is not None:
                    word["confidence"] = round(float(w["score"]), 3)
                seg_words.append(word)
                flat_words.append(word)
            out_segments.append({
                "id": si,
                "start": float(seg.get("start", 0.0)),
                "end": float(seg.get("end", 0.0)),
                "text": (seg.get("text") or "").strip(),
                "speaker": seg.get("speaker"),
                "words": seg_words,
            })
        return {
            "backend": backend,
            "language": language,
            "text": " ".join(s["text"] for s in out_segments).strip(),
            "segments": out_segments,
            "words": flat_words,
        }


engine = TranscriptionEngine()
