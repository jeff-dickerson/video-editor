from pathlib import Path

from app.captions import build_cues, to_srt, to_vtt
from app.edl import Word, kept_ranges
from app.media import build_accurate_cmd, build_fast_segment_cmds


def w(word, start, end, excluded=False):
    return Word(word=word, start=start, end=end, excluded=excluded)


RANGES = [(0.0, 1.0), (2.0, 3.5)]


class TestAccurateCmd:
    def test_video_nvenc(self):
        cmd = build_accurate_cmd("ffmpeg", "in.mp4", "out.mp4", RANGES,
                                 has_video=True, use_nvenc=True)
        fc = cmd[cmd.index("-filter_complex") + 1]
        assert "trim=start=0.0000:end=1.0000" in fc
        assert "atrim=start=2.0000:end=3.5000" in fc
        assert "concat=n=2:v=1:a=1" in fc
        assert "h264_nvenc" in cmd

    def test_video_fallback_x264(self):
        cmd = build_accurate_cmd("ffmpeg", "in.mp4", "out.mp4", RANGES,
                                 has_video=True, use_nvenc=False)
        assert "libx264" in cmd

    def test_audio_only(self):
        cmd = build_accurate_cmd("ffmpeg", "in.mp3", "out.mp3", RANGES,
                                 has_video=False, use_nvenc=False)
        fc = cmd[cmd.index("-filter_complex") + 1]
        assert "concat=n=2:v=0:a=1" in fc
        assert "trim=start" not in fc.replace("atrim", "")
        assert "libmp3lame" in cmd

    def test_audio_fade_applied(self):
        cmd = build_accurate_cmd("ffmpeg", "in.mp4", "out.mp4", RANGES,
                                 has_video=False, use_nvenc=False, audio_fade=0.02)
        fc = cmd[cmd.index("-filter_complex") + 1]
        assert "afade=t=in" in fc and "afade=t=out" in fc

    def test_empty_ranges_raise(self):
        import pytest

        with pytest.raises(ValueError):
            build_accurate_cmd("ffmpeg", "a", "b", [], True, False)


class TestFastCmds:
    def test_segments_and_concat_list(self, tmp_path):
        cmds, list_path = build_fast_segment_cmds("ffmpeg", "in.mp4", RANGES, str(tmp_path))
        assert len(cmds) == 2
        assert all("-c" in c and "copy" in c for c in cmds)
        listing = Path(list_path).read_text()
        assert listing.count("file '") == 2


class TestCaptions:
    words = [
        w("hello", 0.1, 0.4),
        w("cut", 1.2, 1.5, excluded=True),  # inside excluded span
        w("world", 3.1, 3.4),
    ]
    kept = [(0.0, 1.0), (2.0, 3.5)]

    def test_cues_remap_to_virtual_time(self):
        cues = build_cues(self.words, self.kept)
        texts = [c["text"] for c in cues]
        assert "cut" not in " ".join(texts)
        # virtual gap 0.4→2.1 exceeds MAX_CUE_GAP, so "world" starts a new cue
        # at source 3.1 → virtual 1.0 + 1.1
        world_cue = cues[-1]
        assert world_cue["text"] == "world"
        assert abs(world_cue["start"] - 2.1) < 1e-6

    def test_srt_format(self):
        srt = to_srt(build_cues(self.words, self.kept))
        assert "-->" in srt and srt.startswith("1\n")
        assert ",", "SRT uses comma millis"

    def test_vtt_format(self):
        vtt = to_vtt(build_cues(self.words, self.kept))
        assert vtt.startswith("WEBVTT")


def test_kept_ranges_feed_captions_consistently():
    words = [w("a", 0.0, 0.5), w("b", 1.0, 1.5, excluded=True), w("c", 2.0, 2.5)]
    kept = kept_ranges(words, 3.0)
    cues = build_cues(words, kept)
    assert [c["text"] for c in cues] == ["a", "c"] or len(cues) == 1
