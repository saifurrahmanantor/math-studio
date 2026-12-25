'use client';
import { useMemo } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, DataTable, Field, MathInput, MatrixInput, NumberInput, Range, Segmented, Slider, Toggle } from '@/components/ui/controls';
import { MatrixStage, type Block } from '@/components/viz/MatrixStage';
import { Plot } from '@/components/viz/Plot';
import { Scene3D, type P3, type SceneItem } from '@/components/viz/Scene3D';
import type { Trace } from '@/lib/latex';
import { derivativeFn, toTex, tryCompile, type Fn } from '@/lib/math/expr';
import { det, fmt, ftex, gaussian, lu, matmul, matTex, qr, transpose, vecTex, type Mat } from '@/lib/math/linalg';
import { bisection, METHOD_NAMES, METHOD_ORDER, newton as runNewton, sampleAt, secant, solveAdaptive, solveFixed, type Method, type Sys } from '@/lib/math/numeric';
import { useTheme } from '@/lib/theme';
import { fitY, line } from './calculus';
import { defineTool, type ToolProps } from './types';

type R2 = [number, number];
const safe = (e: string, v = ['x']): Fn => { const c = tryCompile(e, v); return c.ok ? c.value.fn : () => NaN; };
const base = (x: R2, y: R2, xl = 'x', yl = 'y'): Trace => ({ xaxis: { range: x, title: { text: xl } }, yaxis: { range: y, title: { text: yl } }, showlegend: true, uirevision: `${x}|${y}` });
const marks = (x: number[], y: number[], color: string, name: string, surface: string, size = 10): Trace => ({ type: 'scatter', mode: 'markers', x, y, name, marker: { color, size, line: { color: surface, width: 2 } }, hovertemplate: `${name}<br>(%{x:.6g}, %{y:.4g})<extra></extra>` });
/** Error against iteration on a log scale: the shape of convergence. */
const conv = (sets: [string, number[]][], colors: string[]): Trace[] => sets.map(([name, e], i) => ({ type: 'scatter', mode: 'lines+markers', name, x: e.map((_, k) => k), y: e.map((v) => (v > 0 ? v : null)), line: { color: colors[i], width: 2.4 }, marker: { size: 8, color: colors[i] }, hovertemplate: `${name}<br>step %{x}: %{y:.2e}<extra></extra>` }));
const CONV_LAYOUT = { xaxis: { title: { text: 'step' } }, yaxis: { type: 'log', title: { text: 'error' }, exponentformat: 'power' }, showlegend: true };

