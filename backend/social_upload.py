import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any

import httpx
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

from .config import ACCOUNTS_DIR
from .jobs import jobs

YT_SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]
YT_SECRETS_FILE = ACCOUNTS_DIR / "youtube_client_secrets.json"
YT_TOKEN_FILE = ACCOUNTS_DIR / "youtube_token.json"
IG_CONFIG_FILE = ACCOUNTS_DIR / "instagram_account.json"
UPLOAD_HISTORY_FILE = ACCOUNTS_DIR / "upload_history.json"


def _acct_dir(ws: str = "default") -> Path:
    safe = re.sub(r"[^a-zA-Z0-9_-]", "", ws or "").strip() or "default"
    if safe == "default":
        return ACCOUNTS_DIR
    d = ACCOUNTS_DIR / f"ws_{safe}"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _acct_files(ws: str = "default") -> tuple[Path, Path, Path, Path]:
    d = _acct_dir(ws)
    return (
        d / "youtube_client_secrets.json",
        d / "youtube_token.json",
        d / "instagram_account.json",
        d / "upload_history.json",
    )


def _append_history(entry: dict[str, Any], ws: str = "default") -> None:
    _, _, _, hist_file = _acct_files(ws)
    items = get_upload_history(ws)
    items.insert(0, entry)
    hist_file.write_text(json.dumps(items[:40], indent=2), encoding="utf-8")


def get_upload_history(ws: str = "default") -> list[dict[str, Any]]:
    _, _, _, hist_file = _acct_files(ws)
    if not hist_file.exists():
        return []
    try:
        return json.loads(hist_file.read_text(encoding="utf-8"))
    except Exception:
        return []


def _load_yt_credentials(ws: str = "default") -> Credentials | None:
    _, yt_token, _, _ = _acct_files(ws)
    if not yt_token.exists():
        return None
    creds = Credentials.from_authorized_user_file(str(yt_token), YT_SCOPES)
    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        yt_token.write_text(creds.to_json(), encoding="utf-8")
    return creds if creds and creds.valid else None


def get_accounts_status(ws: str = "default") -> dict[str, Any]:
    yt_secrets, _, ig_cfg_file, _ = _acct_files(ws)
    yt_status: dict[str, Any] = {
        "connected": False,
        "has_secrets": yt_secrets.exists(),
        "channel_title": None,
        "channel_id": None,
        "subscribers": None,
    }
    try:
        creds = _load_yt_credentials(ws)
        if creds:
            yt = build("youtube", "v3", credentials=creds)
            resp = yt.channels().list(part="snippet,statistics", mine=True).execute()
            items = resp.get("items") or []
            if items:
                ch = items[0]
                yt_status.update({
                    "connected": True,
                    "channel_title": ch["snippet"]["title"],
                    "channel_id": ch["id"],
                    "subscribers": ch.get("statistics", {}).get("subscriberCount"),
                })
    except Exception as exc:
        yt_status["error"] = str(exc)

    ig_status: dict[str, Any] = {"connected": False, "username": None, "ig_user_id": None}
    if ig_cfg_file.exists():
        try:
            ig = json.loads(ig_cfg_file.read_text(encoding="utf-8"))
            if ig.get("ig_user_id") and ig.get("access_token"):
                ig_status.update({
                    "connected": True,
                    "username": ig.get("username"),
                    "ig_user_id": ig.get("ig_user_id"),
                })
        except Exception:
            pass

    return {"youtube": yt_status, "instagram": ig_status, "history": get_upload_history(ws)}


def save_youtube_secrets(secrets_json_text: str, ws: str = "default") -> None:
    yt_secrets, _, _, _ = _acct_files(ws)
    parsed = json.loads(secrets_json_text)
    if "installed" not in parsed and "web" not in parsed:
        raise ValueError("Invalid client_secrets.json: expected 'installed' or 'web' OAuth key.")
    yt_secrets.write_text(json.dumps(parsed, indent=2), encoding="utf-8")


