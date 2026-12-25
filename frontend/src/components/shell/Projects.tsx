'use client';
import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useGo } from '@/lib/nav';
import { projects, type Project } from '@/lib/state';
import { findTool } from '@/modules/registry';
import { Button } from '../ui/controls';
import { Account } from './Account';

const toolOf = (path: string) => { const [, m, t] = path.split('/'); return findTool(m, t); };

export function Projects() {
  const go = useGo(), [list, setList] = useState<Project[] | null>(null), [error, setError] = useState(''), [ask, setAsk] = useState<string | null>(null);
  const load = useCallback(() => { projects.list().then((l) => { setList(l); setError(''); }, (e: Error) => { setList([]); setError(e.message); }); }, []);
  useEffect(load, [load]);
  const guard = (p: Promise<void>) => p.then(load, (e: Error) => setError(e.message));
  return <div className="flex flex-col gap-4">
    <h1 className="font-display text-[34px] font-semibold leading-tight">Saved projects</h1>
    <Account onChange={load} />
    {error && <p role="alert" className="glass p-4 text-bad">{error}</p>}
    {list?.length === 0 && !error && <p className="glass p-6 text-[17px]">Nothing saved yet. Open any figure and press the bookmark button to keep it here with all its settings.</p>}
    <ul className="grid gap-3 md:grid-cols-2">{list?.map((p) => <li key={p.id} className="glass p-4">
      <input aria-label="Project name" defaultValue={p.title} maxLength={120} className="w-full rounded-lg bg-transparent px-1 font-display text-xl font-semibold" onBlur={(e) => { const t = e.target.value.trim(); if (t && t !== p.title) guard(projects.rename(p, t)); else e.target.value = p.title; }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <p className="px-1 text-sm text-soft">{toolOf(p.path)?.tool.title ?? 'Unknown tool'}, {new Date(p.updated_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}, {p.cloud ? 'in your account' : 'in this browser'}</p>
      <div className="mt-3 flex gap-2"><Button variant="main" disabled={!toolOf(p.path)} onClick={() => { projects.stage(p.path, p.state); go(p.path); }}>Open</Button>
        {ask === p.id ? <><Button className="text-bad" onClick={() => { setAsk(null); guard(projects.remove(p)); }}>Delete for good</Button><Button variant="bare" onClick={() => setAsk(null)}>Keep</Button></> : <Button variant="bare" aria-label={`Delete ${p.title}`} onClick={() => setAsk(p.id)}><Trash2 size={18} /></Button>}</div>
    </li>)}</ul>
  </div>;
}
