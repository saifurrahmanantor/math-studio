'use client';
import { useCallback, useMemo, useState } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, Segmented, Select, Slider, Toggle } from '@/components/ui/controls';
import { Board, type BoardItem, type P2 } from '@/components/viz/Board';
import { EscapeCanvas, type EscapeView } from '@/components/viz/EscapeCanvas';
import { PlayerBar, usePlayer } from '@/components/viz/player';
import { latexDocument } from '@/lib/latex';
import { koch as kochPts, polygonArea, sierpinski as tris } from '@/lib/math/geometry';
import { fmt, ftex } from '@/lib/math/linalg';
import { rng } from '@/lib/math/stats';
import { useTheme } from '@/lib/theme';
import { defineTool, type ToolProps } from './types';

const PAL: [string, string][] = [['ember', 'Ember'], ['lagoon', 'Lagoon'], ['ink', 'Ink']];
const complex = (c: [number, number], d = 5) => `${fmt(c[0], d)} ${c[1] < 0 ? '−' : '+'} ${fmt(Math.abs(c[1]), d)}i`;
const tex = (body: string) => () => latexDocument(`$\\displaystyle ${body}$`);

const M_HOME: EscapeView = { cx: -0.65, cy: 0, span: 2.7 };
const mandelbrot = defineTool({
  defaults: { view: M_HOME, max: 300, auto: true, power: 2, palette: 'ember' }, limits: { max: [20, 5000], power: [2, 6], span: [1e-13, 8] },
  presets: [{ name: 'Whole set', state: { view: M_HOME, power: 2 } }, { name: 'Seahorse valley', state: { view: { cx: -0.7453, cy: 0.1127, span: 0.0065 }, power: 2 } }, { name: 'Tiny copy', state: { view: { cx: -1.7687788, cy: 0.0017389, span: 0.0032 }, power: 2 } }, { name: 'Spiral', state: { view: { cx: -0.761574, cy: -0.0847596, span: 0.0012 }, power: 2 } }],
  View: function Mandelbrot({ s, set }: ToolProps<{ view: EscapeView; max: number; auto: boolean; power: number; palette: string }>) {
    const max = s.auto ? Math.round(Math.min(4000, 220 + 95 * Math.max(0, Math.log2(2.7 / s.view.span)))) : s.max, onView = useCallback((view: EscapeView) => set({ view }), [set]);
    return <Workbench tall figure={<EscapeCanvas view={s.view} onView={onView} home={M_HOME} max={max} power={s.power} palette={s.palette} label="The Mandelbrot set" latex={tex(`z_{n+1} = z_n^{${s.power}} + c,\\qquad z_0 = 0`)} />}
      stats={[{ label: 'Centre', value: complex([s.view.cx, s.view.cy], 10) }, { label: 'Magnification', value: `${fmt(2.7 / s.view.span, 1)}×` }, { label: 'Iterations', value: max }]}
      controls={<><Select label="Colours" value={s.palette} options={PAL} onChange={(palette) => set({ palette })} /><Slider label="Power" tex="z^d + c" value={s.power} min={2} max={6} step={1} onChange={(power) => set({ power, view: power === 2 ? M_HOME : { cx: 0, cy: 0, span: 2.8 } })} /><Toggle label="Choose iterations for me" value={s.auto} onChange={(auto) => set({ auto })} />{!s.auto && <Slider label="Iterations" value={s.max} min={20} max={5000} step={10} onChange={(m) => set({ max: m })} />}<p className="text-sm text-soft">Tap to dive in. Drag to move. Scroll or pinch to zoom.</p></>}
      explain={`Each pixel is a complex number $c$. Start at $z=0$ and repeat $$z \\mapsto z^{${s.power}} + c.$$ If $z$ stays bounded for ever, $c$ belongs to the set and is painted dark. Otherwise the colour shows how quickly it escapes. For $z^2+c$, once $|z| > 2$ there is no coming back.\n\nThe rule fits on one line, yet the boundary never becomes simple. It contains small copies of the whole set at every scale. Double-precision numbers run out of digits after a magnification of about $10^{13}$, so the zoom stops there.`} />;
  },
});

