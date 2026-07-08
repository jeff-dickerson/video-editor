"""FFmpeg/ffprobe discovery, probing, and export of kept ranges.

Export strategies:
- "accurate" (default): one ffmpeg run with trim/atrim + concat filters,
  re-encoding. Frame-accurate; uses NVENC when available, libx264 otherwise.
  Small audio crossfades are applied at cut points via `acrossfade` when
  requested (audio-only) — for video we rely on clean cuts.
- "fast": per-range stream-copy segments + concat demuxer. Keyframe-limited
  accuracy, near-instant; right for audio formats and previews.

Command construction is pure (returns argv lists) so it is unit-testable
without ffmpeg installed.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Callable, Optional

AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wma"}


def find_binary(name: str) -> Optional[str]:
    """Resolve ffmpeg/ffprobe: env var, bundled bin/ dir, then PATH."""
    env = os.environ.get(f"{name.upper()}_PATH")
    if env and Path(env).exists():
        return env
    bundled = Path(__file__).resolve().parent.parent / "bin"
    for candidate in (bundled / f"{name}.exe", bundled / name):
        if candidate.exists():
            return str(candidate)
    return shutil.which(name) or shutil.which(f"{name}.exe")


@lru_cache(maxsize=1)
def nvenc_available() -> bool:
    ffmpeg = find_binary("ffmpeg")
    if not ffmpeg:
        return False
    try:
        proc = subprocess.run(
            [ffmpeg, "-hide_banner", "-encoders"],
            capture_output=True, text=True, timeout=15,
        )
        return "h264_nvenc" in proc.stdout
    except (subprocess.SubprocessError, OSError):
        return False


def probe(path: str) -> dict:
    ffprobe = find_binary("ffprobe")
    if not ffprobe:
        raise RuntimeError("ffprobe not found (set FFPROBE_PATH or add to PATH)")
    proc = subprocess.run(
        [ffprobe, "-v", "error", "-print_format", "json",
         "-show_format", "-show_streams", path],
        capture_output=True, text=True, timeout=60,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {proc.stderr.strip()}")
    info = json.loads(proc.stdout)
    streams = info.get("streams", [])
    fmt = info.get("format", {})
    return {
        "duration": float(fmt.get("duration", 0.0)),
        "has_video": any(s.get("codec_type") == "video" for s in streams),
        "has_audio": any(s.get("codec_type") == "audio" for s in streams),
        "format_name": fmt.get("format_name", ""),
        "streams": streams,
    }


def is_audio_only(path: str) -> bool:
    return Path(path).suffix.lower() in AUDIO_EXTENSIONS


def build_accurate_cmd(
    ffmpeg: str,
    input_path: str,
    output_path: str,
    ranges: list[tuple[float, float]],
    has_video: bool,
    use_nvenc: bool,
    audio_fade: float = 0.0,
    overlay_filters: Optional[list[str]] = None,
) -> list[str]:
    """Single-pass re-encode: trim each kept range, concat, encode.

    `audio_fade` > 0 applies a micro fade-in/out (seconds) to each audio
    segment edge, the poor man's crossfade that removes clicks at cut points.
    `overlay_filters` (drawtext/drawbox snippets, virtual-time windowed) are
    chained onto the concatenated video before encoding.
    """
    if not ranges:
        raise ValueError("no kept ranges to export")
    parts: list[str] = []
    labels: list[str] = []
    for i, (s, e) in enumerate(ranges):
        if has_video:
            parts.append(f"[0:v]trim=start={s:.4f}:end={e:.4f},setpts=PTS-STARTPTS[v{i}]")
        afilters = f"atrim=start={s:.4f}:end={e:.4f},asetpts=PTS-STARTPTS"
        if audio_fade > 0:
            dur = e - s
            fade = min(audio_fade, dur / 2)
            afilters += (
                f",afade=t=in:st=0:d={fade:.4f}"
                f",afade=t=out:st={max(0.0, dur - fade):.4f}:d={fade:.4f}"
            )
        parts.append(f"[0:a]{afilters}[a{i}]")
        labels.append(f"[v{i}][a{i}]" if has_video else f"[a{i}]")
    n = len(ranges)
    if has_video:
        parts.append(f"{''.join(labels)}concat=n={n}:v=1:a=1[vcat][aout]")
        if overlay_filters:
            parts.append(f"[vcat]{','.join(overlay_filters)}[vout]")
        else:
            parts.append("[vcat]null[vout]")
        maps = ["-map", "[vout]", "-map", "[aout]"]
        vcodec = ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "19"] \
            if use_nvenc else ["-c:v", "libx264", "-preset", "medium", "-crf", "18"]
    else:
        parts.append(f"{''.join(labels)}concat=n={n}:v=0:a=1[aout]")
        maps = ["-map", "[aout]"]
        vcodec = []
    acodec = ["-c:a", "aac", "-b:a", "192k"]
    if Path(output_path).suffix.lower() in {".wav"}:
        acodec = ["-c:a", "pcm_s16le"]
    elif Path(output_path).suffix.lower() in {".mp3"}:
        acodec = ["-c:a", "libmp3lame", "-q:a", "2"]
    return [
        ffmpeg, "-hide_banner", "-y", "-i", input_path,
        "-filter_complex", ";".join(parts),
        *maps, *vcodec, *acodec,
        output_path,
    ]


def build_fast_segment_cmds(
    ffmpeg: str,
    input_path: str,
    ranges: list[tuple[float, float]],
    tmp_dir: str,
) -> tuple[list[list[str]], str]:
    """Stream-copy each range to a temp segment; returns (commands, concat list path)."""
    ext = Path(input_path).suffix or ".mp4"
    cmds = []
    listing = []
    for i, (s, e) in enumerate(ranges):
        seg = str(Path(tmp_dir) / f"seg{i:04d}{ext}")
        cmds.append([
            ffmpeg, "-hide_banner", "-y",
            "-ss", f"{s:.4f}", "-to", f"{e:.4f}", "-i", input_path,
            "-c", "copy", "-avoid_negative_ts", "make_zero", seg,
        ])
        # concat demuxer requires quote-escaped paths
        listing.append("file '" + seg.replace("'", "'\\''") + "'")
    list_path = str(Path(tmp_dir) / "concat.txt")
    Path(list_path).write_text("\n".join(listing), encoding="utf-8")
    return cmds, list_path


def export_ranges(
    input_path: str,
    output_path: str,
    ranges: list[tuple[float, float]],
    mode: str = "accurate",
    audio_fade: float = 0.02,
    overlay_filters: Optional[list[str]] = None,
    progress_cb: Optional[Callable[[float, str], None]] = None,
) -> dict:
    """Run the export; returns {output, mode, ranges} on success."""
    ffmpeg = find_binary("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg not found (set FFMPEG_PATH or add to PATH)")
    if not ranges:
        raise ValueError("nothing to export: all content is excluded")

    def report(p: float, stage: str) -> None:
        if progress_cb:
            progress_cb(p, stage)

    info = probe(input_path)
    report(0.05, "probed input")

    if mode == "fast" and overlay_filters:
        # Overlays require re-encoding; stream copy can't burn them in.
        mode = "accurate"

    if mode == "fast":
        with tempfile.TemporaryDirectory(prefix="vidstudio-export-") as tmp:
            cmds, list_path = build_fast_segment_cmds(ffmpeg, input_path, ranges, tmp)
            for i, cmd in enumerate(cmds):
                _run(cmd)
                report(0.05 + 0.8 * (i + 1) / len(cmds), f"cut segment {i + 1}/{len(cmds)}")
            _run([
                ffmpeg, "-hide_banner", "-y", "-f", "concat", "-safe", "0",
                "-i", list_path, "-c", "copy", output_path,
            ])
    else:
        has_video = info["has_video"] and not is_audio_only(output_path)
        cmd = build_accurate_cmd(
            ffmpeg, input_path, output_path, ranges,
            has_video=has_video,
            use_nvenc=nvenc_available(),
            audio_fade=audio_fade,
            overlay_filters=overlay_filters if has_video else None,
        )
        report(0.1, "encoding")
        _run(cmd, timeout=3600 * 6)

    report(1.0, "done")
    return {"output": output_path, "mode": mode, "ranges": len(ranges)}


def remux_recording(input_path: str, final_ext: str = "mp4") -> dict:
    """Rewrite a MediaRecorder capture into a seekable container.

    Chromium's MediaRecorder emits webm without duration/cues, so players
    show Infinity duration and can't seek. A stream-copy remux fixes the
    container; h264 recordings go into .mp4 (universal playback), everything
    else stays .webm. Falls back to keeping .webm if the mp4 remux fails
    (e.g. vp9 content asked for mp4).
    """
    ffmpeg = find_binary("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg not found (set FFMPEG_PATH or add to PATH)")
    src = Path(input_path)
    ext = final_ext.lstrip(".") or "mp4"

    def target(e: str) -> str:
        return str(src.with_suffix(f".{e}"))

    def cmd_for(out: str) -> list[str]:
        args = [ffmpeg, "-hide_banner", "-y", "-i", str(src), "-c", "copy"]
        if out.endswith(".mp4"):
            args += ["-movflags", "+faststart"]
        args.append(out)
        return args

    out = target(ext)
    if out == str(src):
        out = target(f"fixed.{ext}")
    try:
        _run(cmd_for(out), timeout=600)
    except RuntimeError:
        if ext == "mp4":  # codec not mp4-compatible; keep webm container
            out = target("fixed.webm")
            _run(cmd_for(out), timeout=600)
        else:
            raise
    src.unlink(missing_ok=True)
    return {"output": out}


def _run(cmd: list[str], timeout: int = 3600) -> None:
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if proc.returncode != 0:
        tail = "\n".join(proc.stderr.strip().splitlines()[-8:])
        raise RuntimeError(f"ffmpeg failed ({proc.returncode}):\n{tail}")
