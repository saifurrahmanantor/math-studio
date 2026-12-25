'use client';
/** Declarative three.js scene (z up). Renders only when something changes, which keeps phones cool. */
import { memo, useEffect, useRef, useState } from 'react';
import { sceneToLatex } from '@/lib/latex';
import { useTheme } from '@/lib/theme';
import { canvasBlob, rasterSvg, useFigure } from './figure';
import type * as T from 'three';

export type P3 = [number, number, number];
export type SceneItem =
  | { k: 'axes'; size: number }
  | { k: 'arrow'; from?: P3; to: P3; color: string; label?: string; width?: number }
  | { k: 'point'; at: P3; color: string; label?: string; r?: number }
  | { k: 'line'; pts: P3[]; color: string }
  | { k: 'poly'; pts: P3[]; color: string; opacity?: number }
  /** Any indexed mesh: flat xyz positions plus triangle indices. */
  | { k: 'mesh'; pos: number[]; idx: number[]; color: string; opacity?: number; edges?: boolean }
  /** Height field over a rectangle, coloured by height. */
  | { k: 'field'; n: number; half: number; z: Float32Array; zMax: number };

type Three = typeof T;
interface Rig { three: Three; renderer: T.WebGLRenderer; scene: T.Scene; cam: T.PerspectiveCamera; group: T.Group; draw: () => void; reset: () => void; dispose: () => void }

const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export const Scene3D = memo(function Scene3D({ items, label, view = 9, primary = true }: { items: SceneItem[]; label: string; view?: number; primary?: boolean }) {
  const { pal } = useTheme();
  const host = useRef<HTMLDivElement>(null), rig = useRef<Rig | null>(null);
  const [ready, setReady] = useState(false), [fail, setFail] = useState('');

  useEffect(() => {
    let live = true, cleanup = () => {};
    (async () => {
      const [three, { OrbitControls }] = await Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js')]);
      if (!live || !host.current) return;
      let renderer: T.WebGLRenderer;
      try { renderer = new three.WebGLRenderer({ antialias: true, alpha: true }); } catch { setFail('This browser cannot show 3D graphics (WebGL is off).'); return; }
      const el = host.current, scene = new three.Scene(), cam = new three.PerspectiveCamera(42, 1, 0.05, 500), group = new three.Group();
      cam.up.set(0, 0, 1);
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      scene.add(group, new three.HemisphereLight(0xffffff, 0x667777, 2.1));
      const sun = new three.DirectionalLight(0xffffff, 1.8);
      sun.position.set(4, -6, 9);
      scene.add(sun);
      el.append(renderer.domElement);
      const controls = new OrbitControls(cam, renderer.domElement);
      let queued = 0;
      const draw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; renderer.render(scene, cam); }); };
      const reset = () => { cam.position.set(view * 0.95, -view * 1.15, view * 0.75); controls.target.set(0, 0, 0); controls.update(); draw(); };
      controls.addEventListener('change', draw);
      const ro = new ResizeObserver(() => { const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return; renderer.setSize(W, H); cam.aspect = W / H; cam.fov = W / H < 1 ? 42 / Math.max(0.55, W / H) : 42; cam.updateProjectionMatrix(); draw(); });
      ro.observe(el);
      reset();
      rig.current = { three, renderer, scene, cam, group, draw, reset, dispose: () => { ro.disconnect(); cancelAnimationFrame(queued); controls.dispose(); clear(group); renderer.dispose(); renderer.domElement.remove(); } };
      cleanup = rig.current.dispose;
      setReady(true);
    })().catch(() => live && setFail('The 3D library did not load. Check your connection and reload.'));
    return () => { live = false; cleanup(); rig.current = null; };
  }, [view]);

  useEffect(() => {
    const r = rig.current;
    if (!ready || !r) return;
    clear(r.group);
    for (const it of items) build(r.three, r.group, it, pal);
    r.draw();
  }, [items, pal, ready]);

  const shot = async (k: number) => {
    const r = rig.current;
    if (!r) throw new Error('The scene is still loading');
    const old = r.renderer.getPixelRatio();
    r.renderer.setPixelRatio(k);
    r.scene.background = new r.three.Color(pal.surface);
    r.renderer.render(r.scene, r.cam);
    const p = canvasBlob(r.renderer.domElement); // read before the buffer is cleared
    r.scene.background = null;
    const b = await p;
    r.renderer.setPixelRatio(old);
    r.draw();
    return b;
  };
  useFigure({ png: shot, svg: async () => rasterSvg(await shot(2), host.current!.clientWidth, host.current!.clientHeight), latex: () => sceneToLatex(items, pal.ink) }, primary);

  return <div className="relative h-full w-full">
    <div ref={host} role="img" aria-label={label} className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" />
    {ready && <button type="button" onClick={() => rig.current?.reset()} className="absolute right-2 top-2 min-h-9 cursor-pointer rounded-lg border border-line bg-glass2 px-3 text-sm text-soft hover:text-ink">Reset view</button>}
    {!ready && <div className="absolute inset-0 grid place-items-center px-6 text-center text-soft">{fail || 'Loading 3D…'}</div>}
  </div>;
});

