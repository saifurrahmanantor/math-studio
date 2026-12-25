'use client';
import { useCallback, useMemo } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, Field, NumberInput, Segmented, Select, Slider, Toggle } from '@/components/ui/controls';
import { Board, type BoardItem, type P2 } from '@/components/viz/Board';
import { Plot } from '@/components/viz/Plot';
import type { Trace } from '@/lib/latex';
import { fmt, ftex } from '@/lib/math/linalg';
import { linspace } from '@/lib/math/sampling';
import { correlation, DISTRIBUTIONS, gauss, mean, normInv, polyfit, quantile, rng, sd, spearman, tInv, variance } from '@/lib/math/stats';
import { useTheme } from '@/lib/theme';
import { defineTool, type ToolProps } from './types';

type R2 = [number, number];
const distOptions = Object.entries(DISTRIBUTIONS).map(([k, d]): [string, string] => [k, d.name]);
/** Parameter values for a distribution, clamped to its own ranges (links may carry anything). */
const paramsOf = (dist: string, p: number[]) => { const d = DISTRIBUTIONS[dist] ?? DISTRIBUTIONS.normal; return d.params.map((q, i) => { const v = Math.min(q.max, Math.max(q.min, p[i] ?? q.value)); return Number.isInteger(q.step) ? Math.round(v) : v; }); };

