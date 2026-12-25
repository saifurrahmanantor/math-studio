'use client';
import { useMemo } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { DataTable, MathInput, NumberInput, Field, Range, Select, Slider, Toggle } from '@/components/ui/controls';
import { PlayerBar, usePlayer } from '@/components/viz/player';
import { Plot } from '@/components/viz/Plot';
import type { Trace } from '@/lib/latex';
import { compile, derivativeFn, derivativeText, taylorCoefficients, toTex, tryCompile, type Fn } from '@/lib/math/expr';
import { ftex } from '@/lib/math/linalg';
import { integrate, riemann, type RiemannRule } from '@/lib/math/numeric';
import { linspace, sampleFunction } from '@/lib/math/sampling';
import { useTheme } from '@/lib/theme';
import { defineTool, type ToolProps } from './types';

type R2 = [number, number];
const nan: Fn = () => NaN;
/** Compile, or fall back to "undefined everywhere" while the user is mid-edit. */
const safe = (e: string, v = ['x']): Fn => { const c = tryCompile(e, v); return c.ok ? c.value.fn : nan; };
export const line = (f: Fn, x: R2, color: string, name: string, ySpan = 20, extra: Trace = {}): Trace => ({ ...sampleFunction(f, x[0], x[1], 1000, ySpan), type: 'scatter', mode: 'lines', name, line: { color, width: 2.6 }, hovertemplate: '(%{x:.4g}, %{y:.4g})<extra></extra>', ...extra });
/** A y-range that shows the bulk of a curve and ignores spikes near asymptotes. */
export function fitY(fs: Fn[], [a, b]: R2): R2 {
  const v = fs.flatMap((f) => linspace(a, b, 160).map((q) => f(q))).filter(Number.isFinite).sort((p, q) => p - q);
  if (!v.length) return [-1, 1];
  let lo = v[Math.floor(v.length * 0.03)], hi = v[Math.ceil(v.length * 0.97) - 1];
  const w = hi - lo; if (v[0] > lo - w * 0.6) lo = v[0]; if (v[v.length - 1] < hi + w * 0.6) hi = v[v.length - 1];
  const p = (hi - lo || 2) * 0.12;
  return [Math.min(lo - p, 0 - p * 0.5), Math.max(hi + p, p * 0.5)];
}
const lay = (x: R2, y: R2, extra: Trace = {}): Trace => ({ xaxis: { range: x, title: { text: 'x' } }, yaxis: { range: y, title: { text: 'y' } }, uirevision: `${x}|${y}`, showlegend: true, ...extra });
const dot = (x: number, y: number, color: string, name: string, surface: string, open = false): Trace => ({ type: 'scatter', mode: 'markers', x: [x], y: [y], name, showlegend: false, marker: { size: 12, color: open ? surface : color, line: { color: open ? color : surface, width: open ? 2.5 : 2 } }, hovertemplate: `${name}<br>(%{x:.5g}, %{y:.5g})<extra></extra>` });

