from concurrent.futures import ThreadPoolExecutor
import os
import threading
import time
import uuid
from typing import Any, Callable


class JobManager:
    """Thread-safe bounded worker pool & job tracker for downloads, rendering, and uploads."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self.max_workers = max(1, min(8, int(os.environ.get("CREATORFORGE_WORKERS", "2"))))
        self._max_history = 200
        self._pool = ThreadPoolExecutor(max_workers=self.max_workers, thread_name_prefix="creatorforge-job")

    def active_counts(self) -> dict[str, int]:
        with self._lock:
            queued = sum(1 for j in self._jobs.values() if j["status"] == "queued")
            running = sum(1 for j in self._jobs.values() if j["status"] == "running")
            return {"queued": queued, "running": running, "active_total": queued + running}

    def create(self, kind: str, label: str) -> str:
        job_id = uuid.uuid4().hex[:10]
        with self._lock:
            if len(self._jobs) >= self._max_history:
                finished = sorted(
                    ((jid, j["updated_at"]) for jid, j in self._jobs.items() if j["status"] in ("done", "error")),
                    key=lambda x: x[1],
                )
                for jid, _ in finished[: len(self._jobs) - self._max_history + 25]:
                    self._jobs.pop(jid, None)
            self._jobs[job_id] = {
                "id": job_id,
                "kind": kind,
                "label": label,
                "status": "queued",
                "progress": 0,
                "message": "Queued",
                "result": None,
                "error": None,
                "created_at": time.time(),
                "updated_at": time.time(),
            }
        return job_id

    def update(self, job_id: str, *, status: str | None = None, progress: int | None = None, message: str | None = None, result: Any = None, error: str | None = None) -> None:
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return
            if status is not None:
                job["status"] = status
            if progress is not None:
                job["progress"] = max(0, min(100, int(progress)))
            if message is not None:
                job["message"] = message
            if result is not None:
                job["result"] = result
            if error is not None:
                job["error"] = error
            job["updated_at"] = time.time()

    def get(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            job = self._jobs.get(job_id)
            return dict(job) if job else None

    def list_recent(self, limit: int = 20) -> list[dict[str, Any]]:
        with self._lock:
            items = sorted(self._jobs.values(), key=lambda x: x["created_at"], reverse=True)
            return [dict(x) for x in items[:limit]]

    def run_async(self, job_id: str, fn: Callable[..., Any], *args: Any, **kwargs: Any) -> None:
        def _worker() -> None:
            try:
                self.update(job_id, status="running", progress=5, message="Starting...")
                res = fn(job_id, *args, **kwargs)
                self.update(job_id, status="done", progress=100, message="Completed", result=res)
            except Exception as exc:
                self.update(job_id, status="error", message=str(exc), error=str(exc))

        self._pool.submit(_worker)


jobs = JobManager()
