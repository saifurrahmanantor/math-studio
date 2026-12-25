'use client';
import { useMemo } from 'react';
import { Slider } from '@/components/ui/controls';
import { freeSymbols, type Fn } from '@/lib/math/expr';

export interface Par { name: string; value: number; min: number; max: number }

/** Sliders for every letter in the formulas that is not a variable. */
export function useParams(exprs: string[], vars: string[], params: Par[], set: (p: Par[]) => void) {
  const names = useMemo(() => [...new Set(exprs.flatMap((e) => freeSymbols(e, vars)))].filter((n) => /^[a-zA-Z]\w{0,7}$/.test(n)).slice(0, 8), [exprs.join('\n'), vars.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = names.map((n) => params.find((p) => p.name === n) ?? { name: n, value: 1, min: -5, max: 5 });
  const all = [...vars, ...names], vals = list.map((p) => p.value);
  const bind = (fn: Fn): Fn => (vals.length ? (...a) => fn(...a, ...vals) : fn);
  const ui = list.length > 0 && <div className="flex flex-col gap-1 border-t border-line pt-3">{list.map((p) => <Slider key={p.name} label={`Parameter ${p.name}`} value={p.value} min={p.min} max={p.max} step={0.01} onChange={(value) => set([...params.filter((q) => q.name !== p.name), { ...p, value }])} />)}</div>;
  return { all, bind, ui, key: names.join() + vals.join(), vals };
}
