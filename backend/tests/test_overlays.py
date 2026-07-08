from app.media import build_accurate_cmd
from app.overlays import (
    Overlay,
    build_overlay_filters,
    escape_drawtext,
    ffmpeg_color,
)


def text_overlay(**kw) -> Overlay:
    base = dict(kind="text", start=1.0, end=4.0, x=0.1, y=0.35, w=0.8, h=0.18,
                text="Hello", font_size=0.1)
    base.update(kw)
    return Overlay(**base)


def shape_overlay(**kw) -> Overlay:
    base = dict(kind="shape", start=1.0, end=4.0, x=0.0, y=0.0, w=1.0, h=1.0,
                color="#101014", opacity=0.85)
    base.update(kw)
    return Overlay(**base)


class TestEscaping:
    def test_drawtext_escapes_specials(self):
        assert escape_drawtext("a:b") == r"a\:b"
        assert escape_drawtext("50%") == r"50\%"
        assert "\\\\" in escape_drawtext("a\\b")

    def test_color_hex_and_opacity(self):
        assert ffmpeg_color("#ffffff") == "0xffffff"
        assert ffmpeg_color("#101014", 0.85) == "0x101014@0.85"
        assert ffmpeg_color("white") == "white"


class TestFilterConstruction:
    def test_text_filter_windowed_by_virtual_time(self):
        (f,) = build_overlay_filters([text_overlay()])
        assert f.startswith("drawtext=text='Hello'")
        assert "enable='between(t,1.000,4.000)'" in f
        assert "fontsize=h*0.1000" in f

    def test_center_align_expression(self):
        (f,) = build_overlay_filters([text_overlay(align="center")])
        assert "(w*0.8000-text_w)/2" in f

    def test_left_and_right_align(self):
        (left,) = build_overlay_filters([text_overlay(align="left")])
        assert "x=w*0.1000:" in left
        (right,) = build_overlay_filters([text_overlay(align="right")])
        assert "-text_w" in right

    def test_shape_filter(self):
        (f,) = build_overlay_filters([shape_overlay()])
        assert f.startswith("drawbox=")
        assert "color=0x101014@0.85" in f
        assert "t=fill" in f

    def test_paint_order_shapes_under_text(self):
        filters = build_overlay_filters([text_overlay(z=1), shape_overlay(z=0)])
        assert filters[0].startswith("drawbox")
        assert filters[1].startswith("drawtext")

    def test_empty_text_and_unsupported_kinds_skipped(self):
        filters = build_overlay_filters([
            text_overlay(text="   "),
            Overlay(kind="image", start=0, end=1, x=0, y=0, w=1, h=1),
        ])
        assert filters == []


class TestExportCommandWithOverlays:
    def test_overlays_chained_after_concat(self):
        filters = build_overlay_filters([shape_overlay(), text_overlay(z=1)])
        cmd = build_accurate_cmd(
            "ffmpeg", "in.mp4", "out.mp4", [(0.0, 2.0), (3.0, 5.0)],
            has_video=True, use_nvenc=False, overlay_filters=filters,
        )
        fc = cmd[cmd.index("-filter_complex") + 1]
        assert "concat=n=2:v=1:a=1[vcat]" in fc
        assert "[vcat]drawbox=" in fc
        assert "drawtext=" in fc
        assert "[vout]" in fc

    def test_no_overlays_uses_null_passthrough(self):
        cmd = build_accurate_cmd(
            "ffmpeg", "in.mp4", "out.mp4", [(0.0, 2.0)],
            has_video=True, use_nvenc=False,
        )
        fc = cmd[cmd.index("-filter_complex") + 1]
        assert "[vcat]null[vout]" in fc
