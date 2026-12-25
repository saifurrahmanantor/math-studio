'use client';
import { Delaunay } from 'd3-delaunay';
import { useCallback, useMemo } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, Segmented, Select, Slider, Toggle } from '@/components/ui/controls';
import { Board, type BoardItem, type P2 } from '@/components/viz/Board';
import { Scene3D, type P3, type SceneItem } from '@/components/viz/Scene3D';
import { convexHull, perimeter, polygonArea, triangle as triInfo } from '@/lib/math/geometry';
import { fmt, ftex, matTex } from '@/lib/math/linalg';
import { rng } from '@/lib/math/stats';
import { useTheme } from '@/lib/theme';
import { defineTool, type ToolProps } from './types';

const pt = (p: P2) => `(${fmt(p[0], 2)}, ${fmt(p[1], 2)})`;

const triangle = defineTool({
  defaults: { A: [-3, -2] as P2, B: [4, -1.5] as P2, C: [0, 3.5] as P2, show: { centroid: true, circum: true, incircle: true, ortho: true, euler: true } },
  presets: [{ name: 'Right angle', state: { A: [-3, -2], B: [3, -2], C: [-3, 2.5] } }, { name: 'Equilateral', state: { A: [-3, -2], B: [3, -2], C: [0, 3.1962] } }, { name: 'Obtuse', state: { A: [-4, -1], B: [3, -1], C: [4.5, 1] } }],
  View: function Triangle({ s, set }: ToolProps<{ A: P2; B: P2; C: P2; show: { centroid: boolean; circum: boolean; incircle: boolean; ortho: boolean; euler: boolean } }>) {
    const { pal } = useTheme(), T = useMemo(() => triInfo(s.A, s.B, s.C), [s.A, s.B, s.C]);
    const items = useMemo((): BoardItem[] => {
      const { A, B, C, show } = s, out: BoardItem[] = [{ k: 'poly', pts: [A, B, C], color: pal.series[0], fill: pal.series[0], opacity: 0.16, width: 3 }], V = [A, B, C];
      if (!T.degenerate) {
        const e = [T.orthocentre, T.circumcentre], d: P2 = [e[1][0] - e[0][0], e[1][1] - e[0][1]], L = Math.hypot(...d);
        if (show.centroid) V.forEach((p, i) => { const [q, r] = [V[(i + 1) % 3], V[(i + 2) % 3]]; out.push({ k: 'line', a: p, b: [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2], color: pal.series[2], width: 1.3, dash: true }); });
        if (show.euler && L > 1e-6) out.push({ k: 'line', a: [e[0][0] - (d[0] / L) * 30, e[0][1] - (d[1] / L) * 30], b: [e[0][0] + (d[0] / L) * 30, e[0][1] + (d[1] / L) * 30], color: pal.series[4], width: 2 });
        if (show.circum) out.push({ k: 'circle', c: T.circumcentre, r: T.circumradius, color: pal.series[1] }, { k: 'point', at: T.circumcentre, color: pal.series[1], label: 'O' });
        if (show.incircle) out.push({ k: 'circle', c: T.incentre, r: T.inradius, color: pal.series[3] }, { k: 'point', at: T.incentre, color: pal.series[3], label: 'I' });
        if (show.centroid) out.push({ k: 'point', at: T.centroid, color: pal.series[2], label: 'G' });
        if (show.ortho) out.push({ k: 'point', at: T.orthocentre, color: pal.series[6], label: 'H' });
      }
      (['A', 'B', 'C'] as const).forEach((n) => out.push({ k: 'point', at: s[n], color: pal.series[0], drag: n, label: n }));
      return out;
    }, [s, T, pal]);
    const drag = useCallback((id: string, p: P2) => set({ [id]: p }), [set]), kind = T.degenerate ? 'flat' : Math.max(...T.angles) > 90.05 ? 'obtuse' : Math.max(...T.angles) > 89.95 ? 'right' : 'acute';
    return <Workbench tall figure={<Board items={items} span={11} onDrag={drag} label="Triangle with its centres" />}
      stats={[{ label: 'Area', value: T.area }, { label: 'Perimeter', value: T.a + T.b + T.c }, { label: 'Angles', value: T.angles.map((q) => `${fmt(q, 1)}°`).join(', ') }, { label: 'Kind', value: kind }, { label: 'Circumradius', value: T.circumradius }, { label: 'Inradius', value: T.inradius }]}
      controls={<div>{([['centroid', 'Centroid G and medians'], ['circum', 'Circumcircle and centre O'], ['incircle', 'Incircle and centre I'], ['ortho', 'Orthocentre H'], ['euler', 'Euler line']] as const).map(([k, n]) => <Toggle key={k} label={n} value={s.show[k]} onChange={(v) => set({ show: { ...s.show, [k]: v } })} />)}</div>}
      explain={`Drag the corners. The **centroid** $G$ is the balance point, where the medians meet. The **circumcentre** $O$ is equally far from all three corners. The **incentre** $I$ is equally far from all three sides. The **orthocentre** $H$ is where the altitudes meet.\n\nHowever you drag, $O$, $G$ and $H$ stay on one line, the Euler line, with $GH = 2\\,OG$. The incentre usually does not lie on it. In an equilateral triangle all four coincide.\n\nThe area also equals $rs$ with $r$ the inradius and $s$ half the perimeter: here $${ftex(T.inradius)}\\times ${ftex((T.a + T.b + T.c) / 2)} = ${ftex(T.area)}$.`} />;
  },
});

