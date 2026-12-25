'use client';
/**
 * Escape-time fractals. Bands of rows are computed in Web Workers built from a string (so no
 * bundler setup is needed) in double precision, first coarse and then at full resolution.
 */
import { LocateFixed, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RP } from 'react';
import { useTheme } from '@/lib/theme';
import { canvasBlob, rasterSvg, useFigure } from './figure';

const WORKER = `onmessage=function(e){var d=e.data,W=d.w,out=new Float32Array(W*(d.y1-d.y0)),k=0,p=d.power;
for(var j=d.y0;j<d.y1;j++)for(var i=0;i<W;i++){var x=d.cx+(i+.5-W/2)*d.s,y=d.cy-(j+.5-d.h/2)*d.s,a,b,cr,ci;
if(d.julia){a=x;b=y;cr=d.jr;ci=d.ji}else{a=0;b=0;cr=x;ci=y;if(p===2){var q=(x-.25)*(x-.25)+y*y;if(q*(q+x-.25)<=.25*y*y||(x+1)*(x+1)+y*y<=.0625){out[k++]=-1;continue}}}
var n=0,r2=a*a+b*b;while(n<d.max&&r2<256){var t,u;if(p===2){t=a*a-b*b;u=2*a*b}else{t=a;u=b;for(var m=1;m<p;m++){var v=t*a-u*b;u=t*b+u*a;t=v}}a=t+cr;b=u+ci;r2=a*a+b*b;n++}
out[k++]=r2<256?-1:n+1-Math.log(Math.log(r2)/2/Math.log(2))/Math.log(p)}
postMessage({id:d.id,y0:d.y0,y1:d.y1,out:out},[out.buffer])}`;

export type Rgb = [number, number, number];
export const FRACTAL_PALETTES: Record<string, Rgb[]> = {
  ember: [[8, 20, 28], [70, 24, 34], [178, 54, 34], [246, 150, 70], [255, 236, 190], [90, 140, 140]],
  lagoon: [[4, 24, 40], [10, 88, 108], [70, 186, 170], [236, 246, 210], [240, 160, 90], [90, 44, 60]],
  ink: [[250, 250, 246], [150, 160, 160], [20, 28, 32], [150, 160, 160]],
};
export interface EscapeView { cx: number; cy: number; span: number }
export interface EscapeProps { view: EscapeView; onView: (v: EscapeView) => void; home: EscapeView; max: number; power: number; julia?: [number, number]; palette: string; label: string; onHover?: (p: [number, number]) => void; primary?: boolean; latex?: () => string }

