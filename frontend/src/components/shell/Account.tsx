'use client';
import { useEffect, useState } from 'react';
import { cloudEnabled, supabase } from '@/lib/supabase';
import { Button } from '../ui/controls';

/** Email-link sign in. Renders a plain note when no Supabase project is configured. */
export function Account({ onChange }: { onChange?: () => void }) {
  const [email, setEmail] = useState(''), [who, setWho] = useState<string | null>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = () => {};
    supabase()?.then((c) => {
      c.auth.getSession().then(({ data }) => setWho(data.session?.user.email ?? null));
      const { data } = c.auth.onAuthStateChange((_e, s) => { setWho(s?.user.email ?? null); setTimeout(() => onChange?.(), 0); });
      off = () => data.subscription.unsubscribe();
    });
    return () => off();
  }, [onChange]);
  if (!cloudEnabled) return <p className="glass p-4 text-[15px] text-soft">Projects are kept in this browser, on this device. Clearing the browser's data removes them. Accounts are not available on this site yet.</p>;
  if (who) return <div className="glass flex flex-wrap items-center gap-3 p-4"><span className="mr-auto">Signed in as {who}</span><Button onClick={async () => { await (await supabase())!.auth.signOut(); }}>Sign out</Button></div>;
  return <form className="glass flex flex-wrap items-center gap-3 p-4" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true);
    const { error } = await (await supabase())!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split('#')[0] } });
    setMsg(error ? error.message : 'Check your email for the sign-in link.'); setBusy(false);
  }}><label htmlFor="email" className="w-full text-[15px] text-soft sm:w-auto sm:flex-1">Sign in to keep projects in your account</label><input id="email" type="email" required autoComplete="email" placeholder="you@example.com" className="field sm:!w-64" value={email} onChange={(e) => setEmail(e.target.value)} /><Button type="submit" variant="main" disabled={busy}>Send link</Button>{msg && <p role="status" className="w-full text-[15px]">{msg}</p>}</form>;
}
