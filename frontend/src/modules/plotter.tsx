'use client';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, MathInput, Range, Segmented, Toggle, useDebounced } from '@/components/ui/controls';
import { PlayerBar, usePlayer } from '@/components/viz/player';
import { Plot } from '@/components/viz/Plot';
import type { Trace } from '@/lib/latex';
import { compile, compileEquation, toTex, tryCompile, type Fn } from '@/lib/math/expr';
import { integrate } from '@/lib/math/numeric';
import { implicitCurve, linspace, sampleFunction } from '@/lib/math/sampling';
import { useTheme } from '@/lib/theme';
import { useParams, type Par } from './params';
import { defineTool, type ToolProps } from './types';

type R2 = [number, number];
const axes = (x: R2, y: R2, equal = false) => ({ xaxis: { range: x, title: { text: 'x' } }, yaxis: { range: y, title: { text: 'y' }, ...(equal ? { scaleanchor: 'x' } : {}) }, uirevision: `${x}|${y}` });

function ExprList({ items, vars, onChange, equation, max = 8 }: { items: { e: string; on: boolean }[]; vars: string[]; onChange: (v: { e: string; on: boolean }[]) => void; equation?: boolean; max?: number }) {
  const { pal } = useTheme();
  const head = equation ? 'Equation' : 'f';
  return <div className="flex flex-col gap-3">
    {items.map((it, i) => <MathInput key={i} label={equation ? `${head} ${i + 1}` : `${head}${'₁₂₃₄₅₆₇₈'[i]}(${vars[0]})`} color={it.on ? pal.series[i] : 'transparent'} value={it.e} vars={vars} equation={equation} onChange={(e) => onChange(items.map((q, j) => (j === i ? { ...q, e } : q)))}
      extra={<><button type="button" aria-label={it.on ? 'Hide curve' : 'Show curve'} aria-pressed={it.on} onClick={() => onChange(items.map((q, j) => (j === i ? { ...q, on: !q.on } : q)))} className="grid w-9 shrink-0 cursor-pointer place-items-center"><span className="h-4 w-4 rounded-full border-2" style={{ borderColor: pal.series[i], background: it.on ? pal.series[i] : 'transparent' }} /></button>
        {items.length > 1 && <button type="button" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid w-9 shrink-0 cursor-pointer place-items-center text-soft hover:text-bad"><Trash2 size={17} /></button>}</>} />)}
    {items.length < max && <Button onClick={() => onChange([...items, { e: equation ? 'x + y = 1' : 'x', on: true }])}><Plus size={17} />Add {equation ? 'an equation' : 'a function'}</Button>}
  </div>;
}

const functions = defineTool({
  defaults: { fns: [{ e: 'sin(x) + sin(3x)/3', on: true }, { e: '{x < 0: x^2/4, x >= 0: sqrt(x)}', on: true }, { e: 'a cos(x)', on: true }], params: [{ name: 'a', value: 1.5, min: -5, max: 5 }] as Par[], x: [-7, 7] as R2, y: [-3.5, 5] as R2, equal: false },
  presets: [
    { name: 'Waves', state: { fns: [{ e: 'sin(x)', on: true }, { e: 'sin(k x)', on: true }, { e: 'sin(x) + sin(k x)', on: true }], params: [{ name: 'k', value: 1.2, min: -5, max: 5 }], x: [-20, 20], y: [-3, 3] } },
    { name: 'Asymptotes', state: { fns: [{ e: 'tan(x)', on: true }, { e: '1/x', on: true }], x: [-6, 6], y: [-6, 6] } },
    { name: 'Bell and logistic', state: { fns: [{ e: 'exp(-x^2)', on: true }, { e: '1/(1+exp(-x))', on: true }], x: [-6, 6], y: [-0.2, 1.3] } },
    { name: 'Steps', state: { fns: [{ e: 'floor(x)', on: true }, { e: '|x - 2|', on: true }], x: [-5, 6], y: [-5, 6] } },
  ],
  View: function Functions({ s, set }: ToolProps<{ fns: { e: string; on: boolean }[]; params: Par[]; x: R2; y: R2; equal: boolean }>) {
    const { pal } = useTheme();
    const [view, setView] = useState<{ x: R2; y: R2 } | null>(null);
    const P = useParams(s.fns.map((f) => f.e), ['x'], s.params, (params) => set({ params }));
    const base = `${s.x}|${s.y}`;
    const [baseSeen, setBase] = useState(base);
    if (base !== baseSeen) { setBase(base); setView(null); }
    const vx = view?.x ?? s.x, vy = view?.y ?? s.y;
    const data = useMemo(() => s.fns.flatMap((f, i): Trace[] => {
      const c = f.on && tryCompile(f.e, P.all);
      if (!c || !c.ok) return [];
      const pad = (vx[1] - vx[0]) * 0.5, g = P.bind(c.value.fn);
      return [{ ...sampleFunction(g, vx[0] - pad, vx[1] + pad, 1600, vy[1] - vy[0]), type: 'scatter', mode: 'lines', name: f.e, line: { color: pal.series[i], width: 2.6 }, hovertemplate: 'x = %{x:.4g}<br>y = %{y:.4g}<extra></extra>' }];
    }), [s.fns, P.key, vx[0], vx[1], vy[0], vy[1], pal]); // eslint-disable-line react-hooks/exhaustive-deps
    const layout = useMemo(() => axes(s.x, s.y, s.equal), [s.x, s.y, s.equal]);
    const f1 = tryCompile(s.fns[0]?.e ?? '0', P.all);
    const g = f1.ok ? P.bind(f1.value.fn) : () => NaN;
    return <Workbench
      figure={<Plot data={data} layout={layout} label={`Graph of ${s.fns.filter((f) => f.on).map((f) => `y = ${f.e}`).join(', ')}`} onView={(x, y) => setView({ x, y })} />}
      stats={[{ label: 'f₁(0)', value: g(0) }, { label: 'f₁(1)', value: g(1) }, { label: 'Area under f₁ from 0 to 1', value: integrate(g, 0, 1) }]}
      controls={<><ExprList items={s.fns} vars={P.all} onChange={(fns) => set({ fns })} />{P.ui}<div className="flex flex-col gap-3 border-t border-line pt-3"><Range label="Domain (x)" value={s.x} onChange={(x) => set({ x })} /><Range label="Range (y)" value={s.y} onChange={(y) => set({ y })} /><Toggle label="Same scale on both axes" value={s.equal} onChange={(equal) => set({ equal })} /></div></>}
      explain={`Each curve is the set of points $(x, f(x))$. ${s.fns.filter((f) => f.on).map((f, i) => `$f_{${i + 1}}(x) = ${toTex(f.e)}$`).join(', ')}.\n\nAny other letter you type becomes a slider, so $a\\sin(bx)$ gives you two. Write pieces as \`{x < 0: -x, x >= 0: x^2}\`. Where a function jumps or blows up, the curve is broken instead of being joined by a false vertical line.`} />;
  },
});

const implicit = defineTool({
  defaults: { eqs: [{ e: 'x^2 + y^2 = 9', on: true }, { e: 'y^2 = x^3 - 3x + 1', on: true }], params: [] as Par[], x: [-6, 6] as R2, y: [-4.5, 4.5] as R2 },
  presets: [
    { name: 'Heart', state: { eqs: [{ e: '(x^2 + y^2 - 1)^3 = x^2 y^3', on: true }], x: [-2, 2], y: [-1.5, 1.7] } },
    { name: 'Folium', state: { eqs: [{ e: 'x^3 + y^3 = 3 a x y', on: true }], params: [{ name: 'a', value: 1.5, min: -5, max: 5 }], x: [-5, 5], y: [-4, 4] } },
    { name: 'Conics', state: { eqs: [{ e: 'x^2/9 + y^2/4 = 1', on: true }, { e: 'x^2/4 - y^2/2 = 1', on: true }, { e: 'y = x^2/4 - 2', on: true }], x: [-6, 6], y: [-4.5, 4.5] } },
    { name: 'Woven', state: { eqs: [{ e: 'sin(x y) = cos(x) + cos(y)', on: true }], x: [-9, 9], y: [-7, 7] } },
  ],
  View: function Implicit({ s, set }: ToolProps<{ eqs: { e: string; on: boolean }[]; params: Par[]; x: R2; y: R2 }>) {
    const { pal } = useTheme();
    const [view, setView] = useState<{ x: R2; y: R2 } | null>(null);
    const P = useParams(s.eqs.map((f) => f.e), ['x', 'y'], s.params, (params) => set({ params }));
    const base = `${s.x}|${s.y}`, [seen, setSeen] = useState(base);
    if (base !== seen) { setSeen(base); setView(null); }
    const v = useDebounced(view ?? { x: s.x, y: s.y }, 60);
    const data = useMemo(() => s.eqs.flatMap((q, i): Trace[] => {
      if (!q.on) return [];
      try {
        const f = P.bind(compileEquation(q.e, P.all).fn), w = v.x[1] - v.x[0], h = Math.max(v.y[1] - v.y[0], w * 0.75);
        const my = (v.y[0] + v.y[1]) / 2;
        return [{ ...implicitCurve(f, [v.x[0] - w * 0.2, v.x[1] + w * 0.2], [my - h * 0.75, my + h * 0.75], 260), type: 'scatter', mode: 'lines', name: q.e, line: { color: pal.series[i], width: 2.6 }, hovertemplate: '(%{x:.4g}, %{y:.4g})<extra></extra>' }];
      } catch { return []; }
    }), [s.eqs, P.key, v.x[0], v.x[1], v.y[0], v.y[1], pal]); // eslint-disable-line react-hooks/exhaustive-deps
    const layout = useMemo(() => axes(s.x, s.y, true), [s.x, s.y]);
    return <Workbench figure={<Plot data={data} layout={layout} label={`Implicit curves ${s.eqs.map((q) => q.e).join('; ')}`} onView={(x, y) => setView({ x, y })} />}
      controls={<><ExprList items={s.eqs} vars={P.all} equation onChange={(eqs) => set({ eqs })} />{P.ui}<div className="flex flex-col gap-3 border-t border-line pt-3"><Range label="Domain (x)" value={s.x} onChange={(x) => set({ x })} /><Range label="Range (y)" value={s.y} onChange={(y) => set({ y })} /></div></>}
      explain={`An implicit curve is every point where an equation holds, even when $y$ cannot be written as a single function of $x$. ${s.eqs.map((q) => `$${toTex(q.e)}$`).join(' and ')}.\n\nThe app moves everything to one side, $F(x,y)=0$, and tracks where $F$ changes sign on a fine grid (the marching squares method).`} />;
  },
});

function curveView(kind: 'parametric' | 'polar') {
  return function CurveView({ s, set }: ToolProps<{ a: string; b: string; params: Par[]; t: R2 }>) {
    const { pal } = useTheme();
    const v = kind === 'polar' ? 'theta' : 't';
    const P = useParams(kind === 'polar' ? [s.a] : [s.a, s.b], [v], s.params, (params) => set({ params }));
    const player = usePlayer(8, { autoplay: false });
    const built = useMemo(() => {
      const fa = tryCompile(s.a, P.all), fb = tryCompile(kind === 'polar' ? '0' : s.b, P.all);
      if (!fa.ok || !fb.ok) return null;
      const A = P.bind(fa.value.fn), B = P.bind(fb.value.fn);
      const at = kind === 'polar' ? (t: number): R2 => { const r = A(t); return [r * Math.cos(t), r * Math.sin(t)]; } : (t: number): R2 => [A(t), B(t)];
      const T = linspace(s.t[0], s.t[1], 2400), pts = T.map(at);
      const D = (t: number): number => { const h = 1e-5 * (s.t[1] - s.t[0]), p = at(t + h), q = at(t - h); return Math.hypot(p[0] - q[0], p[1] - q[1]) / (2 * h); };
      return { at, A, pts, length: integrate(D, s.t[0], s.t[1], 1e-7) };
    }, [s.a, s.b, s.t, P.key]); // eslint-disable-line react-hooks/exhaustive-deps
    const layout = useMemo(() => ({ xaxis: { title: { text: 'x' } }, yaxis: { title: { text: 'y' }, scaleanchor: 'x' }, uirevision: `${s.a}|${s.b}|${s.t}` }), [s.a, s.b, s.t]);
    const tt = s.t[0] + (player.t / player.duration) * (s.t[1] - s.t[0]);
    const data = useMemo((): Trace[] => {
      if (!built) return [];
      const [px, py] = built.at(tt), fin = (q: number) => (Number.isFinite(q) && Math.abs(q) < 1e4 ? q : null);
      const cut = Math.max(2, Math.round((player.t / player.duration) * built.pts.length)), moving = player.t > 0;
      const out: Trace[] = [{ x: built.pts.map((p) => fin(p[0])), y: built.pts.map((p) => fin(p[1])), mode: 'lines', type: 'scatter', name: 'curve', line: { color: pal.series[0], width: moving ? 1.4 : 2.8 }, hovertemplate: '(%{x:.4g}, %{y:.4g})<extra></extra>' }];
      if (moving) out.push({ x: built.pts.slice(0, cut).map((p) => fin(p[0])), y: built.pts.slice(0, cut).map((p) => fin(p[1])), mode: 'lines', type: 'scatter', name: 'so far', line: { color: pal.series[0], width: 3.4 }, hoverinfo: 'skip' });
      if (kind === 'polar') out.push({ x: [0, px], y: [0, py], mode: 'lines', type: 'scatter', name: 'radius', line: { color: pal.series[2], width: 2 }, hoverinfo: 'skip' });
      out.push({ x: [px], y: [py], mode: 'markers', type: 'scatter', name: 'point', marker: { color: pal.series[1], size: 13, line: { color: pal.surface, width: 2 } }, hovertemplate: '(%{x:.4g}, %{y:.4g})<extra></extra>' });
      return out;
    }, [built, tt, player.t, player.duration, pal]);
    const area = kind === 'polar' && built ? 0.5 * integrate((t) => built.A(t) ** 2, s.t[0], s.t[1], 1e-7) : NaN;
    const pt = built?.at(tt) ?? [NaN, NaN];
    return <Workbench figure={<Plot data={data} layout={layout} label={kind === 'polar' ? `Polar curve r = ${s.a}` : `Parametric curve x = ${s.a}, y = ${s.b}`} />} player={<PlayerBar p={player} label={v} />}
      stats={[{ label: kind === 'polar' ? 'Angle θ' : 't', value: tt }, { label: 'Point', value: `(${pt.map((q) => q.toFixed(3)).join(', ')})` }, { label: 'Curve length', value: built?.length ?? NaN }, ...(kind === 'polar' ? [{ label: 'Swept area ½∫r²dθ', value: area }] : [])]}
      controls={<>{kind === 'polar' ? <MathInput label="r(θ), written with theta" value={s.a} vars={P.all} onChange={(a) => set({ a })} /> : <><MathInput label="x(t)" value={s.a} vars={P.all} onChange={(a) => set({ a })} /><MathInput label="y(t)" value={s.b} vars={P.all} onChange={(b) => set({ b })} /></>}{P.ui}<Range label={kind === 'polar' ? 'Angle range' : 'Range of t'} value={s.t} onChange={(t) => set({ t })} /></>}
      explain={kind === 'polar'
        ? `In polar coordinates a point is given by its distance $r$ from the origin and its angle $\\theta$. This curve is $r = ${toTex(s.a)}$, drawn through $x = r\\cos\\theta$ and $y = r\\sin\\theta$. When $r$ is negative the point lands on the opposite side of the origin, which is what makes petals and inner loops.\n\nThe area swept by the radius is $\\tfrac12\\int r^2\\,d\\theta$. Parts that are swept twice count twice.`
        : `A parametric curve gives both coordinates as functions of a third variable: $x(t) = ${toTex(s.a)}$ and $y(t) = ${toTex(s.b)}$. Think of $t$ as time and the curve as the path of a moving point. Press play to watch it move.\n\nIts length is $\\int \\sqrt{x'(t)^2 + y'(t)^2}\\,dt$.`} />;
  };
}
const parametric = defineTool({
  defaults: { a: 'sin(3t)', b: 'sin(4t)', params: [] as Par[], t: [0, 2 * Math.PI] as R2 }, View: curveView('parametric'),
  presets: [
    { name: 'Lissajous', state: { a: 'sin(3t)', b: 'sin(4t)', t: [0, 2 * Math.PI] } },
    { name: 'Cycloid', state: { a: 't - sin(t)', b: '1 - cos(t)', t: [0, 6 * Math.PI] } },
    { name: 'Butterfly', state: { a: 'sin(t)(exp(cos(t)) - 2cos(4t) - sin(t/12)^5)', b: 'cos(t)(exp(cos(t)) - 2cos(4t) - sin(t/12)^5)', t: [0, 12 * Math.PI] } },
    { name: 'Hypotrochoid', state: { a: '(R-r)cos(t) + d cos((R-r)t/r)', b: '(R-r)sin(t) - d sin((R-r)t/r)', params: [{ name: 'R', value: 5, min: 1, max: 10 }, { name: 'r', value: 3, min: 0.5, max: 8 }, { name: 'd', value: 5, min: 0, max: 8 }], t: [0, 6 * Math.PI] } },
  ],
});
const polar = defineTool({
  defaults: { a: 'cos(k theta)', b: '', params: [{ name: 'k', value: 4, min: 1, max: 9 }] as Par[], t: [0, 2 * Math.PI] as R2 }, View: curveView('polar'),
  presets: [
    { name: 'Rose', state: { a: 'cos(k theta)', params: [{ name: 'k', value: 4, min: 1, max: 9 }], t: [0, 2 * Math.PI] } },
    { name: 'Cardioid', state: { a: '1 + cos(theta)', t: [0, 2 * Math.PI] } },
    { name: 'Limaçon', state: { a: '1 + 2 sin(theta)', t: [0, 2 * Math.PI] } },
    { name: 'Spiral', state: { a: 'theta/3', t: [0, 8 * Math.PI] } },
  ],
});

const surface = defineTool({
  defaults: { kind: 'z', z: 'sin(sqrt(x^2 + y^2)) * 2', x: [-8, 8] as R2, y: [-8, 8] as R2, px: '(2 + cos(v)) cos(u)', py: '(2 + cos(v)) sin(u)', pz: 'sin(v)', u: [0, 2 * Math.PI] as R2, v: [0, 2 * Math.PI] as R2, params: [] as Par[], contours: true, equal: false },
  presets: [
    { name: 'Ripple', state: { kind: 'z', z: 'sin(sqrt(x^2 + y^2)) * 2', x: [-8, 8], y: [-8, 8] } },
    { name: 'Saddle', state: { kind: 'z', z: 'x^2 - y^2', x: [-2, 2], y: [-2, 2] } },
    { name: 'Peaks', state: { kind: 'z', z: '3(1-x)^2 exp(-x^2-(y+1)^2) - 10(x/5 - x^3 - y^5)exp(-x^2-y^2) - exp(-(x+1)^2-y^2)/3', x: [-3, 3], y: [-3, 3] } },
    { name: 'Torus', state: { kind: 'uv', px: '(2 + cos(v)) cos(u)', py: '(2 + cos(v)) sin(u)', pz: 'sin(v)', u: [0, 2 * Math.PI], v: [0, 2 * Math.PI] } },
    { name: 'Möbius strip', state: { kind: 'uv', px: '(1 + v/2 cos(u/2)) cos(u)', py: '(1 + v/2 cos(u/2)) sin(u)', pz: 'v/2 sin(u/2)', u: [0, 2 * Math.PI], v: [-0.8, 0.8] } },
    { name: 'Shell', state: { kind: 'uv', px: 'u cos(u) (cos(v) + 1)', py: 'u sin(u) (cos(v) + 1)', pz: 'u sin(v) - u', u: [0, 13], v: [-Math.PI, Math.PI] } },
  ],
  View: function Surface({ s, set }: ToolProps<{ kind: string; z: string; x: R2; y: R2; px: string; py: string; pz: string; u: R2; v: R2; params: Par[]; contours: boolean; equal: boolean }>) {
    const { pal } = useTheme();
    const isZ = s.kind === 'z';
    const P = useParams(isZ ? [s.z] : [s.px, s.py, s.pz], isZ ? ['x', 'y'] : ['u', 'v'], s.params, (params) => set({ params }));
    const data = useMemo((): Trace[] => {
      try {
        const N = 90, scale = { colorscale: pal.seq, showscale: false, lighting: { ambient: 0.65, diffuse: 0.6, specular: 0.15 } };
        if (isZ) {
          const f = P.bind(compile(s.z, P.all).fn), x = linspace(...s.x, N), y = linspace(...s.y, N);
          return [{ type: 'surface', x, y, z: y.map((b) => x.map((a) => { const q = f(a, b); return Number.isFinite(q) ? q : null; })), ...scale, contours: { z: { show: s.contours, usecolormap: false, color: pal.ink, width: 1, project: { z: false } } }, hovertemplate: 'x %{x:.3g}<br>y %{y:.3g}<br>z %{z:.3g}<extra></extra>' }];
        }
        const [X, Y, Z] = [s.px, s.py, s.pz].map((e) => P.bind(compile(e, P.all).fn)), u = linspace(...s.u, N), v = linspace(...s.v, N), g = (f: Fn) => v.map((b) => u.map((a) => f(a, b)));
        return [{ type: 'surface', x: g(X), y: g(Y), z: g(Z), ...scale, hovertemplate: '(%{x:.3g}, %{y:.3g}, %{z:.3g})<extra></extra>' }];
      } catch { return []; }
    }, [s, P.key, pal]); // eslint-disable-line react-hooks/exhaustive-deps
    const layout = useMemo(() => ({ scene: { aspectmode: !isZ || s.equal ? 'data' : 'cube', aspectratio: { x: 1, y: 1, z: 0.7 }, xaxis: { title: { text: 'x' } }, yaxis: { title: { text: 'y' } }, zaxis: { title: { text: 'z' } } } }), [isZ, s.equal]);
    return <Workbench tall figure={<Plot data={data} layout={layout} label={isZ ? `Surface z = ${s.z}` : 'Parametric surface'} />}
      controls={<><Segmented label="Kind of surface" value={s.kind} options={[['z', 'z = f(x, y)'], ['uv', 'Parametric']]} onChange={(kind) => set({ kind })} />
        {isZ ? <><MathInput label="z = f(x, y)" value={s.z} vars={P.all} onChange={(z) => set({ z })} /><Range label="x" value={s.x} onChange={(x) => set({ x })} /><Range label="y" value={s.y} onChange={(y) => set({ y })} /><Toggle label="Level curves" value={s.contours} onChange={(contours) => set({ contours })} /><Toggle label="True proportions" value={s.equal} onChange={(equal) => set({ equal })} /></>
          : <><MathInput label="x(u, v)" value={s.px} vars={P.all} onChange={(px) => set({ px })} /><MathInput label="y(u, v)" value={s.py} vars={P.all} onChange={(py) => set({ py })} /><MathInput label="z(u, v)" value={s.pz} vars={P.all} onChange={(pz) => set({ pz })} /><Range label="u" value={s.u} onChange={(u) => set({ u })} /><Range label="v" value={s.v} onChange={(v) => set({ v })} /></>}{P.ui}</>}
      explain={isZ ? `The height above each point of the plane is $z = ${toTex(s.z)}$. Drag to turn the surface, and scroll or pinch to zoom.\n\nLevel curves join points of equal height, exactly like contour lines on a map. Where they crowd together the surface is steep.` : `Two parameters sweep out a surface: $x = ${toTex(s.px)}$, $y = ${toTex(s.py)}$, $z = ${toTex(s.pz)}$. Holding $u$ fixed and moving $v$ draws one thread of the surface, and the threads together weave the sheet.`} />;
  },
});

const curve3d = defineTool({
  defaults: { a: 'cos(t)', b: 'sin(t)', c: 't/6', params: [] as Par[], t: [0, 8 * Math.PI] as R2 },
  presets: [
    { name: 'Helix', state: { a: 'cos(t)', b: 'sin(t)', c: 't/6', t: [0, 8 * Math.PI] } },
    { name: 'Trefoil knot', state: { a: 'sin(t) + 2 sin(2t)', b: 'cos(t) - 2 cos(2t)', c: '-sin(3t)', t: [0, 2 * Math.PI] } },
    { name: 'Torus knot', state: { a: '(3 + cos(5t)) cos(2t)', b: '(3 + cos(5t)) sin(2t)', c: 'sin(5t)', t: [0, 2 * Math.PI] } },
    { name: 'Spherical spiral', state: { a: 'cos(t) sin(t/20)', b: 'sin(t) sin(t/20)', c: 'cos(t/20)', t: [0, 20 * Math.PI] } },
  ],
  View: function Curve3D({ s, set }: ToolProps<{ a: string; b: string; c: string; params: Par[]; t: R2 }>) {
    const { pal } = useTheme();
    const P = useParams([s.a, s.b, s.c], ['t'], s.params, (params) => set({ params })), player = usePlayer(8, { autoplay: false });
    const built = useMemo(() => {
      try {
        const f = [s.a, s.b, s.c].map((e) => P.bind(compile(e, P.all).fn)), T = linspace(...s.t, 1800), h = 1e-5 * (s.t[1] - s.t[0]);
        return { f, xyz: f.map((g) => T.map((t) => g(t))), length: integrate((t) => Math.hypot(...f.map((g) => (g(t + h) - g(t - h)) / (2 * h))), s.t[0], s.t[1], 1e-7) };
      } catch { return null; }
    }, [s, P.key]); // eslint-disable-line react-hooks/exhaustive-deps
    const tt = s.t[0] + (player.t / player.duration) * (s.t[1] - s.t[0]);
    const data = useMemo((): Trace[] => { if (!built) return []; const [x, y, z] = built.xyz, p = built.f.map((g) => g(tt)); return [{ type: 'scatter3d', mode: 'lines', name: 'curve', x, y, z, line: { color: pal.series[0], width: 6 }, hovertemplate: '(%{x:.3g}, %{y:.3g}, %{z:.3g})<extra></extra>' }, { type: 'scatter3d', mode: 'markers', name: 'point', x: [p[0]], y: [p[1]], z: [p[2]], marker: { color: pal.series[1], size: 7 }, hoverinfo: 'skip' }]; }, [built, tt, pal]);
    const layout = useMemo(() => ({ scene: { aspectmode: 'data', xaxis: { title: { text: 'x' } }, yaxis: { title: { text: 'y' } }, zaxis: { title: { text: 'z' } } } }), []);
    return <Workbench tall figure={<Plot data={data} layout={layout} label="Curve in space" />} player={<PlayerBar p={player} label="t" />} stats={[{ label: 't', value: tt }, { label: 'Curve length', value: built?.length ?? NaN }]}
      controls={<><MathInput label="x(t)" value={s.a} vars={P.all} onChange={(a) => set({ a })} /><MathInput label="y(t)" value={s.b} vars={P.all} onChange={(b) => set({ b })} /><MathInput label="z(t)" value={s.c} vars={P.all} onChange={(c) => set({ c })} />{P.ui}<Range label="Range of t" value={s.t} onChange={(t) => set({ t })} /></>}
      explain={`A curve in space is $\\mathbf r(t) = \\left(${toTex(s.a)},\\; ${toTex(s.b)},\\; ${toTex(s.c)}\\right)$. The velocity $\\mathbf r'(t)$ points along the curve, and its length integrates to the arc length $\\int |\\mathbf r'(t)|\\,dt$.`} />;
  },
});

export default { functions, implicit, parametric, polar, surface, curve3d };