const distributions = defineTool({
  defaults: { dist: 'normal', p: [0, 1], from: -1, to: 1, cdf: false, normal: false },
  presets: [{ name: '68% rule', state: { dist: 'normal', p: [0, 1], from: -1, to: 1 } }, { name: '95% rule', state: { dist: 'normal', p: [0, 1], from: -1.96, to: 1.96 } }, { name: '20 coin tosses', state: { dist: 'binomial', p: [20, 0.5], from: 8, to: 12 } }, { name: 'Rare events', state: { dist: 'poisson', p: [2.5], from: 0, to: 3 } }],
  View: function Distributions({ s, set }: ToolProps<{ dist: string; p: number[]; from: number; to: number; cdf: boolean; normal: boolean }>) {
    const { pal } = useTheme(), d = DISTRIBUTIONS[s.dist] ?? DISTRIBUTIONS.normal, p = useMemo(() => paramsOf(s.dist, s.p), [s.dist, s.p]), sup = d.support(p), a = Math.min(s.from, s.to), b = Math.max(s.from, s.to);
    const prob = d.discrete ? d.cdf(b, p) - d.cdf(Math.ceil(a) - 1, p) : d.cdf(b, p) - d.cdf(a, p), m = d.mean(p), v = d.variance(p);
    const data = useMemo((): Trace[] => {
      const [lo, hi] = d.support(p), out: Trace[] = [], on = pal.series[1], off = pal.series[0];
      if (d.discrete) {
        const k = linspace(lo, hi, hi - lo + 1);
        for (const [name, c, keep] of [['outside', off, (q: number) => q < a || q > b], ['in the range', on, (q: number) => q >= a && q <= b]] as const) { const q = k.filter(keep); if (q.length) out.push({ type: 'bar', name, x: q, y: q.map((t) => (s.cdf ? d.cdf(t, p) : d.pdf(t, p))), width: 0.85, marker: { color: c }, hovertemplate: 'k = %{x}<br>%{y:.5f}<extra></extra>' }); }
      } else {
        const x = linspace(lo, hi, 700), y = x.map((t) => (s.cdf ? d.cdf(t, p) : d.pdf(t, p)));
        if (!s.cdf) { const q = linspace(Math.max(a, lo), Math.min(b, hi), 300); if (b > lo && a < hi) out.push({ type: 'scatter', mode: 'lines', name: 'probability', x: [q[0], ...q, q[299]], y: [0, ...q.map((t) => Math.min(d.pdf(t, p), 50)), 0], fill: 'toself', fillcolor: `${on}66`, line: { color: on, width: 0 }, hoverinfo: 'skip' }); }
        out.push({ type: 'scatter', mode: 'lines', name: s.cdf ? 'P(X ≤ x)' : 'density', x, y, line: { color: off, width: 2.8 }, hovertemplate: 'x = %{x:.4g}<br>%{y:.5f}<extra></extra>' });
      }
      if (s.normal && !s.cdf && Number.isFinite(v) && s.dist !== 'normal') { const x = linspace(lo, hi, 300); out.push({ type: 'scatter', mode: 'lines', name: 'normal with same mean and spread', x, y: x.map((t) => DISTRIBUTIONS.normal.pdf(t, [m, Math.sqrt(v)])), line: { color: pal.series[2], width: 2.2, dash: 'dash' }, hoverinfo: 'skip' }); }
      return out;
    }, [d, p, a, b, s.cdf, s.normal, s.dist, pal, m, v]);
    const layout = useMemo((): Trace => ({ xaxis: { title: { text: d.discrete ? 'k' : 'x' }, range: d.discrete ? [sup[0] - 0.7, sup[1] + 0.7] : sup }, yaxis: { title: { text: s.cdf ? 'cumulative probability' : d.discrete ? 'probability' : 'density' }, rangemode: 'tozero' }, showlegend: true, bargap: 0.1, uirevision: `${s.dist}${p}${s.cdf}` }), [d, sup[0], sup[1], s.cdf, s.dist, p]); // eslint-disable-line react-hooks/exhaustive-deps
    return <Workbench figure={<Plot data={data} layout={layout} label={`${d.name} distribution`} />}
      stats={[{ label: `P(${fmt(a, 2)} ≤ X ≤ ${fmt(b, 2)})`, value: prob }, { label: 'Mean', value: m }, { label: 'Variance', value: v }, { label: 'Standard deviation', value: Math.sqrt(v) }]}
      controls={<><Select label="Distribution" value={s.dist} options={distOptions} onChange={(dist) => { const q = DISTRIBUTIONS[dist], pp = q.params.map((r) => r.value), M = q.mean(pp), S = Math.sqrt(q.variance(pp)), r = (t: number) => (q.discrete ? Math.max(0, Math.round(t)) : +t.toFixed(2)); set({ dist, p: pp, from: r(Math.max(q.support(pp)[0], (Number.isFinite(M) ? M : 0) - (Number.isFinite(S) ? S : 1))), to: r((Number.isFinite(M) ? M : 0) + (Number.isFinite(S) ? S : 1)) }); }} />
        {d.params.map((q, i) => <Slider key={q.key} label={q.label} tex={q.tex} value={p[i]} min={q.min} max={q.max} step={q.step} onChange={(t) => set({ p: p.map((r, j) => (j === i ? t : r)) })} />)}
        <div className="grid grid-cols-2 gap-3"><Field label="From"><NumberInput label="From" value={s.from} onChange={(from) => set({ from })} /></Field><Field label="To"><NumberInput label="To" value={s.to} onChange={(to) => set({ to })} /></Field></div>
        <div><Toggle label="Cumulative view" value={s.cdf} onChange={(cdf) => set({ cdf })} />{s.dist !== 'normal' && <Toggle label="Compare with a normal curve" value={s.normal} onChange={(normal) => set({ normal })} />}</div></>}
      explain={`$$${d.formula}$$\n\n${d.about}\n\n${d.discrete ? 'Each bar is the probability of one exact count, and the bars add up to 1.' : 'For a continuous variable the height of the curve is a density, not a probability. Probability is area, and the whole area is 1.'} The highlighted part has probability $${ftex(prob, 5)}$.`} />;
  },
});