const coordinate = defineTool({
  defaults: { P: [-4, -2] as P2, Q: [4, 2.5] as P2, C: [0.5, 0] as P2, R: 2.5 },
  View: function Coordinate({ s, set }: ToolProps<{ P: P2; Q: P2; C: P2; R: number }>) {
    const { pal } = useTheme(), { P, Q, C, R } = s, dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy) || 1, mid: P2 = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], tt = ((C[0] - P[0]) * dx + (C[1] - P[1]) * dy) / (L * L), foot: P2 = [P[0] + tt * dx, P[1] + tt * dy], dist = Math.hypot(foot[0] - C[0], foot[1] - C[1]);
    const hit: P2[] = dist > R + 1e-9 ? [] : (() => { const h = Math.sqrt(Math.max(0, R * R - dist * dist)) / L; return h < 1e-6 ? [foot] : [[foot[0] - h * dx, foot[1] - h * dy], [foot[0] + h * dx, foot[1] + h * dy]]; })();
    const items: BoardItem[] = [{ k: 'line', a: [P[0] - 40 * dx / L, P[1] - 40 * dy / L], b: [Q[0] + 40 * dx / L, Q[1] + 40 * dy / L], color: pal.series[0], width: 1.5 }, { k: 'line', a: P, b: Q, color: pal.series[0], width: 4 }, { k: 'line', a: P, b: [Q[0], P[1]], color: pal.soft, dash: true, width: 1.4 }, { k: 'line', a: [Q[0], P[1]], b: Q, color: pal.soft, dash: true, width: 1.4 }, { k: 'circle', c: C, r: R, color: pal.series[1], width: 3 }, { k: 'line', a: C, b: foot, color: pal.series[2], dash: true }, { k: 'point', at: mid, color: pal.series[0], label: 'M' }, ...hit.map((p): BoardItem => ({ k: 'point', at: p, color: pal.series[3], r: 7 })), { k: 'point', at: P, color: pal.series[0], drag: 'P', label: 'P' }, { k: 'point', at: Q, color: pal.series[0], drag: 'Q', label: 'Q' }, { k: 'point', at: C, color: pal.series[1], drag: 'C', label: 'C' }];
    const drag = useCallback((id: string, p: P2) => set({ [id]: p }), [set]), m = dy / dx, vert = Math.abs(dx) < 1e-9;
    return <Workbench figure={<Board items={items} span={11} onDrag={drag} label="Line and circle on the coordinate plane" />}
      stats={[{ label: 'Distance PQ', value: Math.hypot(dx, dy) }, { label: 'Slope', value: vert ? 'vertical' : m }, { label: 'Midpoint', value: pt(mid) }, { label: 'From C to the line', value: dist }, { label: 'Crossings', value: hit.length ? hit.map(pt).join(' and ') : 'none' }]}
      controls={<><Slider label="Circle radius" tex="r" value={R} min={0.1} max={6} onChange={(q) => set({ R: q })} /><p className="text-sm text-soft">Drag P, Q and the centre C.</p></>}
      explain={`The dashed right triangle turns distance into Pythagoras: $PQ = \\sqrt{(${ftex(dx)})^2 + (${ftex(dy)})^2} = ${ftex(Math.hypot(dx, dy))}$.\n\nThe line is ${vert ? `$x = ${ftex(P[0])}$` : `$y = ${ftex(m)}x ${P[1] - m * P[0] < 0 ? '-' : '+'} ${ftex(Math.abs(P[1] - m * P[0]))}$`} and the circle is $(x ${C[0] < 0 ? '+' : '-'} ${ftex(Math.abs(C[0]))})^2 + (y ${C[1] < 0 ? '+' : '-'} ${ftex(Math.abs(C[1]))})^2 = ${ftex(R * R)}$.\n\nCompare the distance from $C$ to the line with the radius: smaller means two crossings, equal means the line is tangent, larger means they never meet.`} />;
  },
});