/* ------------------------------------------------------------- limits */
/** Extrapolate a one-sided limit from a geometric approach; null when it does not settle. */
function sideLimit(f: Fn, a: number, dir: 1 | -1): number | null {
  const scale = Math.max(1, Math.abs(a)), v = [1e-3, 1e-4, 1e-5, 1e-6].map((h) => f(a + dir * h * scale));
  if (v.some((q) => Number.isNaN(q))) return null;
  if (Math.abs(v[3]) > 1e4 && Math.abs(v[3]) > 3 * Math.abs(v[2])) return v[3] > 0 ? Infinity : -Infinity;
  // Off-lattice probes catch oscillation such as sin(1/x).
  const probe = [3.3e-5, 1.7e-5, 7.1e-6].map((h) => f(a + dir * h * scale));
  if (Math.max(...probe.map((p) => Math.abs(p - v[2]))) > 1e-2 * Math.max(1, Math.abs(v[2]))) return null;
  const r = v[2] + (v[2] - v[1]) / 9;
  return Math.abs(r) < 1e-7 ? 0 : +r.toPrecision(7);
}
const limits = defineTool({
  defaults: { f: 'sin(x)/x', a: 0, eps: 0.2, x: [-6, 6] as R2 },
  presets: [{ name: 'sin x / x', state: { f: 'sin(x)/x', a: 0, x: [-6, 6], eps: 0.2 } }, { name: 'Hole', state: { f: '(x^2-4)/(x-2)', a: 2, x: [-1, 5], eps: 0.6 } }, { name: 'Jump', state: { f: '{x<1: x, x>=1: x+1}', a: 1, x: [-2, 4], eps: 0.4 } }, { name: 'Pole', state: { f: '1/(x-1)^2', a: 1, x: [-2, 4], eps: 0.5 } }, { name: 'Endless wobble', state: { f: 'sin(1/x)', a: 0, x: [-1, 1], eps: 0.3 } }],
  View: function Limits({ s, set }: ToolProps<{ f: string; a: number; eps: number; x: R2 }>) {
    const { pal } = useTheme(), f = useMemo(() => safe(s.f), [s.f]);
    const r = useMemo(() => {
      const L = sideLimit(f, s.a, -1), R = sideLimit(f, s.a, 1), both = L !== null && R !== null && (L === R || Math.abs(L - R) < 1e-5 * Math.max(1, Math.abs(L)));
      const lim = both ? L : null;
      let delta = NaN;
      if (lim !== null && Number.isFinite(lim)) { // largest delta (by scan) for which the whole punctured interval stays in the band
        const max = Math.max(s.a - s.x[0], s.x[1] - s.a); delta = max;
        for (let i = 1; i <= 3000; i++) { const h = (max * i) / 3000, p = f(s.a + h), q = f(s.a - h); if (!(Math.abs(p - lim) < s.eps) || !(Math.abs(q - lim) < s.eps)) { delta = (max * (i - 1)) / 3000; break; } }
      }
      return { L, R, lim, delta };
    }, [f, s.a, s.eps, s.x]);
    const show = (v: number | null) => (v === null ? 'does not exist' : v), fin = r.lim !== null && Number.isFinite(r.lim);
    const y = useMemo(() => fitY([f], s.x), [f, s.x]);
    const data = useMemo((): Trace[] => {
      const out: Trace[] = [];
      if (fin) {
        const L = r.lim as number, [a, b] = s.x;
        out.push({ type: 'scatter', mode: 'lines', x: [a, b, b, a], y: [L - s.eps, L - s.eps, L + s.eps, L + s.eps], fill: 'toself', fillcolor: `${pal.series[2]}2e`, line: { color: pal.series[2], width: 0 }, name: 'ε band', hoverinfo: 'skip' });
        if (r.delta > 0) out.push({ type: 'scatter', mode: 'lines', x: [s.a - r.delta, s.a + r.delta, s.a + r.delta, s.a - r.delta], y: [y[0], y[0], y[1], y[1]], fill: 'toself', fillcolor: `${pal.series[3]}2e`, line: { color: pal.series[3], width: 0 }, name: 'δ band', hoverinfo: 'skip' });
      }
      out.push(line(f, s.x, pal.series[0], 'f(x)', y[1] - y[0]));
      if (fin) out.push(dot(s.a, r.lim as number, pal.series[1], 'limit', pal.surface, true));
      return out;
    }, [f, s.x, s.a, s.eps, r, fin, pal, y]);
    const layout = useMemo(() => lay(s.x, y), [s.x, y]);
    const rows = [0.1, 0.01, 0.001, 0.0001].map((h) => [`±${h}`, f(s.a - h), f(s.a + h)]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Limit of ${s.f} at ${s.a}`} />}
      stats={[{ label: 'From the left', value: show(r.L) }, { label: 'From the right', value: show(r.R) }, { label: 'Limit', value: show(r.lim) }, { label: 'f(a) itself', value: f(s.a) }, ...(fin ? [{ label: 'A δ that works', value: r.delta }] : [])]}
      below={<section className="glass p-4"><DataTable caption="Values near a" head={['Distance from a', 'f(a − h)', 'f(a + h)']} rows={rows} /></section>}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} /><Field label="Approach the point a ="><NumberInput label="a" value={s.a} onChange={(a) => set({ a })} /></Field><Slider label="Tolerance" tex="\varepsilon" value={s.eps} min={0.01} max={2} onChange={(eps) => set({ eps })} /><Range label="Window (x)" value={s.x} onChange={(x) => set({ x })} /></>}
      explain={`The limit asks where $f(x) = ${toTex(s.f)}$ is heading as $x$ gets close to $${ftex(s.a)}$. The value at the point itself does not matter, and may not exist.\n\n${r.lim === null ? 'Here the two sides do not settle on one common value, so **the limit does not exist**.' : fin ? `Here $\\lim_{x\\to ${ftex(s.a)}} f(x) \\approx ${ftex(r.lim, 6)}$. The formal test: for the tolerance $\\varepsilon = ${s.eps}$ there is a distance $\\delta \\approx ${ftex(r.delta, 3)}$ that keeps the whole curve inside the $\\varepsilon$ band. Make $\\varepsilon$ smaller and a new $\\delta$ still exists.` : 'Here the values grow without bound, so the limit is infinite.'}\n\nThe numbers come from evaluating $f$ very near the point. They are strong evidence, not a proof.`} />;
  },
});

/* --------------------------------------------------------- derivative */
const derivative = defineTool({
  defaults: { f: 'x^3/6 - x', a: 1.5, h: 1.2, x: [-4, 4] as R2, d1: true, d2: false, sec: true },
  presets: [{ name: 'Cubic', state: { f: 'x^3/6 - x', a: 1.5, x: [-4, 4] } }, { name: 'Sine', state: { f: 'sin(x)', a: 0.8, x: [-6.5, 6.5] } }, { name: 'Exponential', state: { f: 'exp(x)', a: 0.5, x: [-3, 2.5] } }, { name: 'Corner', state: { f: '|x|', a: 0, x: [-3, 3] } }],
  View: function Derivative({ s, set }: ToolProps<{ f: string; a: number; h: number; x: R2; d1: boolean; d2: boolean; sec: boolean }>) {
    const { pal } = useTheme();
    const m = useMemo(() => { const ok = tryCompile(s.f).ok, f = safe(s.f), d = ok ? derivativeFn(s.f) : { fn: nan, text: null }, t2 = ok ? derivativeText(s.f, 'x', 2) : null; return { f, d, d2: t2 ? compile(t2).fn : nan, t2 }; }, [s.f]);
    const fa = m.f(s.a), k = m.d.fn(s.a), sec = (m.f(s.a + s.h) - fa) / s.h, c = m.d2(s.a);
    const y = useMemo(() => fitY([m.f, ...(s.d1 ? [m.d.fn] : [])], s.x), [m, s.x, s.d1]);
    const data = useMemo((): Trace[] => {
      const sp = y[1] - y[0], out = [line(m.f, s.x, pal.series[0], 'f(x)', sp)];
      if (s.d1) out.push(line(m.d.fn, s.x, pal.series[2], "f'(x)", sp, { line: { color: pal.series[2], width: 2 } }));
      if (s.d2) out.push(line(m.d2, s.x, pal.series[6], "f''(x)", sp, { line: { color: pal.series[6], width: 2 } }));
      if (s.sec) out.push(line((x) => fa + sec * (x - s.a), s.x, pal.series[3], 'secant', 1e9, { line: { color: pal.series[3], width: 2, dash: 'dash' } }), dot(s.a + s.h, m.f(s.a + s.h), pal.series[3], 'second point', pal.surface));
      if (Number.isFinite(k)) out.push(line((x) => fa + k * (x - s.a), s.x, pal.series[1], 'tangent', 1e9));
      out.push(dot(s.a, fa, pal.series[1], 'point', pal.surface));
      return out;
    }, [m, s, fa, k, sec, pal, y]);
    const layout = useMemo(() => lay(s.x, y), [s.x, y]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`${s.f} with its tangent at ${s.a}`} onPick={(x) => set({ a: +x.toFixed(2) })} />}
      stats={[{ label: 'f(a)', value: fa }, { label: "Slope f'(a)", value: k }, ...(s.sec ? [{ label: 'Secant slope', value: sec }] : []), { label: "f''(a)", value: c }, { label: 'Shape at a', value: Math.abs(c) < 1e-9 || !Number.isFinite(c) ? 'no clear bend' : c > 0 ? 'bends up' : 'bends down' }]}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} /><Slider label="Point" tex="a" value={s.a} min={s.x[0]} max={s.x[1]} onChange={(a) => set({ a })} />{s.sec && <Slider label="Gap" tex="h" value={s.h} min={0.001} max={3} step={0.001} onChange={(h) => set({ h })} />}<Range label="Window (x)" value={s.x} onChange={(x) => set({ x })} /><div><Toggle label="Secant line" value={s.sec} onChange={(sec) => set({ sec })} /><Toggle label="First derivative" value={s.d1} onChange={(d1) => set({ d1 })} /><Toggle label="Second derivative" value={s.d2} onChange={(d2) => set({ d2 })} /></div></>}
      explain={`The derivative is the slope of the tangent line. It is the limit of secant slopes as the gap $h$ closes: $$f'(a) = \\lim_{h\\to 0}\\frac{f(a+h)-f(a)}{h}.$$ Slide $h$ towards zero and the dashed secant swings onto the tangent.\n\n${m.d.text ? `For $f(x) = ${toTex(s.f)}$ the rule is $f'(x) = ${toTex(m.d.text)}$` : 'No symbolic derivative was found, so the slope here is computed numerically'}, and at $a = ${ftex(s.a)}$ the slope is $${ftex(k)}$. The tangent line is $y = ${ftex(fa)} + ${ftex(k)}\\,(x - ${ftex(s.a)})$.${m.t2 ? `\n\nThe second derivative is $f''(x) = ${toTex(m.t2)}$. Where it is positive the graph bends upwards.` : ''}`} />;
  },
});

