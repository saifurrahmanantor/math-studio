'use client';
/** Themed Plotly wrapper: lazy-loaded, updated with Plotly.react, resized with its container, exportable. */
import { useEffect, useRef, useState } from 'react';
import { tracesToLatex, type Trace } from '@/lib/latex';
import { useTheme, type Palette } from '@/lib/theme';
import { rasterSvg, useFigure } from './figure';

/* eslint-disable @typescript-eslint/no-explicit-any */
type PlotlyLib = any;
let lib: Promise<PlotlyLib> | null = null;
const loadPlotly = () => (lib ??= import('plotly.js-dist-min').then((m: any) => m.default ?? m));

const FONT = '"Instrument Sans Variable", "Instrument Sans", Helvetica, Arial, sans-serif';

function themed(layout: Trace, pal: Palette): Trace {
  const ax = (a: Trace = {}) => ({ gridcolor: pal.grid, zerolinecolor: pal.axis, zerolinewidth: 1.4, linecolor: pal.axis, ticks: '', automargin: true, ...a, tickfont: { color: pal.soft, size: 12, ...a.tickfont }, title: a.title ? { standoff: 6, ...a.title, font: { color: pal.soft, size: 13 } } : undefined });
  const out: Trace = {
    paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { family: FONT, color: pal.ink, size: 13 }, colorway: pal.series,
    margin: { l: 44, r: 14, t: 34, b: 40 }, dragmode: 'pan', hovermode: 'closest', uirevision: 'keep', showlegend: false,
    hoverlabel: { bgcolor: pal.surface, bordercolor: pal.axis, font: { family: FONT, color: pal.ink } },
    modebar: { bgcolor: 'rgba(0,0,0,0)', color: pal.soft, activecolor: pal.ink },
    ...layout,
    // On a phone the legend goes below the chart, clear of the zoom buttons.
    legend: { orientation: 'h', x: 0, ...(innerWidth < 640 ? { yref: 'container', y: 0, yanchor: 'bottom' } : { y: 1.02, yanchor: 'bottom' }), bgcolor: 'rgba(0,0,0,0)', font: { color: pal.ink }, ...layout.legend },
  };
  for (const k of new Set(['xaxis', 'yaxis', ...Object.keys(layout).filter((q) => /^[xy]axis\d*$/.test(q))])) out[k] = ax(layout[k]);
  if (layout.scene) {
    const s = (a: Trace = {}) => ({ gridcolor: pal.grid, zerolinecolor: pal.axis, showbackground: false, color: pal.soft, ...a });
    out.scene = { camera: { eye: { x: 1.4, y: -1.5, z: 0.95 } }, ...layout.scene, xaxis: s(layout.scene.xaxis), yaxis: s(layout.scene.yaxis), zaxis: s(layout.scene.zaxis) };
    out.margin = { l: 0, r: 0, t: 30, b: 0 };
    out.dragmode = 'turntable';
  }
  if (layout.polar) out.polar = { bgcolor: 'rgba(0,0,0,0)', ...layout.polar, radialaxis: { gridcolor: pal.grid, linecolor: pal.axis, tickfont: { color: pal.soft }, ...layout.polar.radialaxis }, angularaxis: { gridcolor: pal.grid, linecolor: pal.axis, tickfont: { color: pal.soft }, ...layout.polar.angularaxis } };
  return out;
}

export interface PlotProps {
  data: Trace[]; layout?: Trace; primary?: boolean; label: string; latex?: () => string;
  onView?: (x: [number, number], y: [number, number]) => void;
  onPick?: (x: number, y: number) => void;
}

