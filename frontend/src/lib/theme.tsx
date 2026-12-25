'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { local } from './state';

export interface Palette { dark: boolean; ink: string; soft: string; grid: string; axis: string; surface: string; series: string[]; seq: [number, string][]; div: [number, string][] }

/**
 * Chart colours. The categorical order is fixed and was checked for colour-blind
 * separation and contrast on both surfaces, so always take series[0], series[1]... in order.
 */
export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: {
    dark: false, ink: '#10282b', soft: '#4a6163', grid: '#dfe7e2', axis: '#93a6a3', surface: '#ffffff',
    series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
    seq: [[0, '#e6f0fd'], [0.25, '#9dc8f7'], [0.5, '#519ced'], [0.75, '#2370cd'], [1, '#0e3d7e']],
    div: [[0, '#1b64be'], [0.25, '#84b9f3'], [0.5, '#efefef'], [0.75, '#f7a982'], [1, '#c24a10']],
  },
  dark: {
    dark: true, ink: '#eaf3f0', soft: '#a3b9b8', grid: '#26434a', axis: '#5b7a7e', surface: '#10262b',
    series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
    seq: [[0, '#12406f'], [0.25, '#1b64be'], [0.5, '#338ced'], [0.75, '#84b9f3'], [1, '#e2effe']],
    div: [[0, '#6aabf1'], [0.25, '#1f5fa8'], [0.5, '#2f4146'], [0.75, '#a34a1c'], [1, '#ff9a66']],
  },
};

type Mode = 'light' | 'dark';
const Ctx = createContext<{ mode: Mode; toggle: () => void; pal: Palette }>({ mode: 'dark', toggle: () => {}, pal: PALETTES.dark });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>('dark');
  useEffect(() => {
    // The inline script in the document head has already set the attribute; read it back.
    setMode(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
    const mo = new MutationObserver(() => setMode(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'));
    mo.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    local.set('theme', next);
  };
  return <Ctx.Provider value={{ mode, toggle, pal: PALETTES[mode] }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
