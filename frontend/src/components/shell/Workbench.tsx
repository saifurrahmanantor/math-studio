'use client';
/** The layout every tool shares: figure, controls, readout, explanation, and the export / share / present toolbar. */
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Download, Eraser, Link2, MessageCircleQuestion, PenLine, Presentation, RotateCcw, SlidersHorizontal, Square, Undo2, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { basePath, canShareLinks, saveFile, speak, stopSpeaking } from '@/lib/platform';
import { encodeState, projects } from '@/lib/state';
import { session } from '@/lib/session';
import { useTheme } from '@/lib/theme';
import { fmt } from '@/lib/math/linalg';
import { Button, Readout, type Stat } from '../ui/controls';
import { Prose, speakable } from '../ui/Tex';
import { FigureCtx, figureToPdf, type FigureApi } from '../viz/figure';
import { useHost } from './ToolHost';

export interface WorkbenchProps { figure: ReactNode; controls: ReactNode; explain: string; stats?: Stat[]; below?: ReactNode; player?: ReactNode; tall?: boolean }

export function Workbench({ figure, controls, explain, stats = [], below, player, tall }: WorkbenchProps) {
  const host = useHost();
  const [api, setApi] = useState<FigureApi | null>(null), reg = useMemo(() => ({ register: setApi }), []);
  const [present, setPresent] = useState(false), [panel, setPanel] = useState(true), [pen, setPen] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null), [talking, setTalking] = useState(false);

  const statText = stats.map((x) => `${x.label}: ${typeof x.value === 'number' ? fmt(x.value, 6) : x.value}`).join('; ');
  useEffect(() => { if (!host.embedded) session.set({ path: host.path, title: host.title, state: host.state, explain, stats: statText }); }, [host.embedded, host.path, host.title, host.state, explain, statText]);
  useEffect(() => () => { session.set(null); stopSpeaking(); }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4500); return () => clearTimeout(t); }, [note]);
  useEffect(() => {
    if (!present) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setPresent(false); };
    document.body.style.overflow = 'hidden';
    addEventListener('keydown', f);
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', f); };
  }, [present]);
  const say = useCallback((text: string, bad = false) => setNote({ text, bad }), []);

  const voice = async () => {
    if (talking) { stopSpeaking(); setTalking(false); return; }
    setTalking(true);
    try { await speak(speakable(`${host.title}. ${explain}`)); } catch (e) { say((e as Error).message || 'Voice is not available here', true); }
    setTalking(false);
  };
  const share = async () => {
    const url = `${location.origin}${basePath}${host.path}#s=${encodeState(host.state)}`;
    try { await navigator.clipboard.writeText(url); say('Link copied. It opens this exact figure.'); } catch { say('Copying is blocked here', true); }
  };
  const save = async (title: string) => { try { say(await projects.save(title, host.path, host.state) === 'account' ? 'Saved to your account' : 'Saved in this browser'); } catch (e) { say((e as Error).message, true); } };

  const bar = <div className="flex flex-wrap items-center justify-end gap-x-1 sm:flex-nowrap">
    <h1 className={clsx('mr-auto w-full px-1 font-display font-semibold sm:w-auto sm:truncate', present ? 'text-2xl' : 'text-[21px] sm:text-2xl')}>{host.title}</h1>
    {present && <><Icon n="Pen" I={PenLine} on={pen} f={() => setPen(!pen)} /><Icon n={panel ? 'Hide controls' : 'Show controls'} I={SlidersHorizontal} on={panel} f={() => setPanel(!panel)} /></>}
    {!host.embedded && <>
      <Icon n="Undo" I={Undo2} f={host.undo} off={!host.canUndo} />
      <Icon n="Start over" I={RotateCcw} f={host.reset} hide={!present} />
    </>}
    <Icon n={talking ? 'Stop reading' : 'Read the explanation aloud'} I={talking ? Square : Volume2} f={voice} on={talking} hide={!present} />
    {!host.embedded && !present && <>
      <SaveMenu title={host.title} save={save} />
      {canShareLinks && <Icon n="Copy a link to this figure" I={Link2} f={share} />}
    </>}
    {api && <ExportMenu api={api} name={host.path.slice(1).replace(/\W+/g, '-')} say={say} />}
    <Icon n={present ? 'Leave presentation (Esc)' : 'Present full screen'} I={present ? X : Presentation} f={() => { setPresent(!present); setPen(false); }} />
  </div>;

  const showPanel = !present || panel;
  return <FigureCtx.Provider value={reg}>
    <div className={clsx(present && 'fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--bg)] p-3 sm:p-5 lg:overflow-hidden')}>
      <div className={clsx('grid gap-4', present && 'lg:min-h-0 lg:flex-1', showPanel ? 'lg:grid-cols-[minmax(0,1fr)_330px]' : 'grid-cols-1', !present && 'lg:grid-rows-[auto_1fr]')}>
        <div className="flex flex-col gap-4 lg:min-h-0">
          <section className={clsx('glass flex flex-col p-2.5 sm:p-3.5', present && 'flex-1')}>
            {bar}
            <div className={clsx('relative mt-2 overflow-hidden rounded-2xl', present ? 'min-h-[46vh] flex-1' : tall ? 'h-[62vh] max-h-[720px] min-h-[340px]' : 'h-[52vh] max-h-[620px] min-h-[300px]')}>
              <div className="absolute inset-0">{figure}</div>
              {present && pen && <Ink />}
            </div>
            {player && <div className="mt-2.5">{player}</div>}
            {stats.length > 0 && <div className="mt-3 border-t border-line px-1 pt-3"><Readout items={stats} /></div>}
          </section>
          {!present && below}
        </div>
        {showPanel && <aside className={clsx('glass flex h-fit flex-col gap-4 p-4', !present && 'lg:row-span-2', present && 'lg:max-h-full lg:overflow-y-auto')}>
          {host.presets.length > 0 && !host.embedded && <div className="no-bar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 lg:flex-wrap" role="group" aria-label="Examples">
            {host.presets.map((p) => <button key={p.name} type="button" onClick={() => host.set(p.state)} className="min-h-[36px] shrink-0 cursor-pointer rounded-full border border-line bg-glass px-3 text-[14px] hover:bg-glass2">{p.name}</button>)}
          </div>}
          {controls}
        </aside>}
        {!present && !host.embedded && <section className="glass h-fit p-5 sm:p-6"><Prose className="text-[17px] leading-relaxed">{explain}</Prose>
        <Button className="mt-4" onClick={() => session.openTutor(true)}><MessageCircleQuestion size={18} />Ask the tutor about this</Button></section>}
      </div>
      <AnimatePresence>{note && <motion.div role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={clsx('fixed inset-x-4 bottom-5 z-[70] mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-glass2 px-4 py-3 shadow-xl', note.bad && 'text-bad')}>{note.text}</motion.div>}</AnimatePresence>
    </div>
  </FigureCtx.Provider>;
}

