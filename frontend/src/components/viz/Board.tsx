'use client';
/**
 * Interactive coordinate plane drawn in SVG. Tools describe their picture as a list of items;
 * the same list is rendered here and converted to TikZ. Pan by dragging, zoom with the wheel or
 * a pinch, and move any point that has a `drag` id (arrow keys work too).
 */
import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as RP, type ReactNode } from 'react';
import { Minus, Plus, LocateFixed } from 'lucide-react';
import { boardToLatex } from '@/lib/latex';
import { useTheme } from '@/lib/theme';
import { svgToPng, useFigure } from './figure';

export type P2 = [number, number];
export type BoardItem =
  | { k: 'arrow'; from?: P2; to: P2; color: string; label?: string; width?: number; dash?: boolean; opacity?: number }
  | { k: 'line'; a: P2; b: P2; color: string; dash?: boolean; width?: number; opacity?: number }
  | { k: 'poly'; pts: P2[]; color: string; fill?: string; opacity?: number; closed?: boolean; width?: number; dash?: boolean }
  | { k: 'circle'; c: P2; r: number; color: string; dash?: boolean; width?: number }
  | { k: 'point'; at: P2; color: string; r?: number; label?: string; drag?: string }
  | { k: 'text'; at: P2; text: string; color: string; size?: number };

export interface BoardProps {
  items: BoardItem[]; label: string; span?: number; center?: P2; axes?: boolean; primary?: boolean;
  onDrag?: (id: string, p: P2) => void; onTap?: (p: P2) => void; onView?: (v: { x0: number; x1: number; y0: number; y1: number }) => void;
  snap?: number; children?: ReactNode; latex?: () => string;
}