const J_HOME: EscapeView = { cx: 0, cy: 0, span: 3.1 };
const julia = defineTool({
  defaults: { view: J_HOME, c: [-0.8, 0.156] as [number, number], max: 300, palette: 'lagoon' }, limits: { max: [20, 3000], span: [1e-13, 8] },
  presets: [{ name: 'Dragons', state: { c: [-0.8, 0.156], view: J_HOME } }, { name: 'Douady rabbit', state: { c: [-0.123, 0.745], view: J_HOME } }, { name: 'Dendrite', state: { c: [0, 1], view: J_HOME } }, { name: 'San Marco', state: { c: [-0.75, 0], view: J_HOME } }, { name: 'Dust', state: { c: [0.4, 0.4], view: J_HOME } }],
  View: function Julia({ s, set }: ToolProps<{ view: EscapeView; c: [number, number]; max: number; palette: string }>) {
    const p = usePlayer(24, { autoplay: false }), a = (2 * Math.PI * p.t) / p.duration, c = useMemo((): [number, number] => (p.t > 0 ? [0.7885 * Math.cos(a), 0.7885 * Math.sin(a)] : s.c), [p.t, a, s.c]), onView = useCallback((view: EscapeView) => set({ view }), [set]);
    const inside = useMemo(() => { let x = 0, y = 0; for (let i = 0; i < 2000; i++) { const t = x * x - y * y + c[0]; y = 2 * x * y + c[1]; x = t; if (x * x + y * y > 4) return false; } return true; }, [c]);
    return <Workbench tall player={<PlayerBar p={p} label="c travels round a circle" />} figure={<EscapeCanvas view={s.view} onView={onView} home={J_HOME} max={s.max} power={2} julia={c} palette={s.palette} label={`Julia set for c = ${complex(c)}`} latex={tex(`z_{n+1} = z_n^2 + (${ftex(c[0], 5)} ${c[1] < 0 ? '-' : '+'} ${ftex(Math.abs(c[1]), 5)}i)`)} />}
      stats={[{ label: 'c', value: complex(c, 4) }, { label: 'c in the Mandelbrot set?', value: inside ? 'Yes, so this set is connected' : 'No, so this set is dust' }]}
      controls={<><Slider label="Real part of c" value={s.c[0]} min={-2} max={1} step={0.001} onChange={(v) => { p.seek(0); set({ c: [v, s.c[1]] }); }} /><Slider label="Imaginary part of c" value={s.c[1]} min={-1.3} max={1.3} step={0.001} onChange={(v) => { p.seek(0); set({ c: [s.c[0], v] }); }} /><Slider label="Iterations" value={s.max} min={20} max={3000} step={10} onChange={(max) => set({ max })} /><Select label="Colours" value={s.palette} options={PAL} onChange={(palette) => set({ palette })} /></>}
      explain={`The rule is the same as for the Mandelbrot set, $z\\mapsto z^2+c$, but now $c$ is fixed and the pixel is the **starting value** $z_0$. Every $c$ gives its own Julia set.\n\nThe Mandelbrot set is a map of all of them. If $c$ lies inside it, the Julia set is one connected piece. If $c$ lies outside, it falls apart into infinitely many separate points. Press play to send $c$ around a circle of radius $0.7885$ and watch it break and heal.`} />;
  },
});

const koch = defineTool({
  defaults: { n: 4, inward: false }, limits: { n: [0, 7] },
  View: function Koch({ s, set }: ToolProps<{ n: number; inward: boolean }>) {
    const { pal } = useTheme(), pts = useMemo(() => kochPts(s.n, s.inward), [s.n, s.inward]), items = useMemo((): BoardItem[] => [{ k: 'poly', pts, color: pal.series[0], fill: pal.series[0], opacity: 0.3, width: s.n > 5 ? 1 : 2 }], [pts, s.n, pal]), a0 = Math.sqrt(3) / 4;
    return <Workbench tall figure={<Board items={items} span={1.35} axes={false} label={`Koch snowflake after ${s.n} steps`} />}
      stats={[{ label: 'Sides', value: 3 * 4 ** s.n }, { label: 'Edge length', value: 3 * (4 / 3) ** s.n }, { label: 'Area', value: polygonArea(pts) }, { label: 'Limit of the area', value: s.inward ? 0.4 * a0 : 1.6 * a0 }]}
      controls={<><Slider label="Steps" tex="n" value={s.n} min={0} max={7} step={1} onChange={(n) => set({ n })} /><Toggle label="Point inwards" value={s.inward} onChange={(inward) => set({ inward })} /></>}
      explain={`Replace the middle third of every side by two sides of a small triangle, and repeat. Each step multiplies the length by $\\tfrac43$, so after $n$ steps it is $3\\left(\\tfrac43\\right)^n$, which grows without bound.\n\nThe area does not. The added triangles form a geometric series, and the total settles at $\\tfrac85$ of the first triangle${s.inward ? '. Pointing inwards it settles at $\\tfrac25$ instead' : ''}. An endless edge surrounds a finite area.\n\nThe edge is made of 4 copies of itself, each 3 times smaller, so its dimension is $\\frac{\\ln 4}{\\ln 3} \\approx 1.262$: more than a line, less than a surface.`} />;
  },
});

