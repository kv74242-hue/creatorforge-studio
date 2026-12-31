from pathlib import Path
import os
import shutil

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
CLIPS_DIR = DATA_DIR / "clips"
ANIMATIONS_DIR = DATA_DIR / "animations"
CAPTIONED_DIR = DATA_DIR / "captioned"
ACCOUNTS_DIR = DATA_DIR / "accounts"
TEMP_DIR = DATA_DIR / "temp"
ASSETS_DIR = BASE_DIR / "assets"
SFX_DIR = ASSETS_DIR / "sfx"
MUSIC_DIR = ASSETS_DIR / "music"
STATIC_DIR = BASE_DIR / "static"

for d in (
    UPLOADS_DIR,
    CLIPS_DIR,
    ANIMATIONS_DIR,
    CAPTIONED_DIR,
    ACCOUNTS_DIR,
    TEMP_DIR,
    SFX_DIR,
    MUSIC_DIR,
    STATIC_DIR,
):
    d.mkdir(parents=True, exist_ok=True)


def find_browser_executable() -> str | None:
    """Locate Chromium/Chrome/Edge across Windows and Linux/Docker environments."""
    env_bin = os.environ.get("CHROME_BIN") or os.environ.get("CHROMIUM_BIN")
    if env_bin and Path(env_bin).exists():
        return env_bin
    candidates = [
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        Path("/usr/bin/google-chrome"),
        Path("/usr/bin/chromium"),
        Path("/usr/bin/chromium-browser"),
    ]
    for p in candidates:
        if p.exists():
            return str(p)
    cache_shell = Path.home() / ".cache" / "hyperframes" / "chrome" / "chrome-headless-shell"
    if cache_shell.exists():
        for exe in cache_shell.rglob("chrome-headless-shell*"):
            if exe.is_file():
                return str(exe)
    for name in ("google-chrome", "chromium", "chromium-browser", "chrome", "msedge"):
        found = shutil.which(name)
        if found:
            return found
    return None


def find_ffmpeg() -> str:
    return shutil.which("ffmpeg") or "ffmpeg"


def find_ffprobe() -> str:
    return shutil.which("ffprobe") or "ffprobe"
