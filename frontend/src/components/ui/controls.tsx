'use client';
/** Form controls shared by every tool. All of them are controlled components. */
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { useEffect, useId, useMemo, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { toTex, tryCompile } from '@/lib/math/expr';
import { fmt } from '@/lib/math/linalg';
import { Tex } from './Tex';

export function Button({ variant = 'soft', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'soft' | 'main' | 'bare' }) {
  return <button type="button" {...p} className={clsx('inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 text-[15px] font-medium transition active:scale-[0.97] disabled:cursor-default disabled:opacity-45',
    variant === 'main' && 'bg-accent text-onaccent hover:brightness-110', variant === 'soft' && 'border border-line bg-glass hover:bg-glass2', variant === 'bare' && 'text-soft hover:bg-glass hover:text-ink', className)} />;
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-sm font-medium text-soft">{label}</span>{children}{hint && <span className="mt-1 block text-[13px] text-soft">{hint}</span>}</label>;
}

/** Parse "pi/2" or "sqrt(2)" as well as plain numbers. */
export function parseNumber(t: string): number {
  const r = tryCompile(t, []);
  return r.ok ? r.value.fn() : NaN;
}

export function NumberInput({ value, onChange, min = -Infinity, max = Infinity, label, className }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  const bad = text !== null && !Number.isFinite(parseNumber(text));
  return <input className={clsx('field num', bad && '!border-bad', className)} aria-label={label} aria-invalid={bad} inputMode="text" value={text ?? String(+value.toPrecision(10))}
    onFocus={(e) => { setText(String(+value.toPrecision(10))); e.target.select(); }}
    onChange={(e) => { setText(e.target.value); const v = parseNumber(e.target.value); if (Number.isFinite(v) && v >= min && v <= max) onChange(v); }}
    onBlur={() => { if (text !== null) { const v = parseNumber(text); if (Number.isFinite(v)) { const c = Math.min(max, Math.max(min, v)); if (c !== value) onChange(c); } } setText(null); }} />;
}

export function Slider({ label, tex, value, min, max, step = 0.01, onChange }: { label: string; tex?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const id = useId();
  const fill = `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%`;
  return <div>
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm font-medium text-soft">{label}{tex && <> <Tex>{tex}</Tex></>}</label>
      <NumberInput label={`${label} value`} value={value} min={min} max={max} onChange={(v) => onChange(Number.isInteger(step) ? Math.round(v) : v)} className="!min-h-[34px] !w-[86px] !px-2 !py-1 text-right !text-[15px]" />
    </div>
    <input id={id} type="range" min={min} max={max} step={step} value={value} style={{ '--fill': fill } as CSSProperties} onChange={(e) => onChange(+e.target.value)} />
  </div>;
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <Field label={label}><select className="field" value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></Field>;
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const id = useId();
  return <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-line bg-field p-1">
    {options.map(([v, n]) => <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)} className={clsx('relative min-h-[36px] flex-1 cursor-pointer rounded-lg px-2 text-[14px] font-medium', v === value ? 'text-onaccent' : 'text-soft hover:text-ink')}>
      {v === value && <motion.span layoutId={id} className="absolute inset-0 rounded-lg bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
      <span className="relative">{n}</span></button>)}
  </div>;
}

export function Toggle({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} className="flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-3 text-left text-[15px]">
    <span>{label}</span>
    <span className={clsx('relative h-6 w-11 shrink-0 rounded-full border transition-colors', value ? 'border-transparent bg-accent' : 'border-line bg-field')}><span className={clsx('absolute top-[2px] h-[18px] w-[18px] rounded-full transition-all', value ? 'left-[22px] bg-onaccent' : 'left-[3px] bg-soft')} /></span>
  </button>;
}

/** Expression box with a live typeset preview and readable errors. */
export function MathInput({ label, value, vars = ['x'], onChange, color, equation = false, preview = true, extra }: { label: string; value: string; vars?: string[]; onChange: (v: string) => void; color?: string; equation?: boolean; preview?: boolean; extra?: ReactNode }) {
  const error = useMemo(() => {
    const sides = equation ? value.split(/(?<![<>=!])=(?!=)/) : [value];
    if (sides.length > 2) return 'Use a single = sign';
    for (const s of sides) { const r = tryCompile(s, vars); if (!r.ok) return r.error; }
    return null;
  }, [value, vars.join(), equation]); // eslint-disable-line react-hooks/exhaustive-deps
  const id = useId();
  return <div>
    <div className="mb-1 flex items-center gap-2 text-sm font-medium text-soft">{color && <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} />}<label htmlFor={id}>{label}</label></div>
    <div className="flex gap-1.5"><input id={id} className={clsx('field font-mono !text-[15px]', error && '!border-bad')} value={value} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />{extra}</div>
    {error ? <p role="alert" className="mt-1 text-[13px] text-bad">{error}</p> : preview && <div className="scroll no-bar mt-1 overflow-y-hidden text-[15px]"><Tex>{toTex(value)}</Tex></div>}
  </div>;
}

