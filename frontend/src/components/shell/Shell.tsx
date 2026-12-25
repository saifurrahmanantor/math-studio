'use client';
import clsx from 'clsx';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { BookOpen, FolderOpen, Menu, MessageCircleQuestion, Moon, Sun, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, usePath } from '@/lib/nav';
import { session, useTutorOpen } from '@/lib/session';
import { ThemeProvider, useTheme } from '@/lib/theme';
import { MODULES, toolPath } from '@/modules/registry';
import { Tutor } from '../tutor/Tutor';

const PLACES = [['/lessons', 'Lessons', BookOpen], ['/classroom', 'Classroom', Users], ['/projects', 'Saved projects', FolderOpen]] as const;

export function Shell({ children }: { children: ReactNode }) {
  return <ThemeProvider><MotionConfig reducedMotion="user"><Frame>{children}</Frame></MotionConfig></ThemeProvider>;
}

function Frame({ children }: { children: ReactNode }) {
  const path = usePath(), { mode, toggle } = useTheme(), tutor = useTutorOpen();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); scrollTo(0, 0); }, [path]);
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [open]);
  const ghost = 'grid h-11 w-11 cursor-pointer place-items-center rounded-xl text-soft hover:bg-glass hover:text-ink';
  return <>
    <div className="fields" />
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-onaccent">Skip to content</a>
    <header className="sticky top-0 z-30 mx-auto flex max-w-[1500px] items-center gap-1 px-3 py-2.5 sm:px-5 lg:hidden">
      <div className="glass flex w-full items-center gap-1 !rounded-2xl p-1">
        <button type="button" className={ghost} aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={21} /></button>
        <Link href="/" className="mr-auto font-display text-[15px] font-semibold leading-tight min-[430px]:text-[17px]">Mathematical Visualization Studio</Link>
        <button type="button" className={ghost} aria-label="Open the tutor" onClick={() => session.openTutor(true)}><MessageCircleQuestion size={20} /></button>
      </div>
    </header>
    <div className="mx-auto flex max-w-[1500px] gap-5 px-3 pb-10 sm:px-5 lg:pt-5">
      <aside className="sticky top-5 hidden h-[calc(100dvh-40px)] w-[250px] shrink-0 lg:block"><Nav path={path} footer={<>
        <button type="button" onClick={() => session.openTutor(!tutor)} className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-3 font-medium text-onaccent"><MessageCircleQuestion size={18} />Tutor</button>
        <button type="button" className={ghost} onClick={toggle} aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{mode === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button></>} /></aside>
      <motion.main id="main" key={path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="flex-1">{children}</motion.main>
    </div>
    <AnimatePresence>{open && <motion.div key="nav" className="fixed inset-0 z-50 bg-black/45 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
      <motion.div role="dialog" aria-label="Menu" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', stiffness: 420, damping: 40 }} onClick={(e) => e.stopPropagation()} className="h-full w-[290px] p-2"><Nav solid path={path} footer={<>
        <button type="button" onClick={toggle} className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line px-3">{mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}{mode === 'dark' ? 'Light mode' : 'Dark mode'}</button>
        <button type="button" className={ghost} aria-label="Close menu" onClick={() => setOpen(false)}><X size={20} /></button></>} /></motion.div></motion.div>}</AnimatePresence>
    <Tutor open={tutor} />
  </>;
}

function Nav({ path, footer, solid }: { path: string; footer: ReactNode; solid?: boolean }) {
  const here = path.split('/')[1];
  const item = (on: boolean) => clsx('flex min-h-[38px] items-center gap-2.5 rounded-xl px-3 text-[15px]', on ? 'bg-glass2 font-semibold' : 'text-soft hover:bg-glass hover:text-ink');
  return <nav aria-label="Main" className={clsx('glass flex h-full flex-col p-2.5', solid && 'glass-solid')}>
    <Link href="/" className="px-3 pb-3 pt-2 font-display text-[21px] font-semibold leading-[1.1]">Mathematical Visualization Studio</Link>
    <div className="scroll flex-1 overflow-y-auto">
      <ul className="flex flex-col gap-0.5">{MODULES.map((m) => <li key={m.id}>
        <Link href={toolPath(m.id, m.tools[0].id)} className={item(here === m.id)} aria-current={here === m.id ? 'true' : undefined}>{m.title}</Link>
        {here === m.id && <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="ml-3 overflow-hidden border-l border-line pl-2">{m.tools.map((t) => { const on = path === toolPath(m.id, t.id); return <li key={t.id}><Link href={toolPath(m.id, t.id)} aria-current={on ? 'page' : undefined} className={clsx('block rounded-lg px-2.5 py-1.5 text-[14px] leading-snug', on ? 'font-semibold text-accent' : 'text-soft hover:text-ink')}>{t.title}</Link></li>; })}</motion.ul>}
      </li>)}</ul>
      <ul className="mt-2 flex flex-col gap-0.5 border-t border-line pt-2">{PLACES.map(([h, n, I]) => <li key={h}><Link href={h} aria-current={path === h ? 'page' : undefined} className={item(path.startsWith(h))}><I size={17} />{n}</Link></li>)}</ul>
    </div>
    <div className="mt-2 flex items-center gap-1.5 border-t border-line pt-2.5">{footer}</div>
  </nav>;
}

/** The row of sibling tools above a tool. On phones it scrolls sideways. */
export function ToolTabs({ moduleId, toolId }: { moduleId: string; toolId: string }) {
  const m = MODULES.find((q) => q.id === moduleId)!, nav = useRef<HTMLElement>(null);
  useEffect(() => { const n = nav.current, a = n?.querySelector<HTMLElement>('[aria-current]'); if (n && a) n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.clientWidth) / 2; }, [toolId]);
  return <nav ref={nav} aria-label={`${m.title} tools`} className="no-bar mb-3 flex gap-1.5 overflow-x-auto lg:hidden">{m.tools.map((t) => <Link key={t.id} href={toolPath(m.id, t.id)} aria-current={t.id === toolId ? 'page' : undefined} className={clsx('flex min-h-[38px] shrink-0 items-center rounded-full border px-3.5 text-[14px]', t.id === toolId ? 'border-transparent bg-accent font-medium text-onaccent' : 'border-line bg-glass text-soft')}>{t.title}</Link>)}</nav>;
}
