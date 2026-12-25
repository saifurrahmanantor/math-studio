/** Hash router used only by the standalone preview bundle: "/plotter/polar" is "#plotter-polar". */
import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';
const toHash = (p: string) => (p === '/' ? '#home' : `#${p.slice(1).replace('/', '-')}`);
const toPath = (h: string) => { const t = h.slice(1); return !t || t === 'home' || t === 'main' ? '/' : `/${t.replace('-', '/')}`; };
const sub = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const Link = ({ href, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={toHash(href)} {...p} />;
export const usePath = () => useSyncExternalStore(sub, () => toPath(location.hash));
export const useGo = () => (p: string) => { location.hash = toHash(p); };
