import time

import pytest
import sympy as sp

from app.algebra import AlgebraError, run, run_limited
from app.parser import ParseError, parse, symbol

x = symbol("x")


@pytest.mark.parametrize("text,expected", [
    ("2x^2 - 3x + 1", 2 * x**2 - 3 * x + 1), ("-x^2", -(x**2)), ("2^-x", 2**-x), ("x^2^3", x**8),
    ("(x+1)(x-1)", (x + 1) * (x - 1)), ("sin(x)cos(x)", sp.sin(x) * sp.cos(x)), ("1/2x", x / 2),
    ("e^(2x)", sp.exp(2 * x)), ("0.1x", x / 10), ("sqrt(x^2)", sp.Abs(x)),
])
def test_parse(text, expected):
    assert sp.simplify(parse(text) - expected) == 0


@pytest.mark.parametrize("text", [
    "", "x+", "(x", "x)", "__import__('os')", "x.__class__", "lambda", "exec(x)", "x[0]", "x;x", "sin", "9^9^9", "1/0", "(" * 200 + "x" + ")" * 200, "x" * 301,
])
def test_parse_rejects(text):
    with pytest.raises(ParseError):
        parse(text)


def test_operations():
    assert run("diff", "x^3", order=2)["text"] == "6*x"
    assert run("integrate", "x^2")["text"] == "x^3/3"
    assert run("integrate", "x^2")["tex"].endswith("+ C")
    assert run("limit", "sin(x)/x")["text"] == "1"
    assert run("limit", "1/x")["text"] == "does not exist"
    assert run("factor", "x^2 - 5x + 6")["text"] == "(x - 3)*(x - 2)"
    assert run("solve", "x^2 - 4")["text"] == "{-2, 2}"
    assert "no real" in run("solve", "x^2 + 1")["tex"]
    assert run("series", "exp(x)", order=2)["text"] == "x^2/2 + x + 1"


def test_no_elementary_antiderivative():
    with pytest.raises(AlgebraError):
        run("integrate", "sin(x)^x")


def test_limited_answers_and_stops():
    assert run_limited("diff", "x^2", 0, 1, 20)["text"] == "2*x"
    with pytest.raises(AlgebraError, match="not a function"):
        run_limited("diff", "foo(x)", 0, 1, 20)
    t = time.monotonic()
    with pytest.raises(AlgebraError, match="too long"):
        run_limited("integrate", "sin(x)^7/(x^3+x+1)^2*exp(x^2)*ln(x+cos(x))", 0, 1, 0.5)
    assert time.monotonic() - t < 5
