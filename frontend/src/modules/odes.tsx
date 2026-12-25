'use client';
import { useCallback, useMemo, useState } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, Field, MathInput, NumberInput, Range, Segmented, Slider, Toggle, useDebounced } from '@/components/ui/controls';
import { Board, type BoardItem, type P2 } from '@/components/viz/Board';
import { PlayerBar, usePlayer } from '@/components/viz/player';
import { Plot } from '@/components/viz/Plot';
import { Scene3D, type SceneItem } from '@/components/viz/Scene3D';
import type { Trace } from '@/lib/latex';
import { compile, toTex, tryCompile, type Fn } from '@/lib/math/expr';
import { fmt, ftex, matTex } from '@/lib/math/linalg';
import { equilibria, sampleAt, solveAdaptive, type Sys } from '@/lib/math/numeric';
import { implicitCurve, linspace } from '@/lib/math/sampling';
import { useTheme } from '@/lib/theme';
import { useParams, type Par } from './params';
import { defineTool, type ToolProps } from './types';

type Box = { x0: number; x1: number; y0: number; y1: number };
const zero: Fn = () => NaN;

/** Short segments (or arrows) of a direction field, about 26px apart on screen. */
function field(dir: (x: number, y: number) => P2, b: Box, color: string, arrows: boolean, n = 24): BoardItem[] {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, st = Math.max(w, h) / n, out: BoardItem[] = [];
  for (let x = Math.ceil(b.x0 / st) * st; x <= b.x1; x += st) for (let y = Math.ceil(b.y0 / st) * st; y <= b.y1; y += st) {
    const [u, v] = dir(x, y), L = Math.hypot(u, v);
    if (!Number.isFinite(L) || L < 1e-12) continue;
    const du = (u / L) * st * 0.36, dv = (v / L) * st * 0.36, a: P2 = [x - du, y - dv], z: P2 = [x + du, y + dv];
    out.push(arrows ? { k: 'arrow', from: a, to: z, color, width: 1.3, opacity: 0.75 } : { k: 'line', a, b: z, color, width: 1.6, opacity: 0.8 });
  }
  return out;
}

