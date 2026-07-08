from pathlib import Path
from unittest import mock

import pytest

from app import media
from app.media import remux_recording


def test_remux_h264_to_mp4(tmp_path):
    src = tmp_path / "Screen 2026-07-07.webm"
    src.write_bytes(b"fake")
    ran = []

    def fake_run(cmd, timeout=3600):
        ran.append(cmd)
        Path(cmd[-1]).write_bytes(b"out")

    with mock.patch.object(media, "find_binary", return_value="ffmpeg"), \
         mock.patch.object(media, "_run", side_effect=fake_run):
        result = remux_recording(str(src), "mp4")

    assert result["output"].endswith(".mp4")
    assert not src.exists(), "raw recording is replaced"
    cmd = ran[0]
    assert "-c" in cmd and "copy" in cmd, "remux must not re-encode"
    assert "+faststart" in cmd, "mp4 gets faststart for instant playback"


def test_remux_falls_back_to_webm_when_mp4_fails(tmp_path):
    src = tmp_path / "clip.webm"
    src.write_bytes(b"fake")
    calls = []

    def fake_run(cmd, timeout=3600):
        calls.append(cmd)
        if cmd[-1].endswith(".mp4"):
            raise RuntimeError("vp9 in mp4 not supported")
        Path(cmd[-1]).write_bytes(b"out")

    with mock.patch.object(media, "find_binary", return_value="ffmpeg"), \
         mock.patch.object(media, "_run", side_effect=fake_run):
        result = remux_recording(str(src), "mp4")

    assert result["output"].endswith(".webm")
    assert len(calls) == 2


def test_remux_same_extension_gets_distinct_name(tmp_path):
    src = tmp_path / "audio.webm"
    src.write_bytes(b"fake")

    def fake_run(cmd, timeout=3600):
        Path(cmd[-1]).write_bytes(b"out")

    with mock.patch.object(media, "find_binary", return_value="ffmpeg"), \
         mock.patch.object(media, "_run", side_effect=fake_run):
        result = remux_recording(str(src), "webm")

    assert result["output"] != str(src)
    assert result["output"].endswith(".webm")


def test_remux_requires_ffmpeg(tmp_path):
    src = tmp_path / "x.webm"
    src.write_bytes(b"fake")
    with mock.patch.object(media, "find_binary", return_value=None):
        with pytest.raises(RuntimeError, match="ffmpeg not found"):
            remux_recording(str(src))
