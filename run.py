import os
import threading
import time
import webbrowser

import uvicorn

HOST = os.environ.get("CREATORFORGE_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT") or os.environ.get("CREATORFORGE_PORT", "8765"))


def open_browser() -> None:
    time.sleep(1.2)
    webbrowser.open(f"http://127.0.0.1:{PORT}")


if __name__ == "__main__":
    os.environ["CREATORFORGE_PORT"] = str(PORT)
    if os.environ.get("NO_BROWSER") != "1":
        threading.Thread(target=open_browser, daemon=True).start()
    uvicorn.run("backend.server:app", host=HOST, port=PORT, log_level="info")