const newton = defineTool({
  defaults: { f: 'x^3 - 2x - 5', x0: 0.6, k: 3, x: [-3, 4] as R2 }, limits: { k: [0, 50] },
  presets: [{ name: "Newton's own cubic", state: { f: 'x^3 - 2x - 5', x0: 0.6, x: [-3, 4], k: 3 } }, { name: 'Square root of 2', state: { f: 'x^2 - 2', x0: 3, x: [-0.5, 3.5], k: 2 } }, { name: 'Stuck in a loop', state: { f: 'x^3 - 2x + 2', x0: 0, x: [-3, 3], k: 5 } }, { name: 'Runs away', state: { f: 'atan(x)', x0: 1.5, x: [-6, 6], k: 3 } }, { name: 'Double root (slow)', state: { f: '(x-1)^2 (x+1)', x0: 2.5, x: [-2, 3], k: 5 } }],
  View: function Newton({ s, set }: ToolProps<{ f: string; x0: number; k: number; x: R2 }>) {
    const { pal } = useTheme(), f = useMemo(() => safe(s.f), [s.f]), d = useMemo(() => (tryCompile(s.f).ok ? derivativeFn(s.f) : { fn: () => NaN, text: null }), [s.f]);
    const R = useMemo(() => runNewton(f, d.fn, s.x0), [f, d, s.x0]), k = Math.min(s.k, R.steps.length - 1), y = useMemo(() => fitY([f], s.x), [f, s.x]);
    const data = useMemo((): Trace[] => {
      const out = [line(f, s.x, pal.series[0], 'f(x)', y[1] - y[0])], X: (number | null)[] = [], Y: (number | null)[] = [], vx: (number | null)[] = [], vy: (number | null)[] = [];
      for (let i = 0; i < k; i++) { const a = R.steps[i], b = R.steps[i + 1]; if (!b) break; X.push(a.x, b.x, null); Y.push(a.fx, 0, null); vx.push(b.x, b.x, null); vy.push(0, b.fx, null); }
      if (X.length) out.push({ type: 'scatter', mode: 'lines', x: X, y: Y, name: 'tangent', line: { color: pal.series[1], width: 2.4 }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'lines', x: vx, y: vy, name: 'up to the curve', line: { color: pal.soft, width: 1.4, dash: 'dash' }, hoverinfo: 'skip' });
      const st = R.steps.slice(0, k + 1); out.push(marks(st.map((q) => q.x), st.map(() => 0), pal.series[3], 'guesses', pal.surface));
      return out;
    }, [f, R, k, s.x, y, pal]);
    const layout = useMemo(() => base(s.x, y), [s.x, y]), cur = R.steps[k];
    return <Workbench figure={<Plot data={data} layout={layout} label={`Newton iteration for ${s.f}`} onPick={(x) => set({ x0: +x.toFixed(2), k: 0 })} />}
      stats={[{ label: 'Step', value: `${k} of ${R.steps.length - 1}` }, { label: 'Current guess', value: cur?.x ?? NaN }, { label: 'f there', value: cur?.fx ?? NaN }, { label: 'Outcome', value: R.message }]}
      below={<section className="glass p-4"><DataTable caption="Newton steps" head={['n', 'xₙ', 'f(xₙ)', "f'(xₙ)", 'Next move']} rows={R.steps.map((q) => [String(q.n), q.x, q.fx, q.slope ?? NaN, q.err])} active={k} /></section>}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} /><Slider label="First guess" tex="x_0" value={s.x0} min={s.x[0]} max={s.x[1]} onChange={(x0) => set({ x0 })} /><Slider label="Steps shown" value={k} min={0} max={Math.max(1, R.steps.length - 1)} step={1} onChange={(q) => set({ k: q })} /><div className="flex gap-2"><Button className="flex-1" disabled={k === 0} onClick={() => set({ k: k - 1 })}>Back</Button><Button className="flex-1" variant="main" disabled={k >= R.steps.length - 1} onClick={() => set({ k: k + 1 })}>Next step</Button></div><Range label="Window (x)" value={s.x} onChange={(x) => set({ x })} /></>}
      explain={`To solve $${toTex(s.f)} = 0$, stand at a guess, draw the tangent, and walk down it to the axis. That crossing is the next guess: $$x_{n+1} = x_n - \\frac{f(x_n)}{f'(x_n)}${d.text ? `,\\qquad f'(x) = ${toTex(d.text)}` : ''}.$$ Tap the graph to choose another start.\n\nNear a simple root the number of correct digits roughly doubles at each step. Far from one there is no guarantee: the presets show a loop that never ends and a start that runs away to infinity. At a double root the method still works, but the error only halves each time.`} />;
  },
});