const slope = defineTool({
  defaults: { f: 'y (1 - y/3)', pts: [[0, 0.5], [0, 4.5], [0, -0.1]] as P2[], params: [] as Par[], span: 9, cx: 3, cy: 1.5 },
  presets: [
    { name: 'Logistic', state: { f: 'y (1 - y/3)', pts: [[0, 0.5], [0, 4.5], [0, -0.1]], cx: 3, cy: 1.5, span: 9 } },
    { name: 'Decay to t', state: { f: 't - y', pts: [[0, 3], [0, -2], [0, -1]], cx: 2, cy: 1, span: 9 } },
    { name: 'Oscillating', state: { f: 'cos(t) - y/4', pts: [[0, 0], [0, 3]], cx: 6, cy: 0, span: 14 } },
    { name: 'Blow-up', state: { f: 'y^2 - t', pts: [[0, 0.5], [0, 1], [-2, 0]], cx: 2, cy: 0, span: 10 } },
  ],
  View: function Slope({ s, set }: ToolProps<{ f: string; pts: P2[]; params: Par[]; span: number; cx: number; cy: number }>) {
    const { pal } = useTheme(), P = useParams([s.f], ['t', 'y'], s.params, (params) => set({ params }));
    const [box, setBox] = useState<Box>({ x0: -2, x1: 8, y0: -4, y1: 6 }), b = useDebounced(box, 40);
    const items = useMemo((): BoardItem[] => {
      const c = tryCompile(s.f, P.all), f = c.ok ? P.bind(c.value.fn) : zero, sys: Sys = (t, y) => [f(t, y[0])];
      const out = field((t, y) => [1, f(t, y)], b, pal.soft, false), far = (b.y1 - b.y0) * 6 + Math.abs(b.y0) + Math.abs(b.y1), step = (b.x1 - b.x0) / 120;
      s.pts.forEach((p, i) => {
        const col = pal.series[i % 8], half = (t1: number) => { const tr = solveAdaptive(sys, p[0], [p[1]], t1, 1e-6, far, step); return tr.t.map((t, k): P2 => [t, tr.y[k][0]]); };
        if (Number.isFinite(f(p[0], p[1]))) out.push({ k: 'poly', closed: false, width: 2.8, color: col, pts: [...(b.x0 < p[0] ? half(b.x0).reverse() : []), ...(b.x1 > p[0] ? half(b.x1).slice(1) : [])] });
        out.push({ k: 'point', at: p, color: col, drag: String(i) });
      });
      return out;
    }, [s.f, s.pts, P.key, b, pal]); // eslint-disable-line react-hooks/exhaustive-deps
    const drag = useCallback((id: string, p: P2) => set({ pts: s.pts.map((q, i) => (i === +id ? p : q)) }), [s.pts, set]), center = useMemo((): P2 => [s.cx, s.cy], [s.cx, s.cy]);
    return <Workbench figure={<Board items={items} span={s.span} center={center} onView={setBox} onDrag={drag} onTap={(p) => set({ pts: [...s.pts, p].slice(-8) })} label={`Slope field of y' = ${s.f}`} />}
      controls={<><MathInput label="y′ = f(t, y)" value={s.f} vars={P.all} onChange={(f) => set({ f })} />{P.ui}<div className="flex flex-col gap-2"><span className="text-sm font-medium text-soft">Starting points (t, y)</span>{s.pts.map((p, i) => <div key={i} className="flex items-center gap-2"><span className="h-3 w-3 shrink-0 rounded-full" style={{ background: pal.series[i % 8] }} />{[0, 1].map((c) => <NumberInput key={c} label={`Point ${i + 1} ${c ? 'y' : 't'}`} value={p[c]} onChange={(v) => set({ pts: s.pts.map((q, j) => (j === i ? (c ? [q[0], v] : [v, q[1]]) : q)) })} />)}</div>)}</div><Button onClick={() => set({ pts: s.pts.slice(0, 1) })}>Keep only the first</Button></>}
      explain={`The equation $y' = ${toTex(s.f)}$ gives a slope at every point of the plane. Each small dash shows that slope. A solution is a curve that follows the dashes everywhere.\n\nTap the figure to start a solution at that point, or drag a coloured dot. Two solutions of a well-behaved equation never cross, because through each point there is only one way to go. The curves are computed with an adaptive fifth-order Runge-Kutta method.`} />;
  },
});

