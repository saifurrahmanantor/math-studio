'use client';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { LESSONS, type Lesson } from '@/lib/lessons';
import { local } from '@/lib/state';
import { Button } from '../ui/controls';
import { Prose } from '../ui/Tex';
import { ToolHost } from './ToolHost';

export function Lessons() {
  const [open, setOpen] = useState<Lesson | null>(null), [done, setDone] = useState<string[]>([]);
  useEffect(() => setDone(local.get<string[]>('lessons') ?? []), []);
  const finish = (id: string) => { const next = [...new Set([...done, id])]; setDone(next); local.set('lessons', next); setOpen(null); scrollTo(0, 0); };
  if (open) return <Player key={open.id} lesson={open} close={() => setOpen(null)} finish={() => finish(open.id)} />;
  return <div>
    <h1 className="font-display text-[34px] font-semibold leading-tight">Lessons</h1>
    <p className="mt-1 max-w-[60ch] text-[17px] text-soft">Short guided tours. Every figure stays live, so you can wander off the path at any step.</p>
    <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{LESSONS.map((l) => <li key={l.id}><button type="button" onClick={() => { setOpen(l); scrollTo(0, 0); }} className="glass flex h-full w-full cursor-pointer flex-col items-start p-5 text-left transition hover:bg-glass2"><span className="font-display text-[22px] font-semibold leading-snug">{l.title}</span><span className="mt-1 text-soft">{l.about}</span><span className="mt-auto pt-4 text-sm">{l.steps.length} steps{done.includes(l.id) && <span className="ml-3 font-medium text-good">Finished</span>}</span></button></li>)}</ul>
  </div>;
}

function Player({ lesson, close, finish }: { lesson: Lesson; close: () => void; finish: () => void }) {
  const [i, setI] = useState(0), [pick, setPick] = useState<Record<number, number>>({}), s = lesson.steps[i], last = i === lesson.steps.length - 1, mine = pick[i];
  const go = (k: number) => { setI(k); scrollTo(0, 0); };
  return <div className="flex flex-col gap-4">
    <div className="flex items-center gap-3"><Button variant="bare" onClick={close} className="-ml-2">All lessons</Button><ol className="ml-auto flex gap-1.5" aria-label="Steps">{lesson.steps.map((q, k) => <li key={k}><button type="button" aria-label={`Step ${k + 1}: ${q.title}`} aria-current={k === i ? 'step' : undefined} onClick={() => go(k)} className={clsx('h-3 cursor-pointer rounded-full transition-all', k === i ? 'w-9 bg-accent' : k < i ? 'w-3 bg-accent/60' : 'w-3 bg-line')} /></li>)}</ol></div>
    <section className="glass p-5 sm:p-6"><p className="text-sm text-soft">{lesson.title}</p><h1 className="mb-3 font-display text-[28px] font-semibold leading-tight">{s.title}</h1><Prose className="text-[17px] leading-relaxed">{s.text}</Prose>
      {s.ask && <fieldset className="mt-4 border-t border-line pt-4"><legend className="sr-only">Question</legend><Prose className="font-medium">{s.ask.q}</Prose><div className="mt-2.5 flex flex-wrap gap-2">{s.ask.choices.map((c, k) => <button key={k} type="button" aria-pressed={mine === k} onClick={() => setPick({ ...pick, [i]: k })} className={clsx('min-h-[44px] cursor-pointer rounded-xl border px-4', mine === k ? (k === s.ask!.answer ? 'border-good text-good' : 'border-bad text-bad') : 'border-line hover:bg-field')}><Prose className="[&_p]:!m-0">{c}</Prose></button>)}</div>{mine !== undefined && <div className="mt-3" role="status"><Prose>{mine === s.ask.answer ? `Correct. ${s.ask.why}` : 'Not quite. Look at the figure again and try another answer.'}</Prose></div>}</fieldset>}
      <div className="mt-5 flex gap-2">{i > 0 && <Button onClick={() => go(i - 1)}>Back</Button>}<Button variant="main" onClick={() => (last ? finish() : go(i + 1))}>{last ? 'Finish lesson' : 'Next'}</Button></div></section>
    <ToolHost key={`${s.module}/${s.tool}/${i}`} moduleId={s.module} toolId={s.tool} forced={s.state} embedded />
  </div>;
}
