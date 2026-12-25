/** One lazy chunk per module: opening Fractals never downloads the statistics code. */
import type { AnyTool } from './types';
export const LOADERS: Record<string, () => Promise<{ default: Record<string, AnyTool> }>> = {
  plotter: () => import('./plotter'),
  linear: () => import('./linear'),
  calculus: () => import('./calculus'),
  odes: () => import('./odes'),
  numerical: () => import('./numerical'),
  stats: () => import('./stats'),
  geometry: () => import('./geometry'),
  fractals: () => import('./fractals'),
  animate: () => import('./animate'),
  research: () => import('./research'),
};
