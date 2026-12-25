'use client';
import { useCallback, useMemo } from 'react';
import { Workbench } from '@/components/shell/Workbench';
import { Button, MatrixInput, Segmented, Slider, Toggle } from '@/components/ui/controls';
import { Tex } from '@/components/ui/Tex';
import { Board, type BoardItem, type P2 } from '@/components/viz/Board';
import { PlayerBar, usePlayer } from '@/components/viz/player';
import { Scene3D, type P3, type SceneItem } from '@/components/viz/Scene3D';
import { cross as crossP, det, dot, eig2, eigSym, fmt, ftex, matmul, matTex, matvec, norm, realEig3, svd2, vecTex, type Mat } from '@/lib/math/linalg';
import { gauss, mean, rng } from '@/lib/math/stats';
import { useTheme, type Palette } from '@/lib/theme';
import { defineTool, type ToolProps } from './types';

const mv = (A: Mat, p: P2): P2 => matvec(A, p) as P2;
const add = (a: P2, b: P2, k = 1): P2 => [a[0] + k * b[0], a[1] + k * b[1]];
const deg = (r: number) => (r * 180) / Math.PI;
const pair = (p: number[]) => `(${p.map((v) => fmt(v, 2)).join(', ')})`;
export const ease = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u));

/* ------------------------------------------------------------ vectors */
const vectors = defineTool({
  defaults: { u: [3, 1] as P2, v: [1, 3] as P2, show: 'sum' },
  presets: [{ name: 'Perpendicular', state: { u: [3, 1], v: [-1, 3], show: 'dot' } }, { name: 'Same line', state: { u: [2, 1], v: [4, 2], show: 'dot' } }, { name: 'Opposed', state: { u: [3, 2], v: [-3, 0.5], show: 'dot' } }],
  View: function Vectors({ s, set }: ToolProps<{ u: P2; v: P2; show: string }>) {
    const { pal } = useTheme(), { u, v } = s, d = dot(u, v), th = Math.atan2(Math.abs(u[0] * v[1] - u[1] * v[0]), d), pr = d / (dot(u, u) || 1);
    const items = useMemo((): BoardItem[] => {
      const [cu, cv, cw] = pal.series, w = add(u, v), out: BoardItem[] = [];
      if (s.show === 'sum') out.push({ k: 'poly', pts: [[0, 0], u, w, v], color: pal.axis, fill: cw, opacity: 0.12, width: 1 }, { k: 'arrow', from: u, to: w, color: cv, dash: true, width: 2 }, { k: 'arrow', from: v, to: w, color: cu, dash: true, width: 2 }, { k: 'arrow', to: w, color: cw, label: 'u + v', width: 4 });
      if (s.show === 'diff') out.push({ k: 'arrow', from: v, to: u, color: cw, width: 4 }, { k: 'text', at: [(u[0] + v[0]) / 2 + 0.4, (u[1] + v[1]) / 2 + 0.3], text: 'u − v', color: pal.ink, size: 16 });
      if (s.show === 'dot') {
        const p: P2 = [pr * u[0], pr * u[1]], L = 50 / (norm(u) || 1);
        out.push({ k: 'line', a: [-u[0] * L, -u[1] * L], b: [u[0] * L, u[1] * L], color: pal.axis, dash: true, width: 1.5 }, { k: 'line', a: v, b: p, color: cv, dash: true }, { k: 'arrow', to: p, color: cw, width: 7, label: 'projection' });
        const a0 = Math.atan2(u[1], u[0]); let da = Math.atan2(v[1], v[0]) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        out.push({ k: 'poly', closed: false, color: pal.ink, width: 1.5, pts: Array.from({ length: 25 }, (_, i): P2 => [0.7 * Math.cos(a0 + (da * i) / 24), 0.7 * Math.sin(a0 + (da * i) / 24)]) }, { k: 'text', at: [1.05 * Math.cos(a0 + da / 2), 1.05 * Math.sin(a0 + da / 2)], text: 'θ', color: pal.ink, size: 16 });
      }
      out.push({ k: 'arrow', to: u, color: cu, label: 'u', width: 4 }, { k: 'arrow', to: v, color: cv, label: 'v', width: 4 }, { k: 'point', at: u, color: cu, drag: 'u' }, { k: 'point', at: v, color: cv, drag: 'v' });
      return out;
    }, [u, v, s.show, pal, pr]);
    const drag = useCallback((id: string, p: P2) => set({ [id]: p }), [set]);
    return <Workbench figure={<Board items={items} span={11} center={[1, 1]} onDrag={drag} label={`Vectors u ${pair(u)} and v ${pair(v)}`} />}
      stats={[{ label: 'u', value: pair(u) }, { label: 'v', value: pair(v) }, { label: 'u + v', value: pair(add(u, v)) }, { label: 'u · v', value: d }, { label: 'Angle', value: `${fmt(deg(th), 1)}°` }, { label: 'Lengths', value: `${fmt(norm(u), 2)} and ${fmt(norm(v), 2)}` }]}
      controls={<><Segmented label="Show" value={s.show} options={[['sum', 'Sum'], ['diff', 'Difference'], ['dot', 'Dot product']]} onChange={(show) => set({ show })} /><MatrixInput label="u and v as rows" value={[u, v]} onChange={(m) => set({ u: m[0] as P2, v: m[1] as P2 })} /></>}
      explain={`Drag the tips of $\\mathbf u$ and $\\mathbf v$.\n\n${s.show === 'dot' ? `The dot product multiplies matching coordinates and adds: $\\mathbf u\\cdot\\mathbf v = (${ftex(u[0])})(${ftex(v[0])}) + (${ftex(u[1])})(${ftex(v[1])}) = ${ftex(d)}$. It also equals $|\\mathbf u||\\mathbf v|\\cos\\theta$, so its sign tells you about direction: positive when the vectors lean the same way, zero when they are perpendicular, negative when they lean apart.\n\nThe thick arrow is the shadow of $\\mathbf v$ on the line of $\\mathbf u$: $\\operatorname{proj}_{\\mathbf u}\\mathbf v = \\frac{\\mathbf u\\cdot\\mathbf v}{\\mathbf u\\cdot\\mathbf u}\\,\\mathbf u$.` : s.show === 'diff' ? 'The difference $\\mathbf u - \\mathbf v$ is the arrow that starts at the tip of $\\mathbf v$ and ends at the tip of $\\mathbf u$. Its length is the distance between the two tips.' : 'To add vectors, place them tip to tail. Either order leads to the same corner of the parallelogram, which is why $\\mathbf u + \\mathbf v = \\mathbf v + \\mathbf u$.'}`} />;
  },
});