const bisect = defineTool({
  defaults: { f: 'cos(x) - x', a: 0, b: 1.5, k: 3 }, limits: { k: [0, 60] },
  presets: [{ name: 'cos x = x', state: { f: 'cos(x) - x', a: 0, b: 1.5, k: 3 } }, { name: 'Cubic', state: { f: 'x^3 - x - 2', a: 1, b: 2, k: 4 } }, { name: 'No sign change', state: { f: 'x^2 + 1', a: -1, b: 1 } }],
  View: function Bisect({ s, set }: ToolProps<{ f: string; a: number; b: number; k: number }>) {
    const { pal } = useTheme(), f = useMemo(() => safe(s.f), [s.f]), R = useMemo(() => bisection(f, s.a, s.b, 1e-12), [f, s.a, s.b]), S = useMemo(() => secant(f, s.a, s.b, 1e-13), [f, s.a, s.b]);
    const w = Math.abs(s.b - s.a) || 1, x = useMemo((): R2 => [Math.min(s.a, s.b) - w * 0.15, Math.max(s.a, s.b) + w * 0.15], [s.a, s.b, w]), y = useMemo(() => fitY([f], x), [f, x]), k = Math.max(0, Math.min(s.k, R.steps.length - 1)), st = R.steps[k];
    const data = useMemo((): Trace[] => {
      const out: Trace[] = [];
      if (st) out.push({ type: 'scatter', mode: 'lines', name: 'current bracket', x: [st.a, st.b, st.b, st.a], y: [y[0], y[0], y[1], y[1]], fill: 'toself', fillcolor: `${pal.series[3]}38`, line: { color: pal.series[3], width: 1 }, hoverinfo: 'skip' });
      out.push(line(f, x, pal.series[0], 'f(x)', y[1] - y[0]));
      if (st) out.push(marks([st.a!, st.b!], [f(st.a!), f(st.b!)], pal.series[2], 'ends', pal.surface), marks([st.x], [st.fx], pal.series[1], 'midpoint', pal.surface, 13));
      return out;
    }, [f, x, y, st, pal]);
    const layout = useMemo(() => base(x, y), [x, y]), root = R.root ?? NaN;
    const err = useMemo(() => conv([['Bisection', R.steps.slice(0, 40).map((q) => Math.abs(q.x - root))], ['Secant', S.root !== null ? S.steps.map((q) => Math.abs(q.x - S.root!)) : []]], pal.series), [R, S, root, pal]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Bisection for ${s.f}`} />}
      stats={[{ label: 'Midpoint', value: st?.x ?? NaN }, { label: 'Error at most', value: st?.err ?? NaN }, { label: 'Bisection', value: R.message }, { label: 'Secant', value: S.message }]}
      below={<section className="glass p-4"><h2 className="font-display text-lg font-semibold">Error at each step (log scale)</h2><div className="h-60"><Plot primary={false} data={err} layout={CONV_LAYOUT} label="Convergence" /></div></section>}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} /><div className="grid grid-cols-2 gap-3"><Field label="Left end a"><NumberInput label="a" value={s.a} onChange={(a) => set({ a })} /></Field><Field label="Right end b"><NumberInput label="b" value={s.b} onChange={(b) => set({ b })} /></Field></div><Slider label="Step" value={k} min={0} max={Math.max(1, R.steps.length - 1)} step={1} onChange={(q) => set({ k: q })} /><div className="flex gap-2"><Button className="flex-1" disabled={k === 0} onClick={() => set({ k: k - 1 })}>Back</Button><Button className="flex-1" variant="main" disabled={k >= R.steps.length - 1} onClick={() => set({ k: k + 1 })}>Next step</Button></div></>}
      explain={`If a continuous function has opposite signs at $a$ and $b$, it must cross zero in between (the intermediate value theorem). Bisection looks at the midpoint, keeps the half where the sign still changes, and repeats. The bracket halves every time, so after $n$ steps the error is at most $\\frac{b-a}{2^{n+1}}$. It is slow but cannot fail.\n\nThe secant method draws a line through the last two points instead. It drops the safety net and gains speed: its error falls faster and faster, with order about $1.618$, the golden ratio.`} />;
  },
});

const steppers = defineTool({
  defaults: { f: 'y sin(t)', y0: 1, T: 10, h: 0.5, on: { euler: true, heun: true, midpoint: false, rk4: true } }, limits: { h: [0.001, 5], T: [0.1, 200] },
  presets: [{ name: 'Smooth wave', state: { f: 'y sin(t)', y0: 1, T: 10, h: 0.5 } }, { name: 'Growth', state: { f: 'y', y0: 1, T: 3, h: 0.5 } }, { name: 'Stiff: Euler explodes', state: { f: '-15 (y - cos(t))', y0: 0, T: 3, h: 0.14 } }],
  View: function Steppers({ s, set }: ToolProps<{ f: string; y0: number; T: number; h: number; on: Record<Method, boolean> }>) {
    const { pal } = useTheme(), all: Method[] = ['euler', 'heun', 'midpoint', 'rk4'];
    const R = useMemo(() => { const f = safe(s.f, ['t', 'y']), sys: Sys = (t, y) => [f(t, y[0])], ref = solveAdaptive(sys, 0, [s.y0], s.T, 1e-10, 1e9, s.T / 400), at = ref.t.at(-1)! >= s.T - 1e-6 ? ref.y.at(-1)![0] : NaN; const run = (m: Method, h: number) => solveFixed(sys, 0, [s.y0], s.T, h, m, 1e9), er = (m: Method, h: number) => { const t = run(m, h); return t.t.at(-1)! >= s.T - 1e-6 ? Math.abs(t.y.at(-1)![0] - at) : Infinity; }; return { ref, tr: all.map((m) => run(m, s.h)), err: all.map((m) => er(m, s.h)), half: all.map((m) => er(m, s.h / 2)) }; }, [s.f, s.y0, s.T, s.h]); // eslint-disable-line react-hooks/exhaustive-deps
    const y = useMemo(() => { const v = fitY([(t) => sampleAt(R.ref, t)], [0, s.T]), p = (v[1] - v[0]) * 0.25; return [v[0] - p, v[1] + p] as R2; }, [R, s.T]);
    const data = useMemo((): Trace[] => [{ type: 'scatter', mode: 'lines', name: 'true solution', x: R.ref.t, y: R.ref.y.map((q) => q[0]), line: { color: pal.ink, width: 2.2 }, hoverinfo: 'skip' }, ...all.flatMap((m, i): Trace[] => (s.on[m] ? [{ type: 'scatter', mode: 'lines+markers', name: METHOD_NAMES[m], x: R.tr[i].t, y: R.tr[i].y.map((q) => q[0]), line: { color: pal.series[i], width: 2 }, marker: { size: 7, color: pal.series[i] }, hovertemplate: `${METHOD_NAMES[m]}<br>t = %{x:.3g}, y = %{y:.6g}<extra></extra>` }] : []))], [R, s.on, pal]); // eslint-disable-line react-hooks/exhaustive-deps
    const layout = useMemo(() => base([0, s.T], y, 't', 'y'), [s.T, y]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Numerical solutions of y' = ${s.f}`} />}
      stats={all.filter((m) => s.on[m]).map((m) => ({ label: `${METHOD_NAMES[m]} error`, value: R.err[all.indexOf(m)] }))}
      below={<section className="glass p-4"><DataTable caption="Order of accuracy" head={['Method', 'Error with h', 'Error with h/2', 'Shrinks by', 'Theory']} rows={all.map((m, i) => [METHOD_NAMES[m], R.err[i], R.half[i], `${fmt(R.err[i] / R.half[i], 1)}×`, `${2 ** METHOD_ORDER[m]}×`])} /></section>}
      controls={<><MathInput label="y′ = f(t, y)" value={s.f} vars={['t', 'y']} onChange={(f) => set({ f })} /><Slider label="Step size" tex="h" value={s.h} min={0.01} max={2} onChange={(h) => set({ h })} /><div className="grid grid-cols-2 gap-3"><Field label="y(0)"><NumberInput label="Initial value" value={s.y0} onChange={(y0) => set({ y0 })} /></Field><Field label="End time"><NumberInput label="End time" value={s.T} min={0.1} max={200} onChange={(T) => set({ T })} /></Field></div><div>{all.map((m) => <Toggle key={m} label={METHOD_NAMES[m]} value={s.on[m]} onChange={(v) => set({ on: { ...s.on, [m]: v } })} />)}</div></>}
      explain={`Every method walks forward in steps of size $h$. **Euler** uses only the slope where it stands: $y_{n+1} = y_n + h f(t_n, y_n)$. **Heun** and **midpoint** look ahead once and correct. **Runge-Kutta 4** blends four slopes: $$y_{n+1} = y_n + \\tfrac{h}{6}(k_1 + 2k_2 + 2k_3 + k_4).$$\n\nThe table halves $h$ and measures what happens. A method of order $p$ should make the error about $2^p$ times smaller: 2 for Euler, 4 for Heun and midpoint, 16 for RK4. The match is good once $h$ is small enough. With a stiff equation a large step makes explicit methods oscillate and blow up, however smooth the true solution is.`} />;
  },
});

