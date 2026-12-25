import { describe, expect, it } from 'vitest';
import { compile, compileEquation, derivativeText, erf, freeSymbols, taylorCoefficients, toTex } from '../lib/math/expr';
import { bisection, equilibria, integrate, newton, riemann, secant, solveAdaptive, solveFixed } from '../lib/math/numeric';
import { det, eig2, eigSym, gaussian, lu, matmul, matvec, qr, realEig3, svd2, transpose } from '../lib/math/linalg';
import { betaInc, curveFit, DISTRIBUTIONS, gammaInc, normInv, polyfit, quantile, rng, tInv, tCdf } from '../lib/math/stats';
import { convexHull, koch, polygonArea, sierpinski, triangle } from '../lib/math/geometry';

const close = (a: number[][], b: number[][], d = 9) => a.forEach((r, i) => r.forEach((v, j) => expect(v).toBeCloseTo(b[i][j], d)));
const ev = (s: string, x = 0, vars = ['x']) => compile(s, vars).fn(x);

describe('expressions', () => {
  it('evaluates with precedence, implicit products and constants', () => {
    expect(ev('2x^2 - 3x + 1', 4)).toBe(21);
    expect(ev('-x^2', 3)).toBe(-9);
    expect(ev('sin(pi x)', 0.5)).toBeCloseTo(1);
    expect(ev('x(x+1)', 3)).toBe(12);
    expect(ev('x(x+1)^2', 3)).toBe(48);
    expect(ev('2x (x-1) exp(0)', 3)).toBe(12);
    expect(ev('pi(x)', 1)).toBeCloseTo(Math.PI);
    expect(ev('|x| + 5!', -2)).toBe(122);
    expect(ev('2^3^2')).toBe(512);
  });
  it('handles piecewise in both notations', () => {
    expect(ev('{x<0: -x, x>=0: x^2}', -3)).toBe(3);
    expect(ev('{x<0: -x, x^2}', 3)).toBe(9);
    expect(ev('{x<0: 1}', 3)).toBeNaN();
    expect(ev('{0 < x < 1: 5, 0}', 0.5)).toBe(5);
    expect(ev('x > 1 ? 2 : 3', 0)).toBe(3);
  });
  it('rejects anything outside the whitelist', () => {
    for (const s of ['import("x")', 'constructor(1)', 'toString', 'a.b', 'x=2;y', '__proto__', '[1,2]', 'hasOwnProperty(1)', 'evaluate("1")']) expect(() => compile(s)).toThrow();
  });
  it('turns equations into differences and finds parameters', () => {
    expect(compileEquation('x^2+y^2=25').fn(3, 4)).toBe(0);
    expect(freeSymbols('a sin(b x) + c', ['x']).sort()).toEqual(['a', 'b', 'c']);
    expect(freeSymbols('x^2 = k y', ['x', 'y'])).toEqual(['k']);
    expect(freeSymbols('r(1 - x)', ['x'])).toEqual(['r']);
  });
  it('differentiates and typesets', () => {
    expect(ev(derivativeText('x^3 ln(x)')!, 2)).toBeCloseTo(12 * Math.log(2) + 4, 10);
    expect(toTex('{x<0: 1, 2}')).toContain('cases');
  });
  it('computes Taylor coefficients', () => {
    const f = [1, 1, 2, 6, 24, 120];
    taylorCoefficients('exp(x)', 0, 5).forEach((c, k) => expect(c).toBeCloseTo(1 / f[k], 12));
    expect(taylorCoefficients('atan(x)', 0, 5)[5]).toBeCloseTo(0.2, 12);
    expect(taylorCoefficients('1/(1-x)', 0, 8)).toEqual(Array(9).fill(1));
    expect(taylorCoefficients('sin(x)/x', 1, 3)[0]).toBeCloseTo(Math.sin(1), 12);
    expect(taylorCoefficients('x^x', 1, 3)[2]).toBeCloseTo(1, 12);
    expect(taylorCoefficients('asin(x)', 0.3, 4)[1]).toBeCloseTo(1 / Math.sqrt(1 - 0.09), 12);
    expect(() => taylorCoefficients('ln(x)', 0, 3)).toThrow();
  });
  it('erf reference values', () => {
    expect(erf(0.5)).toBeCloseTo(0.5204998778130465, 14);
    expect(erf(3)).toBeCloseTo(0.9999779095030014, 14);
  });
});

describe('numerical methods', () => {
  const f = (x: number) => x * x - 2;
  it('finds roots', () => {
    expect(newton(f, (x) => 2 * x, 1).root).toBeCloseTo(Math.SQRT2, 9);
    expect(bisection(f, 0, 2).root).toBeCloseTo(Math.SQRT2, 9);
    expect(secant(f, 0, 2).root).toBeCloseTo(Math.SQRT2, 9);
    expect(bisection(f, 2, 3).root).toBeNull();
    expect(newton(f, (x) => 2 * x, 0).root).toBeNull();
  });
  it('integrates', () => {
    expect(integrate(Math.sin, 0, Math.PI)).toBeCloseTo(2, 10);
    expect(integrate((x) => Math.sin(x) ** 2, 0, 16 * Math.PI)).toBeCloseTo(8 * Math.PI, 7);
    expect(riemann((x) => x ** 3, 0, 2, 4, 'simpson')).toBeCloseTo(4, 12);
    expect(riemann((x) => x, 0, 1, 10, 'left')).toBeCloseTo(0.45, 12);
  });
  it('ODE methods show their order of accuracy', () => {
    const g = (_t: number, y: number[]) => [-y[0]];
    const err = (h: number, m: 'euler' | 'heun' | 'midpoint' | 'rk4') => Math.abs(solveFixed(g, 0, [1], 1, h, m).y.at(-1)![0] - Math.exp(-1));
    for (const [m, p] of [['euler', 1], ['heun', 2], ['midpoint', 2], ['rk4', 4]] as const) expect(Math.log2(err(0.1, m) / err(0.05, m))).toBeCloseTo(p, 0);
    expect(solveAdaptive(g, 0, [1], 5, 1e-10).y.at(-1)![0]).toBeCloseTo(Math.exp(-5), 9);
    expect(solveAdaptive(g, 0, [1], -1, 1e-10).y.at(-1)![0]).toBeCloseTo(Math.E, 7);
  });
  it('classifies equilibria', () => {
    const e = equilibria((x, y) => x * (1 - y), (x, y) => y * (x - 1), [-0.5, 3, -0.5, 3]);
    expect(e.map((q) => q.kind).sort()).toEqual(['centre (linearised)', 'saddle']);
  });
});