export function Plot({ data, layout = {}, primary = true, label, latex, onView, onPick }: PlotProps) {
  const { pal } = useTheme();
  const box = useRef<HTMLDivElement>(null), P = useRef<PlotlyLib>(null);
  const cb = useRef({ onView, onPick });
  cb.current = { onView, onPick };
  const [ready, setReady] = useState(false), [fail, setFail] = useState('');

  useEffect(() => {
    let live = true;
    loadPlotly().then((p) => { if (live) { P.current = p; setReady(true); } }, () => { lib = null; if (live) setFail('The chart library did not load. Check your connection and reload.'); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const el = box.current as any;
    if (!ready || !el) return;
    const first = !el._fullLayout;
    let live = true;
    P.current.react(el, data, themed(layout, pal), {
      displaylogo: false, responsive: false, scrollZoom: true, displayModeBar: true, showSendToCloud: false, doubleClick: 'reset',
      modeBarButtonsToRemove: ['toImage', 'select2d', 'lasso2d', 'autoScale2d', 'zoom2d', 'pan2d', 'hoverClosestCartesian', 'hoverCompareCartesian', 'toggleSpikelines', 'zoom3d', 'pan3d', 'orbitRotation', 'tableRotation', 'resetCameraLastSave3d', 'hoverClosest3d'],
    }).then(() => {
      if (!live || !first) return;
      el.on('plotly_relayout', (e: Trace) => {
        const keys = Object.keys(e);
        if (!keys.some((k) => /axis\.(range|autorange)/.test(k))) return;
        const f = el._fullLayout;
        cb.current.onView?.([...f.xaxis.range] as [number, number], [...f.yaxis.range] as [number, number]);
      });
      el.addEventListener('click', (e: MouseEvent) => {
        const f = el._fullLayout;
        if (!cb.current.onPick || !f?.xaxis || !(e.target as Element).closest('.drag, .nsewdrag')) return;
        const r = el.getBoundingClientRect();
        const x = f.xaxis.p2d(e.clientX - r.left - f._size.l - (f.xaxis._offset - f._size.l)), y = f.yaxis.p2d(e.clientY - r.top - f.yaxis._offset);
        if (Number.isFinite(x) && Number.isFinite(y)) cb.current.onPick(x, y);
      });
    }).catch((e: Error) => setFail(e.message));
    return () => { live = false; };
  }, [ready, data, layout, pal]);

  useEffect(() => {
    const el = box.current;
    if (!ready || !el) return;
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if ((el as any)._fullLayout && el.offsetWidth) P.current.Plots.resize(el); }); });
    ro.observe(el);
    const lib = P.current;
    return () => { ro.disconnect(); cancelAnimationFrame(raf); lib.purge(el); };
  }, [ready]);

  const image = async (format: 'png' | 'svg', scale: number): Promise<string> => {
    const el = box.current as any;
    if (!P.current || !el?._fullLayout) throw new Error('The chart is still loading');
    const lay = { ...el.layout, paper_bgcolor: pal.surface, plot_bgcolor: pal.surface, width: undefined, height: undefined };
    return P.current.toImage({ data: el.data, layout: lay }, { format, scale, width: Math.max(640, el.offsetWidth), height: Math.max(420, el.offsetHeight) });
  };
  useFigure({
    png: async (s) => (await fetch(await image('png', s))).blob().catch(() => { throw new Error('The image could not be created'); }),
    svg: async () => { const u = await image('svg', 1); return decodeURIComponent(u.slice(u.indexOf(',') + 1)); },
    csv: () => toCsv(data),
    latex: latex ?? (() => tracesToLatex(data, (box.current as any)?.layout ?? layout, pal.ink)),
  }, primary);
  void rasterSvg;

  return <div className="relative h-full w-full" role="img" aria-label={label}>
    <div ref={box} className="h-full w-full" />
    {!ready && <div className="absolute inset-0 grid place-items-center text-soft">{fail || 'Loading the chart…'}</div>}
    {ready && fail && <p role="alert" className="absolute inset-x-4 top-4 text-bad">{fail}</p>}
  </div>;
}

function toCsv(data: Trace[]): string {
  const q = (v: unknown) => (v === null || v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = [['series', 'x', 'y', 'z']];
  data.forEach((t, k) => {
    const name = String(t.name ?? `series ${k + 1}`).replace(/<[^>]+>/g, '');
    if (Array.isArray(t.z?.[0])) t.z.forEach((r: number[], j: number) => r.forEach((z, i) => rows.push([name, q(Array.isArray(t.x?.[0]) ? t.x[j][i] : t.x?.[i]), q(Array.isArray(t.y?.[0]) ? t.y[j][i] : t.y?.[j]), q(z)])));
    else (t.x ?? t.y ?? t.r ?? []).forEach((_: unknown, i: number) => rows.push([name, q(t.x?.[i] ?? t.theta?.[i]), q(t.y?.[i] ?? t.r?.[i]), q(t.z?.[i])]));
  });
  return rows.map((r, i) => (i ? [q(r[0]), ...r.slice(1)] : r).join(',')).join('\n');
}