const SHAPES: Record<string, P2[]> = {
  flag: [[1, 0.5], [1, 3.5], [3, 2.75], [1.3, 2], [1.3, 0.5]], triangle: [[0.5, 0.5], [3, 0.5], [1.2, 2.5]], house: [[0.5, 0.5], [2.5, 0.5], [2.5, 2], [1.5, 3], [0.5, 2]],
};
const transform = defineTool({
  defaults: { shape: 'flag', kind: 'rotate', a: 60, k: 1.5, tx: -3, ty: -1, c: [0, 0] as P2, trail: true },
  View: function Transform({ s, set }: ToolProps<{ shape: string; kind: string; a: number; k: number; tx: number; ty: number; c: P2; trail: boolean }>) {
    const { pal } = useTheme(), rad = (s.a * Math.PI) / 180, base = SHAPES[s.shape] ?? SHAPES.flag, [C, S] = [Math.cos(rad), Math.sin(rad)];
    const lin = s.kind === 'rotate' ? [[C, -S], [S, C]] : s.kind === 'reflect' ? [[Math.cos(2 * rad), Math.sin(2 * rad)], [Math.sin(2 * rad), -Math.cos(2 * rad)]] : s.kind === 'scale' ? [[s.k, 0], [0, s.k]] : s.kind === 'shear' ? [[1, s.k], [0, 1]] : [[1, 0], [0, 1]], o: P2 = s.kind === 'translate' ? [0, 0] : s.c, t: P2 = s.kind === 'translate' ? [s.tx, s.ty] : [o[0] - lin[0][0] * o[0] - lin[0][1] * o[1], o[1] - lin[1][0] * o[0] - lin[1][1] * o[1]];
    const f = (p: P2): P2 => [lin[0][0] * p[0] + lin[0][1] * p[1] + t[0], lin[1][0] * p[0] + lin[1][1] * p[1] + t[1]], img = base.map(f), out: BoardItem[] = [];
    if (s.kind === 'reflect') out.push({ k: 'line', a: [o[0] - 40 * C, o[1] - 40 * S], b: [o[0] + 40 * C, o[1] + 40 * S], color: pal.series[4], dash: true });
    if (s.trail) base.forEach((p, i) => out.push(s.kind === 'rotate' ? { k: 'poly', closed: false, color: pal.soft, width: 1.2, dash: true, pts: Array.from({ length: 40 }, (_, j): P2 => { const q = (rad * j) / 39; return [o[0] + Math.cos(q) * (p[0] - o[0]) - Math.sin(q) * (p[1] - o[1]), o[1] + Math.sin(q) * (p[0] - o[0]) + Math.cos(q) * (p[1] - o[1])]; }) } : { k: 'line', a: p, b: img[i], color: pal.soft, width: 1.2, dash: true }));
    out.push({ k: 'poly', pts: base, color: pal.series[0], fill: pal.series[0], opacity: 0.25 }, { k: 'poly', pts: img, color: pal.series[1], fill: pal.series[1], opacity: 0.4 });
    if (s.kind !== 'translate') out.push({ k: 'point', at: s.c, color: pal.series[4], drag: 'c', label: s.kind === 'reflect' ? 'on the mirror' : 'centre' });
    const d = lin[0][0] * lin[1][1] - lin[0][1] * lin[1][0], drag = useCallback((_: string, c: P2) => set({ c }), [set]);
    return <Workbench figure={<Board items={out} span={11} onDrag={drag} label={`A shape and its image under ${s.kind}`} />}
      stats={[{ label: 'Area before', value: polygonArea(base) }, { label: 'Area after', value: polygonArea(img) }, { label: 'Keeps lengths?', value: ['rotate', 'reflect', 'translate'].includes(s.kind) ? 'Yes' : 'No' }, { label: 'Keeps orientation?', value: d > 0 ? 'Yes' : 'No' }]}
      controls={<><Select label="Transformation" value={s.kind} options={[['translate', 'Translate'], ['rotate', 'Rotate'], ['reflect', 'Reflect'], ['scale', 'Scale'], ['shear', 'Shear']]} onChange={(kind) => set({ kind })} />{(s.kind === 'rotate' || s.kind === 'reflect') && <Slider label={s.kind === 'rotate' ? 'Angle in degrees' : 'Mirror angle in degrees'} value={s.a} min={-360} max={360} step={1} onChange={(a) => set({ a })} />}{(s.kind === 'scale' || s.kind === 'shear') && <Slider label="Factor" tex="k" value={s.k} min={-3} max={3} onChange={(k) => set({ k })} />}{s.kind === 'translate' && <><Slider label="Move in x" value={s.tx} min={-6} max={6} step={0.1} onChange={(tx) => set({ tx })} /><Slider label="Move in y" value={s.ty} min={-6} max={6} step={0.1} onChange={(ty) => set({ ty })} /></>}<Select label="Shape" value={s.shape} options={[['flag', 'Flag'], ['triangle', 'Triangle'], ['house', 'House']]} onChange={(shape) => set({ shape })} /><Toggle label="Paths of the corners" value={s.trail} onChange={(trail) => set({ trail })} /></>}
      explain={`Every one of these moves has the form $\\mathbf x \\mapsto M\\mathbf x + \\mathbf t$. In homogeneous coordinates a single $3\\times3$ matrix holds both parts, which is how computer graphics chains many moves together: $$${matTex([[...lin[0], t[0]], [...lin[1], t[1]], [0, 0, 1]])}\\begin{pmatrix}x\\\\y\\\\1\\end{pmatrix}.$$\n\nTranslations, rotations and reflections keep every length and angle. Scaling keeps angles only. A shear keeps area but changes both.`} />;
  },
});