/** Numbers from free text: spaces, commas, semicolons, tabs and new lines all separate. */
export const parseNumbers = (t: string) => t.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite).slice(0, 5000);
const describe = defineTool({
  defaults: { source: 'own', text: '62 71 55 68 74 80 59 66 73 77 69 64 70 91 58 67 72 75 61 68 70 65 98 63', dist: 'normal', n: 200, seed: 1, bins: 0, curve: true }, limits: { n: [5, 5000], bins: [0, 80] },
  View: function Describe({ s, set }: ToolProps<{ source: string; text: string; dist: string; n: number; seed: number; bins: number; curve: boolean }>) {
    const { pal } = useTheme();
    const v = useMemo(() => {
      if (s.source === 'own') return parseNumbers(s.text);
      const r = rng(s.seed), g = () => gauss(r);
      return Array.from({ length: s.n }, () => (s.dist === 'normal' ? 50 + 10 * g() : s.dist === 'skewed' ? 20 * Math.exp(0.6 * g()) : s.dist === 'two' ? (r() < 0.5 ? 35 : 65) + 6 * g() : 100 * r()));
    }, [s]);
    const q = useMemo(() => { const [a, m, b] = [0.25, 0.5, 0.75].map((t) => quantile(v, t)), iqr = b - a, inn = v.filter((t) => t >= a - 1.5 * iqr && t <= b + 1.5 * iqr); return { a, m, b, iqr, lo: Math.min(...inn), hi: Math.max(...inn), out: v.filter((t) => t < a - 1.5 * iqr || t > b + 1.5 * iqr) }; }, [v]);
    const ok = v.length >= 2, min = ok ? Math.min(...v) : 0, max = ok ? Math.max(...v) : 1, span = max - min || 1, nice = Math.max(1, Math.round(span / ((2 * q.iqr) / Math.cbrt(v.length) || span))), k = s.bins || Math.min(60, nice), w = span / k;
    const H = useMemo(() => { const c = new Array<number>(k).fill(0); for (const t of v) c[Math.min(k - 1, Math.floor((t - min) / w))]++; return c; }, [v, k, min, w]), top = Math.max(1, ...H);
    const data = useMemo((): Trace[] => {
      if (!ok) return [];
      const yb = -top * 0.2, hh = top * 0.07, c = pal.series[1], M = mean(v), S = sd(v), out: Trace[] = [{ type: 'bar', name: 'count', x: H.map((_, i) => min + (i + 0.5) * w), y: H, width: w * 0.96, marker: { color: pal.series[0] }, customdata: H.map((_, i) => `${fmt(min + i * w, 2)} to ${fmt(min + (i + 1) * w, 2)}`), hovertemplate: '%{customdata}<br>%{y} values<extra></extra>' }];
      if (s.curve && S > 0) { const x = linspace(min - span * 0.05, max + span * 0.05, 200); out.push({ type: 'scatter', mode: 'lines', name: 'normal curve', x, y: x.map((t) => DISTRIBUTIONS.normal.pdf(t, [M, S]) * v.length * w), line: { color: pal.series[2], width: 2.4, dash: 'dash' }, hoverinfo: 'skip' }); }
      out.push({ type: 'scatter', mode: 'lines', name: 'box plot', x: [q.lo, q.a, null, q.b, q.hi, null, q.lo, q.lo, null, q.hi, q.hi], y: [yb, yb, null, yb, yb, null, yb - hh / 2, yb + hh / 2, null, yb - hh / 2, yb + hh / 2], line: { color: c, width: 2 }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'lines', name: 'box', showlegend: false, x: [q.a, q.b, q.b, q.a, q.a], y: [yb - hh, yb - hh, yb + hh, yb + hh, yb - hh], fill: 'toself', fillcolor: `${c}40`, line: { color: c, width: 2 }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'lines', name: 'median', showlegend: false, x: [q.m, q.m], y: [yb - hh, yb + hh], line: { color: c, width: 4 }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'markers', name: 'mean', x: [M], y: [yb], marker: { color: pal.ink, size: 9, symbol: 'diamond' }, hovertemplate: 'mean %{x:.4g}<extra></extra>' });
      if (q.out.length) out.push({ type: 'scatter', mode: 'markers', name: 'outliers', x: q.out, y: q.out.map(() => yb), marker: { color: pal.series[7], size: 8 }, hovertemplate: '%{x}<extra>outlier</extra>' });
      return out;
    }, [v, H, q, s.curve, pal, ok, top, min, max, span, w]);
    const layout = useMemo((): Trace => ({ xaxis: { title: { text: 'value' } }, yaxis: { title: { text: 'count' }, range: [-top * 0.32, top * 1.12], zeroline: true }, showlegend: true, bargap: 0.02, uirevision: `${v.length}|${min}|${max}` }), [top, v.length, min, max]);
    const M = ok ? mean(v) : NaN, S = ok ? sd(v) : NaN, skew = ok ? mean(v.map((t) => ((t - M) / S) ** 3)) : NaN;
    return <Workbench figure={<Plot data={data} layout={layout} label="Histogram with a box plot underneath" />}
      stats={[{ label: 'Count', value: v.length }, { label: 'Mean', value: M }, { label: 'Median', value: q.m }, { label: 'Standard deviation', value: S }, { label: 'Quartiles', value: ok ? `${fmt(q.a, 2)} and ${fmt(q.b, 2)}` : '' }, { label: 'Skewness', value: skew }, { label: 'Outliers', value: q.out.length }]}
      controls={<><Segmented label="Data" value={s.source} options={[['own', 'Your numbers'], ['sim', 'Simulated']]} onChange={(source) => set({ source })} />
        {s.source === 'own' ? <Field label="Numbers" hint={ok ? 'Separate with spaces, commas or new lines. You can paste a spreadsheet column.' : 'Type at least two numbers.'}><textarea className="field num" rows={6} value={s.text} onChange={(e) => set({ text: e.target.value })} /></Field>
          : <><Select label="Shape" value={s.dist} options={[['normal', 'Bell shaped'], ['skewed', 'Long right tail'], ['two', 'Two groups'], ['flat', 'Flat']]} onChange={(dist) => set({ dist })} /><Slider label="Sample size" value={s.n} min={5} max={5000} step={1} onChange={(n) => set({ n })} /><Button onClick={() => set({ seed: s.seed + 1 })}>New sample</Button></>}
        <Slider label="Bins (0 is automatic)" value={s.bins} min={0} max={80} step={1} onChange={(bins) => set({ bins })} /><Toggle label="Normal curve" value={s.curve} onChange={(curve) => set({ curve })} /></>}
      explain={`The histogram counts how many values fall in each interval. The box plot below it shows the same data in five numbers: the box runs from the first quartile to the third and holds the middle half, the thick line is the median, and the whiskers reach the furthest values within 1.5 box lengths. Anything beyond is marked as an outlier. The diamond is the mean.\n\nCompare the mean with the median. A long tail pulls the mean towards it and leaves the median almost still. Then change the number of bins: the data stay the same while the story can change.`} />;
  },
});