/* -------------------------------------------------------------- cross */
const VecSliders = ({ name, v, onChange }: { name: string; v: P3; onChange: (v: P3) => void }) => <div>{(['x', 'y', 'z'] as const).map((c, i) => <Slider key={c} label={`${name}, ${c} part`} value={v[i]} min={-4} max={4} step={0.1} onChange={(q) => onChange(v.map((w, j) => (j === i ? q : w)) as P3)} />)}</div>;
const crossTool = defineTool({
  defaults: { u: [2, 0, 0.5] as P3, v: [0.5, 2, 0] as P3 },
  presets: [{ name: 'Basis', state: { u: [2, 0, 0], v: [0, 2, 0] } }, { name: 'Parallel', state: { u: [1, 1, 1], v: [2, 2, 2] } }],
  View: function Cross({ s, set }: ToolProps<{ u: P3; v: P3 }>) {
    const { pal } = useTheme(), w = crossP(s.u, s.v) as P3;
    const items = useMemo((): SceneItem[] => { const W = crossP(s.u, s.v) as P3; return [{ k: 'axes', size: 4 }, { k: 'poly', pts: [[0, 0, 0], s.u, [s.u[0] + s.v[0], s.u[1] + s.v[1], s.u[2] + s.v[2]], s.v], color: pal.series[3], opacity: 0.35 }, { k: 'arrow', to: s.u, color: pal.series[0], label: 'u' }, { k: 'arrow', to: s.v, color: pal.series[1], label: 'v' }, { k: 'arrow', to: W, color: pal.series[2], label: 'u × v' }]; }, [s.u, s.v, pal]);
    return <Workbench tall figure={<Scene3D items={items} view={8} label="Cross product in space" />}
      stats={[{ label: 'u × v', value: pair(w) }, { label: 'Length = area', value: norm(w) }, { label: '(u × v) · u', value: dot(w, s.u) }, { label: '(u × v) · v', value: dot(w, s.v) }]}
      controls={<><VecSliders name="u" v={s.u} onChange={(u) => set({ u })} /><VecSliders name="v" v={s.v} onChange={(v) => set({ v })} /></>}
      explain={`The cross product of two vectors in space is a third vector, perpendicular to both: $$${vecTex(s.u)}\\times${vecTex(s.v)} = ${vecTex(w)}.$$ Its length is the area of the parallelogram they span, $|\\mathbf u||\\mathbf v|\\sin\\theta$, so it vanishes when they are parallel.\n\nIts direction follows the right-hand rule: curl your fingers from $\\mathbf u$ to $\\mathbf v$ and your thumb points along $\\mathbf u\\times\\mathbf v$. Swap the order and it flips.`} />;
  },
});

