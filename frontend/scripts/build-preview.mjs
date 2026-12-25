/** Bundle the same components into plain static files (dist-preview/), with a hash router and no server. */
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'dist-preview'), src = path.join(root, 'src');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const swap = { '@/lib/nav': 'scripts/preview/nav.tsx', '@/lib/platform': 'scripts/preview/platform.ts' };
await build({
  entryPoints: { app: path.join(root, 'scripts/preview/main.tsx') }, outdir: out, bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', jsx: 'automatic',
  chunkNames: 'c-[hash]', logLevel: 'warning', define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_API_URL': '""', 'process.env.NEXT_PUBLIC_SUPABASE_URL': '""', 'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY': '""', global: 'window' },
  plugins: [{ name: 'swap', setup(b) {
    b.onResolve({ filter: /^@\// }, (a) => swap[a.path] ? { path: path.join(root, swap[a.path]) } : b.resolve(`./${a.path.slice(2)}`, { resolveDir: src, kind: a.kind }));
  } }],
});
const css = path.join(src, 'app/globals.css');
const r = await postcss([tailwind({ optimize: true })]).process(await readFile(css, 'utf8'), { from: css, to: path.join(out, 'app.css') });
// Ship each used font file next to the stylesheet.
await mkdir(path.join(out, 'fonts'));
const jobs = [];
let text = r.css.replace(/url\((['"]?)([^'")]+)\1\)\s*format\((['"]?)(woff2?-?\w*|truetype)\3\)/g, (_m, _q, u, _q2, f) => {
  const name = path.basename(u.split('?')[0]);
  if (!/woff2/.test(f)) return 'local("")';
  const dirs = [path.join(root, 'node_modules/katex/dist/fonts'), path.join(root, 'node_modules/@fontsource-variable/instrument-sans/files'), path.join(root, 'node_modules/@fontsource-variable/stix-two-text/files')];
  if (/cyrillic|vietnamese/.test(name)) return 'local("")';
  jobs.push((async () => { for (const d of dirs) try { await cp(path.join(d, name), path.join(out, 'fonts', name)); return; } catch { /* next folder */ } throw new Error(`font not found: ${name}`); })());
  return `url(fonts/${name}) format("woff2")`;
});
await Promise.all(jobs);
await writeFile(path.join(out, 'app.css'), text);
await writeFile(path.join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Mathematical Visualization Studio</title>
<meta name="claude:search" content="An interactive mathematics studio. Plot functions and surfaces, drag vectors, explore eigenvalues, calculus, differential equations, statistics, geometry and fractals, and play animations. Glass panels over soft colour, in dark and light. Also known as a graphing calculator, math visualizer or Desmos and GeoGebra style explorer.">
<meta name="viewport" content="width=device-width, initial-scale=1"><script>(d=>{d.dataset.theme||(d.dataset.theme=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")})(document.documentElement)</script><link rel="stylesheet" href="app.css">
<style>#boot{position:fixed;inset:0;display:grid;place-items:center;font:18px system-ui}</style></head>
<body><div id="root"><p id="boot">Mathematical Visualization Studio is loading…</p></div><script type="module" src="app.js"></script></body></html>
`);
console.log('dist-preview ready');