export function EscapeCanvas({ view, onView, home, max, power, julia, palette, label, onHover, primary = true, latex }: EscapeProps) {
  const { pal } = useTheme(), wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), pool = useRef<Worker[]>([]), job = useRef(0);
  const [size, setSize] = useState<[number, number]>([0, 0]), [busy, setBusy] = useState(false), [fail, setFail] = useState('');
  useEffect(() => { const ro = new ResizeObserver(([e]) => setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)])); ro.observe(wrap.current!); return () => ro.disconnect(); }, []);
  useEffect(() => {
    try { const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })); pool.current = Array.from({ length: Math.min(8, Math.max(2, (navigator.hardwareConcurrency || 4) - 1)) }, () => new Worker(url)); } catch { setFail('This browser cannot run the fractal engine.'); }
    return () => { pool.current.forEach((w) => w.terminate()); pool.current = []; };
  }, []);

  const [w, h] = size, jr = julia?.[0], ji = julia?.[1];
  useEffect(() => {
    if (!w || !h || !pool.current.length) return;
    const id = ++job.current, colors = FRACTAL_PALETTES[palette] ?? FRACTAL_PALETTES.ember, dpr = Math.min(2, devicePixelRatio || 1), t0 = performance.now();
    const pass = (scale: number) => new Promise<void>((done) => {
      const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale)), buf = document.createElement('canvas'); buf.width = W; buf.height = H;
      const ctx = buf.getContext('2d')!, s = view.span / Math.min(W, H), band = Math.max(4, Math.ceil(H / 24)); let next = 0, left = Math.ceil(H / band);
      const feed = (k: Worker) => { if (next >= H || id !== job.current) return; const y0 = next; next = Math.min(H, next + band); k.postMessage({ id: `${id}:${scale}`, w: W, h: H, y0, y1: next, cx: view.cx, cy: view.cy, s, max, power, julia: jr !== undefined, jr, ji }); };
      for (const k of pool.current) {
        k.onmessage = (e) => {
          const d = e.data as { id: string; y0: number; y1: number; out: Float32Array };
          if (d.id !== `${id}:${scale}` || id !== job.current) return;
          const img = ctx.createImageData(W, d.y1 - d.y0);
          for (let i = 0; i < d.out.length; i++) {
            const n = d.out[i], o = i * 4; let c: number[] = [10, 14, 16];
            if (n >= 0) { const u = (Math.sqrt(Math.max(0, n)) * 0.42) % colors.length, a = Math.floor(u), f = u - a, p = colors[a], q = colors[(a + 1) % colors.length]; c = [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1]), p[2] + f * (q[2] - p[2])]; }
            img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
          }
          ctx.putImageData(img, 0, d.y0);
          if (--left === 0) { const cv = canvas.current; if (cv) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.transform = ''; const g = cv.getContext('2d')!; g.imageSmoothingEnabled = scale < 1; g.drawImage(buf, 0, 0, cv.width, cv.height); } done(); } else feed(k);
        };
        feed(k);
      }
    });
    setBusy(true);
    pass(0.25).then(() => { if (id !== job.current) return undefined; const quick = performance.now() - t0; return new Promise((r) => setTimeout(r, quick > 40 ? 120 : 0)); }).then(() => (id === job.current ? pass(dpr) : undefined)).then(() => { if (id === job.current) setBusy(false); });
  }, [w, h, view.cx, view.cy, view.span, max, power, jr, ji, palette]);

  const vr = useRef(view); vr.current = view;
  const zoom = useCallback((k: number, px?: number, py?: number) => { const el = wrap.current!, W = el.clientWidth, H = el.clientHeight, v = vr.current, s = v.span / Math.min(W, H), ns = Math.min(8, Math.max(1e-13, v.span * k)), r = 1 - ns / v.span, dx = ((px ?? W / 2) - W / 2) * s, dy = (H / 2 - (py ?? H / 2)) * s; onView({ cx: v.cx + dx * r, cy: v.cy + dy * r, span: ns }); }, [onView]);
  const zr = useRef(zoom); zr.current = zoom;
  useEffect(() => { const el = wrap.current!, f = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zr.current(Math.exp(e.deltaY * 0.002), e.clientX - r.left, e.clientY - r.top); }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); }, []);

  const ptr = useRef(new Map<number, [number, number]>()), moved = useRef(0), at = (e: RP): [number, number] => { const r = wrap.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const move = (e: RP) => {
    const p = at(e), was = ptr.current.get(e.pointerId), s = vr.current.span / Math.min(w, h);
    if (!was) { if (e.pointerType === 'mouse') onHover?.([view.cx + (p[0] - w / 2) * s, view.cy - (p[1] - h / 2) * s]); return; }
    moved.current += Math.hypot(p[0] - was[0], p[1] - was[1]);
    if (ptr.current.size === 2) { const o = [...ptr.current].find(([i]) => i !== e.pointerId)![1], a = Math.hypot(was[0] - o[0], was[1] - o[1]), b = Math.hypot(p[0] - o[0], p[1] - o[1]); if (b > 5) zoom(a / b, (p[0] + o[0]) / 2, (p[1] + o[1]) / 2); }
    else if (moved.current > 4) { const v = vr.current, n = { ...v, cx: v.cx - (p[0] - was[0]) * s, cy: v.cy + (p[1] - was[1]) * s }; vr.current = n; onView(n); }
    ptr.current.set(e.pointerId, p);
  };
  const up = (e: RP) => { const had = ptr.current.delete(e.pointerId); if (had && e.type === 'pointerup' && moved.current <= 4) zoom(0.4, ...at(e)); };
  useFigure({ png: async () => canvasBlob(canvas.current!), svg: async () => rasterSvg(await canvasBlob(canvas.current!), w, h), latex }, primary);

  return <div ref={wrap} className="relative h-full w-full cursor-crosshair touch-none select-none overflow-hidden bg-[#0a0e10]" onPointerDown={(e) => { ptr.current.set(e.pointerId, at(e)); if (ptr.current.size === 1) moved.current = 0; wrap.current!.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <canvas ref={canvas} role="img" aria-label={label} className="absolute inset-0 h-full w-full" />
    {fail && <p className="absolute inset-0 grid place-items-center text-white">{fail}</p>}
    {busy && <span className="absolute left-3 top-3 h-2.5 w-2.5 animate-pulse rounded-full" style={{ background: pal.series[1] }} aria-hidden />}
    <div className="absolute right-2 top-2 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>{([['Zoom in', Plus, () => zoom(0.5)], ['Zoom out', Minus, () => zoom(2)], ['Reset view', LocateFixed, () => onView(home)]] as const).map(([n, I, f]) => <button key={n} type="button" aria-label={n} title={n} onClick={f} className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-line bg-glass2 text-soft hover:text-ink"><I size={17} /></button>)}</div>
  </div>;
}
