'use client';
/** The contract between a drawing surface (Plotly, SVG, WebGL, canvas) and the export menu. */
import { createContext, useContext, useEffect, useRef } from 'react';

export interface FigureApi {
  png: (scale: number) => Promise<Blob>;
  svg: () => Promise<string>;
  csv?: () => string;
  latex?: () => string;
}
export const FigureCtx = createContext<{ register: (api: FigureApi | null) => void }>({ register: () => {} });

/** Register this surface as the exportable figure. The api is read through a ref, so it is always current. */
export function useFigure(api: FigureApi, primary = true): void {
  const { register } = useContext(FigureCtx);
  const ref = useRef(api);
  ref.current = api;
  const hasCsv = !!api.csv, hasLatex = !!api.latex;
  useEffect(() => {
    if (!primary) return;
    register({
      png: (s) => ref.current.png(s), svg: () => ref.current.svg(),
      csv: hasCsv ? () => ref.current.csv!() : undefined, latex: hasLatex ? () => ref.current.latex!() : undefined,
    });
    return () => register(null);
  }, [register, primary, hasCsv, hasLatex]);
}

export async function svgToPng(svg: string, w: number, h: number, scale: number): Promise<Blob> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: w * scale, height: h * scale });
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return canvasBlob(c);
}
export const canvasBlob = (c: HTMLCanvasElement): Promise<Blob> => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The image could not be created'))), 'image/png'));

const toDataUrl = (b: Blob): Promise<string> => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); });
/** Wrap a raster picture in an SVG file, for surfaces that have no vector form. */
export async function rasterSvg(b: Blob, w: number, h: number): Promise<string> {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image href="${await toDataUrl(b)}" width="${w}" height="${h}"/></svg>`;
}

/** Vector PDF when the figure is pure vector with Latin text; otherwise a 3x raster page. */
export async function figureToPdf(api: FigureApi): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const svg = (await api.svg()).replace(/−/g, '-');
  const el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement as unknown as SVGSVGElement;
  const w = parseFloat(el.getAttribute('width') ?? '900'), h = parseFloat(el.getAttribute('height') ?? '600');
  const doc = new jsPDF({ unit: 'pt', format: [w, h], orientation: w >= h ? 'landscape' : 'portrait', compress: true });
  // eslint-disable-next-line no-control-regex
  if (!/<image/.test(svg) && !/[^\x00-\xff]/.test(el.textContent ?? '')) {
    try {
      const { svg2pdf } = await import('svg2pdf.js');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-99999px;top:0';
      host.append(document.adoptNode(el));
      document.body.append(host);
      try { await svg2pdf(el, doc, { width: w, height: h }); } finally { host.remove(); }
      return doc.output('blob');
    } catch (e) { console.warn('Vector PDF failed, using an image instead', e); }
  }
  const flat = new jsPDF({ unit: 'pt', format: [w, h], orientation: w >= h ? 'landscape' : 'portrait', compress: true });
  flat.addImage(await toDataUrl(await api.png(3)), 'PNG', 0, 0, w, h);
  return flat.output('blob');
}
