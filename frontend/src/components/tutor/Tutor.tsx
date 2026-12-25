'use client';
/** The AI tutor drawer. It sees the current figure through lib/session and answers through lib/platform. */
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, Square, Trash2, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { askTutor, speak, stopSpeaking, tutorProvider, type ChatMessage } from '@/lib/platform';
import { practice, type Problem } from '@/lib/practice';
import { session, useCurrent } from '@/lib/session';
import { Button } from '../ui/controls';
import { Prose, speakable } from '../ui/Tex';

const MODES = [
  ['explain', 'Explain this graph', 'Explain what this figure shows and why it looks the way it does.'],
  ['solve', 'Solve step by step', 'Solve this step by step: '],
  ['theorem', 'Explain a theorem', 'Explain the main theorem behind this figure, with the intuition first and then a short proof idea.'],
  ['practice', 'Practice problems', 'Give me three practice problems on this topic, from easy to hard. Do not show the answers until I ask.'],
  ['quiz', 'Quiz me', ''],
  ['mistakes', 'Check my work', 'Find the mistake in my working and explain it: '],
] as const;

type Item = { kind: 'chat'; m: ChatMessage } | { kind: 'quiz'; ps: Problem[]; id: number };

export function Tutor({ open }: { open: boolean }) {
  const cur = useCurrent();
  const [items, setItems] = useState<Item[]>([]), [text, setText] = useState(''), [mode, setMode] = useState('chat');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [provider, setProvider] = useState<string | null | undefined>(undefined);
  const abort = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (open && provider === undefined) tutorProvider().then(setProvider); }, [open, provider]);
  useEffect(() => { if (items.length) end.current?.scrollIntoView({ block: 'end' }); }, [items]);
  useEffect(() => { if (!open) { stopSpeaking(); return; } const f = (e: KeyboardEvent) => e.key === 'Escape' && session.openTutor(false); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [open]);

  const quiz = () => setItems((l) => [...l, { kind: 'quiz', ps: practice(cur?.path.split('/')[1] ?? '', 4), id: Date.now() }]);

  const send = async (content: string, m: string) => {
    if (!content.trim() || busy) return;
    const history = [...items.flatMap((i) => (i.kind === 'chat' ? [i.m] : [])), { role: 'user' as const, content }];
    setItems((l) => [...l, { kind: 'chat', m: { role: 'user', content } }, { kind: 'chat', m: { role: 'assistant', content: '' } }]);
    setText(''); setMode('chat'); setBusy(true); setError('');
    abort.current = new AbortController();
    const write = (c: string) => setItems((l) => [...l.slice(0, -1), { kind: 'chat', m: { role: 'assistant', content: c } }]);
    const context = cur ? JSON.stringify({ figure: cur.title, settings: cur.state, readout: cur.stats, builtInExplanation: cur.explain }).slice(0, 11_000) : 'No figure is open.';
    try {
      write(await askTutor({ mode: m, messages: history.slice(-16), context, signal: abort.current.signal, onText: write }));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message || 'The tutor could not answer');
      setItems((l) => { const last = l[l.length - 1]; return last?.kind === 'chat' && !last.m.content ? l.slice(0, -1) : l; });
    }
    setBusy(false);
  };
  const pick = (id: string, prompt: string) => {
    if (id === 'quiz') return quiz();
    if (!provider) { // built-in answers that need no AI service
      if (id === 'explain' && cur) setItems((l) => [...l, { kind: 'chat', m: { role: 'assistant', content: `${cur.explain}${cur.stats ? `\n\n**Right now:** ${cur.stats}.` : ''}` } }]);
      if (id === 'practice') quiz();
      return;
    }
    if (id === 'solve' || id === 'mistakes') { setMode(id); setText(prompt); box.current?.focus(); } else send(prompt, id);
  };

  return <AnimatePresence>{open && <motion.aside role="dialog" aria-label="Tutor" initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} transition={{ type: 'spring', stiffness: 420, damping: 40 }} className="glass glass-solid fixed inset-x-2 bottom-2 top-16 z-[60] flex flex-col sm:left-auto sm:right-4 sm:top-4 sm:bottom-4 sm:w-[430px]">
    <div className="flex items-center gap-1 border-b border-line p-2.5 pl-4">
      <div className="mr-auto"><h2 className="font-display text-xl font-semibold leading-tight">Tutor</h2><p className="text-[13px] text-soft">{cur ? `Looking at: ${cur.title}` : 'Open a figure to ask about it'}{provider && `. Answers by ${provider}`}</p></div>
      {items.length > 0 && <button type="button" aria-label="Clear the conversation" onClick={() => { abort.current?.abort(); setItems([]); setError(''); }} className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl text-soft hover:text-ink"><Trash2 size={18} /></button>}
      <button type="button" aria-label="Close the tutor" onClick={() => session.openTutor(false)} className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl text-soft hover:text-ink"><X size={20} /></button>
    </div>
    <div className="flex-1 overflow-y-auto p-4" aria-live="polite">
      {items.length === 0 && provider === null && <p className="mb-4 text-[15px] text-soft">Open questions are off, because the AI service is not connected on this site. Explanations of the figure and quizzes with checked answers work without it.</p>}
      {items.map((it, i) => it.kind === 'quiz' ? <Quiz key={it.id} ps={it.ps} /> : it.m.role === 'user'
        ? <div key={i} className="mb-4 ml-8 whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3.5 py-2.5 text-onaccent">{it.m.content}</div>
        : <div key={i} className="mb-5">{it.m.content ? <><Prose>{it.m.content}</Prose>{!(busy && i === items.length - 1) && <button type="button" aria-label="Read aloud" onClick={() => speak(speakable(it.m.content)).catch((e: Error) => setError(e.message || 'Voice is not available here'))} className="mt-1 inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm text-soft hover:text-ink"><Volume2 size={16} />Listen</button>}</> : <span className="text-soft">Thinking…</span>}</div>)}
      {error && <p role="alert" className="rounded-xl border border-bad px-3 py-2 text-bad">{error}</p>}
      <div ref={end} />
    </div>
    <div className="border-t border-line p-3">
      <div className="no-bar mb-2 flex gap-1.5 overflow-x-auto">{MODES.filter(([id]) => provider || ['explain', 'practice', 'quiz'].includes(id)).map(([id, n, p]) => <button key={id} type="button" disabled={busy || (id === 'explain' && !cur)} onClick={() => pick(id, p)} className={clsx('min-h-[36px] shrink-0 cursor-pointer rounded-full border px-3 text-[14px] disabled:opacity-45', mode === id ? 'border-transparent bg-accent text-onaccent' : 'border-line bg-glass hover:bg-field')}>{n}</button>)}</div>
      {provider && <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(text, mode); }}>
        <textarea ref={box} aria-label="Your question" className="field max-h-40" rows={2} maxLength={6000} placeholder="Ask anything about the maths" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text, mode); } }} />
        {busy ? <Button aria-label="Stop" onClick={() => abort.current?.abort()} className="!h-12 !w-12 !p-0"><Square size={17} /></Button> : <Button type="submit" variant="main" aria-label="Send" disabled={!text.trim()} className="!h-12 !w-12 !p-0"><ArrowUp size={20} /></Button>}
      </form>}
    </div>
  </motion.aside>}</AnimatePresence>;
}

