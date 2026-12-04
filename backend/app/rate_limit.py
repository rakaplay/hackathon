from collections import deque
from math import ceil
from time import monotonic

from starlette.responses import JSONResponse


class ApiRateLimit:
    """Sliding 60-second windows local to the server process."""

    def __init__(self, app):
        self.app = app
        self.requests = {}
        self.next_cleanup = 0

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "").rstrip("/")
        method = scope.get("method")
        if scope["type"] != "http" or not path.startswith("/api/") or method == "OPTIONS":
            await self.app(scope, receive, send)
            return

        now = monotonic()
        cutoff = now - 60
        if now >= self.next_cleanup:
            self.requests = {
                key: window for key, window in self.requests.items()
                if window and window[-1] > cutoff
            }
            self.next_cleanup = now + 60

        client = scope.get("client")
        ip = client[0] if client else "unknown"
        limits = [("all", 3000), (("ip", ip), 120)]
        if method == "POST":
            if path in {"/api/tickets", "/api/public/reports"}:
                limits.append((("submissions", ip), 5))
            elif path in {"/api/auth/login", "/api/auth/register", "/api/auth/me/password"}:
                limits.extend([(("auth", ip), 10), ("auth_all", 120)])

        retry_after = 0
        for key, limit in limits:
            window = self.requests.get(key)
            if window is None:
                continue
            while window and window[0] <= cutoff:
                window.popleft()
            if len(window) >= limit:
                retry_after = max(retry_after, ceil(window[0] - cutoff))

        if retry_after:
            response = JSONResponse(
                {"detail": f"Слишком много запросов. Повторите попытку через {retry_after} сек."},
                status_code=429,
                headers={"Retry-After": str(retry_after)},
            )
            await response(scope, receive, send)
            return

        for key, _ in limits:
            if key not in self.requests:
                self.requests[key] = deque()
            self.requests[key].append(now)

        await self.app(scope, receive, send)
