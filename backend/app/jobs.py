"""Minimal in-process job store for long-running work (transcribe, export).

The Electron main process polls GET /jobs/{id}; jobs run on daemon threads so
one slow export never blocks the event loop or another request.
"""

from __future__ import annotations

import threading
import traceback
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable, Optional


@dataclass
class Job:
    id: str
    kind: str
    status: str = "queued"  # queued | running | done | error | cancelled
    progress: float = 0.0
    stage: str = ""
    result: Any = None
    error: Optional[str] = None
    cancel_event: threading.Event = field(default_factory=threading.Event)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "kind": self.kind,
            "status": self.status,
            "progress": round(self.progress, 4),
            "stage": self.stage,
            "result": self.result,
            "error": self.error,
        }


class JobManager:
    def __init__(self, max_finished: int = 50) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()
        self._max_finished = max_finished

    def submit(self, kind: str, fn: Callable[[Job], Any]) -> Job:
        job = Job(id=uuid.uuid4().hex, kind=kind)
        with self._lock:
            self._prune()
            self._jobs[job.id] = job

        def runner() -> None:
            job.status = "running"
            try:
                job.result = fn(job)
                job.status = "cancelled" if job.cancel_event.is_set() else "done"
                job.progress = 1.0
            except Exception as e:  # surfaced to the client via /jobs/{id}
                job.status = "error"
                job.error = f"{e}"
                traceback.print_exc()

        threading.Thread(target=runner, daemon=True, name=f"job-{kind}-{job.id[:8]}").start()
        return job

    def get(self, job_id: str) -> Optional[Job]:
        with self._lock:
            return self._jobs.get(job_id)

    def cancel(self, job_id: str) -> bool:
        job = self.get(job_id)
        if job and job.status in ("queued", "running"):
            job.cancel_event.set()
            return True
        return False

    def _prune(self) -> None:
        finished = [j for j in self._jobs.values() if j.status in ("done", "error", "cancelled")]
        for j in finished[: max(0, len(finished) - self._max_finished)]:
            self._jobs.pop(j.id, None)


manager = JobManager()
