'use client';
import { useMemo, useState } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, DataTable, Field, MathInput, NumberInput, Range, Select, Slider } from '@/components/ui/controls';
import { Tex } from '@/components/ui/Tex';
import { Plot } from '@/components/viz/Plot';
import { compute, computeEnabled, type ComputeOp } from '@/lib/compute';
import type { Trace } from '@/lib/latex';
import { compile, derivativeText, freeSymbols, taylorCoefficients, toTex, tryCompile, type Fn } from '@/lib/math/expr';
import { fmt, ftex } from '@/lib/math/linalg';
import { integrate } from '@/lib/math/numeric';
import { linspace } from '@/lib/math/sampling';
import { curveFit, tInv } from '@/lib/math/stats';
import { useTheme } from '@/lib/theme';
import { fitY, line, taylorTex } from './calculus';
import { defineTool, type ToolProps } from './types';

type R2 = [number, number];
const mixHex = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

const sweep = defineTool({
  defaults: { f: 'exp(-a x) cos(3x)', p: 'a', from: 0, to: 1.5, n: 7, x: [0, 8] as R2, metric: 'area' }, limits: { n: [2, 15] },
  presets: [{ name: 'Damping', state: { f: 'exp(-a x) cos(3x)', p: 'a', from: 0, to: 1.5, x: [0, 8], metric: 'area' } }, { name: 'Logistic growth', state: { f: '1/(1 + 9 exp(-r x))', p: 'r', from: 0.3, to: 2, x: [0, 12], metric: 'area' } }, { name: 'Sharpening bell', state: { f: 'exp(-x^2/(2 s^2))/(s sqrt(2 pi))', p: 's', from: 0.4, to: 2, x: [-6, 6], metric: 'max' } }],
  View: function Sweep({ s, set }: ToolProps<{ f: string; p: string; from: number; to: number; n: number; x: R2; metric: string }>) {
    const { pal } = useTheme(), ok = tryCompile(s.f, ['x', s.p]), F: Fn = ok.ok ? ok.value.fn : () => NaN, vals = linspace(s.from, s.to, s.n), others = freeSymbols(s.f, ['x']);
    const y = useMemo(() => fitY(linspace(s.from, s.to, s.n).map((a): Fn => (x) => F(x, a)), s.x), [s]); // eslint-disable-line react-hooks/exhaustive-deps
    const shade = (i: number) => mixHex(pal.dark ? '#84b9f3' : '#257de0', pal.dark ? '#ff9a66' : '#c24a10', s.n > 1 ? i / (s.n - 1) : 0);
    const data = useMemo((): Trace[] => vals.map((a, i) => line((x) => F(x, a), s.x, shade(i), `${s.p} = ${fmt(a, 3)}`, y[1] - y[0], { line: { width: 2.2, color: shade(i) } })), [s, y, pal]); // eslint-disable-line react-hooks/exhaustive-deps
    const M = useMemo(() => { const xs = linspace(...s.x, 1500), g = (a: number): number => { const v = xs.map((x) => F(x, a)); if (s.metric === 'max') return Math.max(...v); if (s.metric === 'min') return Math.min(...v); if (s.metric === 'area') return integrate((x) => F(x, a), ...s.x, 1e-7); if (s.metric === 'argmax') return xs[v.indexOf(Math.max(...v))]; return v.reduce((c, q, i) => c + (i && q * v[i - 1] < 0 ? 1 : 0), 0); }; const as = linspace(s.from, s.to, 60); return { as, v: as.map(g) }; }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
    const mdata = useMemo((): Trace[] => [{ type: 'scatter', mode: 'lines', name: s.metric, x: M.as, y: M.v, line: { color: pal.series[2], width: 2.6 }, hovertemplate: `${s.p} = %{x:.4g}<br>%{y:.5g}<extra></extra>` }], [M, s.metric, s.p, pal]);
    const NAMES: [string, string][] = [['max', 'Highest value'], ['min', 'Lowest value'], ['argmax', 'Place of the maximum'], ['area', 'Integral over the window'], ['roots', 'Number of sign changes']];
    const layout = useMemo(() => ({ xaxis: { range: s.x, title: { text: 'x' } }, yaxis: { range: y, title: { text: 'f' } }, showlegend: true, uirevision: `${s.x}${s.f}` }), [s.x, y, s.f]), ml = useMemo(() => ({ xaxis: { title: { text: s.p } }, yaxis: { title: { text: '' } }, uirevision: s.metric + s.f }), [s.p, s.metric, s.f]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Family of curves ${s.f}`} />} below={<section className="glass p-4"><h2 className="font-display text-lg font-semibold">{NAMES.find((q) => q[0] === s.metric)?.[1]} against {s.p}</h2><div className="h-60"><Plot primary={false} data={mdata} layout={ml} label="Metric against the parameter" /></div></section>}
      controls={<><MathInput label={`f(x) with the parameter ${s.p}`} value={s.f} vars={['x', s.p]} onChange={(f) => { const o = freeSymbols(f, ['x']); set({ f, ...(o.length && !o.includes(s.p) ? { p: o[0] } : {}) }); }} />{others.length > 1 && <p className="text-sm text-bad">Only one parameter can vary. Give the others a number.</p>}<Range label={`Sweep ${s.p}`} value={[s.from, s.to]} onChange={([from, to]) => set({ from, to })} /><Slider label="Curves" value={s.n} min={2} max={15} step={1} onChange={(n) => set({ n })} /><Range label="Window (x)" value={s.x} onChange={(x) => set({ x })} /><Select label="Measure" value={s.metric} options={NAMES} onChange={(metric) => set({ metric })} /></>}
      explain={`The family $f(x) = ${toTex(s.f)}$ is drawn for ${s.n} values of $${s.p}$, from blue at $${ftex(s.from)}$ to orange at $${ftex(s.to)}$. The lower chart measures one feature at 60 values of $${s.p}$.\n\nUse the export button for the curves as CSV or as a pgfplots figure for a paper. The saved project holds every setting, so the figure can be reproduced exactly.`} />;
  },
});

const FIT_DATA = '0 4.95\n1 3.71\n2 2.94\n3 2.21\n4 1.78\n5 1.31\n6 1.09\n7 0.83\n8 0.66\n9 0.55';
const pairs = (t: string) => t.split(/\n/).map((l) => l.trim().split(/[\s,;]+/).map(Number)).filter((r) => r.length >= 2 && Number.isFinite(r[0]) && Number.isFinite(r[1])).slice(0, 2000);
const fit = defineTool({
  defaults: { text: FIT_DATA, f: 'A exp(-k x) + c', p0: [{ name: 'A', v: 4 }, { name: 'k', v: 0.5 }, { name: 'c', v: 0 }] },
  presets: [{ name: 'Decay', state: { text: FIT_DATA, f: 'A exp(-k x) + c', p0: [{ name: 'A', v: 4 }, { name: 'k', v: 0.5 }, { name: 'c', v: 0 }] } }, { name: 'Oscillation', state: { text: Array.from({ length: 25 }, (_, i) => `${i / 2} ${(2.1 * Math.sin(1.3 * (i / 2) + 0.4) + 0.12 * Math.sin(91 * i)).toFixed(3)}`).join('\n'), f: 'A sin(w x + q)', p0: [{ name: 'A', v: 2 }, { name: 'w', v: 1.2 }, { name: 'q', v: 0 }] } }, { name: 'Saturation', state: { text: '0.5 1.7\n1 2.8\n2 4.3\n3 5.0\n5 6.1\n8 6.8\n12 7.4\n20 7.7', f: 'V x/(K + x)', p0: [{ name: 'V', v: 5 }, { name: 'K', v: 1 }] } }],
  View: function Fit({ s, set }: ToolProps<{ text: string; f: string; p0: { name: string; v: number }[] }>) {
    const { pal } = useTheme(), names = useMemo(() => freeSymbols(s.f, ['x']).slice(0, 8), [s.f]), p0 = names.map((n) => s.p0.find((q) => q.name === n)?.v ?? 1), key = p0.join();
    const R = useMemo(() => {
      const d = pairs(s.text), c = tryCompile(s.f, ['x', ...names]); if (!c.ok || !names.length || d.length <= names.length) return { d, r: null, g: null };
      const g = (x: number, p: number[]) => c.value.fn(x, ...p), r = curveFit(g, d.map((q) => q[0]), d.map((q) => q[1]), p0); return { d, r, g };
    }, [s.text, s.f, names, key]); // eslint-disable-line react-hooks/exhaustive-deps
    const [data, resid] = useMemo((): [Trace[], Trace[]] => {
      const x = R.d.map((q) => q[0]), y = R.d.map((q) => q[1]), pts: Trace = { type: 'scatter', mode: 'markers', name: 'data', x, y, marker: { color: pal.series[0], size: 9 }, hovertemplate: '(%{x:.4g}, %{y:.4g})<extra></extra>' };
      if (!R.r || !R.g || !x.length) return [[pts], []];
      const lo = Math.min(...x), hi = Math.max(...x), m = (hi - lo) * 0.06, xs = linspace(lo - m, hi + m, 400), { params: p } = R.r, g = R.g;
      return [[pts, { type: 'scatter', mode: 'lines', name: 'fit', x: xs, y: xs.map((q) => { const v = g(q, p); return Number.isFinite(v) ? v : null; }), line: { color: pal.series[1], width: 2.8 }, hoverinfo: 'skip' }], [{ type: 'scatter', mode: 'markers', name: 'residual', x, y: x.map((q, i) => y[i] - g(q, p)), marker: { color: pal.series[3], size: 8 }, hovertemplate: 'x = %{x:.4g}<br>data − fit = %{y:.4g}<extra></extra>' }]];
    }, [R, pal]);
    const layout = useMemo(() => ({ xaxis: { title: { text: 'x' } }, yaxis: { title: { text: 'y' } }, showlegend: true, uirevision: s.text }), [s.text]), rl = useMemo(() => ({ xaxis: { title: { text: 'x' } }, yaxis: { title: { text: 'data − fit' } }, uirevision: s.text }), [s.text]);
    const t = R.r && R.r.df > 0 ? tInv(0.975, R.r.df) : NaN;
    return <Workbench figure={<Plot data={data} layout={layout} label="Data with fitted model" />}
      stats={[{ label: 'Data points', value: R.d.length }, ...(R.r ? [{ label: 'R²', value: R.r.r2 }, { label: 'Residual error', value: Math.sqrt(R.r.sse / Math.max(1, R.r.df)) }, { label: 'Iterations', value: R.r.iterations }] : [])]}
      below={R.r ? <><section className="glass p-4"><DataTable caption="Fitted parameters" head={['Parameter', 'Estimate', 'Standard error', '95% low', '95% high']} rows={names.map((n, i) => [n, R.r!.params[i], R.r!.se[i], R.r!.params[i] - t * R.r!.se[i], R.r!.params[i] + t * R.r!.se[i]])} /></section><section className="glass p-4"><h2 className="font-display text-lg font-semibold">Residuals</h2><div className="h-56"><Plot primary={false} data={resid} layout={rl} label="Residuals" /></div></section></> : undefined}
      controls={<><Field label="Data, one x and y per line" hint="Spaces, commas, semicolons or tabs. You can paste two spreadsheet columns."><textarea className="field num" rows={8} value={s.text} onChange={(e) => set({ text: e.target.value })} /></Field><MathInput label="Model in x" value={s.f} vars={['x', ...names]} onChange={(f) => set({ f })} />
        {!R.r && <p role="alert" className="text-sm text-bad">{!names.length ? 'Put at least one letter in the model for the fit to adjust.' : R.d.length <= names.length ? `This model needs at least ${names.length + 1} data points.` : 'The fit did not start. Try other first guesses.'}</p>}
        <div className="grid grid-cols-2 gap-3">{names.map((n, i) => <Field key={n} label={`First guess for ${n}`}><NumberInput label={`First guess for ${n}`} value={p0[i]} onChange={(v) => set({ p0: [...s.p0.filter((q) => q.name !== n), { name: n, v }] })} /></Field>)}</div></>}
      explain={`The app looks for the parameters that minimise the sum of squared residuals of $y = ${toTex(s.f)}$. It uses the Levenberg-Marquardt method, which moves between gradient descent and Gauss-Newton as it closes in.\n\nA nonlinear fit can stop at a local minimum, so try different first guesses, above all for frequencies. Standard errors come from the linearised model and assume independent errors of equal size.\n\nLook at the residuals before trusting $R^2$. They should look like noise. Any pattern means the model is missing something.`} />;
  },
});

const OPS: [ComputeOp, string, boolean][] = [['diff', 'Derivative', false], ['series', 'Taylor series', false], ['integrate', 'Antiderivative', true], ['solve', 'Solve = 0', true], ['limit', 'Limit', true], ['factor', 'Factor', true], ['expand', 'Expand', true], ['simplify', 'Simplify', true]];
const algebra = defineTool({
  defaults: { f: 'x^2 exp(-x)', op: 'diff' as string, at: 0, order: 1, out: '', outText: '', key: '' }, limits: { order: [1, 15] },
  View: function Algebra({ s, set }: ToolProps<{ f: string; op: string; at: number; order: number; out: string; outText: string; key: string }>) {
    const { pal } = useTheme(), [busy, setBusy] = useState(false), [err, setErr] = useState(''), key = [s.f, s.op, s.at, s.order].join('|'), remote = OPS.find((o) => o[0] === s.op)?.[2] ?? false;
    const localOut = useMemo(() => {
      if (!tryCompile(s.f).ok) return null;
      if (s.op === 'diff') { const d = derivativeText(s.f, 'x', Math.min(6, s.order)); return d ? { tex: toTex(d), text: d } : null; }
      if (s.op === 'series') try { const c = taylorCoefficients(s.f, s.at, s.order); return { tex: `${taylorTex(c, s.at, 20)} + O\\left(${s.at ? `(x - ${ftex(s.at)})` : 'x'}^{${s.order + 1}}\\right)`, text: c.map((v, k) => `(${v})*(x-(${s.at}))^${k}`).join('+') }; } catch { return null; }
      return null;
    }, [s.f, s.op, s.at, s.order]);
    const out = remote ? (s.key === key && s.out ? { tex: s.out, text: s.outText } : null) : localOut;
    const run = async () => { setBusy(true); setErr(''); try { const r = await compute({ op: s.op as ComputeOp, expr: s.f, at: s.at, order: s.order }); set({ out: r.tex, outText: r.text, key }); } catch (e) { setErr((e as Error).message); } setBusy(false); };
    const data = useMemo((): Trace[] => { const c = tryCompile(s.f), t: Trace[] = []; if (c.ok) t.push(line(c.value.fn, [-6, 6], pal.series[0], 'input')); if (out?.text) try { t.push(line(compile(out.text).fn, [-6, 6], pal.series[1], 'result', 1e9)); } catch { /* the result is not a function of x */ } return t; }, [s.f, out?.text, pal]);
    const y = useMemo(() => { const c = tryCompile(s.f); return c.ok ? fitY([c.value.fn], [-6, 6]) : [-5, 5]; }, [s.f]), layout = useMemo(() => ({ xaxis: { range: [-6, 6], title: { text: 'x' } }, yaxis: { range: y, title: { text: 'y' } }, showlegend: true, uirevision: s.f }), [y, s.f]);
    const F = toTex(s.f), lhs = s.op === 'diff' ? `\\frac{d${s.order > 1 ? `^{${s.order}}` : ''}}{dx${s.order > 1 ? `^{${s.order}}` : ''}}\\left(${F}\\right) =` : s.op === 'integrate' ? `\\int ${F}\\,dx =` : s.op === 'limit' ? `\\lim_{x\\to ${ftex(s.at)}} ${F} =` : s.op === 'solve' ? `${F} = 0:\\quad` : `${F} =`;
    return <Workbench figure={<Plot data={data} layout={layout} label="Input and result" />}
      below={<section className="glass p-5 text-[19px]" aria-live="polite">{out ? <><Tex block>{`${lhs} ${out.tex}`}</Tex><p className="mt-1 break-all font-mono text-sm text-soft">{out.text}</p></> : <p className="text-base text-soft">{remote ? 'Press Compute to get the exact result.' : 'No exact result was found for this input.'}</p>}</section>}
      controls={<><MathInput label="Expression in x" value={s.f} onChange={(f) => set({ f })} /><Select label="Operation" value={s.op} options={OPS.filter((o) => !o[2] || computeEnabled).map((o): [string, string] => [o[0], o[1]])} onChange={(op) => { setErr(''); set({ op, order: op === 'series' ? 6 : 1 }); }} />{(s.op === 'diff' || s.op === 'series') && <Slider label="Order" value={s.order} min={1} max={s.op === 'diff' ? 6 : 15} step={1} onChange={(order) => set({ order })} />}{(s.op === 'series' || s.op === 'limit') && <Field label="Around the point"><NumberInput label="Point" value={s.at} onChange={(at) => set({ at })} /></Field>}{remote && <Button variant="main" disabled={busy || !tryCompile(s.f).ok} onClick={run}>{busy ? 'Working…' : 'Compute'}</Button>}{err && <p role="alert" className="text-sm text-bad">{err}</p>}{!computeEnabled && <p className="text-sm text-soft">Integrals, equation solving, limits, factoring and simplification are not available on this site yet.</p>}</>}
      explain={'Derivatives and Taylor series run in your browser. Taylor coefficients come from power-series arithmetic, so they are accurate to rounding error and do not rely on finite differences.\n\nWhere the algebra server is connected, SymPy adds antiderivatives, exact solutions, limits, factoring and simplification. The chart overlays the result on the input as a check: an antiderivative should rise exactly where the input is positive.'} />;
  },
});

export default { sweep, fit, algebra };