type IconT = typeof X;
function Icon({ n, I, f, on, off, hide }: { n: string; I: IconT; f: () => void; on?: boolean; off?: boolean; hide?: boolean }) {
  return <button type="button" aria-label={n} title={n} disabled={off} aria-pressed={on} onClick={f} className={clsx('h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl transition disabled:opacity-35', on ? 'bg-accent text-onaccent' : 'text-soft hover:bg-glass hover:text-ink', hide ? 'hidden sm:grid' : 'grid')}><I size={19} /></button>;
}

function Popover({ button, children }: { button: (open: boolean, toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', f); document.addEventListener('keydown', f);
    return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', f); };
  }, [open]);
  return <div ref={ref} className="relative">{button(open, () => setOpen(!open))}
    <AnimatePresence>{open && <motion.div initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.13 }} className="absolute right-0 top-12 z-40 w-[270px] origin-top-right rounded-2xl border border-line bg-glass2 p-2 shadow-2xl">{children(() => setOpen(false))}</motion.div>}</AnimatePresence>
  </div>;
}

function SaveMenu({ title, save }: { title: string; save: (t: string) => void }) {
  const [name, setName] = useState('');
  return <Popover button={(o, t) => <Icon n="Save as a project" I={Bookmark} on={o} f={t} />}>{(close) =>
    <form className="flex flex-col gap-2 p-1" onSubmit={(e) => { e.preventDefault(); save(name.trim() || title); setName(''); close(); }}>
      <label className="text-sm font-medium text-soft" htmlFor="project-name">Project name</label>
      <input id="project-name" className="field" placeholder={title} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <Button type="submit" variant="main">Save project</Button>
    </form>}</Popover>;
}

