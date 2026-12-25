'use client';
/** Matrices drawn as SVG, so that elimination and factorisation steps can be exported like any other figure. */
import { useEffect, useRef, useState } from 'react';
import { fmt, matTex, type Mat } from '@/lib/math/linalg';
import { latexDocument } from '@/lib/latex';
import { useTheme } from '@/lib/theme';
import { svgToPng, useFigure } from './figure';

export interface Block { name: string; M: Mat; /** draw a bar before the last column */ aug?: boolean; pivot?: [number, number]; tint?: (i: number, j: number) => boolean; sep?: string }

export function MatrixStage({ blocks, caption }: { blocks: Block[]; caption: string }) {
  const { pal } = useTheme(), wrap = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), [box, setBox] = useState({ w: 800, h: 400 });
  useEffect(() => { const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(wrap.current!); return () => ro.disconnect(); }, []);
  const CW = 78, CH = 46, GAP = 46;
  // Stack the matrices when the frame is tall and narrow.
  const stack = blocks.length > 1 && box.w < 620;
  const dims = blocks.map((b) => ({ w: b.M[0].length * CW, h: b.M.length * CH }));
  const W = stack ? Math.max(...dims.map((d) => d.w)) + 60 : dims.reduce((s, d) => s + d.w + GAP, 0) + 20, H = (stack ? dims.reduce((s, d) => s + d.h + 44, 0) : Math.max(...dims.map((d) => d.h)) + 44) + 50;
  let x = 30, y = 40;
  const at = dims.map((d) => { const p = { x: stack ? (W - d.w) / 2 : x, y }; if (stack) y += d.h + 44; else x += d.w + GAP; return p; });
  const src = () => { const c = svg.current!.cloneNode(true) as SVGSVGElement; c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', String(W)); c.setAttribute('height', String(H)); const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); r.setAttribute('width', String(W)); r.setAttribute('height', String(H)); r.setAttribute('fill', pal.surface); c.prepend(r); return new XMLSerializer().serializeToString(c); };
  useFigure({ png: (k) => svgToPng(src(), W, H, k), svg: async () => src(), latex: () => latexDocument(`$\\displaystyle ${blocks.map((b) => `${b.sep ?? ''}\\underset{${/^[\w ]+$/.test(b.name) && b.name.length > 2 ? `\\text{${b.name}}` : b.name.replace('|', '\\mid ')}}{${matTex(b.M, 4)}}`).join('\\;')}$`) });
  return <div ref={wrap} className="h-full w-full"><svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label={caption} fontFamily='"Instrument Sans Variable", Helvetica, sans-serif'>
    {blocks.map((b, k) => { const { x: X, y: Y } = at[k], { w, h } = dims[k]; return <g key={k}>
      {b.sep && !stack && <text x={X - GAP / 2} y={Y + h / 2 + 8} fontSize={26} textAnchor="middle" fill={pal.soft}>{b.sep}</text>}
      <text x={X + w / 2} y={Y - 14} fontSize={17} fontWeight={600} textAnchor="middle" fill={pal.ink}>{b.name}</text>
      {b.M.map((r, i) => r.map((v, j) => { const piv = b.pivot?.[0] === i && b.pivot?.[1] === j; return <g key={`${i}-${j}`}>
        {(piv || b.tint?.(i, j)) && <rect x={X + j * CW + 3} y={Y + i * CH + 3} width={CW - 6} height={CH - 6} rx={8} fill={pal.series[piv ? 1 : 0]} opacity={piv ? 0.85 : 0.2} />}
        <text x={X + j * CW + CW / 2} y={Y + i * CH + CH / 2 + 6} fontSize={17} textAnchor="middle" fill={piv ? (pal.dark ? '#ffffff' : '#10282b') : v === 0 ? pal.soft : pal.ink}>{fmt(v, 3)}</text></g>; }))}
      <path d={`M${X + 5},${Y - 3} h-8 v${h + 6} h8 M${X + w - 5},${Y - 3} h8 v${h + 6} h-8`} fill="none" stroke={pal.ink} strokeWidth={2} />
      {b.aug && <line x1={X + w - CW} x2={X + w - CW} y1={Y} y2={Y + h} stroke={pal.soft} strokeWidth={1.5} strokeDasharray="4 4" />}
    </g>; })}
    <text x={W / 2} y={H - 14} fontSize={17} textAnchor="middle" fill={pal.ink}>{caption}</text>
  </svg></div>;
}