const niceStep = (raw: number) => { const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
const f1 = (v: number) => +v.toFixed(2);

export const Board = memo(function Board({ items, label, span = 10, center = [0, 0], axes = true, primary = true, onDrag, onTap, onView, snap, latex }: BoardProps) {
  const { pal } = useTheme();
  const wrap = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const [view, setView] = useState({ cx: center[0], cy: center[1], span });
  useEffect(() => setView({ cx: center[0], cy: center[1], span }), [center[0], center[1], span]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]));
    ro.observe(wrap.current!);
    return () => ro.disconnect();
  }, []);

  const [w, h] = size, s = Math.min(w, h) / view.span || 1;
  const X = (x: number) => f1(w / 2 + (x - view.cx) * s), Y = (y: number) => f1(h / 2 - (y - view.cy) * s);
  const box = { x0: view.cx - w / 2 / s, x1: view.cx + w / 2 / s, y0: view.cy - h / 2 / s, y1: view.cy + h / 2 / s };
  const onViewRef = useRef(onView);
  onViewRef.current = onView;
  useEffect(() => { if (w) onViewRef.current?.(box); }, [w, h, view]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = useCallback((k: number, px?: number, py?: number) => setView((v) => {
    const [W, H] = [wrap.current!.clientWidth, wrap.current!.clientHeight], sc = Math.min(W, H) / v.span;
    const ns = Math.min(1e6, Math.max(1e-6, v.span * k)), r = 1 - ns / v.span;
    const dx = px === undefined ? 0 : (px - W / 2) / sc, dy = py === undefined ? 0 : (H / 2 - py) / sc;
    return { cx: v.cx + dx * r, cy: v.cy + dy * r, span: ns };
  }), []);

  useEffect(() => { // React's wheel listener is passive, so attach by hand
    const el = wrap.current!;
    const f = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, [zoom]);

  const ptr = useRef(new Map<number, P2>()), drag = useRef<string | null>(null), moved = useRef(0);
  const local = (e: RP): P2 => { const r = wrap.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const world = (p: P2): P2 => [view.cx + (p[0] - w / 2) / s, view.cy - (p[1] - h / 2) / s];
  const snapped = (p: P2): P2 => { const g = snap ?? niceStep(view.span / 10) / 10; return [+(Math.round(p[0] / g) * g).toFixed(10), +(Math.round(p[1] / g) * g).toFixed(10)]; };

  const down = (e: RP) => {
    const p = local(e);
    ptr.current.set(e.pointerId, p);
    wrap.current!.setPointerCapture(e.pointerId);
    if (ptr.current.size === 1) {
      moved.current = 0;
      // Nearest draggable point within a finger-sized radius.
      let best = e.pointerType === 'touch' ? 30 : 16;
      drag.current = null;
      if (onDrag) for (const it of items) if (it.k === 'point' && it.drag) { const d = Math.hypot(X(it.at[0]) - p[0], Y(it.at[1]) - p[1]); if (d < best) { best = d; drag.current = it.drag; } }
    } else drag.current = null;
  };
  const move = (e: RP) => {
    const was = ptr.current.get(e.pointerId);
    if (!was) return;
    const p = local(e);
    moved.current += Math.hypot(p[0] - was[0], p[1] - was[1]);
    if (ptr.current.size === 2) {
      const other = [...ptr.current].find(([i]) => i !== e.pointerId)![1];
      const d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (d1 > 5) zoom(d0 / d1, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2);
    } else if (drag.current) onDrag!(drag.current, snapped(world(p)));
    else if (moved.current > 4) setView((v) => ({ ...v, cx: v.cx - (p[0] - was[0]) / s, cy: v.cy + (p[1] - was[1]) / s }));
    ptr.current.set(e.pointerId, p);
  };
  const up = (e: RP) => {
    const p = ptr.current.get(e.pointerId);
    ptr.current.delete(e.pointerId);
    if (p && e.type === 'pointerup' && moved.current < 6 && !drag.current) onTap?.(snapped(world(p)));
    if (!ptr.current.size) drag.current = null;
  };

  const step = niceStep(view.span / 9), ticks = (a: number, b: number) => { const o: number[] = []; for (let i = Math.ceil(a / step); i * step <= b && o.length < 80; i++) o.push(+(i * step).toPrecision(12)); return o; };
  const tx = w && axes ? ticks(box.x0, box.x1) : [], ty = w && axes ? ticks(box.y0, box.y1) : [];
  const ax = Math.min(h - 18, Math.max(2, Y(0))), ay = Math.min(w - 30, Math.max(4, X(0)));

  const source = () => {
    const c = svg.current!.cloneNode(true) as SVGSVGElement;
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', String(w)); c.setAttribute('height', String(h));
    c.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex'));
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('width', String(w)); bg.setAttribute('height', String(h)); bg.setAttribute('fill', pal.surface);
    c.prepend(bg);
    return new XMLSerializer().serializeToString(c);
  };
  useFigure({ png: (k) => svgToPng(source(), w, h, k), svg: async () => source(), latex: latex ?? (() => boardToLatex(items, box, pal.ink, axes)) }, primary);

  return <div ref={wrap} className="relative h-full w-full cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    {w > 0 && <svg ref={svg} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="absolute inset-0" fontFamily='"Instrument Sans Variable", Helvetica, sans-serif'>
      <g strokeWidth={1}>
        {tx.map((t) => <line key={`x${t}`} x1={X(t)} x2={X(t)} y1={0} y2={h} stroke={t === 0 ? pal.axis : pal.grid} strokeWidth={t === 0 ? 1.4 : 1} />)}
        {ty.map((t) => <line key={`y${t}`} y1={Y(t)} y2={Y(t)} x1={0} x2={w} stroke={t === 0 ? pal.axis : pal.grid} strokeWidth={t === 0 ? 1.4 : 1} />)}
      </g>
      <g fontSize={12} fill={pal.soft}>
        {tx.map((t) => t !== 0 && <text key={t} x={X(t)} y={ax + 14} textAnchor="middle">{String(t).replace('-', '−')}</text>)}
        {ty.map((t) => t !== 0 && <text key={t} x={ay + 5} y={Y(t) + 4}>{String(t).replace('-', '−')}</text>)}
      </g>
      {items.map((it, i) => <Shape key={i} it={it} X={X} Y={Y} s={s} ink={pal.ink} surface={pal.surface} onKey={it.k === 'point' && it.drag && onDrag ? (dx, dy) => { const g = snap ?? niceStep(view.span / 10) / 10; onDrag(it.drag!, snapped([it.at[0] + dx * g, it.at[1] + dy * g])); } : undefined} />)}
    </svg>}
    <div className="absolute right-2 top-2 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      {([['Zoom in', Plus, () => zoom(0.75)], ['Zoom out', Minus, () => zoom(1 / 0.75)], ['Reset view', LocateFixed, () => setView({ cx: center[0], cy: center[1], span })]] as const).map(([n, I, f]) => <button key={n} type="button" aria-label={n} title={n} onClick={f} className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-line bg-glass2 text-soft hover:text-ink"><I size={17} /></button>)}
    </div>
  </div>;
});

