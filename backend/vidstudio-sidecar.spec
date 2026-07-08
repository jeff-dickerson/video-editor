# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec for the sidecar. Build on Windows (with the GPU venv
# active if you want ASR bundled — expect a multi-GB output with torch):
#
#   cd backend
#   pip install pyinstaller
#   pyinstaller vidstudio-sidecar.spec
#
# Output: dist/sidecar/vidstudio-sidecar.exe — matched by SidecarManager's
# packaged path (resources/sidecar/vidstudio-sidecar.exe) via the
# electron-forge packagerConfig.extraResource entry "./backend/dist/sidecar".
#
# Tip: for a slim installer, build from a CPU-only venv (requirements.txt)
# and let users install the GPU stack separately (backend/README.md); the
# sidecar falls back gracefully when whisperx/faster-whisper are absent.

import os

from PyInstaller.utils.hooks import collect_submodules

hiddenimports = [
    *collect_submodules("uvicorn"),
    "app",
    "app.main",
]

# Bundle ffmpeg/ffprobe if they were dropped into backend/bin/.
datas = [("bin", "bin")] if os.path.isdir("bin") else []

a = Analysis(
    ["run_sidecar.py"],
    pathex=["."],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    runtime_hooks=[],
    excludes=["tkinter", "matplotlib", "PIL.ImageTk"],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="vidstudio-sidecar",
    debug=False,
    strip=False,
    upx=False,
    console=True,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="sidecar",
)
