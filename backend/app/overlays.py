"""Scene-layer overlays for export: text (drawtext) and shape (drawbox)
filters applied after the concat, windowed by *virtual* (post-edit) time via
enable='between(t,start,end)'. Rects and font sizes are fractional (0..1 of
the output frame) so they match the DOM preview at any resolution.

Image layers are not burned in yet — they require per-image inputs and
overlay chains; text + shape cover the shipped layouts (title card, lower
third, headline).
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

# Preferred font files, first hit wins. Overridable via DRAWTEXT_FONT.
FONT_CANDIDATES = [
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


@dataclass
class Overlay:
    kind: str  # text | shape
    start: float  # virtual seconds
    end: float
    x: float  # fractional rect
    y: float
    w: float
    h: float
    z: int = 0
    text: str = ""
    font_size: float = 0.05  # fraction of frame height
    color: str = "#ffffff"
    align: str = "center"  # left | center | right
    bold: bool = False
    opacity: float = 1.0

    @staticmethod
    def from_dict(d: dict) -> "Overlay":
        return Overlay(
            kind=d["kind"],
            start=float(d["start"]),
            end=float(d["end"]),
            x=float(d["x"]),
            y=float(d["y"]),
            w=float(d["w"]),
            h=float(d["h"]),
            z=int(d.get("z", 0)),
            text=d.get("text", ""),
            font_size=float(d.get("font_size", 0.05)),
            color=d.get("color", "#ffffff"),
            align=d.get("align", "center"),
            bold=bool(d.get("bold", False)),
            opacity=float(d.get("opacity", 1.0)),
        )


def find_font(bold: bool = False) -> Optional[str]:
    env = os.environ.get("DRAWTEXT_FONT")
    if env and Path(env).exists():
        return env
    candidates = FONT_CANDIDATES if bold else [c for c in FONT_CANDIDATES if "bd" not in c and "Bold" not in c] + FONT_CANDIDATES
    for c in candidates:
        if Path(c).exists():
            return c
    return None


def escape_drawtext(text: str) -> str:
    """Escape for a drawtext text= value inside a single-quoted filter arg."""
    out = text.replace("\\", "\\\\")
    out = out.replace("'", r"\\\'")
    for ch in (":", "%", ","):
        out = out.replace(ch, f"\\{ch}")
    return out


def ffmpeg_color(color: str, opacity: float = 1.0) -> str:
    c = color.strip()
    if re.fullmatch(r"#[0-9a-fA-F]{6}", c):
        c = "0x" + c[1:]
    if opacity < 1.0:
        c = f"{c}@{max(0.0, min(1.0, opacity)):.2f}"
    return c


def _text_filter(o: Overlay) -> str:
    size = f"h*{o.font_size:.4f}"
    if o.align == "left":
        x = f"w*{o.x:.4f}"
    elif o.align == "right":
        x = f"w*{o.x + o.w:.4f}-text_w"
    else:
        x = f"w*{o.x:.4f}+(w*{o.w:.4f}-text_w)/2"
    y = f"h*{o.y:.4f}+(h*{o.h:.4f}-text_h)/2"
    parts = [
        f"drawtext=text='{escape_drawtext(o.text)}'",
        f"x={x}",
        f"y={y}",
        f"fontsize={size}",
        f"fontcolor={ffmpeg_color(o.color, o.opacity)}",
        f"enable='between(t,{o.start:.3f},{o.end:.3f})'",
    ]
    font = find_font(o.bold)
    if font:
        parts.append(f"fontfile='{font}'")
    return ":".join(parts)


def _shape_filter(o: Overlay) -> str:
    return (
        f"drawbox=x=iw*{o.x:.4f}:y=ih*{o.y:.4f}"
        f":w=iw*{o.w:.4f}:h=ih*{o.h:.4f}"
        f":color={ffmpeg_color(o.color, o.opacity)}:t=fill"
        f":enable='between(t,{o.start:.3f},{o.end:.3f})'"
    )


def build_overlay_filters(overlays: list[Overlay]) -> list[str]:
    """Filter snippets in paint order (z ascending, shapes under text)."""
    supported = [o for o in overlays if o.kind in ("text", "shape") and o.end > o.start]
    ordered = sorted(supported, key=lambda o: (o.z, 0 if o.kind == "shape" else 1))
    out = []
    for o in ordered:
        if o.kind == "text":
            if o.text.strip():
                out.append(_text_filter(o))
        else:
            out.append(_shape_filter(o))
    return out
