/** Offline practice problems. Every answer is computed or built backwards from the solution, never guessed. */
import { DISTRIBUTIONS } from './math/stats';

export interface Problem { topic: string; q: string; choices: string[]; answer: number; why: string }
type Rand = () => number;
const int = (r: Rand, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const nz = (r: Rand, a: number, b: number) => { let v = 0; while (!v) v = int(r, a, b); return v; };
const sg = (n: number) => (n < 0 ? `- ${-n}` : `+ ${n}`);
const term = (c: number, v: string) => (c === 1 ? v : c === -1 ? `-${v}` : `${c}${v}`);
const pow = (c: number, p: number) => (p === 0 ? `${c}` : term(c, p === 1 ? 'x' : `x^{${p}}`));
const frac = (a: number, b: number) => { const g = (x: number, y: number): number => (y ? g(y, x % y) : Math.abs(x)); const d = g(a, b); [a, b] = [a / d, b / d]; if (b < 0) [a, b] = [-a, -b]; return b === 1 ? `${a}` : `${a < 0 ? '-' : ''}\\tfrac{${Math.abs(a)}}{${b}}`; };

function make(r: Rand, topic: string, q: string, right: string, wrong: string[], why: string): Problem {
  const opts = [...new Set(wrong)].filter((w) => w !== right).slice(0, 3);
  const choices = [right, ...opts].map((c) => [r(), c] as const).sort((a, b) => a[0] - b[0]).map((c) => c[1]);
  return { topic, q, choices: choices.map((c) => `$${c}$`), answer: choices.indexOf(right), why };
}

export const GENERATORS: Record<string, ((r: Rand) => Problem)[]> = {
  calculus: [
    (r) => { const a = nz(r, -6, 6), n = int(r, 2, 5), b = nz(r, -6, 6), m = nz(r, 1, 1); return make(r, 'Derivative', `Differentiate $f(x) = ${pow(a, n)} ${b < 0 ? '-' : '+'} ${pow(Math.abs(b), m)}$.`, `${pow(a * n, n - 1)} ${sg(b)}`, [`${pow(a, n - 1)} ${sg(b)}`, `${pow(a * n, n)} ${sg(b)}`, `${pow(a * n, n - 1)}`, `${pow(a * (n + 1), n - 1)} ${sg(b)}`], `By the power rule $x^{${n}}$ becomes $${n}x^{${n - 1}}$, so the first term gives $${pow(a * n, n - 1)}$. The linear term gives its slope, $${b}$.`); },
    (r) => { const k = int(r, 2, 7), a = nz(r, -5, 5); return make(r, 'Chain rule', `What is the derivative of $${term(a, `\\sin(${k}x)`)}$?`, term(a * k, `\\cos(${k}x)`), [term(a, `\\cos(${k}x)`), term(-a * k, `\\cos(${k}x)`), term(a * k, `\\sin(${k}x)`), term(a * k, '\\cos(x)')], `The outer derivative is $\\cos(${k}x)$ and the chain rule multiplies by the inner derivative $${k}$.`); },
    (r) => { const a = int(r, 1, 6), n = int(r, 1, 4), b = int(r, 1, 3), F = (q: number) => frac(a * b ** q, q); return make(r, 'Definite integral', `Compute $\\int_0^{${b}} ${pow(a, n)}\\,dx$.`, F(n + 1), [frac(a * b ** n, 1), frac(a * b ** (n + 1), 1), frac(a * b ** (n + 1), n + 2), frac(a * n * b ** (n + 1), 1), frac(a * b ** (n + 1) + 1, n + 1)], `An antiderivative is $\\frac{${a}x^{${n + 1}}}{${n + 1}}$. Evaluate it at $${b}$ and subtract its value at $0$, which is zero.`); },
    (r) => { const a = nz(r, -5, 5); return make(r, 'Limit', `Find $\\lim_{x\\to ${a}} \\dfrac{x^2 - ${a * a}}{x ${sg(-a)}}$.`, `${2 * a}`, ['0', `${a}`, `${a * a}`, '\\text{does not exist}'], `Factor the top as $(x ${sg(-a)})(x ${sg(a)})$ and cancel. What remains is $x ${sg(a)}$, which tends to $${2 * a}$.`); },
  ],
  linear: [
    (r) => { const [p, q] = [int(r, -4, 5), int(r, -4, 5)], k = nz(r, -3, 3); const [l1, l2] = [Math.max(p, q), Math.min(p, q)]; return make(r, 'Eigenvalues', `Find the eigenvalues of $\\begin{pmatrix} ${p} & ${k} \\\\ 0 & ${q} \\end{pmatrix}$.`, `${l1},\\ ${l2}`, [`${l1 + k},\\ ${l2}`, `${-l2},\\ ${-l1}`, `${p + q},\\ ${p * q}`, `${k},\\ 0`], `For a triangular matrix the characteristic polynomial is $(${p}-\\lambda)(${q}-\\lambda)$, so the eigenvalues are the diagonal entries.`); },
    (r) => { const [a, b, c, d] = [nz(r, -5, 5), nz(r, -5, 5), nz(r, -5, 5), nz(r, -5, 5)]; return make(r, 'Determinant', `Compute $\\det\\begin{pmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{pmatrix}$.`, `${a * d - b * c}`, [`${a * d + b * c}`, `${b * c - a * d}`, `${a * c - b * d}`, `${a * d - b * c + 2}`], `$ad - bc = (${a})(${d}) - (${b})(${c}) = ${a * d - b * c}$. Its size is the factor by which areas are scaled.`); },
    (r) => { const u = [nz(r, -4, 4), nz(r, -4, 4)], t = nz(r, 1, 3), v = [-u[1] * t, u[0] * t]; return make(r, 'Orthogonality', `Which vector is perpendicular to $(${u.join(', ')})$?`, `(${v.join(', ')})`, [`(${u[1] * t}, ${u[0] * t})`, `(${u[0] * t}, ${u[1] * t})`, `(${-u[0]}, ${-u[1]})`, `(${u[0]}, ${u[1] + 1})`].filter((s) => { const [x, y] = s.slice(1, -1).split(',').map(Number); return x * u[0] + y * u[1] !== 0; }), `Two vectors are perpendicular when their dot product is zero: $(${u[0]})(${v[0]}) + (${u[1]})(${v[1]}) = 0$.`); },
  ],
  odes: [
    (r) => { const k = nz(r, -4, 4), y0 = int(r, 2, 6); return make(r, 'Linear equation', `Solve $y' = ${term(k, 'y')}$ with $y(0) = ${y0}$.`, `${y0}e^{${term(k, 't')}}`, [`e^{${term(k, 't')}} + ${y0 - 1}`, `${y0}e^{${term(-k, 't')}}`, `${y0} ${sg(k)}t`, `${term(k, `e^{${y0}t}`)}`], `Solutions of $y'=ky$ are $Ce^{kt}$, and $y(0)=C=${y0}$.`); },
    (r) => { const w = int(r, 2, 6); return make(r, 'Oscillator', `What is the period of $y'' + ${w * w}y = 0$?`, `\\tfrac{2\\pi}{${w}}`, [`\\tfrac{2\\pi}{${w * w}}`, `${w}\\pi`, `\\tfrac{\\pi}{${w}}`, `${2 * w}\\pi`], `The solutions are $\\cos(${w}t)$ and $\\sin(${w}t)$, so the angular frequency is $\\sqrt{${w * w}} = ${w}$.`); },
  ],
  numerical: [
    (r) => { const n = int(r, 2, 9), x = int(r, 1, 4), next = frac(x * x + n, 2 * x); return make(r, 'Newton step', `Take one Newton step for $f(x) = x^2 - ${n}$ from $x_0 = ${x}$.`, next, [frac(x * x - n, 2 * x), frac(3 * x * x - n, 2 * x), frac(x * x + n, x), frac(x + n, 2)], `$x_1 = x_0 - \\frac{x_0^2 - ${n}}{2x_0} = \\frac{x_0^2 + ${n}}{2x_0}$ with $x_0 = ${x}$.`); },
    (r) => { const k = int(r, 2, 4); return make(r, 'Order of accuracy', `The step size of the classical Runge-Kutta method (RK4) is divided by $${k}$. By roughly what factor does the global error shrink?`, `${k ** 4}`, [`${k}`, `${k ** 2}`, `${4 * k}`, `${k ** 5}`], `RK4 has global error $O(h^4)$, so the error is divided by $${k}^4 = ${k ** 4}$.`); },
  ],
  stats: [
    (r) => { const n = int(r, 4, 9), k = int(r, 1, 3), B = DISTRIBUTIONS.binomial, f = (x: number) => x.toFixed(3), p = 0.5; return make(r, 'Binomial', `A fair coin is tossed $${n}$ times. What is $P(X = ${k})$, the chance of exactly $${k}$ heads?`, f(B.pdf(k, [n, p])), [f(B.cdf(k, [n, p])), f(B.pdf(k + 1, [n, p])), f(k / n), f(1 - B.cdf(k, [n, p]))], `$\\binom{${n}}{${k}} (0.5)^{${n}} = ${f(B.pdf(k, [n, p]))}$.`); },
    (r) => { const m = int(r, 40, 90), s = int(r, 2, 9), z = nz(r, -2, 2); return make(r, 'z-score', `Scores have mean $${m}$ and standard deviation $${s}$. What is the z-score of $${m + z * s}$?`, `${z}`, [`${z * s}`, `${-z}`, `${z + 1}`, `${z - 1}`], `$z = \\frac{x-\\mu}{\\sigma} = \\frac{${m + z * s} - ${m}}{${s}} = ${z}$.`); },
    (r) => { const n = int(r, 2, 5); return make(r, 'Sample size', `By what factor must the sample size grow to make a confidence interval for the mean $${n}$ times narrower?`, `${n * n}`, [`${n}`, `${2 * n}`, `\\sqrt{${n}}`, `${n * n * n}`], `The width is proportional to $1/\\sqrt n$, so the sample must be $${n}^2 = ${n * n}$ times larger.`); },
  ],
  geometry: [
    (r) => { const t = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]][int(r, 0, 3)], k = int(r, 1, 3), x = int(r, -4, 4), y = int(r, -4, 4); return make(r, 'Distance', `How far apart are $(${x}, ${y})$ and $(${x + t[0] * k}, ${y + t[1] * k})$?`, `${t[2] * k}`, [`${(t[0] + t[1]) * k}`, `${(t[1] - t[0]) * k}`, `${t[2] * k + 1}`, `${t[2] * k * k * t[2]}`], `$\\sqrt{${t[0] * k}^2 + ${t[1] * k}^2} = ${t[2] * k}$.`); },
    (r) => { const a = nz(r, -5, 5), b = nz(r, -5, 5); return make(r, 'Rotation', `The point $(${a}, ${b})$ is turned $90^\\circ$ anticlockwise about the origin. Where does it land?`, `(${-b}, ${a})`, [`(${b}, ${-a})`, `(${-a}, ${-b})`, `(${b}, ${a})`, `(${-a}, ${b})`], 'A quarter turn anticlockwise sends $(x, y)$ to $(-y, x)$.'); },
  ],
};

export function practice(topic: string, count: number, r: Rand = Math.random): Problem[] {
  const pool = GENERATORS[topic] ?? Object.values(GENERATORS).flat();
  const out: Problem[] = [];
  for (let guard = 0; out.length < count && guard < 200; guard++) { const p = pool[out.length % pool.length === 0 && guard === 0 ? int(r, 0, pool.length - 1) : guard % pool.length](r); if (p.choices.length >= 3 && !out.some((q) => q.q === p.q)) out.push(p); }
  return out;
}
