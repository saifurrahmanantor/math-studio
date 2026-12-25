'use client';
import { useEffect, useRef, useState } from 'react';
import { joinClass, newCode, startClass, type Live } from '@/lib/classroom';
import { session } from '@/lib/session';
import { cloudEnabled } from '@/lib/supabase';
import { findTool, MODULES, toolPath } from '@/modules/registry';
import { Button } from '../ui/controls';
import { Account } from './Account';
import { ToolHost } from './ToolHost';

export function Classroom() {
  const [role, setRole] = useState<'teach' | 'join' | null>(null), [code, setCode] = useState(''), [error, setError] = useState('');
  if (role === 'teach') return <Teach leave={(e) => { setRole(null); setError(e ?? ''); }} />;
  if (role === 'join') return <Follow code={code} leave={(e) => { setRole(null); setError(e ?? ''); }} />;
  return <div className="flex flex-col gap-4"><h1 className="font-display text-[34px] font-semibold leading-tight">Classroom</h1>
    {cloudEnabled && <Account />}
    {error && <p role="alert" className="glass p-4 text-bad">{error}</p>}
    <div className="grid gap-4 md:grid-cols-2">
      <section className="glass flex flex-col items-start p-6"><h2 className="font-display text-2xl font-semibold">Teach</h2><p className="mb-5 mt-2 text-[17px] text-soft">Open a class, share its code, and every figure you change appears on the students&apos; screens. Use the presentation button for a full-screen view with a pen.</p><Button variant="main" className="mt-auto" onClick={() => { setError(''); setRole('teach'); }}>Open a class</Button></section>
      <form className="glass flex flex-col p-6" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) { setError(''); setRole('join'); } }}><h2 className="font-display text-2xl font-semibold">Join</h2><label htmlFor="class-code" className="mb-2 mt-2 text-[17px] text-soft">Type the six-letter code from your teacher.</label><div className="mt-auto flex gap-2"><input id="class-code" className="field num font-mono !text-xl uppercase" maxLength={6} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /><Button type="submit" variant="main" disabled={code.length !== 6}>Join</Button></div></form>
    </div>
    {!cloudEnabled && <p className="glass p-4 text-[15px] text-soft">On this site a class only reaches other tabs of the same browser. Classes across devices are not available yet.</p>}
  </div>;
}

function Teach({ leave }: { leave: (error?: string) => void }) {
  const [code] = useState(newCode), [at, setAt] = useState('/linear/matrix'), live = useRef<{ push: (l: Live) => void; end: () => void } | null>(null), [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    startClass(code).then((c) => { if (!on) { c.end(); return; } live.current = c; setReady(true); }, (e: Error) => on && leave(e.message));
    return () => { on = false; live.current?.end(); live.current = null; };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ready) return; const send = () => { const c = session.get(); if (c) live.current?.push({ path: c.path, state: c.state, open: true }); }; send(); return session.subscribe(send); }, [ready]);
  const [, m, t] = at.split('/');
  return <div className="flex flex-col gap-4">
    <div className="glass flex flex-wrap items-center gap-x-5 gap-y-3 p-4"><div><p className="text-sm text-soft">Class code</p><p className="num font-mono text-3xl font-semibold tracking-[0.12em]">{code}</p></div><label className="min-w-[200px] flex-1"><span className="mb-1 block text-sm text-soft">Show the class</span><select className="field" value={at} onChange={(e) => setAt(e.target.value)}>{MODULES.map((q) => <optgroup key={q.id} label={q.title}>{q.tools.map((x) => <option key={x.id} value={toolPath(q.id, x.id)}>{x.title}</option>)}</optgroup>)}</select></label><Button onClick={() => leave()}>End class</Button></div>
    <ToolHost moduleId={m} toolId={t} />
  </div>;
}

function Follow({ code, leave }: { code: string; leave: (error?: string) => void }) {
  const [now, setNow] = useState<Live | null>(null);
  useEffect(() => joinClass(code, (l) => { if (!l.open) leave('The teacher ended the class.'); else if (findTool(l.path.split('/')[1], l.path.split('/')[2])) setNow(l); }, leave), [code]); // eslint-disable-line react-hooks/exhaustive-deps
  const [, m, t] = now?.path.split('/') ?? [];
  return <div className="flex flex-col gap-4"><div className="glass flex items-center gap-3 p-4"><p className="mr-auto">Following class <strong className="font-mono">{code}</strong>. You can explore, and the figure returns to the teacher&apos;s view when they change it.</p><Button onClick={() => leave()}>Leave</Button></div>
    {now ? <ToolHost moduleId={m} toolId={t} forced={now.state} embedded /> : <p className="glass p-8 text-center text-soft">Waiting for the teacher…</p>}</div>;
}