const confidence = defineTool({
  defaults: { n: 15, level: 95, count: 60, seed: 1, known: false, pop: 'normal' }, limits: { n: [2, 500], count: [10, 100], level: [50, 99.9] },
  View: function Confidence({ s, set }: ToolProps<{ n: number; level: number; count: number; seed: number; known: boolean; pop: string }>) {
    const { pal } = useTheme(), mu = 50, sig = 10;
    const R = useMemo(() => {
      const r = rng(s.seed), draw = () => (s.pop === 'skewed' ? mu - sig - sig * Math.log(1 - r()) : mu + sig * gauss(r)), c = s.known ? normInv(0.5 + s.level / 200) : tInv(0.5 + s.level / 200, s.n - 1);
      const one = () => { const x = Array.from({ length: s.n }, draw), m = mean(x), h = (c * (s.known ? sig : sd(x))) / Math.sqrt(s.n); return { m, h, hit: Math.abs(m - mu) <= h }; };
      const show = Array.from({ length: s.count }, one); let hits = show.filter((q) => q.hit).length; const more = Math.min(4000, Math.floor(200000 / s.n)); for (let i = 0; i < more; i++) if (one().hit) hits++;
      return { show, c, rate: hits / (more + s.count), total: more + s.count };
    }, [s]);
    const data = useMemo((): Trace[] => { const g = (hit: boolean, name: string, color: string): Trace[] => { const q = R.show.map((t, i) => ({ ...t, i: i + 1 })).filter((t) => t.hit === hit); return q.length ? [{ type: 'scatter', mode: 'lines', name, x: q.flatMap((t) => [t.m - t.h, t.m + t.h, null]), y: q.flatMap((t) => [t.i, t.i, null]), line: { color, width: 2.4 }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'markers', name: `${name}, mean`, showlegend: false, x: q.map((t) => t.m), y: q.map((t) => t.i), marker: { color, size: 6 }, customdata: q.map((t) => `${fmt(t.m - t.h, 2)} to ${fmt(t.m + t.h, 2)}`), hovertemplate: 'sample %{y}<br>%{customdata}<extra></extra>' }] : []; }; return [...g(true, 'catches the true mean', pal.series[0]), ...g(false, 'misses it', pal.series[1]), { type: 'scatter', mode: 'lines', name: 'true mean', x: [mu, mu], y: [0, s.count + 1], line: { color: pal.ink, width: 1.8, dash: 'dash' }, hoverinfo: 'skip' }]; }, [R, pal, s.count]);
    const layout = useMemo((): Trace => ({ xaxis: { title: { text: 'value' } }, yaxis: { title: { text: 'sample number' }, range: [0, s.count + 1] }, showlegend: true, uirevision: `${s.n}${s.count}${s.level}` }), [s.count, s.n, s.level]);
    const hits = R.show.filter((q) => q.hit).length;
    return <Workbench tall figure={<Plot data={data} layout={layout} label="Many confidence intervals" />}
      stats={[{ label: 'Hits in the picture', value: `${hits} of ${s.count}` }, { label: `Hits in ${R.total} samples`, value: `${fmt(100 * R.rate, 1)}%` }, { label: 'Promised', value: `${s.level}%` }, { label: s.known ? 'z value' : 't value', value: R.c }]}
      controls={<><Slider label="Sample size" tex="n" value={s.n} min={2} max={200} step={1} onChange={(n) => set({ n })} /><Slider label="Confidence level (%)" value={s.level} min={50} max={99.9} step={0.1} onChange={(level) => set({ level })} /><Slider label="Intervals shown" value={s.count} min={10} max={100} step={1} onChange={(count) => set({ count })} /><Segmented label="Population" value={s.pop} options={[['normal', 'Bell shaped'], ['skewed', 'Skewed']]} onChange={(pop) => set({ pop })} /><Toggle label="Population spread is known" value={s.known} onChange={(known) => set({ known })} /><Button variant="main" onClick={() => set({ seed: s.seed + 1 })}>Draw new samples</Button></>}
      explain={`Each line is one simulated experiment: draw $n = ${s.n}$ values from a population with mean 50 and standard deviation 10, then compute $$\\bar x \\pm ${s.known ? 'z^* \\frac{\\sigma}{\\sqrt n}' : 't^*_{n-1} \\frac{s}{\\sqrt n}'}.$$\n\nThe true mean never moves. The intervals do. "${s.level}% confidence" describes the method: in the long run about ${s.level}% of such intervals contain the true mean. It is not the probability that one particular finished interval is right.\n\nQuadruple the sample size and the intervals become half as wide. Try the skewed population with a small $n$ and the hit rate falls short of the promise, because the formula assumes means that are close to normal.`} />;
  },
});