def save_youtube_token(token_json_text: str, ws: str = "default") -> None:
    _, yt_token, _, _ = _acct_files(ws)
    parsed = json.loads(token_json_text)
    if not parsed.get("refresh_token") and not parsed.get("token"):
        raise ValueError("Invalid OAuth token JSON: expected 'refresh_token' or 'token'.")
    yt_token.write_text(json.dumps(parsed, indent=2), encoding="utf-8")


def connect_youtube_oauth_job(job_id: str, ws: str = "default") -> dict[str, Any]:
    yt_secrets, yt_token, _, _ = _acct_files(ws)
    if not yt_secrets.exists():
        raise RuntimeError("Upload your free Google Cloud OAuth client_secrets.json first.")
    if os.environ.get("CREATORFORGE_HOST") == "0.0.0.0" or (sys.platform != "win32" and not os.environ.get("DISPLAY")):
        raise RuntimeError("Headless/SaaS mode detected: authorize YouTube locally and upload youtube_token.json via /api/accounts/youtube/token.")
    jobs.update(job_id, progress=20, message="Opening browser for YouTube sign-in...")
    flow = InstalledAppFlow.from_client_secrets_file(str(yt_secrets), YT_SCOPES)
    creds = flow.run_local_server(port=0, prompt="consent")
    yt_token.write_text(creds.to_json(), encoding="utf-8")
    jobs.update(job_id, progress=85, message="Fetching channel details...")
    return get_accounts_status(ws)["youtube"]


def disconnect_youtube(ws: str = "default") -> None:
    _, yt_token, _, _ = _acct_files(ws)
    yt_token.unlink(missing_ok=True)


def connect_instagram(ig_user_id: str, access_token: str, ws: str = "default") -> dict[str, Any]:
    _, _, ig_cfg_file, _ = _acct_files(ws)
    ig_user_id = ig_user_id.strip()
    access_token = access_token.strip()
    if not ig_user_id or not access_token:
        raise ValueError("Both Instagram Business/Creator User ID and Access Token are required.")

    r = httpx.get(
        f"https://graph.facebook.com/v21.0/{ig_user_id}",
        params={"fields": "id,username,account_type", "access_token": access_token},
        timeout=15.0,
    )
    if r.status_code != 200:
        # Try graph.instagram.com for Instagram Login tokens
        r2 = httpx.get(
            f"https://graph.instagram.com/v21.0/{ig_user_id}",
            params={"fields": "id,username,account_type", "access_token": access_token},
            timeout=15.0,
        )
        if r2.status_code != 200:
            raise ValueError(f"Instagram verification failed: {r.text}")
        data = r2.json()
        api_base = "https://graph.instagram.com/v21.0"
    else:
        data = r.json()
        api_base = "https://graph.facebook.com/v21.0"

    record = {
        "ig_user_id": data.get("id", ig_user_id),
        "username": data.get("username", "instagram_user"),
        "account_type": data.get("account_type", "BUSINESS"),
        "access_token": access_token,
        "api_base": api_base,
    }
    ig_cfg_file.write_text(json.dumps(record, indent=2), encoding="utf-8")
    return {"connected": True, "username": record["username"], "ig_user_id": record["ig_user_id"]}


def disconnect_instagram(ws: str = "default") -> None:
    _, _, ig_cfg_file, _ = _acct_files(ws)
    ig_cfg_file.unlink(missing_ok=True)