function Shape({ it, X, Y, s, ink, surface, onKey }: { it: BoardItem; X: (v: number) => number; Y: (v: number) => number; s: number; ink: string; surface: string; onKey?: (dx: number, dy: number) => void }) {
  const P = (p: P2) => `${X(p[0])},${Y(p[1])}`;
  const halo = { stroke: surface, strokeWidth: 4, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const };
  switch (it.k) {
    case 'arrow': {
      const [a, b] = [it.from ?? ([0, 0] as P2), it.to], x1 = X(a[0]), y1 = Y(a[1]), x2 = X(b[0]), y2 = Y(b[1]), L = Math.hypot(x2 - x1, y2 - y1), W = it.width ?? 3;
      if (!Number.isFinite(L)) return null;
      if (L < 1.5) return <circle cx={x1} cy={y1} r={W} fill={it.color} />;
      const ux = (x2 - x1) / L, uy = (y2 - y1) / L, H = Math.min(6 + W * 2.4, L * 0.6), q = H * 0.42;
      return <g opacity={it.opacity}>
        <line x1={x1} y1={y1} x2={x2 - ux * H * 0.8} y2={y2 - uy * H * 0.8} stroke={it.color} strokeWidth={W} strokeLinecap="round" strokeDasharray={it.dash ? '6 6' : undefined} />
        <polygon points={`${x2},${y2} ${f1(x2 - ux * H - uy * q)},${f1(y2 - uy * H + ux * q)} ${f1(x2 - ux * H + uy * q)},${f1(y2 - uy * H - ux * q)}`} fill={it.color} />
        {it.label && <text x={x2 + ux * 16} y={y2 + uy * 16 + 5} textAnchor={ux < -0.3 ? 'end' : ux > 0.3 ? 'start' : 'middle'} fontSize={16} fontWeight={600} fill={ink} {...halo}>{it.label}</text>}
      </g>;
    }
    case 'line': return <line x1={X(it.a[0])} y1={Y(it.a[1])} x2={X(it.b[0])} y2={Y(it.b[1])} stroke={it.color} strokeWidth={it.width ?? 2} opacity={it.opacity} strokeDasharray={it.dash ? '6 5' : undefined} />;
    case 'poly': return it.closed === false
      ? <polyline points={it.pts.map(P).join(' ')} fill="none" stroke={it.color} strokeWidth={it.width ?? 2} strokeLinejoin="round" strokeDasharray={it.dash ? '6 5' : undefined} />
      : <polygon points={it.pts.map(P).join(' ')} fill={it.fill ?? 'none'} fillOpacity={it.opacity ?? 0.2} stroke={it.color} strokeWidth={it.width ?? 2} strokeLinejoin="round" strokeDasharray={it.dash ? '6 5' : undefined} />;
    case 'circle': return <circle cx={X(it.c[0])} cy={Y(it.c[1])} r={Math.max(0, it.r * s)} fill="none" stroke={it.color} strokeWidth={it.width ?? 2} strokeDasharray={it.dash ? '6 5' : undefined} />;
    case 'point': {
      const r = it.r ?? (it.drag ? 8 : 5);
      return <g>
        {it.drag && <circle cx={X(it.at[0])} cy={Y(it.at[1])} r={r + 6} fill={it.color} opacity={0.22} />}
        <circle cx={X(it.at[0])} cy={Y(it.at[1])} r={r} fill={it.color} stroke={surface} strokeWidth={r > 3 ? 2 : 0}
          {...(onKey ? { tabIndex: 0, role: 'slider', 'aria-valuenow': it.at[0], 'aria-label': `Point ${it.label ?? it.drag}`, 'aria-valuetext': `${it.at[0]}, ${it.at[1]}`, onKeyDown: (e: React.KeyboardEvent) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { e.preventDefault(); const k = e.shiftKey ? 10 : 1; onKey(d[0] * k, d[1] * k); } } } : {})} />
        {it.label && <text x={X(it.at[0]) + r + 6} y={Y(it.at[1]) - r - 2} fontSize={15} fontWeight={600} fill={ink} {...halo}>{it.label}</text>}
      </g>;
    }
    case 'text': return <text x={X(it.at[0])} y={Y(it.at[1])} fontSize={it.size ?? 14} textAnchor="middle" dominantBaseline="middle" fill={it.color} {...halo}>{it.text}</text>;
  }
}
