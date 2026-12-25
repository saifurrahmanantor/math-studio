"""Who is asking, and how often they may ask."""
import time
from collections import defaultdict, deque
from functools import lru_cache

import jwt
from fastapi import HTTPException, Request
from starlette.concurrency import run_in_threadpool

from .config import Settings


@lru_cache
def _jwks(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{url.rstrip('/')}/auth/v1/.well-known/jwks.json", cache_keys=True, timeout=5)


def _verify(token: str, s: Settings) -> str:
    options = {"require": ["exp", "sub"]}
    if jwt.get_unverified_header(token).get("alg") == "HS256":
        secret = s.supabase_jwt_secret.get_secret_value()
        if not secret:
            raise jwt.InvalidTokenError("legacy tokens are not enabled")
        claims = jwt.decode(token, secret, algorithms=["HS256"], audience="authenticated", options=options)
    else:
        key = _jwks(s.supabase_url).get_signing_key_from_jwt(token)
        claims = jwt.decode(token, key.key, algorithms=["ES256", "RS256"], audience="authenticated", options=options)
    return claims["sub"]


async def caller(request: Request, s: Settings) -> str:
    """The signed-in user's id, or the network address when sign-in is optional."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if s.supabase_url and scheme.lower() == "bearer" and token:
        try:
            return "user:" + await run_in_threadpool(_verify, token, s)
        except jwt.PyJWTError:
            raise HTTPException(401, "Your sign-in has expired. Sign in again.") from None
    if s.require_auth:
        raise HTTPException(401, "Sign in to use the tutor.")
    return "ip:" + (request.client.host if request.client else "unknown")


class RateLimiter:
    """Sliding window kept in memory. With several server processes, each one counts separately."""

    def __init__(self) -> None:
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int, window: float, message: str) -> None:
        now = time.monotonic()
        if len(self.hits) > 10_000:
            self.hits = defaultdict(deque, {k: q for k, q in self.hits.items() if q and now - q[-1] < 86_400})
        q = self.hits[key]
        while q and now - q[0] >= window:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, message, headers={"Retry-After": str(int(window - (now - q[0])) + 1)})
        q.append(now)
