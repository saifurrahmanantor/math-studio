"""A small, strict parser from maths text to SymPy.

SymPy's own parse_expr and sympify call eval, so they must never see text from
the network. This parser knows only numbers, one-letter names, a fixed list of
functions and + - * / ^. Everything else is an error.
"""
import re

import sympy as sp

MAX_LENGTH = 300
MAX_DEPTH = 40

FUNCTIONS = {
    "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "sec": sp.sec, "csc": sp.csc, "cot": sp.cot,
    "asin": sp.asin, "acos": sp.acos, "atan": sp.atan, "arcsin": sp.asin, "arccos": sp.acos, "arctan": sp.atan,
    "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh, "exp": sp.exp, "ln": sp.log, "log": sp.log,
    "log10": lambda x: sp.log(x, 10), "log2": lambda x: sp.log(x, 2),
    "sqrt": sp.sqrt, "cbrt": sp.cbrt, "abs": sp.Abs, "sign": sp.sign, "erf": sp.erf, "gamma": sp.gamma,
}
CONSTANTS = {"pi": sp.pi, "e": sp.E, "tau": 2 * sp.pi}
TOKEN = re.compile(r"\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z][A-Za-z0-9]*)|(\*\*|[-+*/^()]))")


class ParseError(ValueError):
    """The text is not an expression this service accepts."""


def symbol(name: str) -> sp.Symbol:
    # Real variables let SymPy simplify things like sqrt(x^2) to |x|.
    return sp.Symbol(name, real=True)


class _Parser:
    def __init__(self, text: str):
        if len(text) > MAX_LENGTH:
            raise ParseError(f"Keep the expression under {MAX_LENGTH} characters")
        self.tokens: list[tuple[str, str]] = []
        self.i = self.depth = pos = 0
        text = text.rstrip()
        while pos < len(text):
            m = TOKEN.match(text, pos)
            if not m:
                raise ParseError(f"'{text[pos:].strip()[:1]}' is not supported here")
            kind = ("num", "name", "op")[m.lastindex - 1]
            self.tokens.append((kind, "^" if m[m.lastindex] == "**" else m[m.lastindex]))
            pos = m.end()

    def peek(self) -> tuple[str, str]:
        return self.tokens[self.i] if self.i < len(self.tokens) else ("end", "")

    def take(self, op: str) -> bool:
        if self.peek() == ("op", op):
            self.i += 1
            return True
        return False

    def need(self, op: str) -> None:
        if not self.take(op):
            raise ParseError("A bracket is missing")

    def parse(self) -> sp.Expr:
        if not self.tokens:
            raise ParseError("Type an expression")
        out = self.sum()
        if self.peek()[0] != "end":
            raise ParseError(f"Unexpected '{self.peek()[1]}'")
        return out

    def sum(self) -> sp.Expr:
        self.depth += 1
        if self.depth > MAX_DEPTH:
            raise ParseError("The expression is nested too deeply")
        out = self.product()
        while True:
            if self.take("+"):
                out += self.product()
            elif self.take("-"):
                out -= self.product()
            else:
                self.depth -= 1
                return out

    def product(self) -> sp.Expr:
        out = self.unary()
        while True:
            if self.take("*"):
                out *= self.unary()
            elif self.take("/"):
                out /= self.unary()
            elif self.peek()[0] in ("num", "name") or self.peek() == ("op", "("):
                out *= self.power()  # implicit multiplication
            else:
                return out

    def unary(self) -> sp.Expr:
        sign = 1
        while self.peek() in (("op", "-"), ("op", "+")):
            sign *= -1 if self.peek()[1] == "-" else 1
            self.i += 1
        return sign * self.power()

    def power(self) -> sp.Expr:
        base = self.atom()
        if not self.take("^"):
            return base
        self.depth += 1
        if self.depth > MAX_DEPTH:
            raise ParseError("The expression is nested too deeply")
        exponent = self.unary()
        self.depth -= 1
        if exponent.is_number and abs(sp.N(exponent, 5)) > 60:
            raise ParseError("Keep powers at 60 or below")
        return base ** exponent

    def atom(self) -> sp.Expr:
        kind, text = self.peek()
        self.i += 1
        if kind == "num":
            if len(text) > 30 or abs(float(text)) > 1e30:
                raise ParseError("That number is too large")
            return sp.Rational(text)
        if (kind, text) == ("op", "("):
            out = self.sum()
            self.need(")")
            return out
        if kind == "name":
            if text in FUNCTIONS:
                self.need("(")
                out = FUNCTIONS[text](self.sum())
                self.need(")")
                return out
            if text in CONSTANTS:
                return CONSTANTS[text]
            if len(text) == 1:
                return symbol(text)
            raise ParseError(f"'{text}' is not a function this service knows")
        raise ParseError("The expression ends too early" if kind == "end" else f"Unexpected '{text}'")


def parse(text: str) -> sp.Expr:
    out = _Parser(text).parse()
    if out.has(sp.nan, sp.zoo, sp.oo, -sp.oo):
        raise ParseError("The expression divides by zero")
    return out