/* ------------------------------------------------------------- matrix */
const F_SHAPE: P2[] = [[0.2, 0.15], [0.42, 0.15], [0.42, 0.45], [0.7, 0.45], [0.7, 0.62], [0.42, 0.62], [0.42, 0.78], [0.8, 0.78], [0.8, 0.95], [0.2, 0.95]];
export function planeItems(M: Mat, pal: Palette, opt: { ghost?: boolean; eigen?: Mat | null } = {}): BoardItem[] {
  const out: BoardItem[] = [], N = 12;
  for (let i = -N; i <= N; i++) { const o = i === 0 ? 1 : 0.45; out.push({ k: 'line', a: mv(M, [i, -N]), b: mv(M, [i, N]), color: pal.series[0], width: i === 0 ? 2 : 1, opacity: o }, { k: 'line', a: mv(M, [-N, i]), b: mv(M, [N, i]), color: pal.series[0], width: i === 0 ? 2 : 1, opacity: o }); }
  if (opt.eigen) for (const v of opt.eigen) out.push({ k: 'line', a: [-20 * v[0], -20 * v[1]], b: [20 * v[0], 20 * v[1]], color: pal.series[4], width: 2, dash: true });
  const sq: P2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  out.push({ k: 'poly', pts: sq.map((p) => mv(M, p)), color: pal.series[3], fill: pal.series[3], opacity: 0.3 }, { k: 'poly', pts: F_SHAPE.map((p) => mv(M, p)), color: pal.series[3], fill: pal.series[3], opacity: 0.85, width: 1 });
  out.push({ k: 'arrow', to: mv(M, [1, 0]), color: pal.series[1], width: 4, label: 'i' }, { k: 'arrow', to: mv(M, [0, 1]), color: pal.series[2], width: 4, label: 'j' });
  return out;
}
export const lerpM = (A: Mat, t: number): Mat => A.map((r, i) => r.map((v, j) => (1 - t) * +(i === j) + t * v));
export const MATRIX_PRESETS = [
  { name: 'Shear', state: { A: [[1, 1], [0, 1]] } }, { name: 'Rotate 45°', state: { A: [[0.7071, -0.7071], [0.7071, 0.7071]] } }, { name: 'Stretch', state: { A: [[2, 0], [0, 0.5]] } },
  { name: 'Reflect', state: { A: [[0, 1], [1, 0]] } }, { name: 'Flatten', state: { A: [[1, 2], [0.5, 1]] } },
];
const matrix = defineTool({
  defaults: { A: [[1, 1], [0.5, 1.5]] as Mat, eig: false }, presets: MATRIX_PRESETS,
  View: function Matrix({ s, set }: ToolProps<{ A: Mat; eig: boolean }>) {
    const { pal } = useTheme(), p = usePlayer(4, { loop: false, autoplay: false }), t = p.t === 0 && !p.playing ? 1 : ease(p.t / 3.2), M = lerpM(s.A, t), d = det(s.A), e = useMemo(() => eig2(s.A), [s.A]);
    const items = useMemo(() => { const base = planeItems(lerpM(s.A, t), pal, { eigen: s.eig && e.real ? [e.v1, ...(e.defective ? [] : [e.v2])] : null }); return t === 1 ? [...base, { k: 'point', at: [s.A[0][0], s.A[1][0]], color: pal.series[1], drag: 'i' }, { k: 'point', at: [s.A[0][1], s.A[1][1]], color: pal.series[2], drag: 'j' }] as BoardItem[] : base; }, [s.A, s.eig, t, pal, e]);
    const drag = useCallback((id: string, q: P2) => { const c = id === 'i' ? 0 : 1; set({ A: s.A.map((r, i) => r.map((v, j) => (j === c ? q[i] : v))) }); }, [s.A, set]);
    return <Workbench figure={<Board items={items} span={9} onDrag={drag} label="The plane after a matrix transformation" />} player={<PlayerBar p={p} label="From identity to A" />}
      stats={[{ label: 'Determinant', value: d }, { label: 'Trace', value: s.A[0][0] + s.A[1][1] }, { label: 'Areas become', value: `${fmt(Math.abs(d), 3)}×${d < 0 ? ', mirrored' : ''}` }, { label: 'Shown now', value: `det ${fmt(det(M), 3)}` }]}
      controls={<><MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} /><Toggle label="Directions that do not turn" value={s.eig} onChange={(eig) => set({ eig })} /></>}
      explain={`A matrix moves every point of the plane at once, keeping grid lines straight, parallel and evenly spaced. Its columns say where the basis vectors land: $\\mathbf i$ goes to $${vecTex([s.A[0][0], s.A[1][0]])}$ and $\\mathbf j$ goes to $${vecTex([s.A[0][1], s.A[1][1]])}$. Drag either tip to build your own matrix, or press play to see the move from the start.\n\nThe determinant $ad - bc = ${ftex(d)}$ is the new area of the unit square. ${Math.abs(d) < 1e-9 ? 'It is zero here: the plane is crushed onto a line and the move cannot be undone.' : d < 0 ? 'It is negative, so the plane is also flipped over, and the letter F reads backwards.' : 'It is positive, so orientation is kept.'}`} />;
  },
});