function clear(g: T.Group) {
  g.traverse((o) => {
    const m = o as T.Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { (x as T.SpriteMaterial).map?.dispose(); x.dispose(); }
  });
  g.clear();
}

function build(t: Three, g: T.Group, it: SceneItem, pal: { ink: string; soft: string; axis: string; grid: string; surface: string; seq: [number, string][] }) {
  const v = (p: P3) => new t.Vector3(...p);
  const label = (text: string, at: T.Vector3) => {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, F = '600 44px "Instrument Sans Variable", sans-serif';
    x.font = F;
    c.width = Math.ceil(x.measureText(text).width) + 20; c.height = 60;
    x.font = F; x.textBaseline = 'middle'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = pal.surface; x.fillStyle = pal.ink;
    x.strokeText(text, 10, 32); x.fillText(text, 10, 32);
    const sp = new t.Sprite(new t.SpriteMaterial({ map: new t.CanvasTexture(c), depthTest: false, sizeAttenuation: false }));
    sp.scale.set((c.width / 60) * 0.052, 0.052, 1);
    sp.position.copy(at);
    g.add(sp);
  };
  const line = (pts: T.Vector3[], color: string) => g.add(new t.Line(new t.BufferGeometry().setFromPoints(pts), new t.LineBasicMaterial({ color })));
  const std = (color: string, opacity = 1) => new t.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, transparent: opacity < 1, opacity, side: t.DoubleSide, depthWrite: opacity >= 1 });
  switch (it.k) {
    case 'axes': {
      const gr = new t.GridHelper(it.size * 2, Math.min(40, Math.round(it.size * 2)), pal.axis, pal.grid);
      gr.rotation.x = Math.PI / 2;
      g.add(gr);
      (['x', 'y', 'z'] as const).forEach((n, i) => { const e = [0, 0, 0] as P3; e[i] = it.size; const m = [0, 0, 0] as P3; m[i] = -it.size; line([v(m), v(e)], pal.axis); e[i] = it.size * 1.06; label(n, v(e)); });
      break;
    }
    case 'arrow': {
      const a = v(it.from ?? [0, 0, 0]), b = v(it.to), d = b.clone().sub(a), L = d.length();
      if (L < 1e-6) break;
      const w = it.width ?? 0.055, H = Math.min(0.42, L * 0.4), q = new t.Quaternion().setFromUnitVectors(new t.Vector3(0, 1, 0), d.clone().normalize());
      const shaft = new t.Mesh(new t.CylinderGeometry(w, w, L - H, 14), std(it.color)), head = new t.Mesh(new t.ConeGeometry(w * 2.8, H, 20), std(it.color));
      shaft.quaternion.copy(q); head.quaternion.copy(q);
      shaft.position.copy(a).addScaledVector(d, (L - H) / 2 / L); head.position.copy(a).addScaledVector(d, (L - H / 2) / L);
      g.add(shaft, head);
      if (it.label) label(it.label, b.clone().addScaledVector(d, 0.35 / L));
      break;
    }
    case 'point': {
      const m = new t.Mesh(new t.SphereGeometry(it.r ?? 0.1, 18, 12), std(it.color));
      m.position.set(...it.at); g.add(m);
      if (it.label) label(it.label, v(it.at).add(new t.Vector3(0, 0, 0.35)));
      break;
    }
    case 'line': line(it.pts.map(v), it.color); break;
    case 'poly': {
      const geo = new t.BufferGeometry().setFromPoints(it.pts.map(v)), idx: number[] = [];
      for (let i = 1; i + 1 < it.pts.length; i++) idx.push(0, i, i + 1);
      geo.setIndex(idx); geo.computeVertexNormals();
      g.add(new t.Mesh(geo, std(it.color, it.opacity ?? 0.3)));
      line([...it.pts, it.pts[0]].map(v), it.color);
      break;
    }
    case 'mesh': {
      const geo = new t.BufferGeometry();
      geo.setAttribute('position', new t.Float32BufferAttribute(it.pos, 3)); geo.setIndex(it.idx); geo.computeVertexNormals();
      g.add(new t.Mesh(geo, std(it.color, it.opacity)));
      if (it.edges) g.add(new t.LineSegments(new t.EdgesGeometry(geo, 12), new t.LineBasicMaterial({ color: pal.ink })));
      break;
    }
    case 'field': {
      const { n, half } = it, geo = new t.PlaneGeometry(2 * half, 2 * half, n - 1, n - 1), pos = geo.attributes.position as T.BufferAttribute, col = new Float32Array(n * n * 3);
      const stops = pal.seq.map(([, c]) => hexRgb(c));
      for (let i = 0; i < n * n; i++) {
        pos.setZ(i, it.z[i]);
        const u = Math.max(0, Math.min(0.9999, 0.5 + it.z[i] / (2 * it.zMax))) * (stops.length - 1), k = Math.floor(u);
        for (let c = 0; c < 3; c++) col[i * 3 + c] = (stops[k][c] + (u - k) * (stops[k + 1][c] - stops[k][c])) ** 2.2;
      }
      geo.setAttribute('color', new t.BufferAttribute(col, 3)); geo.computeVertexNormals();
      g.add(new t.Mesh(geo, new t.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: t.DoubleSide })));
      break;
    }
  }
}
