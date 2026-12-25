'use client';
import { useCallback, useMemo } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { MathInput, MatrixInput, Segmented, Select, Slider, Toggle } from '@/components/ui/controls';
import { Board, type BoardItem, type P2 } from '@/components/viz/Board';
import { PlayerBar, usePlayer } from '@/components/viz/player';
import { Scene3D, type SceneItem } from '@/components/viz/Scene3D';
import { numDeriv, taylorCoefficients, toTex, tryCompile, type Fn } from '@/lib/math/expr';
import { det, dot, eig2, fmt, ftex, matTex, matvec, norm, type Mat } from '@/lib/math/linalg';
import { implicitCurve, linspace, sampleFunction, type Curve } from '@/lib/math/sampling';
import { useTheme, type Palette } from '@/lib/theme';
import { taylorTex } from './calculus';
import { ease, eigenItems, lerpM, MATRIX_PRESETS, planeItems } from './linear';
import { defineTool, type ToolProps } from './types';

/** Split a curve at its gaps into board polylines. */
const polylines = (c: Curve, color: string, width = 2.6, dash = false): BoardItem[] => {
  const out: BoardItem[] = []; let cur: P2[] = [];
  const flush = () => { if (cur.length > 1) out.push({ k: 'poly', closed: false, pts: cur, color, width, dash }); cur = []; };
  c.x.forEach((x, i) => { const y = c.y[i]; if (x === null || y === null) flush(); else cur.push([x, Math.max(-1e4, Math.min(1e4, y))]); });
  flush();
  return out;
};

/* ------------------------------------------------------------ Fourier */
const WAVES: Record<string, { name: string; term: (k: number) => [number, number]; tex: string }> = { // amplitude and frequency of the k-th circle
  square: { name: 'Square', term: (k) => [4 / (Math.PI * (2 * k + 1)), 2 * k + 1], tex: '\\frac{4}{\\pi}\\left(\\sin t+\\frac{\\sin 3t}{3}+\\frac{\\sin 5t}{5}+\\cdots\\right)' },
  saw: { name: 'Sawtooth', term: (k) => [((2 / Math.PI) * (k % 2 ? -1 : 1)) / (k + 1), k + 1], tex: '\\frac{2}{\\pi}\\left(\\sin t-\\frac{\\sin 2t}{2}+\\frac{\\sin 3t}{3}-\\cdots\\right)' },
  triangle: { name: 'Triangle', term: (k) => [((8 / Math.PI ** 2) * (k % 2 ? -1 : 1)) / (2 * k + 1) ** 2, 2 * k + 1], tex: '\\frac{8}{\\pi^2}\\left(\\sin t-\\frac{\\sin 3t}{9}+\\frac{\\sin 5t}{25}-\\cdots\\right)' },
};
const fourier = defineTool({
  defaults: { wave: 'square', n: 5 }, limits: { n: [1, 60] },
  View: function Fourier({ s, set }: ToolProps<{ wave: string; n: number }>) {
    const { pal } = useTheme(), p = usePlayer(12), w = (2 * Math.PI * p.t) / 4 + 0.4, W = WAVES[s.wave] ?? WAVES.square, terms = useMemo(() => Array.from({ length: s.n }, (_, k) => W.term(k)), [W, s.n]), f = (t: number) => terms.reduce((q, [a, n]) => q + a * Math.sin(n * t), 0), X0 = 0.6;
    let x = -1.5, y = 0; const items: BoardItem[] = [];
    for (const [a, n] of terms) { items.push({ k: 'circle', c: [x, y], r: Math.abs(a), color: pal.axis, width: 1.3 }); const q: P2 = [x + a * Math.cos(n * w), y + a * Math.sin(n * w)]; items.push({ k: 'line', a: [x, y], b: q, color: pal.series[0], width: 2.6 }); [x, y] = q; }
    items.push({ k: 'line', a: [x, y], b: [X0, y], color: pal.series[1], dash: true, width: 1.4 }, { k: 'poly', closed: false, color: pal.series[1], width: 3, pts: linspace(0, 5, 700).map((u): P2 => [X0 + u, f(w - u * 2.4)]) }, { k: 'point', at: [x, y], color: pal.series[1] }, { k: 'point', at: [X0, y], color: pal.series[1] });
    return <Workbench figure={<Board items={items} span={6.2} center={ORIGIN} axes={false} label="Epicycles drawing a wave" />} player={<PlayerBar p={p} />} stats={[{ label: 'Circles', value: s.n }, { label: 'Fastest circle', value: `${terms[terms.length - 1][1]} turns per period` }, { label: 'Height now', value: y }]}
      controls={<><Segmented label="Wave" value={s.wave} options={Object.entries(WAVES).map(([k, v]): [string, string] => [k, v.name])} onChange={(wave) => set({ wave })} /><Slider label="Circles" value={s.n} min={1} max={60} step={1} onChange={(n) => set({ n })} /></>}
      explain={`Each circle turns at a whole-number speed and rides on the rim of the one before it. The height of the last point over time is the sum of their sines: $$${W.tex}$$ One circle gives a plain sine. Add circles and the wave sharpens. The triangle wave needs only a few because its terms shrink like $1/n^2$, while the square wave, which jumps, shrinks only like $1/n$.`} />;
  },
});
const ORIGIN: P2 = [0.1, 0];