describe('linear algebra', () => {
  const A = [[2, 1, -1], [-3, -1, 2], [-2, 1, 2]];
  it('solves systems', () => {
    gaussian(A, [8, -11, -3]).x!.forEach((v, i) => expect(v).toBeCloseTo([2, 3, -1][i], 10));
    expect(gaussian([[1, 2], [2, 4]], [1, 3]).message).toContain('Inconsistent');
    expect(gaussian([[1, 2], [2, 4]], [1, 2]).message).toContain('singular');
  });
  it('factorises', () => {
    const { P, L, U } = lu(A); close(matmul(P, A), matmul(L, U));
    const { Q, R } = qr(A); close(matmul(Q, R), A); close(matmul(transpose(Q), Q), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    expect(det(A)).toBeCloseTo(-1, 10);
  });
  it('2x2 SVD reconstructs, including singular and reflecting matrices', () => {
    for (const M of [[[2, 1], [0.5, 1]], [[1, 2], [2, 4]], [[0, 1], [1, 0]], [[0, 0], [0, 0]], [[-1, 0], [0, 3]]]) {
      const { U, S, V } = svd2(M); close(matmul(matmul(U, [[S[0], 0], [0, S[1]]]), transpose(V)), M, 8);
    }
  });
  it('eigen', () => {
    const e = eig2([[2, 1], [1, 2]]); expect([e.l1, e.l2]).toEqual([3, 1]);
    expect(eig2([[0, -1], [1, 0]]).real).toBe(false);
    expect(eig2([[1, 1], [0, 1]]).defective).toBe(true);
    const S = [[4, 1, 0], [1, 3, 1], [0, 1, 2]], s = eigSym(S);
    close(matmul(S, s.V), matmul(s.V, s.values.map((v, i) => s.values.map((_, j) => (i === j ? v : 0)))));
    const r = realEig3([[2, 0, 0], [0, 3, 4], [0, 4, 9]]); expect(r.map((x) => Math.round(x.value)).sort((a, b) => a - b)).toEqual([1, 2, 11]);
    for (const { value, vector } of r) matvec([[2, 0, 0], [0, 3, 4], [0, 4, 9]], vector).forEach((v, i) => expect(v).toBeCloseTo(value * vector[i], 6));
  });
});

describe('statistics', () => {
  it('matches reference values', () => {
    expect(normInv(0.975)).toBeCloseTo(1.959963984540054, 9);
    expect(tInv(0.975, 10)).toBeCloseTo(2.2281388519649385, 8);
    expect(tCdf(2, 5)).toBeCloseTo(0.9490302605850709, 9);
    expect(betaInc(0.5, 2, 3)).toBeCloseTo(0.6875, 12);
    expect(gammaInc(3, 2)).toBeCloseTo(0.3233235838169365, 12);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
  });
  it('every density has total mass 1 and agrees with its CDF', () => {
    for (const d of Object.values(DISTRIBUTIONS)) {
      const p = d.params.map((q) => q.value), [a, b] = d.support(p);
      if (d.discrete) { let s = 0; for (let k = 0; k <= b; k++) { s += d.pdf(k, p); expect(d.cdf(k, p)).toBeCloseTo(s, 9); } }
      else { const m = (a + b) / 2; expect(integrate((x) => d.pdf(x, p), a, m)).toBeCloseTo(d.cdf(m, p) - d.cdf(a, p), 6); }
    }
  });
  it('regression and nonlinear fit', () => {
    const x = [0, 1, 2, 3, 4, 5], y = x.map((v) => 3 - 2 * v + 0.5 * v * v);
    polyfit(x, y, 2)!.coef.forEach((c, i) => expect(c).toBeCloseTo([3, -2, 0.5][i], 9));
    const r = rng(1), X = Array.from({ length: 40 }, (_, i) => i / 8), Y = X.map((v) => 2 * Math.exp(-0.7 * v) + 0.001 * (r() - 0.5));
    const f = curveFit((v, [a, k]) => a * Math.exp(-k * v), X, Y, [1, 1])!;
    expect(f.params[0]).toBeCloseTo(2, 2); expect(f.params[1]).toBeCloseTo(0.7, 2);
  });
});

describe('geometry', () => {
  it('hull, triangle centres and fractals', () => {
    expect(convexHull([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0]])).toHaveLength(4);
    const t = triangle([0, 0], [4, 0], [0, 3]);
    expect(t.circumcentre).toEqual([2, 1.5]); expect(t.inradius).toBeCloseTo(1); expect(t.orthocentre[0]).toBeCloseTo(0);
    expect(koch(3)).toHaveLength(192); expect(polygonArea(koch(6)) / polygonArea(koch(0))).toBeGreaterThan(1.58); expect(sierpinski(4)).toHaveLength(81);
  });
});
