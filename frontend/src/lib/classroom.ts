/**
 * Live classroom: the teacher's current figure is mirrored to everyone who joins with the code.
 * With Supabase the figure is stored in class_sessions (only its owner can write) and students poll
 * a function that needs the code. Without it, tabs of the same browser are linked by BroadcastChannel.
 */
import type { Json } from './state';
import { cloudEnabled, supabase } from './supabase';

export interface Live { path: string; state: Json; open: boolean }
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b % ALPHABET.length]).join('');

export async function startClass(code: string): Promise<{ push: (l: Live) => void; end: () => void }> {
  if (!cloudEnabled) {
    const ch = new BroadcastChannel(`mvs-class-${code}`); let last: Live | null = null;
    ch.onmessage = (e) => { if (e.data === 'hello' && last) ch.postMessage(last); };
    return { push: (l) => { last = l; ch.postMessage(l); }, end: () => { if (last) ch.postMessage({ ...last, open: false }); ch.close(); } };
  }
  const c = (await supabase())!, { data } = await c.auth.getSession();
  if (!data.session) throw new Error('Sign in first. Only a signed-in teacher can open a class.');
  const { error } = await c.from('class_sessions').insert({ code, owner: data.session.user.id });
  if (error) throw new Error(error.message);
  let timer: ReturnType<typeof setTimeout> | undefined, next: Live | null = null;
  return {
    // At most two writes a second, always ending with the newest state.
    push: (l) => { next = l; timer ??= setTimeout(async () => { timer = undefined; const n = next!; await c.from('class_sessions').update({ path: n.path, state: n.state, updated_at: new Date().toISOString() }).eq('code', code); }, 500); },
    end: () => { clearTimeout(timer); c.from('class_sessions').delete().eq('code', code).then(() => {}); },
  };
}

export function joinClass(code: string, on: (l: Live) => void, fail: (message: string) => void): () => void {
  if (!cloudEnabled) {
    const ch = new BroadcastChannel(`mvs-class-${code}`); let heard = false;
    ch.onmessage = (e) => { if (e.data && typeof e.data === 'object') { heard = true; on(e.data as Live); } };
    ch.postMessage('hello');
    const t = setTimeout(() => { if (!heard) fail('No open class with this code was found in this browser.'); }, 1500);
    return () => { clearTimeout(t); ch.close(); };
  }
  let live = true, seen = '';
  const loop = async () => {
    const c = (await supabase())!, { data, error } = await c.rpc('get_class', { class_code: code }), row = Array.isArray(data) ? data[0] : data;
    if (!live) return;
    if (error) fail(error.message); else if (!row) fail('No open class has this code. It may have ended.');
    else if (row.path && row.updated_at !== seen) { seen = row.updated_at; on({ path: row.path, state: row.state, open: true }); }
    setTimeout(() => { if (live) loop(); }, document.hidden ? 8000 : 2000);
  };
  loop();
  return () => { live = false; };
}