/* -------------------------------------------------- eigen and matrix */
const eigen = defineTool({
  defaults: { A: [[2, 1], [1, 2]] as Mat }, presets: [{ name: 'Symmetric', state: { A: [[2, 1], [1, 2]] } }, { name: 'Lopsided', state: { A: [[1.5, 1], [0.2, 0.8]] } }, { name: 'Shear', state: { A: [[1, 1], [0, 1]] } }, { name: 'Rotation', state: { A: [[0, -1], [1, 0]] } }],
  View: function Eigen({ s, set }: ToolProps<{ A: Mat }>) {
    const { pal } = useTheme(), p = usePlayer(16), a = (2 * Math.PI * p.t) / 16, x = useMemo((): P2 => [1.3 * Math.cos(a), 1.3 * Math.sin(a)], [a]), y = matvec(s.A, x), e = useMemo(() => eig2(s.A), [s.A]);
    const c = norm(y) ? dot(x, y) / (norm(x) * norm(y)) : 1, ang = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI, hit = Math.min(ang, 180 - ang) < 2.5;
    const items = useMemo((): BoardItem[] => [...(hit ? [{ k: 'line', a: [-20 * x[0], -20 * x[1]], b: [20 * x[0], 20 * x[1]], color: pal.series[3], width: 7, opacity: 0.55 } as BoardItem] : []), ...eigenItems(s.A, x, pal, false)], [s.A, x, pal, hit]);
    return <Workbench figure={<Board items={items} span={8.5} label="A turning vector and its image" />} player={<PlayerBar p={p} />} stats={[{ label: 'Angle between x and Ax', value: `${fmt(ang, 1)}°` }, { label: 'Lined up?', value: hit ? 'Yes: an eigenvector' : 'No' }, { label: 'Eigenvalues', value: e.real ? `${fmt(e.l1, 3)} and ${fmt(e.l2, 3)}` : `${fmt(e.l1, 3)} ± ${fmt(e.im, 3)}i` }]}
      controls={<MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} />}
      explain={`The blue vector $\\mathbf x$ turns at a steady pace. The orange one is $A\\mathbf x$ with $A = ${matTex(s.A)}$, and it speeds up and slows down as it traces an ellipse. ${e.real ? 'When the line lights up, both arrows share one direction: $\\mathbf x$ has met an eigenvector, and $A$ only stretches it.' : 'Here they never line up. This matrix has no real eigenvectors because it turns every direction.'}`} />;
  },
});
const matrix = defineTool({
  defaults: { A: [[1, 1], [0.5, 1.5]] as Mat, eig: true }, presets: MATRIX_PRESETS,
  View: function Matrix({ s, set }: ToolProps<{ A: Mat; eig: boolean }>) {
    const { pal } = useTheme(), p = usePlayer(8), u = p.t / 8, t = u < 0.45 ? ease(u / 0.4) : ease((0.95 - u) / 0.4), e = useMemo(() => eig2(s.A), [s.A]), M = lerpM(s.A, t);
    const items = useMemo(() => planeItems(lerpM(s.A, t), pal, { eigen: s.eig && e.real ? [e.v1, ...(e.defective ? [] : [e.v2])] : null }), [s.A, s.eig, t, pal, e]);
    return <Workbench figure={<Board items={items} span={9} label="The plane moving under a matrix" />} player={<PlayerBar p={p} />} stats={[{ label: 'Progress', value: `${Math.round(t * 100)}%` }, { label: 'Area of the unit square', value: Math.abs(det(M)) }, { label: 'det A', value: det(s.A) }]}
      controls={<><MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} /><Toggle label="Directions that do not turn" value={s.eig} onChange={(eig) => set({ eig })} /></>}
      explain={`The plane slides from the identity to $A = ${matTex(s.A)}$ and back, along $(1-t)I + tA$. Grid lines stay straight and evenly spaced at every moment.\n\nThe pink dashed lines are the eigenvector directions. Points on them only move along them. That is because $\\left((1-t)I+tA\\right)\\mathbf v = (1-t+t\\lambda)\\mathbf v$.\n\nFor a rotation, this straight-line path shrinks the plane on the way. The start and end are exact, but the frames between are not rotations.`} />;
  },
});