export function Quiz({ ps, onDone }: { ps: Problem[]; onDone?: (score: number) => void }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const score = ps.filter((p, i) => picked[i] === p.answer).length, n = Object.keys(picked).length;
  return <div className="mb-5 flex flex-col gap-4">
    {ps.map((p, i) => <fieldset key={i} className="rounded-2xl border border-line p-3.5"><legend className="px-1 text-sm text-soft">{p.topic}</legend><Prose>{p.q}</Prose>
      <div className="mt-2.5 grid gap-1.5">{p.choices.map((c, j) => { const done = picked[i] !== undefined, right = j === p.answer, mine = picked[i] === j; return <button key={j} type="button" disabled={done} onClick={() => { const next = { ...picked, [i]: j }; setPicked(next); if (Object.keys(next).length === ps.length) onDone?.(ps.filter((q, k) => next[k] === q.answer).length); }} className={clsx('scroll no-bar flex min-h-[44px] items-center gap-2 overflow-y-hidden rounded-xl border px-3 text-left', done && right ? 'border-good' : done && mine ? 'border-bad' : 'border-line', !done && 'cursor-pointer hover:bg-field')}><Prose className="[&_p]:!m-0">{c}</Prose>{done && (right || mine) && <span className={clsx('ml-auto text-sm', right ? 'text-good' : 'text-bad')}>{right ? 'Correct' : 'Not this one'}</span>}</button>; })}</div>
      {picked[i] !== undefined && <Prose className="mt-2.5 text-[15px]">{p.why}</Prose>}</fieldset>)}
    {n === ps.length && <p className="font-medium">You got {score} of {ps.length}.</p>}
  </div>;
}