const REG = [[0.5, 1.2], [1.2, 2.3], [2, 2.1], [2.8, 3.6], [3.5, 3.4], [4.3, 4.9], [5, 4.6], [5.9, 6.2], [6.6, 5.8], [7.5, 7.4]] as P2[];
const regression = defineTool({
  defaults: { pts: REG, deg: 1, resid: true, band: true }, limits: { deg: [1, 6] },
  presets: [{ name: 'Straight trend', state: { pts: REG, deg: 1 } }, { name: 'Curved trend', state: { pts: [[0.5, 6], [1, 4.4], [2, 2.6], [3, 1.4], [4, 1.1], [5, 1.5], [6, 2.4], [7, 4.2], [8, 6.6]], deg: 2 } }, { name: 'One bad point', state: { pts: [...REG.slice(0, 9), [8.5, 0.5]], deg: 1 } }],
  View: function Regression({ s, set }: ToolProps<{ pts: P2[]; deg: number; resid: boolean; band: boolean }>) {
    const { pal } = useTheme(), x = s.pts.map((p) => p[0]), y = s.pts.map((p) => p[1]), fit = useMemo(() => polyfit(s.pts.map((p) => p[0]), s.pts.map((p) => p[1]), s.deg), [s.pts, s.deg]);
    const items = useMemo((): BoardItem[] => {
      const out: BoardItem[] = [];
      if (fit) {
        const xs = linspace(Math.min(...s.pts.map((p) => p[0])) - 1, Math.max(...s.pts.map((p) => p[0])) + 1, 120);
        if (s.band) out.push({ k: 'poly', pts: [...xs.map((q): P2 => [q, fit.predict(q) + fit.band(q, 0.95)]), ...[...xs].reverse().map((q): P2 => [q, fit.predict(q) - fit.band(q, 0.95)])], color: 'transparent', fill: pal.series[1], opacity: 0.18, width: 0 });
        if (s.resid) for (const p of s.pts) out.push({ k: 'line', a: p, b: [p[0], fit.predict(p[0])], color: pal.series[3], width: 2 });
        out.push({ k: 'poly', closed: false, color: pal.series[1], width: 3, pts: xs.map((q): P2 => [q, fit.predict(q)]) });
      }
      s.pts.forEach((p, i) => out.push({ k: 'point', at: p, color: pal.series[0], drag: String(i), r: 7 }));
      return out;
    }, [s, fit, pal]);
    const drag = useCallback((id: string, p: P2) => set({ pts: s.pts.map((q, i) => (i === +id ? p : q)) }), [s.pts, set]), center = useMemo((): P2 => [4.4, 3.6], []);
    const eq = fit ? fit.coef.map((c, k) => `${c < 0 ? '-' : k ? '+' : ''} ${ftex(Math.abs(c))}${k ? `x${k > 1 ? `^{${k}}` : ''}` : ''}`).join(' ') : '';
    return <Workbench figure={<Board items={items} span={10} center={center} onDrag={drag} onTap={(p) => set({ pts: [...s.pts, p].slice(-60) })} label="Scatter plot with a fitted curve" />}
      stats={fit ? [{ label: 'R²', value: fit.r2 }, { label: 'Residual error', value: fit.se }, ...(s.deg === 1 ? [{ label: 'Slope', value: `${fmt(fit.coef[1])} ± ${fmt(tInv(0.975, fit.df) * fit.coefSe[1])}` }, { label: 'Correlation r', value: correlation(x, y) }] : []), { label: 'Points', value: s.pts.length }] : [{ label: 'Points', value: s.pts.length }]}
      controls={<><Slider label="Degree of the curve" value={s.deg} min={1} max={6} step={1} onChange={(deg) => set({ deg })} />{!fit && <p role="alert" className="text-sm text-bad">Add more points at different x positions. This degree needs at least {s.deg + 2}.</p>}<Toggle label="Residuals" value={s.resid} onChange={(resid) => set({ resid })} /><Toggle label="95% band for the average" value={s.band} onChange={(band) => set({ band })} /><div className="flex gap-2"><Button className="flex-1" onClick={() => set({ pts: s.pts.slice(0, -1) })} disabled={s.pts.length < 3}>Remove last</Button><Button className="flex-1" onClick={() => set({ pts: [] })}>Clear all</Button></div><p className="text-sm text-soft">Tap to add a point. Drag to move one.</p></>}
      explain={`Least squares picks the curve that makes the sum of squared vertical gaps as small as possible. Those gaps are the residuals.${eq ? ` The fit is $$\\hat y = ${eq}.$$` : ''}\n\n$R^2$ is the share of the variation in $y$ that the curve accounts for. It can only rise when you raise the degree, so a high $R^2$ alone does not mean a good model. Watch the band balloon at the ends with degree 6: the curve has started to chase noise.\n\nLoad "One bad point" and drag that point around. Because gaps are squared, a single outlier can tilt the whole line.`} />;
  },
});