/* ------------------------------------------------------------- Taylor */
const taylor = defineTool({
  defaults: { f: 'sin(x)', a: 0, n: 13 }, limits: { n: [1, 25] },
  presets: [{ name: 'Sine', state: { f: 'sin(x)', a: 0, n: 13 } }, { name: 'Cosine', state: { f: 'cos(x)', a: 0, n: 12 } }, { name: 'Exponential', state: { f: 'exp(x)', a: 0, n: 8 } }, { name: 'Stops at 1', state: { f: '1/(1+x^2)', a: 0, n: 16 } }],
  View: function Taylor({ s, set }: ToolProps<{ f: string; a: number; n: number }>) {
    const { pal } = useTheme(), p = usePlayer(s.n + 2), k = Math.min(s.n, Math.floor(p.t)), u = ease(Math.min(1, (p.t - k) * 1.6));
    const R = useMemo(() => { const c = tryCompile(s.f); try { return { f: c.ok ? c.value.fn : null, c: taylorCoefficients(s.f, s.a, 25), e: '' }; } catch (e) { return { f: c.ok ? c.value.fn : null, c: null, e: (e as Error).message }; } }, [s.f, s.a]);
    const base = useMemo(() => (R.f ? polylines(sampleFunction(R.f, -14, 14, 900, 12), pal.series[0]) : []), [R.f, pal]);
    const items = useMemo((): BoardItem[] => { if (!R.c || !R.f) return base; const c = R.c, P: Fn = (x) => { let q = 0; for (let i = k; i >= 0; i--) q = q * (x - s.a) + c[i] * (i === k && k > 0 ? u : 1); return q; }; return [...base, ...polylines(sampleFunction(P, -14, 14, 500, 1e9), pal.series[1], 3), { k: 'point', at: [s.a, R.f(s.a)], color: pal.series[1], drag: 'a' }]; }, [base, R, k, u, s.a, pal]);
    const drag = useCallback((_: string, q: P2) => set({ a: q[0] }), [set]);
    return <Workbench figure={<Board items={items} span={9} onDrag={drag} label={`Taylor polynomials of ${s.f}`} />} player={<PlayerBar p={p} label="Degree" />} stats={[{ label: 'Degree', value: k }, { label: 'Newest coefficient', value: R.c?.[k] ?? NaN }]}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} />{R.e && <p role="alert" className="text-sm text-bad">{R.e}</p>}<Slider label="Highest degree" value={s.n} min={1} max={25} step={1} onChange={(n) => set({ n })} /><p className="text-sm text-soft">Drag the orange point to move the centre.</p></>}
      explain={`One term is added at a time to the Taylor polynomial of $${toTex(s.f)}$ around $a = ${ftex(s.a)}$.${R.c ? ` At this moment: $$P_{${k}}(x) = ${taylorTex(R.c.slice(0, k + 1), s.a)}$$` : ''}\n\nTerms with a zero coefficient change nothing, so for $\\sin x$ around $0$ only odd degrees move the curve. Every new term fixes the match at the centre to one higher order and pushes the agreement further out.`} />;
  },
});

