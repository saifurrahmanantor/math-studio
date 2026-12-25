"""Exact algebra. Every job runs in its own process, which is killed when it takes too long."""
import multiprocessing as mp
import resource
from typing import Literal

import sympy as sp

from .parser import ParseError, parse, symbol

Op = Literal["diff", "series", "integrate", "solve", "limit", "factor", "expand", "simplify"]
MEMORY_LIMIT = 1024**3


class AlgebraError(Exception):
    """A message that can be shown to the user."""


def _text(e: sp.Expr) -> str:
    return str(e).replace("**", "^").replace("log", "ln").replace("Abs", "abs").replace("E", "e")


def run(op: Op, text: str, at: float = 0.0, order: int = 1) -> dict[str, str]:
    """Do one job in this process. Call run_limited for anything that comes from the network."""
    f, x = parse(text), symbol("x")
    if op == "solve":
        found = sp.solveset(f, x, sp.S.Reals)
        if isinstance(found, sp.ConditionSet) or found.has(sp.ConditionSet):
            raise AlgebraError("No exact solution was found. The root-finding tools can give a numeric one.")
        return {"tex": "x \\in " + sp.latex(found, ln_notation=True) if found is not sp.S.EmptySet else "\\text{no real solution}",
                "text": str(found)}
    if op == "integrate":
        out = sp.integrate(f, x)
        if out.has(sp.Integral):
            raise AlgebraError("No antiderivative in standard functions was found.")
        # Never return an unchecked antiderivative.
        gap = sp.diff(out, x) - f
        if sp.simplify(gap) != 0 and not _vanishes(gap, x):
            raise AlgebraError("The result could not be verified, so it is not shown.")
        return {"tex": sp.latex(out, ln_notation=True) + " + C", "text": _text(out)}
    point = sp.nsimplify(at, rational=True)
    if op == "limit":
        left, right = sp.limit(f, x, point, "-"), sp.limit(f, x, point, "+")
        if left != right:
            return {"tex": f"\\text{{none: the left gives }}{sp.latex(left)}\\text{{, the right gives }}{sp.latex(right)}", "text": "does not exist"}
        out = left
    elif op == "diff":
        out = sp.simplify(sp.diff(f, x, order))
    elif op == "series":
        out = sp.series(f, x, point, order + 1).removeO()
    else:
        out = {"factor": sp.factor, "expand": sp.expand, "simplify": sp.simplify}[op](f)
    return {"tex": sp.latex(out, ln_notation=True), "text": _text(out)}


def _vanishes(gap: sp.Expr, x: sp.Symbol) -> bool:
    values = []
    for p in (0.37, 1.13, 2.71, -0.59, -1.83):
        v = sp.N(gap.subs({s: (p if s == x else 1.3) for s in gap.free_symbols}))
        if v.is_real and v.is_finite:
            values.append(abs(v))
    return bool(values) and max(values) < 1e-9


def _job(conn, args) -> None:
    resource.setrlimit(resource.RLIMIT_AS, (MEMORY_LIMIT, MEMORY_LIMIT))
    try:
        conn.send(("ok", run(*args)))
    except (ParseError, AlgebraError) as e:
        conn.send(("error", str(e)))
    except Exception:  # SymPy raises many types; none of them should reach the user
        conn.send(("error", "SymPy could not finish this one."))


_ctx = mp.get_context("forkserver")
_ctx.set_forkserver_preload(["app.algebra"])


def run_limited(op: Op, text: str, at: float, order: int, timeout: float) -> dict[str, str]:
    """Run one job with a time and memory limit. Blocks, so call it from a worker thread."""
    here, there = _ctx.Pipe(duplex=False)
    p = _ctx.Process(target=_job, args=(there, (op, text, at, order)), daemon=True)
    p.start()
    there.close()
    try:
        if not here.poll(timeout):
            raise AlgebraError("This one takes too long to solve exactly.")
        status, value = here.recv()
    except EOFError:
        raise AlgebraError("This one needs too much memory.") from None
    finally:
        here.close()
        p.kill()
        p.join()
    if status == "error":
        raise AlgebraError(value)
    return value