/* ------------------------------------------------------ factorisations */
const resize = (A: Mat, n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => A[i]?.[j] ?? (i === j ? 1 : 0)));
const Size = ({ n, onChange }: { n: number; onChange: (n: number) => void }) => <Segmented label="Size" value={String(n)} options={['2', '3', '4', '5'].map((q): [string, string] => [q, `${q}×${q}`])} onChange={(q) => onChange(+q)} />;
const Stepper = ({ k, max, set }: { k: number; max: number; set: (k: number) => void }) => <><Slider label="Step" value={k} min={0} max={Math.max(1, max)} step={1} onChange={set} /><div className="flex gap-2"><Button className="flex-1" disabled={k === 0} onClick={() => set(k - 1)}>Back</Button><Button className="flex-1" variant="main" disabled={k >= max} onClick={() => set(k + 1)}>Next step</Button></div></>;

const gauss = defineTool({
  defaults: { A: [[2, 1, -1], [-3, -1, 2], [-2, 1, 2]] as Mat, b: [8, -11, -3], k: 0 },
  presets: [{ name: 'One solution', state: { A: [[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], b: [8, -11, -3], k: 0 } }, { name: 'No solution', state: { A: [[1, 1, 1], [1, 2, 3], [2, 3, 4]], b: [1, 2, 5], k: 0 } }, { name: 'Endless solutions', state: { A: [[1, 1, 1], [1, 2, 3], [2, 3, 4]], b: [1, 2, 3], k: 0 } }],
  View: function Gauss({ s, set }: ToolProps<{ A: Mat; b: number[]; k: number }>) {
    const R = useMemo(() => gaussian(s.A, s.b), [s.A, s.b]), k = Math.min(s.k, R.steps.length - 1), st = R.steps[k], n = s.A.length;
    return <Workbench figure={<MatrixStage caption={st.text} blocks={[{ name: 'A | b', M: st.M, aug: true, pivot: st.pivot, tint: (i, j) => i > j && j < n && Math.abs(st.M[i][j]) < 1e-12 }]} />}
      stats={[{ label: 'Step', value: `${k + 1} of ${R.steps.length}` }, { label: 'Outcome', value: R.message }, ...(R.x ? R.x.map((v, i) => ({ label: `x${'₁₂₃₄₅'[i]}`, value: v })) : [])]}
      below={<section className="glass p-4"><DataTable caption="All steps" head={['Step', 'What happens']} rows={R.steps.map((q, i) => [String(i + 1), q.text])} active={k} /></section>}
      controls={<><Size n={n} onChange={(m) => set({ A: resize(s.A, m), b: Array.from({ length: m }, (_, i) => s.b[i] ?? 1), k: 0 })} /><MatrixInput label="A" value={s.A} onChange={(A) => set({ A, k: 0 })} /><MatrixInput label="b" value={[s.b]} onChange={(m) => set({ b: m[0], k: 0 })} /><Stepper k={k} max={R.steps.length - 1} set={(q) => set({ k: q })} /></>}
      explain={`Solve $A\\mathbf x = \\mathbf b$ by adding multiples of one row to another. These moves never change the solution. The orange cell is the pivot. Everything below it is cleared to zero, and shaded, until the matrix is a staircase. Then the last equation has one unknown and the rest follow upwards.\n\nBefore each column the largest entry is swapped into the pivot position. This partial pivoting avoids dividing by tiny numbers, which would magnify rounding errors.${R.x ? `\n\nHere $\\mathbf x = ${vecTex(R.x)}$.` : ''}`} />;
  },
});

const luTool = defineTool({
  defaults: { A: [[2, 1, 1], [4, 3, 3], [8, 7, 9]] as Mat, k: 0 },
  View: function Lu({ s, set }: ToolProps<{ A: Mat; k: number }>) {
    const R = useMemo(() => lu(s.A), [s.A]), last = R.steps.length, k = Math.min(s.k, last);
    const blocks: Block[] = k < last ? [{ name: 'U so far', M: R.steps[k].M, pivot: R.steps[k].pivot, tint: (i, j) => i > j && Math.abs(R.steps[k].M[i][j]) < 1e-12 }] : [{ name: 'P', M: R.P }, { name: 'A', M: s.A }, { name: 'L', M: R.L, sep: '=', tint: (i, j) => i > j }, { name: 'U', M: R.U, tint: (i, j) => i <= j }];
    return <Workbench figure={<MatrixStage caption={k < last ? R.steps[k].text : 'The factorisation PA = LU'} blocks={blocks} />}
      stats={[{ label: 'Step', value: `${k + 1} of ${last + 1}` }, { label: 'Determinant', value: det(s.A) }, { label: 'Row swaps', value: R.swaps }, { label: 'Largest error in PA − LU', value: Math.max(...matmul(R.P, s.A).flatMap((r, i) => r.map((v, j) => Math.abs(v - matmul(R.L, R.U)[i][j])))) }]}
      controls={<><Size n={s.A.length} onChange={(m) => set({ A: resize(s.A, m), k: 0 })} /><MatrixInput label="A" value={s.A} onChange={(A) => set({ A, k: 0 })} /><Stepper k={k} max={last} set={(q) => set({ k: q })} /></>}
      explain={`LU decomposition is Gaussian elimination that remembers what it did. $U$ is the staircase that elimination leaves, $L$ stores the multipliers that cleared each entry, and $P$ records the row swaps: $$${matTex(R.P)}A = ${matTex(R.L)}${matTex(R.U)}.$$\n\nThe point is reuse. Factoring costs about $\\tfrac23 n^3$ operations, but afterwards each new right-hand side $\\mathbf b$ needs only two triangular solves, about $2n^2$. The determinant comes free: multiply the diagonal of $U$ and flip the sign once per swap.`} />;
  },
});

const qrTool = defineTool({
  defaults: { A: [[2, 1, 0], [0.5, 2, 0.5], [0, 1, 2]] as Mat, view: 'space', orig: true },
  View: function Qr({ s, set }: ToolProps<{ A: Mat; view: string; orig: boolean }>) {
    const { pal } = useTheme(), R = useMemo(() => qr(s.A), [s.A]), n = s.A.length, view = n === 3 ? s.view : 'matrix';
    const items = useMemo((): SceneItem[] => { if (n !== 3) return []; const a = transpose(s.A) as P3[], q = transpose(R.Q) as P3[]; return [{ k: 'axes', size: 3 }, ...(s.orig ? a.map((v, i): SceneItem => ({ k: 'arrow', to: v, color: pal.series[i], label: `a${'₁₂₃'[i]}`, width: 0.03 })) : []), ...q.map((v, i): SceneItem => ({ k: 'arrow', to: v.map((c) => c * 1.6) as P3, color: pal.series[i], label: `q${'₁₂₃'[i]}`, width: 0.08 }))]; }, [s.A, s.orig, R, n, pal]);
    return <Workbench tall={view === 'space'} figure={view === 'space' ? <Scene3D items={items} view={6} label="Gram-Schmidt in space" /> : <MatrixStage caption="The factorisation A = QR" blocks={[{ name: 'A', M: s.A }, { name: 'Q', M: R.Q, sep: '=' }, { name: 'R', M: R.R, tint: (i, j) => i <= j }]} />}
      stats={[{ label: '|det A| = product of R diagonal', value: R.R.reduce((p, r, i) => p * r[i], 1) }, { label: 'Columns independent?', value: R.deficient ? 'No' : 'Yes' }]}
      below={<section className="glass p-4"><DataTable caption="Gram-Schmidt steps" head={['Step', 'What happens']} rows={R.steps.map((q, i) => [String(i + 1), q])} /></section>}
      controls={<><Size n={n} onChange={(m) => set({ A: resize(s.A, m) })} />{n === 3 && <Segmented label="View" value={view} options={[['space', 'Vectors in 3D'], ['matrix', 'Matrices']]} onChange={(v) => set({ view: v })} />}<MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} />{view === 'space' && <Toggle label="Show the original columns" value={s.orig} onChange={(orig) => set({ orig })} />}</>}
      explain={`Gram-Schmidt straightens the columns of $A$. Keep the direction of $\\mathbf a_1$. From $\\mathbf a_2$ remove its shadow on $\\mathbf q_1$. From $\\mathbf a_3$ remove its shadows on $\\mathbf q_1$ and $\\mathbf q_2$. Scale each result to length 1. The thick arrows (drawn 1.6 times longer) are the perpendicular $\\mathbf q$ vectors.\n\nWriting the shadows into $R$ gives $$${matTex(s.A)} = ${matTex(R.Q)}${matTex(R.R)}.$$ Since $Q^{\\mathsf T}Q = I$, a least-squares problem $A\\mathbf x\\approx\\mathbf b$ turns into the easy triangular system $R\\mathbf x = Q^{\\mathsf T}\\mathbf b$. Repeating the factorisation is also the heart of the QR algorithm for eigenvalues.`} />;
  },
});
void ftex;

export default { newton, bisection: bisect, steppers, gauss, lu: luTool, qr: qrTool };