/* ----------------------------------------------------------- matrix3d */
const CUBE: P3[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const CUBE_IDX = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const matrix3d = defineTool({
  defaults: { A: [[1.5, 0.5, 0], [0, 1, 0.5], [0, 0, 1.5]] as Mat, eig: true },
  presets: [{ name: 'Rotate about z', state: { A: [[0, -1, 0], [1, 0, 0], [0, 0, 1]] } }, { name: 'Shear', state: { A: [[1, 0, 1], [0, 1, 0.5], [0, 0, 1]] } }, { name: 'Project to floor', state: { A: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] } }, { name: 'Stretch', state: { A: [[2, 0, 0], [0, 1, 0], [0, 0, 0.5]] } }],
  View: function Matrix3D({ s, set }: ToolProps<{ A: Mat; eig: boolean }>) {
    const { pal } = useTheme(), p = usePlayer(4, { loop: false, autoplay: false }), t = p.t === 0 && !p.playing ? 1 : ease(p.t / 3.2), E = useMemo(() => realEig3(s.A), [s.A]), d = det(s.A);
    const items = useMemo((): SceneItem[] => {
      const M = lerpM(s.A, t), at = (q: P3) => matvec(M, q) as P3;
      const out: SceneItem[] = [{ k: 'axes', size: 3 }, { k: 'mesh', pos: CUBE.flatMap(at), idx: CUBE_IDX, color: pal.series[3], opacity: 0.4, edges: Math.abs(det(M)) > 1e-6 }, { k: 'arrow', to: at([1, 0, 0]), color: pal.series[1], label: 'i' }, { k: 'arrow', to: at([0, 1, 0]), color: pal.series[2], label: 'j' }, { k: 'arrow', to: at([0, 0, 1]), color: pal.series[0], label: 'k' }];
      if (s.eig) for (const { vector: v } of E) out.push({ k: 'line', pts: [v.map((q) => -3.5 * q) as P3, v.map((q) => 3.5 * q) as P3], color: pal.series[4] });
      return out;
    }, [s, t, E, pal]);
    return <Workbench tall figure={<Scene3D items={items} view={6} label="Unit cube after a 3 by 3 matrix" />} player={<PlayerBar p={p} label="From identity to A" />}
      stats={[{ label: 'Determinant = volume', value: d }, { label: 'Trace', value: s.A[0][0] + s.A[1][1] + s.A[2][2] }, ...E.map((e, i) => ({ label: `Real eigenvalue ${i + 1}`, value: e.value }))]}
      controls={<><MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} /><Toggle label="Real eigenvector lines" value={s.eig} onChange={(eig) => set({ eig })} /></>}
      explain={`The three columns of $A = ${matTex(s.A)}$ are the new positions of $\\mathbf i, \\mathbf j, \\mathbf k$. The unit cube becomes a slanted box whose volume is $|\\det A| = ${ftex(Math.abs(d))}$.\n\nEvery real $3\\times 3$ matrix has at least one real eigenvector, because its characteristic polynomial is a cubic and a cubic always crosses zero. For a rotation, that line is the axis.`} />;
  },
});