export function MatrixInput({ label, value, onChange }: { label: string; value: number[][]; onChange: (m: number[][]) => void }) {
  return <div><div className="mb-1 text-sm font-medium text-soft">{label}</div>
    <div className="relative grid gap-1.5 px-3 py-1 before:absolute before:inset-y-0 before:left-0 before:w-2 before:rounded-l-md before:border-y-2 before:border-l-2 before:border-soft after:absolute after:inset-y-0 after:right-0 after:w-2 after:rounded-r-md after:border-y-2 after:border-r-2 after:border-soft" style={{ gridTemplateColumns: `repeat(${value[0].length}, minmax(0,1fr))` }}>
      {value.map((r, i) => r.map((v, j) => <NumberInput key={`${i}-${j}`} label={`${label} row ${i + 1} column ${j + 1}`} value={v} onChange={(x) => onChange(value.map((q, a) => q.map((w, b) => (a === i && b === j ? x : w))))} className="!px-1 text-center" />))}
    </div></div>;
}

export function Range({ label, value, onChange }: { label: string; value: [number, number]; onChange: (v: [number, number]) => void }) {
  return <div><div className="mb-1 text-sm font-medium text-soft">{label}</div><div className="flex items-center gap-2">
    <NumberInput label={`${label} minimum`} value={value[0]} max={value[1] - 1e-9} onChange={(v) => onChange([v, value[1]])} /><span className="shrink-0 text-soft">to</span><NumberInput label={`${label} maximum`} value={value[1]} min={value[0] + 1e-9} onChange={(v) => onChange([value[0], v])} />
  </div></div>;
}

export interface Stat { label: string; value: number | string; tex?: boolean }
export function Readout({ items }: { items: Stat[] }) {
  if (!items.length) return null;
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(132px,1fr))]">
    {items.map((s) => <div key={s.label}><dt className="text-[13px] text-soft">{s.label}</dt><dd className="num scroll no-bar overflow-y-hidden font-display text-[21px] leading-snug">{typeof s.value === 'number' ? fmt(s.value) : s.tex ? <Tex>{s.value}</Tex> : s.value}</dd></div>)}
  </dl>;
}

export function DataTable({ head, rows, caption, active }: { head: string[]; rows: (string | number)[][]; caption: string; active?: number }) {
  const right = (j: number) => typeof rows[0]?.[j] === 'number' && 'text-right';
  return <div className="scroll max-h-[340px] overflow-y-auto"><table className="num w-full border-collapse text-[14px]"><caption className="sr-only">{caption}</caption>
    <thead><tr>{head.map((h, j) => <th key={h} scope="col" className={clsx('sticky top-0 bg-glass2 px-3 py-2 text-left font-medium text-soft', right(j))}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className={clsx('border-t border-line', active === i && 'bg-accent/20')}>{r.map((c, j) => <td key={j} className={clsx('px-3 py-1.5', right(j), typeof c === 'number' && 'whitespace-nowrap')}>{typeof c === 'number' ? fmt(c, 8) : c}</td>)}</tr>)}</tbody></table></div>;
}

/** Debounce a fast-changing value so heavy work runs once typing or dragging settles. */
export function useDebounced<T>(v: T, ms = 160): T {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