/* ------------------------------------------------------- optimisation */
interface Land { name: string; f: string; span: number; c: P2; start: P2; lr: number; min: string }
const LANDS: Record<string, Land> = {
  bowl: { name: 'Round bowl', f: '(x^2 + y^2)/2', span: 9, c: [0, 0], start: [-3.5, 2.5], lr: 0.2, min: 'one minimum at the origin' },
  valley: { name: 'Long valley', f: '(x^2 + 12 y^2)/2', span: 9, c: [0, 0], start: [-3.8, 1.6], lr: 0.15, min: 'one minimum at the origin' },
  rosen: { name: 'Rosenbrock', f: '(1 - x)^2 + 20 (y - x^2)^2', span: 4.4, c: [0, 0.8], start: [-1.4, 1.8], lr: 0.004, min: 'one minimum at (1, 1), at the end of a curved valley' },
  hills: { name: 'Several pits', f: '(x^2+y-11)^2/40 + (x+y^2-7)^2/40', span: 11, c: [0, 0], start: [-0.5, -0.6], lr: 0.1, min: 'four minima of equal depth (Himmelblau)' },
  saddle: { name: 'Saddle', f: '(x^4/4 - x^2 + y^2)/1.5', span: 6, c: [0, 0], start: [0.02, 2], lr: 0.1, min: 'two minima, with a saddle point between them' },
};
const compile2 = (e: string): Fn => { const c = tryCompile(e, ['x', 'y']); return c.ok ? c.value.fn : () => NaN; };
/** Level curves at geometrically spaced heights. */
function contours(f: Fn, L: Land, pal: Palette): BoardItem[] {
  const X: [number, number] = [L.c[0] - L.span * 1.6, L.c[0] + L.span * 1.6], Y: [number, number] = [L.c[1] - L.span * 0.6, L.c[1] + L.span * 0.6], v = linspace(...X, 50).flatMap((x) => linspace(...Y, 30).map((y) => f(x, y))).filter(Number.isFinite), lo = Math.min(...v), hi = Math.max(...v), cols = pal.seq.map((c) => c[1]);
  return Array.from({ length: 14 }, (_, i) => polylines(implicitCurve((x, y) => f(x, y) - (lo + (hi - lo) * 0.7 * ((i + 1) / 14) ** 3), X, Y, 110), cols[Math.min(4, 1 + Math.floor(i / 4))], 1.2)).flat();
}
const grad = (f: Fn) => (p: P2): P2 => [numDeriv((x) => f(x, p[1]), p[0], 1e-4), numDeriv((y) => f(p[0], y), p[1], 1e-4)];
type Opt = 'gd' | 'mom' | 'rms' | 'adam';
const OPT_NAME: Record<Opt, string> = { gd: 'Gradient descent', mom: 'Momentum', rms: 'RMSProp', adam: 'Adam' };
function optimise(f: Fn, start: P2, lr: number, how: Opt, steps: number): P2[] {
  const g = grad(f), path: P2[] = [start]; let p = start, m: P2 = [0, 0], v: P2 = [0, 0];
  for (let k = 1; k <= steps; k++) {
    const d = g(p);
    if (!Number.isFinite(d[0] + d[1]) || Math.hypot(...p) > 1e3) break;
    if (how === 'gd') p = [p[0] - lr * d[0], p[1] - lr * d[1]];
    else if (how === 'mom') { m = [0.9 * m[0] + d[0], 0.9 * m[1] + d[1]]; p = [p[0] - lr * m[0], p[1] - lr * m[1]]; }
    else if (how === 'rms') { v = [0.9 * v[0] + 0.1 * d[0] ** 2, 0.9 * v[1] + 0.1 * d[1] ** 2]; p = [p[0] - (lr * d[0]) / (Math.sqrt(v[0]) + 1e-8), p[1] - (lr * d[1]) / (Math.sqrt(v[1]) + 1e-8)]; }
    else { m = [0.9 * m[0] + 0.1 * d[0], 0.9 * m[1] + 0.1 * d[1]]; v = [0.999 * v[0] + 0.001 * d[0] ** 2, 0.999 * v[1] + 0.001 * d[1] ** 2]; const a = 1 - 0.9 ** k, b = 1 - 0.999 ** k; p = [p[0] - (lr * m[0]) / a / (Math.sqrt(v[0] / b) + 1e-8), p[1] - (lr * m[1]) / a / (Math.sqrt(v[1] / b) + 1e-8)]; }
    path.push(p);
  }
  return path;
}
const landOptions = Object.entries(LANDS).map(([k, v]): [string, string] => [k, v.name]);
const landOf = (k: string) => LANDS[k] ?? LANDS.bowl;
const descent = defineTool({
  defaults: { land: 'valley', start: LANDS.valley.start, lr: 0.13 }, limits: { lr: [0.0001, 2.5] },
  View: function Descent({ s, set }: ToolProps<{ land: string; start: P2; lr: number }>) {
    const { pal } = useTheme(), L = landOf(s.land), p = usePlayer(12), f = useMemo(() => compile2(L.f), [L]), bg = useMemo(() => contours(f, L, pal), [f, L, pal]), path = useMemo(() => optimise(f, s.start, s.lr, 'gd', 60), [f, s.start, s.lr]);
    const q = (p.t / 12) * 60, k = Math.min(path.length - 1, Math.floor(q)), fr = k < path.length - 1 ? ease(q - Math.floor(q)) : 0, a = path[k], b = path[Math.min(path.length - 1, k + 1)], now: P2 = [a[0] + fr * (b[0] - a[0]), a[1] + fr * (b[1] - a[1])], g = grad(f)(a), gl = norm(g) || 1, far = norm(path[path.length - 1]) > 50;
    const items: BoardItem[] = [...bg, { k: 'poly', closed: false, pts: [...path.slice(0, k + 1), now], color: pal.series[1], width: 2.6 }, ...path.slice(1, k + 1).map((c): BoardItem => ({ k: 'point', at: c, color: pal.series[1], r: 3.5 })), { k: 'arrow', from: a, to: [a[0] - (g[0] / gl) * L.span * 0.12, a[1] - (g[1] / gl) * L.span * 0.12], color: pal.series[2], width: 3 }, { k: 'point', at: now, color: pal.series[1], r: 9 }, { k: 'point', at: s.start, color: pal.series[0], drag: 's', label: 'start' }];
    const drag = useCallback((_: string, start: P2) => set({ start }), [set]);
    return <Workbench figure={<Board items={items} span={L.span} center={L.c} onDrag={drag} label="Gradient descent on a contour map" />} player={<PlayerBar p={p} label="Step" />} stats={[{ label: 'Step', value: k }, { label: 'Height f', value: f(...a) }, { label: 'Size of the gradient', value: norm(g) }, { label: 'Result', value: far ? 'Diverges' : norm(grad(f)(path[path.length - 1])) < 0.01 ? 'Settles at a flat point' : 'Still moving after 60 steps' }]}
      controls={<><Select label="Landscape" value={s.land} options={landOptions} onChange={(land) => set({ land, start: LANDS[land].start, lr: LANDS[land].lr })} /><Slider label="Learning rate" tex="\eta" value={s.lr} min={0.001} max={s.land === 'bowl' ? 2.2 : s.land === 'rosen' ? 0.03 : 0.5} step={0.001} onChange={(lr) => set({ lr })} /><p className="text-sm text-soft">Drag the start.</p></>}
      explain={`The landscape is $f(x,y) = ${toTex(L.f)}$, with ${L.min}. The gradient $\\nabla f$ points straight uphill and crosses the level curves at right angles. Gradient descent takes a step the other way: $$\\mathbf x_{k+1} = \\mathbf x_k - \\eta\\,\\nabla f(\\mathbf x_k).$$\n\nToo small a learning rate $\\eta$ crawls. Too large a one jumps over the valley and climbs the far side. In the long valley the limit is $\\eta < \\frac{2}{12} \\approx 0.167$, set by the steepest direction, while progress along the gentle direction stays slow. Push $\\eta$ past it and watch the zigzag explode.`} />;
  },
});
const optimization = defineTool({
  defaults: { land: 'rosen', start: LANDS.rosen.start, rate: 1, on: { gd: true, mom: true, rms: true, adam: true } },
  View: function Optimization({ s, set }: ToolProps<{ land: string; start: P2; rate: number; on: Record<Opt, boolean> }>) {
    const { pal } = useTheme(), L = landOf(s.land), N = 300, p = usePlayer(15), all: Opt[] = ['gd', 'mom', 'rms', 'adam'], f = useMemo(() => compile2(L.f), [L]), bg = useMemo(() => contours(f, L, pal), [f, L, pal]);
    const rates: Record<Opt, number> = { gd: L.lr, mom: L.lr * 0.2, rms: 0.02 * (L.span / 5), adam: 0.05 * (L.span / 5) };
    const paths = useMemo(() => all.map((o) => optimise(f, s.start, rates[o] * s.rate, o, N)), [f, s.start, s.rate, L]); // eslint-disable-line react-hooks/exhaustive-deps
    const k = Math.min(N, Math.floor((p.t / 15) * N)), cols = [0, 1, 3, 4].map((i) => pal.series[i]);
    const items: BoardItem[] = [...bg, ...all.flatMap((o, i): BoardItem[] => (s.on[o] ? [{ k: 'poly', closed: false, pts: paths[i].slice(0, k + 1), color: cols[i], width: 2.6 }, { k: 'point', at: paths[i][Math.min(k, paths[i].length - 1)], color: cols[i], r: 8 }] : [])), { k: 'point', at: s.start, color: pal.ink, drag: 's', label: 'start' }];
    const drag = useCallback((_: string, start: P2) => set({ start }), [set]);
    return <Workbench figure={<Board items={items} span={L.span} center={L.c} onDrag={drag} label="Four optimizers on one landscape" />} player={<PlayerBar p={p} label="Step" />} stats={[{ label: 'Step', value: k }, ...all.filter((o) => s.on[o]).map((o) => { const q = paths[all.indexOf(o)]; return { label: `${OPT_NAME[o]}: height`, value: q.length <= k ? Infinity : f(...q[k]) }; })]}
      controls={<><Select label="Landscape" value={s.land} options={landOptions} onChange={(land) => set({ land, start: LANDS[land].start })} /><Slider label="All learning rates times" value={s.rate} min={0.1} max={3} onChange={(rate) => set({ rate })} /><div>{all.map((o, i) => <Toggle key={o} label={<span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: cols[i] }} />{OPT_NAME[o]}</span>} value={s.on[o]} onChange={(v) => set({ on: { ...s.on, [o]: v } })} />)}</div></>}
      explain={`Four ways to go downhill, started from the same place on $f(x,y) = ${toTex(L.f)}$, which has ${L.min}.\n\n**Gradient descent** uses only the current slope. **Momentum** remembers its velocity, so it speeds along valleys and can overshoot. **RMSProp** divides each coordinate by its recent gradient size, so steep and shallow directions move at similar speed. **Adam** combines both ideas.\n\nEach method has its own learning rate, chosen by hand for each landscape, so this race shows how they behave and does not rank them. Another start or another rate can change the winner.`} />;
  },
});

