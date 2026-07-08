# Vid Studio Sidecar

Local FastAPI inference server spawned by the Electron main process. Provides
offline transcription (WhisperX), the word-timed EDL engine, FFmpeg export of
kept ranges, captions, and the LLM provider abstraction (Ollama by default;
OpenAI/Anthropic bring-your-own-key). Binds `127.0.0.1` only.

## Quick start (server only, no GPU)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate          # Linux/WSL: source .venv/bin/activate
pip install -r requirements.txt
python -m app.main --port 8642
```

Without an ASR stack installed, `/transcribe` falls back to the deterministic
`mock` backend — enough to develop and demo the whole UI. Electron discovers
`backend/.venv` automatically (or set `SIDECAR_PYTHON`).

## GPU transcription on RTX 5080 (Blackwell, sm_120)

The version pins matter — get them wrong and you get hard crashes:

| Requirement | Why |
| --- | --- |
| PyTorch ≥ 2.7 built for CUDA 12.8 (`cu128` wheels) | first release with prebuilt sm_120 kernels; older → `no kernel image is available` |
| CTranslate2 ≥ 4.7.0 | fixes INT8 tensor-core padding on RTX 50-series; older → `CUBLAS_STATUS_NOT_SUPPORTED` on int8 (float16 was the only workaround) |
| cuDNN 9.x only | a leftover cuDNN 8 on PATH → `cudnn_ops_infer64_8.dll not found` |

```powershell
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu128
pip install -r requirements-gpu.txt
```

Validate the toolchain on a short clip before trusting it:

```powershell
python -c "import torch; print(torch.cuda.get_device_name(0), torch.version.cuda)"
curl -X POST http://127.0.0.1:8642/transcribe -H "Content-Type: application/json" ^
     -d "{\"path\": \"C:/path/to/60s-clip.mp4\"}"
```

`GET /health` reports which ASR backends were found (`whisperx`,
`faster-whisper`, `mock`), plus ffmpeg/ffprobe/NVENC availability.

### Measured on this machine's RTX 5080 (2026-07-07, via WSL2)

torch 2.11.0+cu128, CTranslate2 4.8.1, faster-whisper 1.2.1 — capability
sm_120 confirmed, INT8 tensor cores working (no CUBLAS errors):

| Config | Speed (11s clip, warm) | VRAM |
| --- | --- | --- |
| faster-whisper small int8_float16 | 1.5× realtime (incl. warm-up) | 1.9 GB |
| faster-whisper large-v3 int8_float16 | **14.4× realtime** | **3.5 GB** |
| whisperx large-v3 + wav2vec2 alignment | 2.1× realtime (incl. one-time align-model download) | 4.1 GB |

large-v3 at 3.5–4.1 GB leaves ~12 GB for an Ollama LLM — comfortably inside
the 16 GB budget. Validated end-to-end through the sidecar's own API:
`/transcribe` (whisperx backend, GPU) → word exclusions → `/export`
(accurate mode) produced an output exactly the kept-ranges duration
(11.0s → 8.5s after cutting 9 words). WSL2 CUDA uses the Windows driver, so
these numbers carry over to a native-Windows venv with the same pins.
Note: static Linux ffmpeg builds lack NVENC; standard Windows ffmpeg builds
(gyan.dev/BtbN) include it — the sidecar falls back to libx264 either way.

## FFmpeg

Resolution order: `FFMPEG_PATH`/`FFPROBE_PATH` env vars → bundled
`backend/bin/ffmpeg(.exe)` → system PATH. NVENC (`h264_nvenc`) is used for
accurate-mode video export when available, libx264 otherwise.

## VRAM budget (16 GB)

Whisper large-v3 (~2.5–3 GB int8/fp16) coexists with an 8B Ollama model
(~5–6 GB). For a 14B model, free the ASR model first via `POST /asr/unload`.
Recommended Ollama env: `OLLAMA_MAX_LOADED_MODELS=1`, `OLLAMA_FLASH_ATTENTION=1`,
`OLLAMA_KV_CACHE_TYPE=q8_0`.

## Endpoints

| Route | Purpose |
| --- | --- |
| `GET /health` | backend/ffmpeg/NVENC discovery |
| `GET /probe?path=` | media duration/streams |
| `POST /transcribe` | start transcription job (`model`, `language`, `backend`, `verbatim` for CrisperWhisper, `diarize`) |
| `GET /jobs/{id}`, `POST /jobs/{id}/cancel` | job polling |
| `POST /edl/kept-ranges` | word EDL → kept source ranges + virtual duration |
| `POST /detect/gaps` | silences > threshold between kept words |
| `POST /detect/fillers` | heuristic filler candidates, optional LLM classification |
| `POST /export` | FFmpeg export of kept ranges (`accurate` re-encode / `fast` stream-copy) |
| `POST /captions` | SRT/VTT remapped to the edited timeline |
| `POST /ai/chat` | provider-abstracted chat (ollama / openai / anthropic / openai-compatible) |
| `GET /ai/ollama/models` | installed Ollama models |
| `POST /asr/unload` | free ASR VRAM |

API keys for cloud providers are injected per-request by the Electron main
process and never stored or logged here.

## Packaging (Windows — untested from WSL, validate on the target box)

```powershell
cd backend
pip install pyinstaller
pyinstaller vidstudio-sidecar.spec   # → dist/sidecar/vidstudio-sidecar.exe
cd ..
npm run make:win                     # bundles dist/sidecar via extraResource
```

`SidecarManager` looks for `resources/sidecar/vidstudio-sidecar.exe` in
packaged builds. Bundle ffmpeg by dropping `ffmpeg.exe`/`ffprobe.exe` into
`backend/bin/` before running PyInstaller (they're found relative to the app),
or rely on PATH. A CPU-only venv keeps the installer small; the GPU stack can
stay a user-side install.

## Tests

```bash
pip install pytest
python -m pytest
```

The EDL math is mirrored in `src/renderer/services/edl.ts`; if you change
`app/edl.py`, change the TypeScript and both test suites to match.