/* -------------------------------------------------------------- eigen */
export function eigenItems(A: Mat, x: P2, pal: Palette, drag = true): BoardItem[] {
  const e = eig2(A), out: BoardItem[] = [], y = mv(A, x), r = norm(x);
  if (e.real) for (const [v, l] of [[e.v1, 'v₁'], ...(e.defective ? [] : [[e.v2, 'v₂']])] as [number[], string][]) out.push({ k: 'line', a: [-30 * v[0], -30 * v[1]], b: [30 * v[0], 30 * v[1]], color: pal.series[4], dash: true, width: 1.8 }, { k: 'text', at: [v[0] * 3.6 + 0.15, v[1] * 3.6 + 0.25], text: l, color: pal.ink, size: 15 });
  out.push({ k: 'circle', c: [0, 0], r, color: pal.axis, dash: true, width: 1.3 }, { k: 'poly', closed: false, color: pal.series[1], width: 1.3, dash: true, pts: Array.from({ length: 91 }, (_, i) => mv(A, [r * Math.cos((i * Math.PI) / 45), r * Math.sin((i * Math.PI) / 45)])) });
  out.push({ k: 'arrow', to: y, color: pal.series[1], width: 4, label: 'Ax' }, { k: 'arrow', to: x, color: pal.series[0], width: 4, label: 'x' });
  if (drag) out.push({ k: 'point', at: x, color: pal.series[0], drag: 'x' });
  return out;
}
const eigen = defineTool({
  defaults: { A: [[2, 1], [1, 2]] as Mat, x: [1.5, 0.3] as P2 },
  presets: [{ name: 'Symmetric', state: { A: [[2, 1], [1, 2]] } }, { name: 'Shear (one direction)', state: { A: [[1, 1], [0, 1]] } }, { name: 'Rotation (none)', state: { A: [[0, -1], [1, 0]] } }, { name: 'Opposite signs', state: { A: [[1, 2], [2, -1]] } }],
  View: function Eigen({ s, set }: ToolProps<{ A: Mat; x: P2 }>) {
    const { pal } = useTheme(), e = useMemo(() => eig2(s.A), [s.A]), y = mv(s.A, s.x), n = norm(s.x) * norm(y);
    const ang = n ? deg(Math.acos(Math.max(-1, Math.min(1, dot(s.x, y) / n)))) : 0, hit = n > 0 && (ang < 1.2 || ang > 178.8), tr = s.A[0][0] + s.A[1][1], d = det(s.A);
    const items = useMemo(() => eigenItems(s.A, s.x, pal), [s.A, s.x, pal]);
    const drag = useCallback((_: string, x: P2) => set({ x }), [set]);
    return <Workbench figure={<Board items={items} span={9} onDrag={drag} snap={0.05} label="A vector x and its image Ax" />}
      stats={[...(e.real ? [{ label: 'λ₁', value: e.l1 }, { label: 'λ₂', value: e.l2 }] : [{ label: 'Eigenvalues', value: `${fmt(e.l1, 3)} ± ${fmt(e.im, 3)}i` }]), { label: 'Angle from x to Ax', value: `${fmt(ang, 1)}°` }, { label: 'Is x an eigenvector?', value: hit ? 'Yes, almost exactly' : 'No' }]}
      controls={<><MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} />{e.real && <div className="flex gap-2"><Button className="flex-1" onClick={() => set({ x: [e.v1[0] * 1.5, e.v1[1] * 1.5] })}>Snap to v₁</Button>{!e.defective && <Button className="flex-1" onClick={() => set({ x: [e.v2[0] * 1.5, e.v2[1] * 1.5] })}>Snap to v₂</Button>}</div>}</>}
      explain={`Drag $\\mathbf x$ around the circle and watch $A\\mathbf x$. Usually the matrix turns it. On an **eigenvector** the two arrows share one line: the matrix only stretches, and $A\\mathbf v = \\lambda\\mathbf v$.\n\nEigenvalues solve $\\det(A - \\lambda I) = 0$, which here is $\\lambda^2 - (${ftex(tr)})\\lambda + (${ftex(d)}) = 0$. ${!e.real ? 'It has no real solution, so every direction gets turned. That is what a rotation does.' : e.defective ? `It has the double root $\\lambda = ${ftex(e.l1)}$ but only one eigenvector direction. Such a matrix is called defective and cannot be diagonalised.` : `The solutions are $\\lambda_1 = ${ftex(e.l1)}$ with $\\mathbf v_1 = ${vecTex(e.v1)}$ and $\\lambda_2 = ${ftex(e.l2)}$ with $\\mathbf v_2 = ${vecTex(e.v2)}$.`}`} />;
  },
});

