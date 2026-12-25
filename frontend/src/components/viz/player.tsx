'use client';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

export interface Player { t: number; playing: boolean; speed: number; duration: number; toggle: () => void; seek: (t: number) => void; setSpeed: (s: number) => void }

/** Animation clock in seconds. Starts paused for viewers who prefer reduced motion, and rests in hidden tabs. */
export function usePlayer(duration: number, { loop = true, autoplay = true } = {}): Player {
  const [t, setT] = useState(0), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1);
  const now = useRef(0);
  useEffect(() => { if (autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true); }, [autoplay]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const tick = (ms: number) => {
      const dt = Math.min(0.1, Math.max(0, ms - last) / 1000) * speed;
      last = ms;
      let n = now.current + dt;
      if (n >= duration) { if (loop) n %= duration; else { now.current = duration; setT(duration); setPlaying(false); return; } }
      now.current = n; setT(n);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, duration, loop]);
  const seek = useCallback((x: number) => { now.current = x; setT(x); }, []);
  const toggle = useCallback(() => setPlaying((p) => { if (!p && now.current >= duration) now.current = 0; return !p; }), [duration]);
  return { t, playing, speed, duration, toggle, seek, setSpeed };
}

export function PlayerBar({ p, label = 'Time' }: { p: Player; label?: string }) {
  return <div className="flex items-center gap-2">
    <button type="button" onClick={p.toggle} aria-label={p.playing ? 'Pause' : 'Play'} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-accent text-onaccent transition active:scale-95">{p.playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="ml-0.5" />}</button>
    <button type="button" onClick={() => p.seek(0)} aria-label="Back to start" className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-soft hover:text-ink"><RotateCcw size={18} /></button>
    <input type="range" aria-label={label} min={0} max={p.duration} step={p.duration / 1000} value={p.t} style={{ '--fill': `${(p.t / p.duration) * 100}%` } as CSSProperties} onChange={(e) => p.seek(+e.target.value)} />
    <select aria-label="Speed" className="field !min-h-[38px] !w-[84px] !py-1 !pl-2.5" value={p.speed} onChange={(e) => p.setSpeed(+e.target.value)}>{[0.25, 0.5, 1, 2, 4].map((s) => <option key={s} value={s}>{s}×</option>)}</select>
  </div>;
}