const sierpinski = defineTool({
  defaults: { n: 5, how: 'remove', dots: 6000, seed: 1 }, limits: { n: [0, 8], dots: [10, 12000] },
  View: function Sierpinski({ s, set }: ToolProps<{ n: number; how: string; dots: number; seed: number }>) {
    const { pal } = useTheme(), [seedTap, setTap] = useState<P2 | null>(null);
    const items = useMemo((): BoardItem[] => {
      const T = tris(s.how === 'remove' ? s.n : 0);
      if (s.how === 'remove') return T.map((t) => ({ k: 'poly', pts: t, color: pal.series[2], fill: pal.series[2], opacity: 0.55, width: s.n > 5 ? 0.4 : 1 }));
      const r = rng(s.seed), v = T[0]; let p: P2 = seedTap ?? [0.1, 0.05]; const cs = [pal.series[0], pal.series[1], pal.series[2]], by: P2[][] = [[], [], []];
      for (let i = 0; i < s.dots; i++) { const k = Math.floor(r() * 3); p = [(p[0] + v[k][0]) / 2, (p[1] + v[k][1]) / 2]; by[k].push(p); }
      return [...by.flatMap((q, k) => q.map((a): BoardItem => ({ k: 'point', at: a, color: cs[k], r: 1.3 }))), ...v.map((a, k): BoardItem => ({ k: 'point', at: a, color: cs[k], r: 7 }))];
    }, [s, seedTap, pal]);
    return <Workbench tall figure={<Board items={items} span={1.15} axes={false} onTap={s.how === 'chance' ? setTap : undefined} label="Sierpinski triangle" />}
      stats={s.how === 'remove' ? [{ label: 'Small triangles', value: 3 ** s.n }, { label: 'Area left', value: `${fmt(100 * 0.75 ** s.n, 2)}%` }, { label: 'Dimension', value: Math.log(3) / Math.log(2) }] : [{ label: 'Dots', value: s.dots }]}
      controls={<><Segmented label="Method" value={s.how} options={[['remove', 'Remove middles'], ['chance', 'Chaos game']]} onChange={(how) => set({ how })} />{s.how === 'remove' ? <Slider label="Steps" tex="n" value={s.n} min={0} max={8} step={1} onChange={(n) => set({ n })} /> : <><Slider label="Dots" value={s.dots} min={10} max={12000} step={10} onChange={(dots) => set({ dots })} /><Button onClick={() => set({ seed: s.seed + 1 })}>Play again</Button></>}</>}
      explain={s.how === 'remove' ? 'Join the midpoints of a triangle and remove the middle piece. Do the same to the three triangles that remain, for ever. After $n$ steps the area left is $\\left(\\tfrac34\\right)^n$, which tends to zero, yet infinitely many points survive.\n\nThe result is 3 copies of itself, each half the size, so its dimension is $\\frac{\\ln 3}{\\ln 2}\\approx 1.585$.' : 'Start anywhere. Pick one of the three corners at random, jump half way towards it, and mark the spot. Repeat thousands of times.\n\nThe moves are pure chance, yet the same triangle always appears. Each jump is one of three shrinking maps, and the Sierpinski triangle is the only shape that these three maps together leave unchanged. Tap the figure to start from another point: the picture does not care.'} />;
  },
});

export default { mandelbrot, julia, koch, sierpinski };