/* ---------------------------------------------------------------- svd */
const svd = defineTool({
  defaults: { A: [[2, 1], [0.3, 1.2]] as Mat, step: 3 }, presets: MATRIX_PRESETS, limits: { step: [0, 3] },
  View: function Svd({ s, set }: ToolProps<{ A: Mat; step: number }>) {
    const { pal } = useTheme(), D = useMemo(() => svd2(s.A), [s.A]), { U, S, V } = D;
    const items = useMemo((): BoardItem[] => {
      const ip = (A: Mat, B: Mat, t: number): Mat => A.map((r, i) => r.map((v, j) => (1 - t) * v + t * B[i][j]));
      const I = [[1, 0], [0, 1]], thV = Math.atan2(V[1][0], V[0][0]), st = s.step, rot = (a: number): Mat => [[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]];
      const Vt = rot(-thV * Math.min(1, st)), Sg = ip(I, [[S[0], 0], [0, S[1]]], Math.max(0, Math.min(1, st - 1)));
      const flip = U[0][0] * U[1][1] - U[0][1] * U[1][0] < 0, thU = Math.atan2(U[1][0], U[0][0]), k = Math.max(0, st - 2), Um = matmul(rot(thU * k), flip ? [[1, 0], [0, 1 - 2 * k]] : I);
      const M = matmul(Um, matmul(Sg, Vt)), v1 = mv(M, [V[0][0], V[1][0]]), v2 = mv(M, [V[0][1], V[1][1]]);
      const disc = Array.from({ length: 73 }, (_, i): P2 => mv(M, [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)]));
      return [{ k: 'poly', pts: disc, color: pal.series[0], fill: pal.series[0], opacity: 0.2 }, { k: 'line', a: [0, 0], b: mv(M, [1, 0]), color: pal.soft, width: 2 }, { k: 'line', a: [0, 0], b: mv(M, [0, 1]), color: pal.soft, width: 2 }, { k: 'arrow', to: v1, color: pal.series[1], width: 4, label: st > 2.5 ? 'σ₁u₁' : 'v₁' }, { k: 'arrow', to: v2, color: pal.series[2], width: 4, label: st > 2.5 ? 'σ₂u₂' : 'v₂' }];
    }, [U, S, V, s.step, pal]);
    const names = ['Unit circle', 'After Vᵀ: rotated', 'After Σ: stretched', 'After U: rotated again'];
    return <Workbench figure={<Board items={items} span={7} label="The unit circle becomes an ellipse" />}
      stats={[{ label: 'σ₁', value: S[0] }, { label: 'σ₂', value: S[1] }, { label: 'Rank', value: S.filter((v) => v > 1e-9).length }, { label: 'Condition σ₁/σ₂', value: S[1] > 1e-12 ? S[0] / S[1] : Infinity }, { label: 'Stage', value: names[Math.round(s.step)] }]}
      controls={<><MatrixInput label="A" value={s.A} onChange={(A) => set({ A })} /><Slider label="Stage" value={s.step} min={0} max={3} step={0.01} onChange={(step) => set({ step })} /><div className="grid grid-cols-4 gap-1.5">{['Start', 'Vᵀ', 'Σ', 'U'].map((n, i) => <Button key={n} onClick={() => set({ step: i })} className="!px-1">{n}</Button>)}</div></>}
      explain={`Every matrix, even one with no real eigenvectors, is a rotation, then a stretch along the axes, then another rotation (possibly with a flip): $$A = U\\Sigma V^{\\mathsf T} = ${matTex(U)}${matTex([[S[0], 0], [0, S[1]]])}${matTex([[V[0][0], V[1][0]], [V[0][1], V[1][1]]])}.$$ Slide through the three stages.\n\nThe unit circle always becomes an ellipse. Its half-axes are the singular values $\\sigma_1 \\ge \\sigma_2 \\ge 0$, the square roots of the eigenvalues of $A^{\\mathsf T}A$.`} />;
  },
});