/* ------------------------------------------------------------- solids */
type Mesh = { pos: number[]; idx: number[] };
function lathe(profile: [number, number][], n = 64): Mesh { // profile of (radius, height) turned about z
  const pos: number[] = [], idx: number[] = [], m = profile.length;
  for (let i = 0; i <= n; i++) for (const [r, z] of profile) { const a = (2 * Math.PI * i) / n; pos.push(r * Math.cos(a), r * Math.sin(a), z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  return { pos, idx };
}
const disk = (r: number, z: number, up: boolean): Mesh => { const L = lathe(up ? [[r, z], [0, z]] : [[0, z], [r, z]]); return L; };
const join = (...ms: Mesh[]): Mesh => ms.reduce((a, b) => ({ pos: [...a.pos, ...b.pos], idx: [...a.idx, ...b.idx.map((i) => i + a.pos.length / 3)] }), { pos: [], idx: [] });
/** Convex polyhedron from its corners: every face is found as a supporting plane. */
function hull3(v: P3[]): Mesh & { faces: number } {
  const pos: number[] = [], idx: number[] = [], seen = new Set<string>(), n = v.length, sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let N = cr(sub(v[j], v[i]), sub(v[k], v[i])); const c = dt(N, v[i]), side = v.map((p) => dt(N, p) - c);
    if (side.some((q) => q > 1e-7) && side.some((q) => q < -1e-7)) continue;
    if (side.some((q) => q > 1e-7)) N = N.map((q) => -q) as P3;
    const on = v.map((_, q) => q).filter((q) => Math.abs(side[q]) <= 1e-7), key = on.join(); if (seen.has(key)) continue; seen.add(key);
    const m = on.reduce((s, q) => [s[0] + v[q][0] / on.length, s[1] + v[q][1] / on.length, s[2] + v[q][2] / on.length] as P3, [0, 0, 0] as P3), e = sub(v[on[0]], m), g = cr(N, e), L = Math.hypot(...N);
    on.sort((a, b) => Math.atan2(dt(sub(v[a], m), g) / L, dt(sub(v[a], m), e)) - Math.atan2(dt(sub(v[b], m), g) / L, dt(sub(v[b], m), e)));
    const o = pos.length / 3; on.forEach((q) => pos.push(...v[q])); for (let q = 1; q + 1 < on.length; q++) idx.push(o, o + q, o + q + 1);
  }
  return { pos, idx, faces: seen.size };
}
const G = (1 + Math.sqrt(5)) / 2, sg = [-1, 1], cyc = (a: number, b: number): P3[] => sg.flatMap((i) => sg.flatMap((j): P3[] => [[0, i * a, j * b], [i * a, j * b, 0], [j * b, 0, i * a]])), cubeV = sg.flatMap((i) => sg.flatMap((j) => sg.map((k): P3 => [i, j, k])));
const PLATO: Record<string, { v: P3[]; e: number; tex: [string, string]; edge: number }> = {
  tetra: { v: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], e: 6, tex: ['\\frac{a^3}{6\\sqrt2}', '\\sqrt3\\,a^2'], edge: 2 * Math.SQRT2 }, cube: { v: cubeV, e: 12, tex: ['a^3', '6a^2'], edge: 2 },
  octa: { v: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], e: 12, tex: ['\\frac{\\sqrt2}{3}a^3', '2\\sqrt3\\,a^2'], edge: Math.SQRT2 }, dodeca: { v: [...cubeV, ...cyc(1 / G, G)], e: 30, tex: ['\\frac{15+7\\sqrt5}{4}a^3', '3\\sqrt{25+10\\sqrt5}\\,a^2'], edge: 2 / G }, icosa: { v: cyc(1, G), e: 30, tex: ['\\frac{5(3+\\sqrt5)}{12}a^3', '5\\sqrt3\\,a^2'], edge: 2 },
};
const VOL: Record<string, [number, number]> = { tetra: [1 / (6 * Math.SQRT2), Math.sqrt(3)], cube: [1, 6], octa: [Math.SQRT2 / 3, 2 * Math.sqrt(3)], dodeca: [(15 + 7 * Math.sqrt(5)) / 4, 3 * Math.sqrt(25 + 10 * Math.sqrt(5))], icosa: [(5 * (3 + Math.sqrt(5))) / 12, 5 * Math.sqrt(3)] };
const solids = defineTool({
  defaults: { kind: 'dodeca', a: 1.4, r: 1.4, h: 2.4, clear: false },
  View: function Solids({ s, set }: ToolProps<{ kind: string; a: number; r: number; h: number; clear: boolean }>) {
    const { pal } = useTheme(), { r, h, a } = s, P = PLATO[s.kind];
    const mesh = useMemo((): Mesh & { faces?: number } => {
      if (P) { const k = a / P.edge; return hull3(P.v.map((q) => q.map((c) => c * k) as P3)); }
      if (s.kind === 'sphere') return lathe(Array.from({ length: 41 }, (_, i): [number, number] => [r * Math.sin((i * Math.PI) / 40), -r * Math.cos((i * Math.PI) / 40)]));
      if (s.kind === 'cone') return join(lathe([[r, -h / 2], [0, h / 2]]), disk(r, -h / 2, false));
      if (s.kind === 'torus') return lathe(Array.from({ length: 41 }, (_, i): [number, number] => [r + 0.35 * r * Math.cos((i * Math.PI) / 20), 0.35 * r * Math.sin((i * Math.PI) / 20)]));
      return join(lathe([[r, -h / 2], [r, h / 2]]), disk(r, -h / 2, false), disk(r, h / 2, true));
    }, [P, s.kind, a, r, h]);
    const items = useMemo((): SceneItem[] => [{ k: 'axes', size: 2.5 }, { k: 'mesh', pos: mesh.pos, idx: mesh.idx, color: pal.series[1], opacity: s.clear ? 0.45 : 1, edges: !!P }], [mesh, P, s.clear, pal]);
    const sl = Math.hypot(r, h), [V, S, tv, ts] = P ? [VOL[s.kind][0] * a ** 3, VOL[s.kind][1] * a * a, ...P.tex] : s.kind === 'sphere' ? [(4 / 3) * Math.PI * r ** 3, 4 * Math.PI * r * r, '\\tfrac43\\pi r^3', '4\\pi r^2'] : s.kind === 'cone' ? [(Math.PI * r * r * h) / 3, Math.PI * r * (r + sl), '\\tfrac13\\pi r^2h', '\\pi r\\left(r+\\sqrt{r^2+h^2}\\right)'] : s.kind === 'torus' ? [2 * Math.PI ** 2 * r * (0.35 * r) ** 2, 4 * Math.PI ** 2 * r * 0.35 * r, '2\\pi^2 R\\rho^2', '4\\pi^2 R\\rho'] : [Math.PI * r * r * h, 2 * Math.PI * r * (r + h), '\\pi r^2h', '2\\pi r(r+h)'];
    return <Workbench tall figure={<Scene3D items={items} view={5} label={`A ${s.kind}`} />}
      stats={[{ label: 'Volume', value: V }, { label: 'Surface area', value: S }, ...(P ? [{ label: 'Corners', value: P.v.length }, { label: 'Edges', value: P.e }, { label: 'Faces', value: mesh.faces ?? 0 }, { label: 'V − E + F', value: P.v.length - P.e + (mesh.faces ?? 0) }] : [])]}
      controls={<><Select label="Solid" value={s.kind} options={[['tetra', 'Tetrahedron'], ['cube', 'Cube'], ['octa', 'Octahedron'], ['dodeca', 'Dodecahedron'], ['icosa', 'Icosahedron'], ['sphere', 'Sphere'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['torus', 'Torus']]} onChange={(kind) => set({ kind })} />{P ? <Slider label="Edge length" tex="a" value={a} min={0.2} max={3} onChange={(q) => set({ a: q })} /> : <><Slider label="Radius" tex={s.kind === 'torus' ? 'R' : 'r'} value={r} min={0.2} max={2.5} onChange={(q) => set({ r: q })} />{(s.kind === 'cylinder' || s.kind === 'cone') && <Slider label="Height" tex="h" value={h} min={0.2} max={4} onChange={(q) => set({ h: q })} />}</>}<Toggle label="See through" value={s.clear} onChange={(clear) => set({ clear })} /></>}
      explain={`$$V = ${tv} \\approx ${ftex(V)},\\qquad S = ${ts} \\approx ${ftex(S)}.$$${s.kind === 'torus' ? ' Here the tube radius is $\\rho = 0.35R$.' : ''}\n\n${P ? 'This is one of the five Platonic solids, the only convex solids whose faces are identical regular polygons that meet the same way at every corner. For every convex polyhedron, corners minus edges plus faces equals 2. This is Euler\'s formula.' : s.kind === 'sphere' ? 'Archimedes showed that a sphere fills exactly two thirds of the cylinder that just contains it, in volume and in surface area.' : s.kind === 'cone' ? 'Three cones fill one cylinder with the same base and height.' : s.kind === 'torus' ? 'By the theorem of Pappus, the volume is the area of the tube\'s cross-section times the distance its centre travels.' : 'Unroll the side of a cylinder and it becomes a rectangle, $2\\pi r$ wide and $h$ tall.'}`} />;
  },
});

/* ------------------------------------------- computational geometry */
const scatter = (n: number, seed: number): P2[] => { const r = rng(seed); return Array.from({ length: n }, (): P2 => [+(r() * 8 - 4).toFixed(2), +(r() * 6 - 3).toFixed(2)]); };
function PointControls({ pts, set }: { pts: P2[]; set: (p: { pts: P2[] }) => void }) {
  return <><Slider label="Points" value={pts.length} min={3} max={80} step={1} onChange={(n) => set({ pts: n <= pts.length ? pts.slice(0, n) : [...pts, ...scatter(n, 99).slice(pts.length)] })} /><Button onClick={() => set({ pts: scatter(Math.max(3, pts.length), Math.floor(Math.random() * 1e9)) })}>Scatter again</Button><p className="text-sm text-soft">Tap to add a point. Drag to move one.</p></>;
}
const hull = defineTool({
  defaults: { pts: scatter(16, 5) },
  View: function Hull({ s, set }: ToolProps<{ pts: P2[] }>) {
    const { pal } = useTheme(), H = useMemo(() => convexHull(s.pts), [s.pts]);
    const items = useMemo((): BoardItem[] => [{ k: 'poly', pts: H, color: pal.series[1], fill: pal.series[1], opacity: 0.16, width: 3 }, ...s.pts.map((p, i): BoardItem => ({ k: 'point', at: p, color: H.includes(p) ? pal.series[1] : pal.series[0], drag: String(i), r: 7 }))], [H, s.pts, pal]);
    const drag = useCallback((id: string, p: P2) => set({ pts: s.pts.map((q, i) => (i === +id ? p : q)) }), [s.pts, set]);
    return <Workbench figure={<Board items={items} span={8} onDrag={drag} onTap={(p) => set({ pts: [...s.pts, p].slice(-80) })} label="Convex hull of a point set" />}
      stats={[{ label: 'Points', value: s.pts.length }, { label: 'On the hull', value: H.length }, { label: 'Area', value: polygonArea(H) }, { label: 'Perimeter', value: perimeter(H) }]} controls={<PointControls pts={s.pts} set={set} />}
      explain={`Stretch a rubber band around all the points and let go. The shape it takes is the convex hull, the smallest convex set that contains them.\n\nThe app uses Andrew's monotone chain. Sort the points from left to right, walk along them, and whenever three in a row make a wrong turn, drop the middle one. The turn is the sign of a cross product. Sorting costs $O(n\\log n)$ and the walk only $O(n)$.`} />;
  },
});
const voronoi = defineTool({
  defaults: { pts: scatter(14, 8), view: 'both', circles: false },
  View: function Voronoi({ s, set }: ToolProps<{ pts: P2[]; view: string; circles: boolean }>) {
    const { pal } = useTheme();
    const R = useMemo(() => { const D = Delaunay.from(s.pts), V = D.voronoi([-60, -60, 60, 60]), tri: P2[][] = []; for (let i = 0; i < D.triangles.length; i += 3) tri.push([0, 1, 2].map((k) => s.pts[D.triangles[i + k]])); return { cells: s.pts.map((_, i) => (V.cellPolygon(i) ?? []).slice(0, -1) as P2[]), tri }; }, [s.pts]);
    const items = useMemo((): BoardItem[] => {
      const out: BoardItem[] = [];
      if (s.view !== 'delaunay') R.cells.forEach((c, i) => c.length && out.push({ k: 'poly', pts: c, color: pal.series[1], fill: pal.series[i % 8], opacity: 0.16, width: 2 }));
      if (s.view !== 'voronoi') R.tri.forEach((t) => out.push({ k: 'poly', pts: t, color: pal.series[0], width: 1.8 }));
      if (s.circles) R.tri.forEach((t) => { const q = triInfo(t[0], t[1], t[2]); if (!q.degenerate && q.circumradius < 50) out.push({ k: 'circle', c: q.circumcentre, r: q.circumradius, color: pal.soft, width: 1, dash: true }); });
      s.pts.forEach((p, i) => out.push({ k: 'point', at: p, color: pal.series[0], drag: String(i), r: 6 }));
      return out;
    }, [R, s, pal]);
    const drag = useCallback((id: string, p: P2) => set({ pts: s.pts.map((q, i) => (i === +id ? p : q)) }), [s.pts, set]);
    return <Workbench figure={<Board items={items} span={8} onDrag={drag} onTap={(p) => set({ pts: [...s.pts, p].slice(-80) })} label="Voronoi diagram and Delaunay triangulation" />}
      stats={[{ label: 'Points', value: s.pts.length }, { label: 'Triangles', value: R.tri.length }]}
      controls={<><Segmented label="Show" value={s.view} options={[['both', 'Both'], ['voronoi', 'Voronoi'], ['delaunay', 'Delaunay']]} onChange={(view) => set({ view })} /><Toggle label="Empty circles" value={s.circles} onChange={(circles) => set({ circles })} /><PointControls pts={s.pts} set={set} /></>}
      explain={`A Voronoi cell is the region closer to one point than to any other. Think of the points as hospitals and the cells as the areas they serve.\n\nJoin two points whenever their cells share an edge and you get the Delaunay triangulation. The two pictures are duals. Turn on the empty circles to see its defining property: the circle through the corners of any triangle contains no other point. Among all triangulations, this one makes the smallest angle as large as possible, so engineers use it to build meshes for simulation.`} />;
  },
});

export default { triangle, coordinate, transform, solids, hull, voronoi };
