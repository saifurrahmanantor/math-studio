/** Turn what is on screen into compilable LaTeX: pgfplots for charts, TikZ for boards and 3D scenes. */
import type { BoardItem } from '@/components/viz/Board';
import type { SceneItem } from '@/components/viz/Scene3D';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Trace = Record<string, any>;

const n = (v: number) => String(+v.toPrecision(5));
const esc = (s: string) => s.replace(/<[^>]+>/g, '').replace(/[\\{}]/g, '').replace(/([&%$#_])/g, '\\$1').replace(/\^/g, '\\^{}').replace(/−/g, '-');
const UNI: Record<string, string> = { λ: '\\lambda', θ: '\\theta', σ: '\\sigma', μ: '\\mu', π: '\\pi', '₁': '_1', '₂': '_2', '₃': '_3', '×': '\\times', '·': '\\cdot', '²': '^2', '′': "'" };
const mathLabel = (s: string) => ([...s].some((c) => UNI[c]) || /^[A-Za-z]$/.test(s) ? `$${[...s].map((c) => UNI[c] ?? c).join('')}$` : esc(s));

class Colours {
  private m = new Map<string, string>();
  name(c?: unknown): string {
    if (typeof c !== 'string') return 'black';
    const h = c.match(/^#([0-9a-f]{6})/i)?.[1]?.toUpperCase();
    if (!h) return 'black';
    if (!this.m.has(h)) this.m.set(h, `mvs${String.fromCharCode(65 + this.m.size)}`);
    return this.m.get(h)!;
  }
  defs(): string { return [...this.m].map(([h, k]) => `\\definecolor{${k}}{HTML}{${h}}`).join('\n'); }
}

export function latexDocument(body: string, pre = ''): string {
  return `\\documentclass[border=6pt]{standalone}\n\\usepackage{amsmath}\n\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}\n\\usetikzlibrary{arrows.meta}\n${pre}${pre ? '\n' : ''}\\begin{document}\n${body}\n\\end{document}\n`;
}

/** Light colours print on white paper; dark-mode ink does not. */
const inkToBlack = (c: unknown, ink: string) => (c === ink ? '#000000' : c);

export function tracesToLatex(traces: Trace[], layout: Trace, ink: string): string {
  const col = new Colours(), rows: string[] = [];
  const is3d = traces.some((t) => t.type === 'surface' || t.type === 'scatter3d');
  const legend = traces.filter((t) => t.name && t.showlegend !== false).length > 1;
  let skipped = false;
  for (const t of traces) {
    const c = col.name(inkToBlack(t.line?.color ?? t.marker?.color, ink));
    if (t.type === 'surface') {
      const z = t.z as number[][], sj = Math.ceil(z.length / 28), si = Math.ceil(z[0].length / 28), pts: string[] = [];
      let count = 0;
      const xi = z[0].map((_, i) => i).filter((i) => i % si === 0);
      z.forEach((r, j) => { if (j % sj) return; count++; pts.push(xi.map((i) => `(${n(Array.isArray(t.x[0]) ? t.x[j][i] : t.x[i])},${n(Array.isArray(t.y[0]) ? t.y[j][i] : t.y[j])},${Number.isFinite(r[i]) ? n(r[i]) : 'nan'})`).join(' ')); });
      rows.push(`\\addplot3[surf, shader=faceted interp, mesh/rows=${count}] coordinates {\n${pts.join('\n')}\n};`);
    } else if (t.type === 'scatter3d') {
      const k = Math.ceil(t.x.length / 400);
      rows.push(`\\addplot3[${c}, thick] coordinates {${t.x.map((x: number, i: number) => (i % k ? '' : `(${n(x)},${n(t.y[i])},${n(t.z[i])})`)).filter(Boolean).join(' ')}};`);
    } else if (t.type === 'bar') {
      rows.push(`\\addplot[ybar, bar width=${n(t.width ?? (t.x.length > 1 ? Math.abs(t.x[1] - t.x[0]) * 0.9 : 0.8))}, bar shift=0pt, draw=${c}, fill=${c}, fill opacity=0.6] coordinates {${t.x.map((x: number, i: number) => `(${n(x)},${n(t.y[i])})`).join(' ')}};`);
    } else if ((!t.type || t.type === 'scatter' || t.type === 'scattergl') && t.x?.length) {
      const k = Math.ceil(t.x.length / 400), pts: string[] = [];
      const lim = Math.max(1, Math.abs(layout.yaxis?.range?.[1] ?? 1e3), Math.abs(layout.yaxis?.range?.[0] ?? 1e3)) * 4;
      t.x.forEach((x: number | null, i: number) => {
        const y = t.y[i];
        if (x === null || y === null || !Number.isFinite(y)) pts.push('(nan,nan)');
        else if (i % k === 0 || i === t.x.length - 1 || t.y[i + 1] === null || t.y[i - 1] === null) pts.push(`(${n(x)},${n(Math.max(-lim, Math.min(lim, y)))})`);
      });
      const mk = t.mode === 'markers', opt = [c, mk ? 'only marks, mark size=1.4pt' : 'thick', t.line?.dash ? 'dashed' : ''];
      if (t.fill) opt.push(`fill=${c}`, 'fill opacity=0.2');
      if (legend && (!t.name || t.showlegend === false)) opt.push('forget plot');
      rows.push(`\\addplot[${opt.filter(Boolean).join(', ')}] coordinates {${pts.join(' ')}}${t.fill ? ' \\closedcycle' : ''};`);
    } else { skipped = true; continue; }
    if (legend && t.name && t.showlegend !== false) rows.push(`\\addlegendentry{${mathLabel(String(t.name))}}`);
  }
  const ax = (a: 'xaxis' | 'yaxis', l: string) => {
    const L = layout[a] ?? {}, o: string[] = [];
    if (Array.isArray(L.range) && L.type !== 'log') o.push(`${l}min=${n(L.range[0])}, ${l}max=${n(L.range[1])}`);
    if (L.type === 'log') o.push(`${l}mode=log`);
    o.push(`${l}label={${mathLabel(L.title?.text ?? l)}}`);
    return o;
  };
  const opts = is3d ? ['view={35}{30}', 'grid=major', 'xlabel=$x$', 'ylabel=$y$', 'zlabel=$z$', 'colormap/viridis'] : [...ax('xaxis', 'x'), ...ax('yaxis', 'y'), 'grid=major', 'axis lines=middle', 'width=13cm, height=9cm', 'legend pos=outer north east', ...(layout.yaxis?.scaleanchor ? ['axis equal image'] : [])];
  return latexDocument(`${skipped ? '% One layer of this figure has no pgfplots equivalent and was left out.\n' : ''}\\begin{tikzpicture}\n\\begin{axis}[\n  ${opts.join(',\n  ')},\n  unbounded coords=jump\n]\n${rows.join('\n')}\n\\end{axis}\n\\end{tikzpicture}`, col.defs());
}

export function boardToLatex(items: BoardItem[], view: { x0: number; x1: number; y0: number; y1: number }, ink: string, axes = true): string {
  const col = new Colours(), p = (a: number[]) => `(${n(a[0])},${n(a[1])})`, rows: string[] = [];
  const s = 12 / (view.x1 - view.x0);
  if (axes) rows.push(`\\draw[very thin, gray!30] (${n(Math.ceil(view.x0))},${n(Math.ceil(view.y0))}) grid (${n(view.x1)},${n(view.y1)});`, `\\draw[->, gray] (${n(view.x0)},0) -- (${n(view.x1)},0) node[right] {$x$};`, `\\draw[->, gray] (0,${n(view.y0)}) -- (0,${n(view.y1)}) node[above] {$y$};`);
  for (const it of items) {
    const c = col.name(inkToBlack('color' in it ? it.color : undefined, ink));
    const lab = 'label' in it && it.label ? mathLabel(it.label) : '';
    if (it.k === 'arrow') rows.push(`\\draw[-{Stealth}, ${c}, very thick${it.dash ? ', dashed' : ''}] ${p(it.from ?? [0, 0])} -- ${p(it.to)}${lab ? ` node[above right] {${lab}}` : ''};`);
    else if (it.k === 'line') rows.push(`\\draw[${c}${it.dash ? ', dashed' : ''}] ${p(it.a)} -- ${p(it.b)};`);
    else if (it.k === 'poly') {
      if (!it.pts.length) continue;
      const st = Math.ceil(it.pts.length / 900), path = it.pts.filter((_, i) => i % st === 0).map(p).join(' -- ') + (it.closed === false ? '' : ' -- cycle');
      rows.push(`\\${it.fill ? 'filldraw' : 'draw'}[${c}${it.fill ? `, fill=${col.name(it.fill)}, fill opacity=${n(it.opacity ?? 0.2)}` : ''}${it.dash ? ', dashed' : ''}] ${path};`);
    } else if (it.k === 'circle') rows.push(`\\draw[${c}${it.dash ? ', dashed' : ''}] ${p(it.c)} circle [radius=${n(it.r)}];`);
    else if (it.k === 'point') rows.push(`\\fill[${c}] ${p(it.at)} circle [radius=${n(0.07 / s)}]${lab ? ` node[above right] {${lab}}` : ''};`);
    else if (it.k === 'text') rows.push(`\\node[${c}] at ${p(it.at)} {${mathLabel(it.text)}};`);
  }
  return latexDocument(`\\begin{tikzpicture}[scale=${n(s)}]\n\\clip (${n(view.x0)},${n(view.y0)}) rectangle (${n(view.x1)},${n(view.y1)});\n${rows.join('\n')}\n\\end{tikzpicture}`, col.defs());
}

export function sceneToLatex(items: SceneItem[], ink: string): string {
  const col = new Colours(), p = (a: number[]) => `(${a.map(n).join(',')})`, rows: string[] = [];
  let skipped = false;
  for (const it of items) {
    if (it.k === 'axes') { for (const [i, l] of ['x', 'y', 'z'].entries()) rows.push(`\\draw[->, gray] (0,0,0) -- ${p([0, 1, 2].map((j) => (i === j ? it.size : 0)))} node[anchor=west] {$${l}$};`); continue; }
    const c = col.name(inkToBlack('color' in it ? it.color : undefined, ink)), lab = 'label' in it && it.label ? ` node[above right] {${mathLabel(it.label)}}` : '';
    if (it.k === 'arrow') rows.push(`\\draw[-{Stealth}, ${c}, very thick] ${p(it.from ?? [0, 0, 0])} -- ${p(it.to)}${lab};`);
    else if (it.k === 'point') rows.push(`\\fill[${c}] ${p(it.at)} circle [radius=1.5pt]${lab};`);
    else if (it.k === 'line') { const st = Math.ceil(it.pts.length / 400); rows.push(`\\draw[${c}] ${it.pts.filter((_, i) => i % st === 0).map(p).join(' -- ')};`); }
    else if (it.k === 'poly') rows.push(`\\filldraw[${c}, fill opacity=0.25] ${it.pts.map(p).join(' -- ')} -- cycle;`);
    else skipped = true;
  }
  return latexDocument(`${skipped ? '% Solid surfaces have no TikZ equivalent here. Export the figure as PNG to include them.\n' : ''}\\begin{tikzpicture}[x={(-0.5cm,-0.4cm)}, y={(1cm,-0.1cm)}, z={(0cm,1cm)}]\n${rows.join('\n')}\n\\end{tikzpicture}`, col.defs());
}