const phase = defineTool({
  defaults: { f: 'y', g: '-sin(x) - 0.2 y', pts: [[-3, 3], [1.5, 0], [-6, 2.5]] as P2[], params: [] as Par[], nulls: false, span: 14, cx: 0, cy: 0 },
  presets: [
    { name: 'Damped pendulum', state: { f: 'y', g: '-sin(x) - c y', params: [{ name: 'c', value: 0.2, min: 0, max: 2 }], pts: [[-3, 3], [1.5, 0], [-6, 2.5]], span: 14, cx: 0, cy: 0 } },
    { name: 'Predator and prey', state: { f: 'x (1 - y)', g: 'y (x - 1)', pts: [[1, 1.5], [1, 2.2], [1, 3]], span: 5, cx: 2, cy: 2 } },
    { name: 'Van der Pol', state: { f: 'y', g: 'm (1 - x^2) y - x', params: [{ name: 'm', value: 1, min: 0, max: 5 }], pts: [[0.1, 0], [3, 3]], span: 9, cx: 0, cy: 0 } },
    { name: 'Linear system', state: { f: 'a x + b y', g: 'c x + d y', params: [{ name: 'a', value: -0.5, min: -3, max: 3 }, { name: 'b', value: 2, min: -3, max: 3 }, { name: 'c', value: -2, min: -3, max: 3 }, { name: 'd', value: -0.5, min: -3, max: 3 }], pts: [[3, 0], [-3, 1]], span: 9, cx: 0, cy: 0 } },
    { name: 'Two species', state: { f: 'x (3 - x - 2y)', g: 'y (2 - x - y)', pts: [[0.5, 0.4], [3, 2], [0.3, 1.8]], span: 4, cx: 1.6, cy: 1.4 } },
  ],
  View: function Phase({ s, set }: ToolProps<{ f: string; g: string; pts: P2[]; params: Par[]; nulls: boolean; span: number; cx: number; cy: number }>) {
    const { pal } = useTheme(), P = useParams([s.f, s.g], ['x', 'y'], s.params, (params) => set({ params })), player = usePlayer(12);
    const [box, setBox] = useState<Box>({ x0: -7, x1: 7, y0: -7, y1: 7 }), b = useDebounced(box, 40);
    const R = useMemo(() => {
      const cf = tryCompile(s.f, P.all), cg = tryCompile(s.g, P.all), F = cf.ok ? P.bind(cf.value.fn) : zero, G = cg.ok ? P.bind(cg.value.fn) : zero, sys: Sys = (_t, y) => [F(y[0], y[1]), G(y[0], y[1])];
      const far = 8 * Math.max(b.x1 - b.x0, b.y1 - b.y0) + Math.abs(b.x0) + Math.abs(b.y0);
      const tr = s.pts.map((p) => ({ fwd: solveAdaptive(sys, 0, p, 24, 1e-6, far, 0.06), back: solveAdaptive(sys, 0, p, -6, 1e-6, far, 0.06) }));
      return { F, G, tr, eq: equilibria(F, G, [b.x0, b.x1, b.y0, b.y1]) };
    }, [s.f, s.g, s.pts, P.key, b]); // eslint-disable-line react-hooks/exhaustive-deps
    const still = useMemo((): BoardItem[] => {
      const out = field((x, y) => [R.F(x, y), R.G(x, y)], b, pal.soft, true, 20);
      if (s.nulls) for (const [f, c] of [[R.F, pal.series[6]], [R.G, pal.series[3]]] as [Fn, string][]) { const q = implicitCurve(f, [b.x0, b.x1], [b.y0, b.y1], 120); let cur: P2[] = []; q.x.forEach((x, i) => { if (x === null) { if (cur.length > 1) out.push({ k: 'poly', closed: false, pts: cur, color: c, dash: true }); cur = []; } else cur.push([x, q.y[i]!]); }); }
      R.tr.forEach((t, i) => { const pts = (z: typeof t.fwd) => z.y.map((y): P2 => [y[0], y[1]]); out.push({ k: 'poly', closed: false, color: pal.series[i % 8], width: 2.6, pts: [...pts(t.back).reverse(), ...pts(t.fwd).slice(1)] }); });
      for (const e of R.eq) out.push({ k: 'point', at: [e.x, e.y], color: /^stable/.test(e.kind) ? pal.series[5] : /saddle|unstable/.test(e.kind) ? pal.series[7] : pal.series[6], r: 6 });
      s.pts.forEach((p, i) => out.push({ k: 'point', at: p, color: pal.series[i % 8], drag: String(i) }));
      return out;
    }, [R, s.nulls, s.pts, b, pal]);
    const items = useMemo((): BoardItem[] => [...still, ...R.tr.flatMap((t, i): BoardItem[] => { const T = player.t * 2, x = sampleAt(t.fwd, T, 0), y = sampleAt(t.fwd, T, 1); return Number.isFinite(x + y) ? [{ k: 'point', at: [x, y], color: pal.series[i % 8], r: 7 }] : []; })], [still, R, player.t, pal]);
    const drag = useCallback((id: string, p: P2) => set({ pts: s.pts.map((q, i) => (i === +id ? p : q)) }), [s.pts, set]), center = useMemo((): P2 => [s.cx, s.cy], [s.cx, s.cy]);
    return <Workbench figure={<Board items={items} span={s.span} center={center} onView={setBox} onDrag={drag} onTap={(p) => set({ pts: [...s.pts, p].slice(-8) })} label="Phase portrait" />} player={<PlayerBar p={player} />}
      stats={R.eq.slice(0, 6).map((e) => ({ label: `(${fmt(e.x, 2)}, ${fmt(e.y, 2)})`, value: e.kind }))}
      controls={<><MathInput label="x′ = f(x, y)" value={s.f} vars={P.all} onChange={(f) => set({ f })} /><MathInput label="y′ = g(x, y)" value={s.g} vars={P.all} onChange={(g) => set({ g })} />{P.ui}<Toggle label="Nullclines" value={s.nulls} onChange={(nulls) => set({ nulls })} /><Button onClick={() => set({ pts: s.pts.slice(0, 1) })}>Keep only the first path</Button></>}
      explain={`The system $x' = ${toTex(s.f)}$, $\\; y' = ${toTex(s.g)}$ moves the point $(x, y)$ along the arrows. Tap to start a new path. Time runs along the path and is not an axis here.\n\nAt an equilibrium both rates are zero and nothing moves. Nearby, the system behaves like its Jacobian matrix $J$, and the trace and determinant of $J$ name the type: ${R.eq.length ? R.eq.slice(0, 3).map((e) => `at $(${ftex(e.x, 2)}, ${ftex(e.y, 2)})$, $J = ${matTex(e.J, 2)}$, a **${e.kind}**`).join('; ') + '.' : 'none was found in this window.'}\n\nA centre is only certain for linear systems. In a nonlinear one, higher-order terms can turn it into a slow spiral.`} />;
  },
});

