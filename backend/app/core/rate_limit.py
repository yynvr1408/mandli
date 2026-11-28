from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict

from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Lightweight in-memory per-IP rate limiter protecting optional cloud voice endpoints."""

    def __init__(self, max_requests: int = 30, window_seconds: int = 60) -> None:
        self.max_requests = max(1, max_requests)
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Too many voice API requests. Please wait a minute or use browser fallback.",
                    },
                )
            q.append(now)


voice_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)


def enforce_voice_rate_limit(request: Request, max_per_min: int) -> None:
    voice_rate_limiter.max_requests = max(1, max_per_min)
    client_ip = request.client.host if request.client else "unknown"
    voice_rate_limiter.check(client_ip)
