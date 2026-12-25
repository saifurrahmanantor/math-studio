export type Pt = [number, number];
const turn = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Andrew's monotone chain, counter-clockwise. O(n log n). */
export function convexHull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const half = (src: Pt[]) => {
    const h: Pt[] = [];
    for (const q of src) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}
export const polygonArea = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
export const perimeter = (p: Pt[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(a[0] - b[0], a[1] - b[1]); }, 0);

export function triangle(A: Pt, B: Pt, C: Pt) {
  const a = Math.hypot(B[0] - C[0], B[1] - C[1]), b = Math.hypot(A[0] - C[0], A[1] - C[1]), c = Math.hypot(A[0] - B[0], A[1] - B[1]);
  const area = polygonArea([A, B, C]), s = a + b + c;
  const centroid: Pt = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
  const incentre: Pt = [(a * A[0] + b * B[0] + c * C[0]) / s, (a * A[1] + b * B[1] + c * C[1]) / s];
  const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
  const q = (p: Pt) => p[0] ** 2 + p[1] ** 2;
  const circumcentre: Pt = [(q(A) * (B[1] - C[1]) + q(B) * (C[1] - A[1]) + q(C) * (A[1] - B[1])) / d, (q(A) * (C[0] - B[0]) + q(B) * (A[0] - C[0]) + q(C) * (B[0] - A[0])) / d];
  const orthocentre: Pt = [3 * centroid[0] - 2 * circumcentre[0], 3 * centroid[1] - 2 * circumcentre[1]];
  const ang = (x: number, y: number, z: number) => (Math.acos(Math.max(-1, Math.min(1, (y * y + z * z - x * x) / (2 * y * z)))) * 180) / Math.PI;
  return { a, b, c, area, centroid, incentre, inradius: (2 * area) / s, circumcentre, circumradius: (a * b * c) / (4 * area), orthocentre, angles: [ang(a, b, c), ang(b, a, c), ang(c, a, b)], degenerate: area < 1e-9 };
}

/** Koch curve on each side of a regular triangle. */
export function koch(depth: number, inward = false): Pt[] {
  const h = Math.sqrt(3) / 2;
  let pts: Pt[] = [[-0.5, -h / 3], [0, (2 * h) / 3], [0.5, -h / 3]];
  const s = (inward ? -1 : 1) * Math.sin(Math.PI / 3), c = 0.5;
  for (let d = 0; d < depth; d++) {
    pts = pts.flatMap((a, i): Pt[] => {
      const b = pts[(i + 1) % pts.length], dx = (b[0] - a[0]) / 3, dy = (b[1] - a[1]) / 3;
      const p: Pt = [a[0] + dx, a[1] + dy], q: Pt = [a[0] + 2 * dx, a[1] + 2 * dy];
      return [a, p, [p[0] + c * dx - s * dy, p[1] + s * dx + c * dy], q];
    });
  }
  return pts;
}

export function sierpinski(depth: number): [Pt, Pt, Pt][] {
  const h = Math.sqrt(3) / 2;
  let t: [Pt, Pt, Pt][] = [[[-0.5, -h / 3], [0.5, -h / 3], [0, (2 * h) / 3]]];
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let d = 0; d < depth; d++) t = t.flatMap(([a, b, c]): [Pt, Pt, Pt][] => { const p = mid(a, b), q = mid(b, c), r = mid(a, c); return [[a, p, r], [p, b, q], [r, q, c]]; });
  return t;
}
