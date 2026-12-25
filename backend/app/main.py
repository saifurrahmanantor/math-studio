"""FastAPI service for the Mathematical Visualization Studio: AI tutor and exact algebra."""
import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import openai
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import algebra, tutor
from .config import Settings, get_settings
from .security import RateLimiter, caller

MAX_BODY = 200_000


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    s = get_settings()
    key = s.openai_api_key.get_secret_value()
    app.state.openai = openai.AsyncOpenAI(api_key=key, timeout=90, max_retries=1) if key else None
    app.state.limits = RateLimiter()
    app.state.slots = asyncio.Semaphore(s.compute_workers)
    yield
    if app.state.openai:
        await app.state.openai.close()


app = FastAPI(title="Mathematical Visualization Studio API", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def limit_body(request: Request, call_next):
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdigit():
            return JSONResponse({"detail": "Content-Length is required."}, 411)
        if int(size) > MAX_BODY:
            return JSONResponse({"detail": "That request is too large."}, 413)
    return await call_next(request)


# Added last, so it wraps everything above and error answers also carry CORS headers.
app.add_middleware(CORSMiddleware, allow_origins=get_settings().origins, allow_methods=["GET", "POST"],
                   allow_headers=["Authorization", "Content-Type"], max_age=3600)


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, e: RequestValidationError) -> JSONResponse:
    """One readable sentence, because the app shows `detail` to the user."""
    first = e.errors()[0]
    where = ".".join(str(p) for p in first["loc"][1:])
    return JSONResponse({"detail": f"{where}: {first['msg']}" if where else first["msg"].removeprefix("Value error, ")}, 422)


@app.get("/health")
async def health(request: Request) -> dict[str, bool]:
    return {"ok": True, "tutor": request.app.state.openai is not None}


@app.post("/api/tutor")
async def ask(body: tutor.TutorRequest, request: Request, s: Settings = Depends(get_settings)) -> StreamingResponse:
    client = request.app.state.openai
    if client is None:
        raise HTTPException(503, "The AI tutor is not connected on this server.")
    who, limits = await caller(request, s), request.app.state.limits
    limits.check(f"tutor:{who}", s.tutor_per_minute, 60, "Too many questions at once. Wait a minute and try again.")
    limits.check("tutor:all", s.tutor_per_day, 86_400, "The tutor has reached its limit for today.")
    return StreamingResponse(tutor.answer(client, body, s), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


class ComputeRequest(BaseModel):
    op: algebra.Op
    expr: str = Field(min_length=1, max_length=300)
    at: float = Field(default=0, ge=-1e6, le=1e6, allow_inf_nan=False)
    order: int = Field(default=1, ge=1, le=15)


@app.post("/api/compute")
async def compute(body: ComputeRequest, request: Request, s: Settings = Depends(get_settings)) -> dict[str, str]:
    who = request.client.host if request.client else "unknown"
    request.app.state.limits.check(f"compute:{who}", s.compute_per_minute, 60, "Too many requests. Wait a minute and try again.")
    async with request.app.state.slots:
        try:
            return await run_in_threadpool(algebra.run_limited, body.op, body.expr, body.at, body.order, s.compute_timeout)
        except algebra.AlgebraError as e:
            raise HTTPException(422, str(e)) from None