interface Eq { v: string; e: string; y0: number }
const systems = defineTool({
  defaults: { eqs: [{ v: 'S', e: '-b S I', y0: 0.99 }, { v: 'I', e: 'b S I - g I', y0: 0.01 }, { v: 'R', e: 'g I', y0: 0 }] as Eq[], params: [{ name: 'b', value: 0.6, min: 0, max: 2 }, { name: 'g', value: 0.15, min: 0, max: 1 }] as Par[], T: 60, view: 'time', twin: false }, limits: { T: [0.01, 2000] },
  presets: [
    { name: 'Epidemic (SIR)', state: { eqs: [{ v: 'S', e: '-b S I', y0: 0.99 }, { v: 'I', e: 'b S I - g I', y0: 0.01 }, { v: 'R', e: 'g I', y0: 0 }], params: [{ name: 'b', value: 0.6, min: 0, max: 2 }, { name: 'g', value: 0.15, min: 0, max: 1 }], T: 60, view: 'time' } },
    { name: 'Lorenz', state: { eqs: [{ v: 'x', e: 's (y - x)', y0: 1 }, { v: 'y', e: 'x (r - z) - y', y0: 1 }, { v: 'z', e: 'x y - b z', y0: 1 }], params: [{ name: 's', value: 10, min: 0, max: 20 }, { name: 'r', value: 28, min: 0, max: 50 }, { name: 'b', value: 2.667, min: 0, max: 5 }], T: 40, view: 'space' } },
    { name: 'Predator and prey', state: { eqs: [{ v: 'x', e: 'x (1 - y)', y0: 2 }, { v: 'y', e: '0.6 y (x - 1)', y0: 1 }], T: 30, view: 'time' } },
    { name: 'Driven oscillator', state: { eqs: [{ v: 'x', e: 'v', y0: 1 }, { v: 'v', e: '-x - c v + F cos(w t)', y0: 0 }], params: [{ name: 'c', value: 0.1, min: 0, max: 2 }, { name: 'F', value: 0.5, min: 0, max: 2 }, { name: 'w', value: 0.9, min: 0, max: 3 }], T: 80, view: 'time' } },
  ],
  View: function Systems({ s, set }: ToolProps<{ eqs: Eq[]; params: Par[]; T: number; view: string; twin: boolean }>) {
    const { pal } = useTheme(), vars = ['t', ...s.eqs.map((q) => q.v)], P = useParams(s.eqs.map((q) => q.e), vars, s.params, (params) => set({ params }));
    const view = s.view === 'space' && s.eqs.length < 3 ? 'plane' : s.view;
    const R = useMemo(() => {
      try {
        const f = s.eqs.map((q) => P.bind(compile(q.e, P.all).fn)), sys: Sys = (t, y) => f.map((g) => g(t, ...y)), y0 = s.eqs.map((q) => q.y0);
        const go = (y: number[]) => solveAdaptive(sys, 0, y, s.T, 1e-8, 1e7, s.T / 600);
        return { a: go(y0), b: s.twin ? go(y0.map((v, i) => (i ? v : v + 1e-4))) : null };
      } catch { return null; }
    }, [s, P.key]); // eslint-disable-line react-hooks/exhaustive-deps
    const data = useMemo((): Trace[] => {
      if (!R) return [];
      const col = (tr: typeof R.a, i: number) => tr.y.map((y) => y[i]), sets = R.b ? [R.a, R.b] : [R.a];
      return sets.flatMap((tr, k): Trace[] => {
        const l = (i: number): Trace => ({ color: pal.series[i], width: k ? 1.6 : 2.6, ...(k ? { dash: 'dash' } : {}) }), sfx = k ? ' (shifted start)' : '';
        if (view === 'time') return s.eqs.map((q, i) => ({ type: 'scatter', mode: 'lines', name: q.v + sfx, x: tr.t, y: col(tr, i), line: l(i), hovertemplate: `t = %{x:.3g}<br>${q.v} = %{y:.4g}<extra></extra>` }));
        if (view === 'plane') return [{ type: 'scatter', mode: 'lines', name: `path${sfx}`, x: col(tr, 0), y: col(tr, 1), line: l(k), hovertemplate: '(%{x:.4g}, %{y:.4g})<extra></extra>' }];
        return [{ type: 'scatter3d', mode: 'lines', name: `path${sfx}`, x: col(tr, 0), y: col(tr, 1), z: col(tr, 2), line: { color: pal.series[k], width: 3 }, hoverinfo: 'skip' }];
      });
    }, [R, view, s.eqs, pal]);
    const [a, c, d] = s.eqs.map((q) => q.v);
    const layout = useMemo((): Trace => (view === 'space' ? { scene: { xaxis: { title: { text: a } }, yaxis: { title: { text: c } }, zaxis: { title: { text: d } } }, showlegend: false } : { xaxis: { title: { text: view === 'time' ? 't' : a } }, yaxis: { title: { text: view === 'time' ? 'value' : c } }, showlegend: true, uirevision: `${view}${s.T}` }), [view, a, c, d, s.T]);
    const end = R?.a.y.at(-1), sep = R?.b && end && R.b.y.at(-1) ? Math.hypot(...end.map((v, i) => v - R.b!.y.at(-1)![i])) : null;
    return <Workbench tall={view === 'space'} figure={<Plot data={data} layout={layout} label="Solution of the system" />}
      stats={[...(end ? s.eqs.map((q, i) => ({ label: `${q.v} at t = ${fmt(R!.a.t.at(-1)!, 1)}`, value: end[i] })) : []), ...(sep !== null ? [{ label: 'Gap between the two paths', value: sep }] : []), { label: 'Solver steps', value: R?.a.t.length ?? 0 }]}
      controls={<><Segmented label="View" value={view} options={[['time', 'Over time'], ['plane', 'Plane'], ...(s.eqs.length > 2 ? [['space', '3D'] as [string, string]] : [])]} onChange={(v) => set({ view: v })} />{s.eqs.map((q, i) => <div key={q.v}><MathInput label={`${q.v}′`} color={pal.series[i]} value={q.e} vars={P.all} onChange={(e) => set({ eqs: s.eqs.map((r, j) => (j === i ? { ...r, e } : r)) })} /><div className="mt-1.5 flex items-center gap-2 text-sm text-soft"><span className="shrink-0">{q.v}(0) =</span><NumberInput label={`Initial ${q.v}`} value={q.y0} onChange={(y0) => set({ eqs: s.eqs.map((r, j) => (j === i ? { ...r, y0 } : r)) })} /></div></div>)}{P.ui}<Slider label="End time" value={s.T} min={1} max={200} step={1} onChange={(T) => set({ T })} /><Toggle label="Second start, shifted by 0.0001" value={s.twin} onChange={(twin) => set({ twin })} /></>}
      explain={`$$\\begin{aligned}${s.eqs.map((q) => `${q.v}' &= ${toTex(q.e)}`).join('\\\\')}\\end{aligned}$$\n\nThe solver takes adaptive Runge-Kutta steps (Dormand-Prince, order 5), making them smaller where the solution changes quickly. The variable $t$ may appear in the formulas.\n\nTurn on the second start to test sensitivity. In the epidemic model the two solutions stay together. In the Lorenz system a shift of $0.0001$ grows until the paths have nothing in common. That is chaos: the rule is exact, yet long-range prediction is impossible in practice.`} />;
  },
});

/* ---------------------------------------------------------------- PDE */
interface Frames { x: number[]; u: Float64Array[]; dt: number; note: string }
function heat1d(f: Fn, r: number, scheme: string, T: number): Frames {
  const N = 60, h = 1 / N, dt = r * h * h, steps = Math.min(60000, Math.ceil(T / dt)), every = Math.max(1, Math.floor(steps / 160)), x = linspace(0, 1, N + 1);
  let u = Float64Array.from(x, (v, i) => (i === 0 || i === N ? 0 : f(v) || 0));
  const out = [u];
  for (let k = 1; k <= steps; k++) {
    const n = new Float64Array(N + 1);
    if (scheme === 'ftcs') for (let i = 1; i < N; i++) n[i] = u[i] + r * (u[i + 1] - 2 * u[i] + u[i - 1]);
    else { // Crank-Nicolson with the Thomas algorithm
      const a = -r / 2, b = 1 + r, cp = new Float64Array(N + 1), dp = new Float64Array(N + 1);
      for (let i = 1; i < N; i++) { const d = u[i] + (r / 2) * (u[i + 1] - 2 * u[i] + u[i - 1]), m = b - a * cp[i - 1]; cp[i] = a / m; dp[i] = (d - a * dp[i - 1]) / m; }
      for (let i = N - 1; i > 0; i--) n[i] = dp[i] - cp[i] * n[i + 1];
    }
    u = n;
    if (k % every === 0) out.push(u);
    if (Math.abs(u[N >> 1]) > 1e6) break;
  }
  return { x, u: out, dt: dt * every, note: '' };
}
function wave1d(f: Fn, r: number, T: number): Frames {
  const N = 200, h = 1 / N, dt = r * h, steps = Math.ceil(T / dt), every = Math.max(1, Math.floor(steps / 240)), x = linspace(0, 1, N + 1);
  let p = Float64Array.from(x, (v, i) => (i === 0 || i === N ? 0 : f(v) || 0)), u = new Float64Array(N + 1);
  for (let i = 1; i < N; i++) u[i] = p[i] + ((r * r) / 2) * (p[i + 1] - 2 * p[i] + p[i - 1]);
  const out = [p];
  for (let k = 2; k <= steps; k++) { const n = new Float64Array(N + 1); for (let i = 1; i < N; i++) n[i] = 2 * u[i] - p[i] + r * r * (u[i + 1] - 2 * u[i] + u[i - 1]); p = u; u = n; if (k % every === 0) out.push(u); if (Math.abs(u[N >> 1]) > 1e6) break; }
  return { x, u: out, dt: dt * every, note: '' };
}
function wave2d(): Float32Array[] { // a drop falling on a square membrane with fixed edges
  const n = 61, r2 = 0.3, at = (i: number, j: number) => j * n + i;
  let p = new Float32Array(n * n);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) p[at(i, j)] = 1.4 * Math.exp(-((i - 20) ** 2 + (j - 36) ** 2) / 22);
  let u = p.slice();
  const out = [p];
  for (let k = 0; k < 480; k++) { const w = new Float32Array(n * n); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = at(i, j); w[q] = 2 * u[q] - p[q] + r2 * (u[q + 1] + u[q - 1] + u[q + n] + u[q - n] - 4 * u[q]); } p = u; u = w; if (k % 2) out.push(u); }
  return out;
}
function laplace([top, right, bottom, left]: number[]): number[][][] {
  const n = 41, g = Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => (j === n - 1 ? top : j === 0 ? bottom : i === 0 ? left : i === n - 1 ? right : 0))), out = [g.map((r) => [...r])];
  for (let k = 1; k <= 1600; k++) { for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) g[j][i] = (g[j][i - 1] + g[j][i + 1] + g[j - 1][i] + g[j + 1][i]) / 4; if (k % 16 === 0) out.push(g.map((r) => [...r])); }
  return out;
}
const PDE_TEXT: Record<string, string> = {
  heat: 'The heat equation $$\\frac{\\partial u}{\\partial t} = \\frac{\\partial^2 u}{\\partial x^2}$$ says that a place warms up when it is colder than the average of its neighbours. Bumps flatten out, and sharp features vanish first because a wave $\\sin(k\\pi x)$ decays like $e^{-k^2\\pi^2 t}$.\n\nThe explicit scheme is stable only while $r = \\Delta t/\\Delta x^2 \\le \\tfrac12$. Push $r$ just above $0.5$ and errors grow at every step until the picture explodes. Crank-Nicolson stays stable for every $r$.',
  wave: 'The wave equation $$\\frac{\\partial^2 u}{\\partial t^2} = \\frac{\\partial^2 u}{\\partial x^2}$$ describes a string fixed at both ends. The starting shape splits into two halves that run in opposite directions and come back upside down after each reflection.\n\nThe leapfrog scheme needs $\\Delta t/\\Delta x \\le 1$ (the CFL condition): information may not travel more than one grid cell per step.',
  membrane: 'In two dimensions the wave equation is $$\\frac{\\partial^2 u}{\\partial t^2} = \\frac{\\partial^2 u}{\\partial x^2} + \\frac{\\partial^2 u}{\\partial y^2}.$$ One bump spreads as a ring. The rings bounce off the fixed edges with their sign reversed and interfere with each other.',
  laplace: "Laplace's equation $$\\frac{\\partial^2 u}{\\partial x^2} + \\frac{\\partial^2 u}{\\partial y^2} = 0$$ describes a plate whose temperature has settled. Every point equals the average of its neighbours, so the hottest and coldest places are always on the edge.\n\nThe Gauss-Seidel method starts from zero and keeps replacing each value by the average of its four neighbours. Play to watch the edge values soak in.",
};
const pde = defineTool({
  defaults: { kind: 'heat', f: '{0.3 < x < 0.6: 1, 0}', r: 0.4, scheme: 'ftcs', edge: [1, 0, 0, 0.5] }, limits: { r: [0.05, 5] },
  presets: [{ name: 'Hot block', state: { kind: 'heat', f: '{0.3 < x < 0.6: 1, 0}', r: 0.4, scheme: 'ftcs' } }, { name: 'Unstable scheme', state: { kind: 'heat', f: 'sin(pi x)', r: 0.52, scheme: 'ftcs' } }, { name: 'Plucked string', state: { kind: 'wave', f: '{x < 0.3: x/0.3, (1-x)/0.7}', r: 1 } }, { name: 'Pulse', state: { kind: 'wave', f: 'exp(-600 (x-0.3)^2)', r: 1 } }],
  View: function Pde({ s, set }: ToolProps<{ kind: string; f: string; r: number; scheme: string; edge: number[] }>) {
    const { pal } = useTheme(), p = usePlayer(8), u = p.t / p.duration, r = s.kind === 'wave' ? Math.min(1.05, s.r) : s.r;
    const fr = useMemo(() => { if (s.kind !== 'heat' && s.kind !== 'wave') return null; const c = tryCompile(s.f), f = c.ok ? c.value.fn : zero; return s.kind === 'heat' ? heat1d(f, r, s.scheme, 0.12) : wave1d(f, r, 2); }, [s.kind, s.f, r, s.scheme]);
    const mem = useMemo(() => (s.kind === 'membrane' ? wave2d() : null), [s.kind]), lap = useMemo(() => (s.kind === 'laplace' ? laplace(s.edge) : null), [s.kind, s.edge]);
    const pick = (n: number) => Math.min(n - 1, Math.floor(u * n)), k = fr ? pick(fr.u.length) : mem ? pick(mem.length) : lap ? pick(lap.length) : 0;
    const data = useMemo((): Trace[] => {
      if (fr) return [{ type: 'scatter', mode: 'lines', name: 'start', x: fr.x, y: [...fr.u[0]], line: { color: pal.soft, width: 1.5, dash: 'dash' }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'lines', name: 'u(x, t)', x: fr.x, y: [...fr.u[k]], line: { color: pal.series[1], width: 3 }, hovertemplate: 'x = %{x:.3f}<br>u = %{y:.4f}<extra></extra>' }];
      if (lap) { const q = linspace(0, 1, 41); return [{ type: 'heatmap', x: q, y: q, z: lap[k], colorscale: pal.seq, zmin: Math.min(...s.edge), zmax: Math.max(...s.edge, Math.min(...s.edge) + 1e-6), colorbar: { thickness: 12, tickfont: { color: pal.soft }, outlinewidth: 0 }, hovertemplate: '(%{x:.2f}, %{y:.2f})<br>u = %{z:.3f}<extra></extra>' }]; }
      return [];
    }, [fr, lap, k, pal, s.edge]);
    const layout = useMemo((): Trace => (s.kind === 'laplace' ? { xaxis: { title: { text: 'x' }, range: [0, 1], constrain: 'domain' }, yaxis: { title: { text: 'y' }, range: [0, 1], scaleanchor: 'x', constrain: 'domain' } } : { xaxis: { range: [0, 1], title: { text: 'x' } }, yaxis: { range: s.kind === 'wave' ? [-1.25, 1.25] : [-0.25, 1.25], title: { text: 'u' } }, showlegend: true, uirevision: s.kind }), [s.kind]);
    const items = useMemo((): SceneItem[] => (mem ? [{ k: 'field', n: 61, half: 3, z: mem[k], zMax: 0.55 }] : []), [mem, k]);
    return <Workbench tall={s.kind === 'membrane'} player={<PlayerBar p={p} />} figure={s.kind === 'membrane' ? <Scene3D items={items} view={5.6} label="Vibrating membrane" /> : <Plot data={data} layout={layout} label={`${s.kind} equation`} />}
      stats={fr ? [{ label: 'Time', value: k * fr.dt }, { label: 'Highest value', value: Math.max(...fr.u[k]) }, { label: 'Stable?', value: s.kind === 'heat' ? (s.scheme === 'cn' || r <= 0.5 ? 'Yes' : 'No, r > 0.5') : r <= 1 ? 'Yes' : 'No, ratio > 1' }] : lap ? [{ label: 'Sweeps', value: k * 16 }, { label: 'Value at the centre', value: lap[k][20][20] }] : []}
      controls={<><div className="grid grid-cols-2 gap-1.5">{([['heat', 'Heat'], ['wave', 'Wave on a string'], ['membrane', 'Membrane'], ['laplace', 'Steady heat']] as const).map(([id, n]) => <Button key={id} aria-pressed={s.kind === id} variant={s.kind === id ? 'main' : 'soft'} onClick={() => { p.seek(0); set({ kind: id, ...(id === 'wave' ? { r: 1, f: '{x < 0.3: x/0.3, (1-x)/0.7}' } : id === 'heat' ? { r: 0.4 } : {}) }); }}>{n}</Button>)}</div>
        {fr && <><MathInput label="Starting shape u(x, 0) on 0 ≤ x ≤ 1" value={s.f} onChange={(f) => set({ f })} />{s.kind === 'heat' && <Segmented label="Scheme" value={s.scheme} options={[['ftcs', 'Explicit'], ['cn', 'Crank-Nicolson']]} onChange={(scheme) => set({ scheme })} />}<Slider label="Step ratio" tex={s.kind === 'heat' ? 'r=\\Delta t/\\Delta x^2' : 'r=\\Delta t/\\Delta x'} value={r} min={0.05} max={s.kind === 'heat' ? (s.scheme === 'cn' ? 5 : 0.6) : 1.05} onChange={(q) => set({ r: q })} /></>}
        {lap && ['Top', 'Right', 'Bottom', 'Left'].map((n, i) => <Field key={n} label={`${n} edge`}><NumberInput label={`${n} edge`} value={s.edge[i]} onChange={(v) => set({ edge: s.edge.map((q, j) => (j === i ? v : q)) })} /></Field>)}</>}
      explain={PDE_TEXT[s.kind] ?? ''} />;
  },
});
void Range;

export default { slope, phase, systems, pde };
