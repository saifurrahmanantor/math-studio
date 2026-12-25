'use client';
/** Loads a tool, owns its state (restore, autosave, undo, share link) and hands both to the Workbench. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LOADERS } from '@/modules/loaders';
import { findTool, toolPath } from '@/modules/registry';
import type { AnyTool } from '@/modules/types';
import { decodeState, local, sanitize, type Json } from '@/lib/state';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Host { path: string; title: string; state: any; presets: { name: string; state: any }[]; set: (p: any) => void; undo: () => void; reset: () => void; canUndo: boolean; embedded: boolean }
const Ctx = createContext<Host | null>(null);
export const useHost = () => useContext(Ctx)!;

export function ToolHost({ moduleId, toolId, forced, embedded = false }: { moduleId: string; toolId: string; /** State imposed from outside: a lesson step or the teacher's screen. */ forced?: unknown; embedded?: boolean }) {
  const [def, setDef] = useState<AnyTool | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setDef(null); setError('');
    LOADERS[moduleId]?.().then((m) => live && setDef(m.default[toolId]), () => live && setError('This tool did not load. Check your connection and reload the page.'));
    return () => { live = false; };
  }, [moduleId, toolId]);
  if (error) return <p role="alert" className="glass p-6">{error}</p>;
  if (!def) return <div className="glass grid min-h-[60vh] place-items-center text-soft">Loading…</div>;
  return <Loaded key={`${moduleId}/${toolId}`} def={def} path={toolPath(moduleId, toolId)} title={findTool(moduleId, toolId)!.tool.title} forced={forced} embedded={embedded} />;
}

function Loaded({ def, path, title, forced, embedded }: { def: AnyTool; path: string; title: string; forced?: unknown; embedded: boolean }) {
  const [state, setState] = useState<any>(() => {
    if (forced !== undefined) return sanitize(def.defaults, { ...def.defaults, ...(forced as object) }, def.limits);
    const m = typeof location !== 'undefined' && location.hash.match(/^#s=(.+)$/);
    const from = m ? decodeState(m[1]) : local.get(`last:${path}`);
    return from ? sanitize(def.defaults, from, def.limits) : def.defaults;
  });
  const hist = useRef<any[]>([]), stamp = useRef(0), [canUndo, setCanUndo] = useState(false);

  useEffect(() => { if (/^#s=/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); }, []);
  const forcedKey = forced === undefined ? '' : JSON.stringify(forced);
  useEffect(() => { if (forcedKey) setState(sanitize(def.defaults, { ...def.defaults, ...JSON.parse(forcedKey) }, def.limits)); }, [forcedKey, def]);
  useEffect(() => { if (embedded) return; const t = setTimeout(() => local.set(`last:${path}`, state), 400); return () => clearTimeout(t); }, [state, path, embedded]);

  const cur = useRef(state);
  cur.current = state;
  const push = useCallback(() => {
    const now = Date.now();
    if (now - stamp.current > 500) { hist.current = [...hist.current.slice(-49), cur.current]; setCanUndo(true); } // a whole drag is one undo step
    stamp.current = now;
  }, []);
  const set = useCallback((p: any) => { push(); setState((s: any) => ({ ...s, ...p })); }, [push]);
  const undo = useCallback(() => { const p = hist.current.pop(); if (p) setState(p); stamp.current = 0; setCanUndo(hist.current.length > 0); }, []);
  const reset = useCallback(() => { stamp.current = 0; push(); setState(def.defaults); }, [def, push]);
  const host = useMemo<Host>(() => ({ path, title, state, presets: def.presets ?? [], set, undo, reset, canUndo, embedded }), [path, title, state, def, set, undo, reset, canUndo, embedded]);
  const View = def.View;
  return <Ctx.Provider value={host}><View s={state} set={set} /></Ctx.Provider>;
}
export type { Json, ReactNode };
