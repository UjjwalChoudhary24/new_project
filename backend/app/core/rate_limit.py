"""Lightweight sliding-window in-memory rate limiter (single-instance).

Replace backing store with Redis when horizontally scaling multiple backend replicas.
"""

import time
from collections import defaultdict, deque

from fastapi import status

from app.core.exceptions import AppError


class SlidingWindowRateLimiter:
    def __init__(self, *, max_requests: int = 20, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise AppError(
                "Too many requests. Please slow down and try again shortly.",
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                code="rate_limit_exceeded",
            )
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
