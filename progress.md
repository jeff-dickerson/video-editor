# Vid Studio — Progress

*Last updated: 2026-07-08*

Offline Descript-style editor: Electron + React over a local Python (FastAPI)
sidecar. Transcript-driven editing on a word-timed, non-destructive EDL —
delete a word in the transcript and it disappears from playback and export;
the source media is never modified.

## Status: core product working end-to-end on target hardware

All four roadmap phases plus recording are built, tested, and verified live
on the RTX 5080 (sm_120). The app runs on Windows via `npm start`; video
playback, GPU transcription, and export were exercised with real media.

| Phase | Status |
| --- | --- |
| 1. MVP: transcribe → word EDL → virtual playback → export | ✅ Done, GPU-verified |
| 2. Filler + silence removal (reviewable checklist) | ✅ Done |
| 3. Aux AI (summary/chapters/titles via provider abstraction) | ✅ Done |
| 4. Scenes/composition v1 (layers, layouts, overlay export) | ✅ Done |
| Recording (screen/camera/audio, high quality) | ✅ Done |
| Packaging (PyInstaller + forge configs) | ⚙ Written, not yet validated |

## What works today

### Editing core
- Word-timed transcript editor: click a word → seek; select + Delete → cut
  (non-destructive `excluded` flag); strikethrough restore in "Show removed";
  karaoke highlight + auto-scroll; Restore Removed undoes everything.
- Virtual playback: rAF loop skips excluded ranges live; scrubber/clock run
  on the edited timeline with a "−0:12 cut" counter.
- EDL math implemented twice on purpose — Python (`backend/app/edl.py`,
  export authority) and TypeScript (`src/renderer/services/edl.ts`, playback)
  — with mirrored test suites keeping them in lockstep.

### Transcription (offline, GPU)
- WhisperX → faster-whisper → mock fallback chain; verbatim (CrisperWhisper)
  and diarization hooks; job-based with progress + cancel.
- **Measured on this machine's 5080** (details in `backend/README.md`):
  large-v3 int8 = 14.4× realtime / 3.5 GB VRAM (faster-whisper);
  WhisperX + wav2vec2 alignment = 4.1 GB, noticeably tighter word timing.
  INT8 tensor cores confirmed working (CTranslate2 4.8.1 — no CUBLAS crash).

### Cleanup tools
- Filler removal: heuristics surface candidates ("um/uh" high-confidence,
  "like/so/you know" context-dependent), optional LLM classification via
  Ollama, always a reviewable checklist before applying.
- Shorten Gaps: silence cuts above a configurable threshold with padding.

### Scenes / composition (v1)
- Scenes anchor to word indices (split at playhead or `/` on a word), so
  cuts never desync them; storyboard strip with merge/seek.
- Text/shape/image layers, layout presets (Title Card, Lower Third,
  Headline), inline text editing, live overlay preview over the video.
- Export burns text/shape layers in via drawtext/drawbox, windowed to the
  edited timeline. (Image layers preview only — not burned in yet.)

### Export & captions
- Frame-accurate FFmpeg re-encode of kept ranges with **NVENC** (verified
  available; libx264 fallback), micro audio fades at cuts; fast stream-copy
  mode; SRT/VTT captions remapped to the edited timeline.

### Recording (new)
- Screen/window (thumbnail picker, Windows system-loopback audio), camera,
  or audio-only; mic mixes with system audio via WebAudio.
- Presets up to source-res 60fps / 24 Mbps; 48 kHz Opus audio.
- Chunks stream to disk (constant memory on long takes); H.264 preferred and
  remuxed by the sidecar to seekable .mp4; lands in
  `Videos\Vid Studio Recordings\` and auto-opens in the Studio.

### AI tools (local-first, BYO-key)
- Summarize / chapter titles / title ideas over the *kept* transcript only.
- Provider abstraction: Ollama (default, model picker) + OpenAI + Anthropic;
  keys encrypted in the OS credential store, injected main-process-side.

## Verification

- **185/185 jest** (renderer + main), **53/53 pytest** (sidecar), **0 type
  errors** (was 55 pre-existing at session start).
- Full pipeline driven over real HTTP on the GPU: WhisperX transcription →
  word exclusions → export produced 8.5 s output from an 11 s source —
  exactly the cut duration, across 4 kept ranges.
- Real user media (screen-capture MP4) loads, plays, and seeks in-app.

## Environment (this machine)

- **Run:** `npm start` from a Windows terminal in the project root.
- Sidecar core venv: `backend\.venv` (auto-discovered).
- GPU python: `C:\Users\jdble\vidstudio-gpu` (outside OneDrive on purpose);
  wired via persisted `SIDECAR_PYTHON` env var. faster-whisper installed;
  WhisperX currently only validated in the WSL venv (`~/vidstudio-gpu-venv`).
- FFmpeg/ffprobe 8.1.2 (NVENC build) in `backend\bin\`.
- Dev server pinned to port **3456** (3000 collided with another local app).

## Notable fixes this cycle

- Blank-screen crash: asset-relocator loader injected `__dirname` into the
  sandboxed renderer bundle (now main-only), plus two services importing
  `electron` directly (now routed through preload bridges).
- "No supported sources" on video: custom `media://` protocol (range
  streaming) + forge dev CSP `media-src` allowance.
- DebugOverlay infinite re-render loop; stale preload copies; Chromium
  HTTP-cache serving stale bundles in dev; classic editor transcribe now
  uses the local sidecar; back-navigation added to demo pages.

## Remaining / next

1. **Packaging validation** — `npm run build:sidecar` (PyInstaller) +
   `npm run make:win`; configs written, needs a run on Windows.
2. WhisperX into the Windows GPU venv (tighter word alignment in-app).
3. Image-layer burn-in on export; drag-to-reposition/resize layers.
4. Preview-transcode fallback for codecs Chromium can't play (HEVC/ProRes).
5. OTIO/FCPXML interchange export; safeStorage migration off keytar;
   project save/load (`.vidstudio` file with EDL + scenes).