/* ----------------------------------------------------------- integral */
const RULES: [RiemannRule, string][] = [['left', 'Left endpoints'], ['right', 'Right endpoints'], ['midpoint', 'Midpoints'], ['trapezoid', 'Trapezoids'], ['simpson', "Simpson's rule"]];
const integral = defineTool({
  defaults: { f: 'x sin(x) + 2', a: 0, b: 6, n: 10, rule: 'midpoint' as RiemannRule, F: false }, limits: { n: [1, 200] },
  presets: [{ name: 'Wavy', state: { f: 'x sin(x) + 2', a: 0, b: 6 } }, { name: 'Parabola', state: { f: 'x^2', a: 0, b: 3 } }, { name: 'Bell curve', state: { f: 'exp(-x^2)', a: -2, b: 2 } }, { name: 'Cancelling areas', state: { f: 'sin(x)', a: 0, b: 2 * Math.PI } }],
  View: function Integral({ s, set }: ToolProps<{ f: string; a: number; b: number; n: number; rule: RiemannRule; F: boolean }>) {
    const { pal } = useTheme(), f = useMemo(() => safe(s.f), [s.f]);
    const exact = useMemo(() => integrate(f, s.a, s.b), [f, s.a, s.b]), sum = riemann(f, s.a, s.b, s.n, s.rule);
    const w = Math.abs(s.b - s.a) || 1, lo = Math.min(s.a, s.b), x: R2 = useMemo(() => [lo - w * 0.15, lo + w * 1.15], [lo, w]);
    const G: Fn = useMemo(() => { const xs = linspace(s.a, s.b, 201), acc = [0]; for (let i = 1; i < xs.length; i++) acc.push(acc[i - 1] + integrate(f, xs[i - 1], xs[i], 1e-8)); return (q) => { const t = ((q - s.a) / (s.b - s.a)) * 200, i = Math.min(199, Math.floor(t)); return t < 0 || t > 200 ? NaN : acc[i] + (t - i) * (acc[i + 1] - acc[i]); }; }, [f, s.a, s.b]);
    const y = useMemo(() => fitY([f, ...(s.F ? [G] : [])], x), [f, G, s.F, x]);
    const data = useMemo((): Trace[] => {
      const h = (s.b - s.a) / s.n, bx: (number | null)[] = [], by: (number | null)[] = [];
      for (let i = 0; i < s.n; i++) {
        const l = s.a + i * h, r = l + h, m = (l + r) / 2;
        if (s.rule === 'trapezoid') { bx.push(l, l, r, r, l, null); by.push(0, f(l), f(r), 0, 0, null); }
        else if (s.rule === 'simpson') { // the parabola through the two ends and the middle
          const [p, q, z] = [f(l), f(m), f(r)], par = (u: number) => p * 2 * (u - 0.5) * (u - 1) - 4 * q * u * (u - 1) + 2 * z * u * (u - 0.5);
          bx.push(l); by.push(0); for (let k = 0; k <= 12; k++) { bx.push(l + (h * k) / 12); by.push(par(k / 12)); } bx.push(r, l, null); by.push(0, 0, null);
        } else { const v = f(s.rule === 'left' ? l : s.rule === 'right' ? r : m); bx.push(l, l, r, r, l, null); by.push(0, v, v, 0, 0, null); }
      }
      const out: Trace[] = [{ type: 'scatter', mode: 'lines', x: bx, y: by, fill: 'toself', fillcolor: `${pal.series[2]}40`, line: { color: pal.series[2], width: 1.2 }, name: `${s.n} strips`, hoverinfo: 'skip' }, line(f, x, pal.series[0], 'f(x)', y[1] - y[0])];
      if (s.F) out.push(line(G, [lo, lo + w], pal.series[1], 'area so far', 1e9, { line: { color: pal.series[1], width: 2, dash: 'dash' } }));
      return out;
    }, [f, G, s, x, y, lo, w, pal]);
    const layout = useMemo(() => lay(x, y), [x, y]);
    const cmp = useMemo(() => RULES.map(([r, n]) => { const v = riemann(f, s.a, s.b, s.n, r); return [n, v, Math.abs(v - exact)]; }), [f, s.a, s.b, s.n, exact]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Area under ${s.f} from ${s.a} to ${s.b}`} />}
      stats={[{ label: 'Sum of strips', value: sum }, { label: 'Integral', value: exact }, { label: 'Error', value: Math.abs(sum - exact) }]}
      below={<section className="glass p-4"><DataTable caption="Comparison of rules" head={['Rule', 'Sum', 'Error']} rows={cmp} active={RULES.findIndex((r) => r[0] === s.rule)} /></section>}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} /><div className="grid grid-cols-2 gap-3"><Field label="From a"><NumberInput label="Lower limit" value={s.a} onChange={(a) => set({ a })} /></Field><Field label="To b"><NumberInput label="Upper limit" value={s.b} onChange={(b) => set({ b })} /></Field></div><Slider label="Strips" tex="n" value={s.n} min={1} max={200} step={1} onChange={(n) => set({ n })} /><Select label="Rule" value={s.rule} options={RULES} onChange={(rule) => set({ rule })} /><Toggle label="Show the area so far" value={s.F} onChange={(F) => set({ F })} /></>}
      explain={`The definite integral $$\\int_{${ftex(s.a)}}^{${ftex(s.b)}} ${toTex(s.f)}\\,dx \\approx ${ftex(exact, 6)}$$ is the signed area between the curve and the axis. Area below the axis counts as negative.\n\nA Riemann sum replaces the area by $n$ thin strips. When $n$ doubles, the error of the left and right rules roughly halves, the midpoint and trapezoid errors shrink about 4 times, and Simpson's about 16 times, as long as the function is smooth.\n\nThe area so far, $F(x)=\\int_a^x f$, has slope $f(x)$ at every point. That is the fundamental theorem of calculus.`} />;
  },
});

/* ------------------------------------------------------------- Taylor */
export const taylorTex = (c: number[], a: number, max = 6): string => {
  const parts = c.map((v, k) => ({ v, k })).filter(({ v }) => Math.abs(v) > 1e-12), X = a === 0 ? 'x' : `(x ${a < 0 ? '+' : '-'} ${ftex(Math.abs(a))})`;
  if (!parts.length) return '0';
  return parts.slice(0, max).map(({ v, k }, i) => { const m = Math.abs(v), num = k && Math.abs(m - 1) < 1e-12 ? '' : ftex(m, 5); return `${v < 0 ? '-' : i ? '+' : ''}${num}${k ? X + (k > 1 ? `^{${k}}` : '') : ''}`; }).join(' ') + (parts.length > max ? ' + \\cdots' : '');
};
const horner = (c: number[], a: number): Fn => (x) => { let s = 0; for (let k = c.length - 1; k >= 0; k--) s = s * (x - a) + c[k]; return s; };
const taylor = defineTool({
  defaults: { f: 'sin(x)', a: 0, n: 5, x: [-9, 9] as R2, err: false }, limits: { n: [0, 30] },
  presets: [{ name: 'Sine', state: { f: 'sin(x)', a: 0, x: [-9, 9], n: 5 } }, { name: 'Exponential', state: { f: 'exp(x)', a: 0, x: [-4, 4], n: 4 } }, { name: 'Logarithm', state: { f: 'ln(x)', a: 1, x: [0.05, 4], n: 6 } }, { name: 'Runge', state: { f: '1/(1+x^2)', a: 0, x: [-3, 3], n: 8 } }],
  View: function Taylor({ s, set }: ToolProps<{ f: string; a: number; n: number; x: R2; err: boolean }>) {
    const { pal } = useTheme(), f = useMemo(() => safe(s.f), [s.f]);
    const T = useMemo(() => { try { return { c: taylorCoefficients(s.f, s.a, s.n), e: '' }; } catch (e) { return { c: null, e: (e as Error).message }; } }, [s.f, s.a, s.n]);
    const y = useMemo(() => fitY([f], s.x), [f, s.x]);
    const data = useMemo((): Trace[] => {
      const out = [line(f, s.x, pal.series[0], 'f(x)', y[1] - y[0])];
      if (T.c) { const p = horner(T.c, s.a); out.push(line(p, s.x, pal.series[1], `degree ${s.n}`, 1e9)); if (s.err) out.push(line((x) => Math.abs(f(x) - p(x)), s.x, pal.series[7], 'error', 1e9, { line: { color: pal.series[7], width: 1.6, dash: 'dash' } })); }
      out.push(dot(s.a, f(s.a), pal.series[1], 'centre', pal.surface));
      return out;
    }, [f, T, s, y, pal]);
    const layout = useMemo(() => lay(s.x, y), [s.x, y]);
    const good = useMemo(() => { if (!T.c) return NaN; const p = horner(T.c, s.a), m = Math.max(s.x[1] - s.a, s.a - s.x[0]); for (let i = 1; i <= 600; i++) { const h = (m * i) / 600; if (!(Math.abs(f(s.a + h) - p(s.a + h)) < 0.01) || !(Math.abs(f(s.a - h) - p(s.a - h)) < 0.01)) return (m * (i - 1)) / 600; } return m; }, [T, f, s.a, s.x]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Taylor polynomial of ${s.f}`} />}
      stats={T.c ? [{ label: 'Within 0.01 up to', value: `${good.toFixed(2)} from a` }, ...T.c.slice(0, 5).map((v, k) => ({ label: `Coefficient c${'₀₁₂₃₄'[k]}`, value: v }))] : []}
      controls={<><MathInput label="f(x)" value={s.f} onChange={(f) => set({ f })} />{T.e && tryCompile(s.f).ok && <p role="alert" className="text-sm text-bad">{T.e}</p>}<Slider label="Degree" tex="n" value={s.n} min={0} max={30} step={1} onChange={(n) => set({ n })} /><Slider label="Centre" tex="a" value={s.a} min={s.x[0]} max={s.x[1]} onChange={(a) => set({ a })} /><Range label="Window (x)" value={s.x} onChange={(x) => set({ x })} /><Toggle label="Show the error" value={s.err} onChange={(err) => set({ err })} /></>}
      explain={`A Taylor polynomial copies the value, slope, bend and higher derivatives of a function at one point $a$: $$P_n(x) = \\sum_{k=0}^{n}\\frac{f^{(k)}(a)}{k!}(x-a)^k.$$${T.c ? ` Here $$P_{${s.n}}(x) = ${taylorTex(T.c, s.a)}$$` : ''}\n\nRaise the degree and the match spreads out from the centre. For $\\sin x$ and $e^x$ it reaches everywhere. For $\\ln x$ around $1$, or $1/(1+x^2)$ around $0$, it stops at distance $1$ no matter how many terms you add. That distance is the radius of convergence.`} />;
  },
});

/* ------------------------------------------------------------ Fourier */
export function fourierCoefficients(f: Fn, L: number, N: number) {
  // Midpoint rule on a fine periodic grid; jumps fall between samples.
  const M = 4096, a = new Array<number>(N + 1).fill(0), b = new Array<number>(N + 1).fill(0);
  for (let i = 0; i < M; i++) {
    const x = -L + ((i + 0.5) * 2 * L) / M, v = f(x);
    if (!Number.isFinite(v)) continue;
    for (let k = 0; k <= N; k++) { const t = (k * Math.PI * x) / L; a[k] += v * Math.cos(t); b[k] += v * Math.sin(t); }
  }
  const tidy = (q: number) => { const r = (q * 2) / M; return Math.abs(r) < 1e-12 ? 0 : r; };
  return { a: a.map(tidy), b: b.map(tidy) };
}
const fourier = defineTool({
  defaults: { f: '{x < 0: -1, 1}', L: Math.PI, n: 7, parts: false }, limits: { n: [0, 80], L: [0.01, 1000] },
  presets: [{ name: 'Square', state: { f: '{x < 0: -1, 1}', L: Math.PI } }, { name: 'Sawtooth', state: { f: 'x', L: Math.PI } }, { name: 'Triangle', state: { f: '|x|', L: Math.PI } }, { name: 'Parabola', state: { f: 'x^2', L: Math.PI } }, { name: 'Pulse', state: { f: '{|x| < 0.5: 1, 0}', L: 2 } }],
  View: function Fourier({ s, set }: ToolProps<{ f: string; L: number; n: number; parts: boolean }>) {
    const { pal } = useTheme(), f = useMemo(() => safe(s.f), [s.f]), player = usePlayer(12, { autoplay: false, loop: false });
    const n = player.t > 0 ? Math.min(80, Math.floor((player.t / 12) * 40)) : s.n;
    const all = useMemo(() => fourierCoefficients(f, s.L, 80), [f, s.L]);
    const per: Fn = useMemo(() => (x) => f(x - 2 * s.L * Math.floor((x + s.L) / (2 * s.L))), [f, s.L]);
    const part: Fn = useMemo(() => (x) => { let v = all.a[0] / 2; for (let k = 1; k <= n; k++) v += all.a[k] * Math.cos((k * Math.PI * x) / s.L) + all.b[k] * Math.sin((k * Math.PI * x) / s.L); return v; }, [all, n, s.L]);
    const x: R2 = useMemo(() => [-1.6 * s.L, 1.6 * s.L], [s.L]), y = useMemo(() => { const v = fitY([per], x), p = (v[1] - v[0]) * 0.12; return [v[0] - p, v[1] + p] as R2; }, [per, x]);
    const data = useMemo((): Trace[] => {
      const out = [line(per, x, pal.series[0], 'f(x), repeated', y[1] - y[0], { line: { color: pal.series[0], width: 2 } })];
      if (s.parts) for (let k = 1; k <= Math.min(n, 12); k++) if (Math.hypot(all.a[k], all.b[k]) > 1e-9) out.push({ ...line((q) => all.a[k] * Math.cos((k * Math.PI * q) / s.L) + all.b[k] * Math.sin((k * Math.PI * q) / s.L), x, pal.soft, `harmonic ${k}`, 1e9), line: { color: pal.soft, width: 1 }, showlegend: false });
      out.push(line(part, x, pal.series[1], `${n} harmonics`, 1e9));
      return out;
    }, [per, part, x, y, s, n, all, pal]);
    const layout = useMemo(() => lay(x, y), [x, y]);
    const spec = useMemo((): Trace[] => [{ type: 'bar', x: linspace(1, 20, 20), y: all.a.slice(1, 21).map((v, i) => Math.hypot(v, all.b[i + 1])), name: 'size of harmonic', marker: { color: pal.series[0] }, hovertemplate: 'harmonic %{x}: %{y:.4g}<extra></extra>' }], [all, pal]);
    const specLay = useMemo(() => ({ xaxis: { title: { text: 'harmonic' } }, yaxis: { title: { text: 'size' } }, bargap: 0.35 }), []);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Fourier series of ${s.f}`} />} player={<PlayerBar p={player} label="Number of harmonics" />}
      stats={[{ label: 'Harmonics', value: n }, { label: 'Average a₀/2', value: all.a[0] / 2 }, { label: 'b₁', value: all.b[1] }, { label: 'a₁', value: all.a[1] }]}
      below={<section className="glass p-4"><h2 className="font-display text-lg font-semibold">How strong each harmonic is</h2><div className="h-52"><Plot primary={false} data={spec} layout={specLay} label="Spectrum" /></div></section>}
      controls={<><MathInput label="f(x) on one period, from −L to L" value={s.f} onChange={(f) => set({ f })} /><Field label="Half period L"><NumberInput label="Half period" value={s.L} min={0.01} max={1000} onChange={(L) => set({ L })} /></Field><Slider label="Harmonics" tex="N" value={s.n} min={0} max={80} step={1} onChange={(n) => { player.seek(0); set({ n }); }} /><Toggle label="Show separate waves" value={s.parts} onChange={(parts) => set({ parts })} /></>}
      explain={`Almost any periodic function is a sum of sines and cosines: $$f(x) \\sim \\frac{a_0}{2} + \\sum_{k=1}^{\\infty}\\left(a_k\\cos\\frac{k\\pi x}{L} + b_k\\sin\\frac{k\\pi x}{L}\\right),\\qquad a_k = \\frac1L\\int_{-L}^{L} f(x)\\cos\\frac{k\\pi x}{L}\\,dx$$ and $b_k$ is the same integral with sine.\n\nAn odd function needs only sines and an even one only cosines. Near a jump the sum always overshoots by about 9% of the jump. More terms make the spike thinner but never lower. This is the Gibbs phenomenon.`} />;
  },
});

export default { limits, derivative, integral, taylor, fourier };