def upload_youtube_job(
    job_id: str,
    *,
    video_path: Path,
    title: str,
    description: str = "",
    tags: list[str] | None = None,
    privacy: str = "private",
    is_short: bool = True,
    ws: str = "default",
) -> dict[str, Any]:
    creds = _load_yt_credentials(ws)
    if not creds:
        raise RuntimeError("YouTube account is not connected. Link it in Publish Hub first.")

    final_title = title.strip() or video_path.stem
    if is_short and "#shorts" not in final_title.lower() and "#shorts" not in description.lower():
        description = (description.strip() + "\n\n#Shorts").strip()

    jobs.update(job_id, progress=10, message="Initializing YouTube upload...")
    yt = build("youtube", "v3", credentials=creds)
    body = {
        "snippet": {
            "title": final_title[:100],
            "description": description[:5000],
            "tags": [t.strip() for t in (tags or []) if t.strip()][:20],
            "categoryId": "22",
        },
        "status": {
            "privacyStatus": privacy if privacy in ("public", "unlisted", "private") else "private",
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(str(video_path), chunksize=4 * 1024 * 1024, resumable=True, mimetype="video/mp4")
    request = yt.videos().insert(part="snippet,status", body=body, media_body=media)

    response = None
    while response is None:
        status, response = request.next_chunk()
        if status:
            pct = 15 + int(status.progress() * 80)
            jobs.update(job_id, progress=pct, message=f"Uploading to YouTube ({int(status.progress()*100)}%)...")

    vid_id = response["id"]
    url = f"https://youtube.com/shorts/{vid_id}" if is_short else f"https://www.youtube.com/watch?v={vid_id}"
    entry = {
        "platform": "youtube",
        "title": final_title,
        "url": url,
        "video_id": vid_id,
        "privacy": privacy,
        "timestamp": time.time(),
    }
    _append_history(entry, ws)
    return entry


def upload_instagram_job(
    job_id: str,
    *,
    video_path: Path,
    caption: str = "",
    ws: str = "default",
) -> dict[str, Any]:
    _, _, ig_cfg_file, _ = _acct_files(ws)
    if not ig_cfg_file.exists():
        raise RuntimeError("Instagram account is not connected. Link it in Publish Hub first.")
    cfg = json.loads(ig_cfg_file.read_text(encoding="utf-8"))
    ig_user_id = cfg["ig_user_id"]
    token = cfg["access_token"]
    api_base = cfg.get("api_base", "https://graph.facebook.com/v21.0")

    jobs.update(job_id, progress=12, message="Creating Instagram Reels upload session...")
    create_r = httpx.post(
        f"{api_base}/{ig_user_id}/media",
        data={
            "media_type": "REELS",
            "upload_type": "resumable",
            "caption": caption[:2200],
            "share_to_feed": "true",
            "access_token": token,
        },
        timeout=30.0,
    )
    if create_r.status_code != 200:
        raise RuntimeError(f"Instagram container creation failed: {create_r.text}")

    cdata = create_r.json()
    container_id = cdata["id"]
    upload_uri = cdata.get("uri") or f"https://rupload.facebook.com/ig-api-upload/v21.0/{container_id}"

    file_size = video_path.stat().st_size
    jobs.update(job_id, progress=35, message="Uploading video stream to Instagram...")
    with video_path.open("rb") as vf:
        up_r = httpx.post(
            upload_uri,
            headers={
                "Authorization": f"OAuth {token}",
                "offset": "0",
                "file_size": str(file_size),
            },
            content=vf,
            timeout=180.0,
        )
    if up_r.status_code not in (200, 201):
        raise RuntimeError(f"Instagram binary upload failed: {up_r.text}")

    # Poll until Instagram finishes processing the Reel
    jobs.update(job_id, progress=70, message="Processing Reel on Instagram...")
    finished = False
    for _ in range(30):
        st_r = httpx.get(
            f"{api_base}/{container_id}",
            params={"fields": "status_code,status", "access_token": token},
            timeout=15.0,
        )
        if st_r.status_code == 200:
            code = st_r.json().get("status_code")
            if code == "FINISHED":
                finished = True
                break
            if code == "ERROR":
                raise RuntimeError(f"Instagram processing error: {st_r.text}")
        time.sleep(3)
    if not finished:
        raise RuntimeError("Instagram Reel processing timed out before publish step.")

    jobs.update(job_id, progress=90, message="Publishing Reel...")
    pub_r = httpx.post(
        f"{api_base}/{ig_user_id}/media_publish",
        data={"creation_id": container_id, "access_token": token},
        timeout=30.0,
    )
    if pub_r.status_code != 200:
        raise RuntimeError(f"Instagram publish failed: {pub_r.text}")

    media_id = pub_r.json().get("id")
    entry = {
        "platform": "instagram",
        "title": caption[:60] or video_path.stem,
        "url": f"https://www.instagram.com/{cfg.get('username', '')}/",
        "video_id": media_id,
        "privacy": "public",
        "timestamp": time.time(),
    }
    _append_history(entry, ws)
    return entry
