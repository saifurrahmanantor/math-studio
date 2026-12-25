'use client';
import { useMemo } from 'react';
import { Link } from '@/lib/nav';
import { linspace } from '@/lib/math/sampling';
import { useTheme } from '@/lib/theme';
import { MODULES, toolPath } from '@/modules/registry';
import { Tex } from '../ui/Tex';
import { usePlayer } from '../viz/player';

const TERMS = 7;

/** Epicycles drawing a square wave: the subject of the studio, running as its cover picture. */
function Hero() {
  const { pal } = useTheme(), p = usePlayer(12), w = (2 * Math.PI * (p.t + 0.8)) / 6;
  const cx = 230, cy = 210, R = 118;
  const amp = Array.from({ length: TERMS }, (_, k) => [(4 / Math.PI / (2 * k + 1)) * R, 2 * k + 1] as const);
  const y = useMemo(() => (a: number) => amp.reduce((s, [r, n]) => s + r * Math.sin(n * a), 0), []); // eslint-disable-line react-hooks/exhaustive-deps
  let x = cx, yy = cy;
  const arms = amp.map(([r, n]) => { const o = { x, y: yy, r }; x += r * Math.cos(n * w); yy -= r * Math.sin(n * w); return { ...o, x2: x, y2: yy }; });
  const X0 = 520, path = linspace(0, 1, 420).map((u) => `${(X0 + u * 1000).toFixed(1)},${(cy - y(w - u * 11)).toFixed(1)}`).join(' ');
  return <svg viewBox="0 0 1200 420" preserveAspectRatio="xMinYMid slice" className="h-[230px] w-full sm:h-[320px] lg:h-[380px]" role="img" aria-label="Rotating circles add up to draw a square wave">
    <g fill="none">
      {arms.map((a, i) => <g key={i}><circle cx={a.x} cy={a.y} r={a.r} stroke={pal.axis} strokeWidth={1.3} opacity={0.75} /><line x1={a.x} y1={a.y} x2={a.x2} y2={a.y2} stroke={pal.series[0]} strokeWidth={3.5} strokeLinecap="round" /></g>)}
      <line x1={x} y1={yy} x2={X0} y2={cy - y(w)} stroke={pal.series[1]} strokeWidth={2} strokeDasharray="5 6" />
      <polyline points={path} stroke={pal.series[1]} strokeWidth={5} strokeLinejoin="round" />
    </g>
    <circle cx={x} cy={yy} r={7} fill={pal.series[1]} /><circle cx={X0} cy={cy - y(w)} r={7} fill={pal.series[1]} />
  </svg>;
}

export function Home() {
  return <div>
    <section className="glass overflow-hidden"><Hero />
      <div className="flex flex-wrap items-end justify-between gap-5 p-5 pt-2 sm:p-8 sm:pt-2">
        <div><h1 className="max-w-[18ch] font-display text-[34px] font-semibold leading-[1.05] sm:text-5xl">See the mathematics move</h1><p className="mt-3 max-w-[56ch] text-[17px] text-soft">Drag a vector, slide a tangent line, zoom into a fractal. Every figure here is live, and every one can be exported to your notes.</p></div>
        <div className="flex flex-wrap gap-2.5"><Link href="/plotter/functions" className="flex min-h-12 items-center rounded-xl bg-accent px-5 font-medium text-onaccent">Plot a function</Link><Link href="/lessons" className="flex min-h-12 items-center rounded-xl border border-line bg-glass px-5 font-medium">Start a lesson</Link></div>
      </div>
    </section>
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{MODULES.map((m) => <li key={m.id} className="glass flex flex-col p-5">
      <div className="flex h-14 items-center overflow-hidden text-[23px]"><Tex>{m.tex}</Tex></div>
      <h2 className="mt-1 font-display text-[22px] font-semibold"><Link href={toolPath(m.id, m.tools[0].id)} className="hover:text-accent">{m.title}</Link></h2>
      <ul className="mt-2 flex flex-wrap gap-x-4">{m.tools.map((t) => <li key={t.id}><Link href={toolPath(m.id, t.id)} className="inline-flex min-h-9 items-center text-[15px] text-soft underline decoration-line underline-offset-4 hover:text-ink">{t.title}</Link></li>)}</ul>
    </li>)}</ul>
  </div>;
}