function ExportMenu({ api, name, say }: { api: FigureApi; name: string; say: (t: string, bad?: boolean) => void }) {
  const [busy, setBusy] = useState(false), [tex, setTex] = useState<string | null>(null);
  const run = async (kind: string, make: () => Promise<Blob>) => {
    setBusy(true);
    try { await saveFile(`${name}.${kind}`, await make()); } catch (e) { say((e as Error).message || 'The file was not saved', true); }
    setBusy(false);
  };
  const row = 'flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left hover:bg-glass disabled:opacity-50';
  return <Popover button={(o, t) => <Icon n="Export" I={Download} on={o} f={() => { setTex(null); t(); }} />}>{(close) => tex !== null
    ? <div className="p-1"><p className="mb-1 text-sm text-soft">Compiles with pdfLaTeX</p><textarea readOnly aria-label="LaTeX source" className="field h-44 font-mono !text-[12px]" value={tex} />
      <div className="mt-2 flex gap-2"><Button className="flex-1" variant="main" onClick={async () => { try { await navigator.clipboard.writeText(tex); say('LaTeX copied'); close(); } catch { say('Copying is blocked here. Select the text instead.', true); } }}>Copy</Button><Button className="flex-1" onClick={() => run('tex', async () => new Blob([tex], { type: 'text/plain' }))}>.tex file</Button></div></div>
    : <div role="menu">
      {([['PNG image', 'png', () => api.png(3)], ['SVG vector', 'svg', async () => new Blob([await api.svg()], { type: 'image/svg+xml' })], ['PDF page', 'pdf', () => figureToPdf(api)]] as [string, string, () => Promise<Blob>][]).map(([l, k, f]) => <button key={k} role="menuitem" type="button" disabled={busy} className={row} onClick={async () => { await run(k, f); close(); }}>{l}<span className="text-sm text-soft">.{k}</span></button>)}
      {api.csv && <button role="menuitem" type="button" disabled={busy} className={row} onClick={async () => { await run('csv', async () => new Blob([api.csv!()], { type: 'text/csv' })); close(); }}>Data table<span className="text-sm text-soft">.csv</span></button>}
      {api.latex && <button role="menuitem" type="button" className={row} onClick={() => { try { setTex(api.latex!()); } catch (e) { say((e as Error).message, true); } }}>LaTeX code<span className="text-sm text-soft">.tex</span></button>}
    </div>}</Popover>;
}

/** Freehand pen over the figure, for teaching. Strokes are stored as fractions, so they survive a resize. */
function Ink() {
  const { pal } = useTheme();
  const [strokes, setStrokes] = useState<{ c: string; p: [number, number][] }[]>([]), [color, setColor] = useState(1), live = useRef(false);
  const at = (e: React.PointerEvent): [number, number] => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  return <>
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 z-10 h-full w-full cursor-crosshair touch-none" aria-label="Drawing layer"
      onPointerDown={(e) => { live.current = true; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setStrokes((s) => [...s, { c: pal.series[color], p: [p, p] }]); }}
      onPointerMove={(e) => { if (!live.current) return; const p = at(e); setStrokes((s) => { const l = s[s.length - 1]; return [...s.slice(0, -1), { ...l, p: [...l.p, p] }]; }); }}
      onPointerUp={() => { live.current = false; }} onPointerCancel={() => { live.current = false; }}>
      {strokes.map((s, i) => <polyline key={i} points={s.p.map((q) => q.join()).join(' ')} fill="none" stroke={s.c} strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
    <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-glass2 p-1.5">
      {[0, 1, 2, 3].map((i) => <button key={i} type="button" aria-label={`Pen colour ${i + 1}`} aria-pressed={i === color} onClick={() => setColor(i)} className={clsx('h-8 w-8 cursor-pointer rounded-full border-[3px]', i === color ? 'border-ink' : 'border-transparent')} style={{ background: pal.series[i] }} />)}
      <button type="button" aria-label="Undo stroke" onClick={() => setStrokes((s) => s.slice(0, -1))} className="grid h-9 w-9 cursor-pointer place-items-center text-soft hover:text-ink"><Undo2 size={18} /></button>
      <button type="button" aria-label="Erase all" onClick={() => setStrokes([])} className="grid h-9 w-9 cursor-pointer place-items-center text-soft hover:text-ink"><Eraser size={18} /></button>
    </div>
  </>;
}