const correlationTool = defineTool({
  defaults: { kind: 'linear', r: 0.7, n: 150, seed: 2 }, limits: { n: [5, 1000], r: [-1, 1] },
  presets: [{ name: 'Strong', state: { kind: 'linear', r: 0.95 } }, { name: 'None', state: { kind: 'linear', r: 0 } }, { name: 'Hidden parabola', state: { kind: 'parabola' } }, { name: 'Curved but monotone', state: { kind: 'exp' } }, { name: 'One outlier', state: { kind: 'outlier' } }],
  View: function Correlation({ s, set }: ToolProps<{ kind: string; r: number; n: number; seed: number }>) {
    const { pal } = useTheme();
    const P = useMemo(() => { const g = rng(s.seed), x: number[] = [], y: number[] = []; for (let i = 0; i < s.n; i++) { const a = gauss(g), e = gauss(g); x.push(a); y.push(s.kind === 'parabola' ? a * a - 1 + 0.2 * e : s.kind === 'exp' ? Math.exp(1.5 * a) * (1 + 0.05 * e) : s.kind === 'outlier' ? 0.5 * e : s.r * a + Math.sqrt(1 - s.r * s.r) * e); } if (s.kind === 'outlier') { for (let i = 0; i < s.n; i++) x[i] *= 0.5; x.push(9); y.push(9); } return { x, y }; }, [s]);
    const r = correlation(P.x, P.y), fit = useMemo(() => polyfit(P.x, P.y, 1), [P]);
    const data = useMemo((): Trace[] => { const e: R2 = [Math.min(...P.x), Math.max(...P.x)]; return [{ type: 'scatter', mode: 'markers', name: 'simulated data', x: P.x, y: P.y, marker: { color: pal.series[0], size: 8, opacity: 0.75 }, hovertemplate: '(%{x:.2f}, %{y:.2f})<extra></extra>' }, ...(fit ? [{ type: 'scatter', mode: 'lines', name: 'best line', x: e, y: e.map(fit.predict), line: { color: pal.series[1], width: 2.6 }, hoverinfo: 'skip' }] : [])]; }, [P, fit, pal]);
    const layout = useMemo((): Trace => ({ xaxis: { title: { text: 'x' } }, yaxis: { title: { text: 'y' } }, showlegend: true, uirevision: s.kind }), [s.kind]), z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r))), h = 1.96 / Math.sqrt(P.x.length - 3);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Scatter plot with correlation ${fmt(r, 2)}`} />}
      stats={[{ label: 'Pearson r', value: r }, { label: '95% interval for r', value: `${fmt(Math.tanh(z - h), 2)} to ${fmt(Math.tanh(z + h), 2)}` }, { label: 'r²', value: r * r }, { label: 'Spearman (ranks)', value: spearman(P.x, P.y) }]}
      controls={<><Select label="Relationship" value={s.kind} options={[['linear', 'Linear with noise'], ['parabola', 'Parabola'], ['exp', 'Exponential'], ['outlier', 'Noise plus one outlier']]} onChange={(kind) => set({ kind })} />{s.kind === 'linear' && <Slider label="True correlation" tex="\rho" value={s.r} min={-1} max={1} onChange={(q) => set({ r: q })} />}<Slider label="Points" value={s.n} min={5} max={1000} step={1} onChange={(n) => set({ n })} /><Button onClick={() => set({ seed: s.seed + 1 })}>New sample</Button></>}
      explain={`Pearson's correlation $$r = \\frac{\\sum (x_i-\\bar x)(y_i-\\bar y)}{\\sqrt{\\sum (x_i-\\bar x)^2\\sum (y_i-\\bar y)^2}}$$ measures how closely points follow a **straight line**, from $-1$ to $1$.\n\nIt can mislead in three ways, and the examples show each. A perfect parabola can have $r$ near zero. A curved but always rising relationship scores below 1, while Spearman's rank correlation stays close to 1. A single outlier can create a high $r$ out of pure noise.\n\nCorrelation alone also says nothing about cause. The data here are simulated.`} />;
  },
});
void variance;

export default { distributions, describe, confidence, regression, correlation: correlationTool };