/* --------------------------------------------------------------- wave */
const wave = defineTool({
  defaults: { m: 2, n: 1, m2: 1, n2: 3, mix: 0 }, limits: { m: [1, 6], n: [1, 6], m2: [1, 6], n2: [1, 6], mix: [0, 1] },
  presets: [{ name: 'Lowest note', state: { m: 1, n: 1, mix: 0 } }, { name: 'Two by three', state: { m: 2, n: 3, mix: 0 } }, { name: 'Two modes at once', state: { m: 1, n: 2, m2: 3, n2: 1, mix: 0.5 } }],
  View: function Wave({ s, set }: ToolProps<{ m: number; n: number; m2: number; n2: number; mix: number }>) {
    const { pal } = useTheme(), p = usePlayer(12), N = 57, w1 = Math.hypot(s.m, s.n), w2 = Math.hypot(s.m2, s.n2);
    const shape = useMemo(() => { const g = (a: number, b: number) => { const z = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) z[j * N + i] = Math.sin((a * Math.PI * i) / (N - 1)) * Math.sin((b * Math.PI * (N - 1 - j)) / (N - 1)); return z; }; return [g(s.m, s.n), g(s.m2, s.n2)]; }, [s.m, s.n, s.m2, s.n2]);
    const items = useMemo((): SceneItem[] => { const a = 0.9 * (1 - s.mix) * Math.cos(1.6 * w1 * p.t), b = 0.9 * s.mix * Math.cos(1.6 * w2 * p.t), z = new Float32Array(N * N); for (let i = 0; i < z.length; i++) z[i] = a * shape[0][i] + b * shape[1][i]; const h = 2.6; return [{ k: 'field', n: N, half: h, z, zMax: 0.95 }, { k: 'line', pts: [[-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0], [-h, -h, 0]], color: pal.ink }]; }, [shape, s.mix, w1, w2, p.t, pal]);
    return <Workbench tall figure={<Scene3D items={items} view={5.2} label="Vibrating square membrane" />} player={<PlayerBar p={p} />} stats={[{ label: 'Pitch against the lowest note', value: w1 / Math.SQRT2 }, ...(s.mix > 0 ? [{ label: 'Second pitch', value: w2 / Math.SQRT2 }] : []), { label: 'Still lines inside', value: s.mix > 0 ? 'they move' : s.m + s.n - 2 }]}
      controls={<><Slider label="Humps in x" tex="m" value={s.m} min={1} max={6} step={1} onChange={(m) => set({ m })} /><Slider label="Humps in y" tex="n" value={s.n} min={1} max={6} step={1} onChange={(n) => set({ n })} /><Slider label="Mix in a second mode" value={s.mix} min={0} max={1} onChange={(mix) => set({ mix })} />{s.mix > 0 && <><Slider label="Second mode, x" value={s.m2} min={1} max={6} step={1} onChange={(m2) => set({ m2 })} /><Slider label="Second mode, y" value={s.n2} min={1} max={6} step={1} onChange={(n2) => set({ n2 })} /></>}</>}
      explain={`A square drum skin obeys the wave equation $u_{tt} = c^2(u_{xx}+u_{yy})$ with its edge held at zero. Its pure vibrations are $$u = \\cos(\\omega_{mn} t)\\,\\sin\\frac{m\\pi x}{L}\\,\\sin\\frac{n\\pi y}{L},\\qquad \\omega_{mn} = \\frac{c\\pi}{L}\\sqrt{m^2+n^2}.$$\n\nEvery motion of the drum is a sum of these modes. The pitches $\\sqrt{m^2+n^2}$ are not whole-number multiples of the lowest one, unlike those of a string. That is why a drum sounds less like a clear note.`} />;
  },
});