/* ---------------------------------------------------------------- pca */
const pca = defineTool({
  defaults: { n: 80, angle: 35, long: 2.2, short: 0.6, seed: 3, proj: true, extra: [] as P2[] }, limits: { n: [3, 300] },
  View: function Pca({ s, set }: ToolProps<{ n: number; angle: number; long: number; short: number; seed: number; proj: boolean; extra: P2[] }>) {
    const { pal } = useTheme();
    const R = useMemo(() => {
      const r = rng(s.seed), a = (s.angle * Math.PI) / 180;
      const pts: P2[] = [...Array.from({ length: s.n }, (): P2 => { const p = gauss(r) * s.long, q = gauss(r) * s.short; return [p * Math.cos(a) - q * Math.sin(a), p * Math.sin(a) + q * Math.cos(a)]; }), ...s.extra];
      const m: P2 = [mean(pts.map((p) => p[0])), mean(pts.map((p) => p[1]))], c = (i: number, j: number) => pts.reduce((t, p) => t + (p[i] - m[i]) * (p[j] - m[j]), 0) / (pts.length - 1), C = [[c(0, 0), c(0, 1)], [c(0, 1), c(1, 1)]];
      const E = eigSym(C); return { pts, m, C, val: E.values, v1: [E.V[0][0], E.V[1][0]] as P2, v2: [E.V[0][1], E.V[1][1]] as P2 };
    }, [s]);
    const items = useMemo((): BoardItem[] => {
      const { pts, m, v1, v2, val } = R, out: BoardItem[] = [{ k: 'line', a: add(m, v1, -20), b: add(m, v1, 20), color: pal.axis, dash: true, width: 1.3 }];
      if (s.proj) for (const p of pts) { const q = add(m, v1, (p[0] - m[0]) * v1[0] + (p[1] - m[1]) * v1[1]); out.push({ k: 'line', a: p, b: q, color: pal.soft, width: 1, opacity: 0.45 }, { k: 'point', at: q, color: pal.series[3], r: 3 }); }
      for (const p of pts) out.push({ k: 'point', at: p, color: pal.series[0], r: 5 });
      out.push({ k: 'arrow', from: m, to: add(m, v1, 2 * Math.sqrt(val[0])), color: pal.series[1], width: 5, label: 'PC1' }, { k: 'arrow', from: m, to: add(m, v2, 2 * Math.sqrt(Math.max(0, val[1]))), color: pal.series[2], width: 5, label: 'PC2' });
      return out;
    }, [R, s.proj, pal]);
    const tot = R.val[0] + R.val[1];
    return <Workbench figure={<Board items={items} span={12} onTap={(p) => set({ extra: [...s.extra, p].slice(-100) })} label="A data cloud with its principal components" />}
      stats={[{ label: 'Kept by PC1', value: `${fmt((100 * R.val[0]) / tot, 1)}%` }, { label: 'Kept by PC2', value: `${fmt((100 * R.val[1]) / tot, 1)}%` }, { label: 'PC1 direction', value: pair(R.v1) }, { label: 'Points', value: R.pts.length }]}
      controls={<><Slider label="Points" value={s.n} min={3} max={300} step={1} onChange={(n) => set({ n })} /><Slider label="Tilt in degrees" value={s.angle} min={0} max={180} step={1} onChange={(angle) => set({ angle })} /><Slider label="Spread along" value={s.long} min={0.1} max={3} onChange={(long) => set({ long })} /><Slider label="Spread across" value={s.short} min={0.05} max={3} onChange={(short) => set({ short })} /><Toggle label="Project onto PC1" value={s.proj} onChange={(proj) => set({ proj })} /><div className="flex gap-2"><Button className="flex-1" onClick={() => set({ seed: s.seed + 1 })}>New sample</Button>{s.extra.length > 0 && <Button className="flex-1" onClick={() => set({ extra: [] })}>Remove mine</Button>}</div><p className="text-sm text-soft">The cloud is simulated. Tap the plane to add points of your own.</p></>}
      explain={`Principal component analysis looks for the direction in which data spreads the most. Centre the data, form the covariance matrix $C = ${matTex(R.C, 2)}$, and take its eigenvectors. The first one is PC1, and its eigenvalue $${ftex(R.val[0], 2)}$ is the variance along it.\n\nReplacing each point by its shadow on PC1 turns two numbers into one and keeps ${fmt((100 * R.val[0]) / tot, 1)}% of the variance. The same idea compresses data with hundreds of columns. Add one point far away and see how strongly an outlier can swing the axis.`} />;
  },
});
void Tex;

export default { vectors, cross: crossTool, matrix, matrix3d, eigen, svd, pca };