/* ------------------------------------------------------------ complex */
type C = [number, number];
const MAPS: Record<string, { name: string; tex: string; f: (z: C) => C; about: string }> = {
  sq: { name: 'z²', tex: 'z^2', f: ([x, y]) => [x * x - y * y, 2 * x * y], about: 'Squaring doubles every angle and squares every distance, so the plane wraps twice around the origin.' },
  exp: { name: 'eᶻ', tex: 'e^z', f: ([x, y]) => [Math.exp(x) * Math.cos(y), Math.exp(x) * Math.sin(y)], about: 'Vertical lines become circles and horizontal lines become rays from the origin.' },
  inv: { name: '1/z', tex: '1/z', f: ([x, y]) => { const r = x * x + y * y; return r < 1e-9 ? [NaN, NaN] : [x / r, -y / r]; }, about: 'Near and far trade places. Straight lines turn into circles through the origin.' },
  sin: { name: 'sin z', tex: '\\sin z', f: ([x, y]) => [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)], about: 'The grid turns into ellipses and hyperbolas that share the foci $\\pm 1$.' },
};
const complex = defineTool({
  defaults: { mode: 'multiply', z: [2, 1] as P2, w: [0.8, 0.9] as P2, map: 'sq' },
  presets: [{ name: 'Times i', state: { mode: 'multiply', z: [2, 1], w: [0, 1] } }, { name: 'Squaring', state: { mode: 'map', map: 'sq' } }, { name: 'Exponential', state: { mode: 'map', map: 'exp' } }],
  View: function Complex({ s, set }: ToolProps<{ mode: string; z: P2; w: P2; map: string }>) {
    const { pal } = useTheme(), p = usePlayer(7), u = ease(p.t / 5), M = MAPS[s.map] ?? MAPS.sq, r = norm(s.w), th = Math.atan2(s.w[1], s.w[0]), zw: P2 = [s.z[0] * s.w[0] - s.z[1] * s.w[1], s.z[0] * s.w[1] + s.z[1] * s.w[0]];
    const items = useMemo((): BoardItem[] => {
      if (s.mode === 'multiply') {
        const at = (t: number): P2 => { const k = 1 + t * (r - 1), a = t * th; return [k * (s.z[0] * Math.cos(a) - s.z[1] * Math.sin(a)), k * (s.z[0] * Math.sin(a) + s.z[1] * Math.cos(a))]; };
        const arc = (a: number, b: number, R: number, color: string): BoardItem => ({ k: 'poly', closed: false, color, width: 3, pts: linspace(a, b, 30).map((q): P2 => [R * Math.cos(q), R * Math.sin(q)]) }), az = Math.atan2(s.z[1], s.z[0]);
        return [{ k: 'circle', c: [0, 0], r: 1, color: pal.axis, dash: true, width: 1.3 }, arc(0, th, 0.55, pal.series[1]), arc(az, az + th * u, 0.8, pal.series[1]), { k: 'poly', closed: false, dash: true, width: 1.5, color: pal.series[2], pts: linspace(0, 1, 40).map(at) }, { k: 'arrow', to: s.w, color: pal.series[1], label: 'w' }, { k: 'arrow', to: s.z, color: pal.series[0], label: 'z' }, { k: 'arrow', to: at(u), color: pal.series[2], width: 5, label: u > 0.98 ? 'zw' : '' }, { k: 'point', at: s.z, color: pal.series[0], drag: 'z' }, { k: 'point', at: s.w, color: pal.series[1], drag: 'w' }];
      }
      const f = (z: C): P2 => { const q = M.f(z); return [(1 - u) * z[0] + u * q[0], (1 - u) * z[1] + u * q[1]]; }, out: BoardItem[] = [];
      for (let i = -8; i <= 8; i++) for (const [vert, color] of [[true, pal.series[0]], [false, pal.series[1]]] as const) { const c = i / 4, pts = linspace(-2, 2, 81).map((q) => f(vert ? [c, q] : [q, c])); let cur: P2[] = []; const flush = () => { if (cur.length > 1) out.push({ k: 'poly', closed: false, pts: cur, color, width: i === 0 ? 2.6 : 1.3 }); cur = []; }; for (const q of pts) { if (!Number.isFinite(q[0]) || norm(q) > 60) flush(); else cur.push(q); } flush(); }
      return out;
    }, [s, u, r, th, M, pal]);
    const drag = useCallback((id: string, q: P2) => set({ [id]: q }), [set]), cx = (c: P2) => `${fmt(c[0], 2)} ${c[1] < 0 ? '−' : '+'} ${fmt(Math.abs(c[1]), 2)}i`;
    return <Workbench figure={<Board items={items} span={s.mode === 'multiply' ? 8 : 7} onDrag={drag} label="Complex numbers in motion" />} player={<PlayerBar p={p} />}
      stats={s.mode === 'multiply' ? [{ label: 'z', value: cx(s.z) }, { label: 'w', value: cx(s.w) }, { label: 'zw', value: cx(zw) }, { label: 'Stretch |w|', value: r }, { label: 'Turn arg w', value: `${fmt((th * 180) / Math.PI, 1)}°` }] : [{ label: 'Progress', value: `${Math.round(u * 100)}%` }]}
      controls={<><Segmented label="Show" value={s.mode} options={[['multiply', 'Multiply'], ['map', 'Map the plane']]} onChange={(mode) => set({ mode })} />{s.mode === 'map' ? <Segmented label="Function" value={s.map} options={Object.entries(MAPS).map(([k, v]): [string, string] => [k, v.name])} onChange={(map) => set({ map })} /> : <p className="text-sm text-soft">Drag z and w.</p>}</>}
      explain={s.mode === 'multiply' ? `Multiplying by a complex number $w$ does two things at once: it stretches by $|w| = ${ftex(r)}$ and turns by the angle of $w$. In polar form, $$r_1e^{i\\theta_1}\\cdot r_2e^{i\\theta_2} = r_1r_2\\,e^{i(\\theta_1+\\theta_2)}.$$ Lengths multiply and angles add.\n\nPut $w$ at $i$ and every multiplication is a quarter turn. Two of them make a half turn, which is the picture behind $i^2=-1$.` : `The function $f(z) = ${M.tex}$ takes a complex number to a complex number, so it moves the whole plane. ${M.about}\n\nLook at the small squares of the grid at the end: they are stretched and turned but still have right angles, wherever $f'(z)\\ne 0$. Functions with a complex derivative preserve angles, and such maps are called conformal. The frames between start and end are a straight-line blend made for the eye.`} />;
  },
});

export default { fourier, eigen, matrix, taylor, descent, optimization, wave, complex };
