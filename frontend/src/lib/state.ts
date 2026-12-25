/** Tool state: validation, URL encoding and the project store. */
import { cloudEnabled, supabase } from './supabase';

export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
export type Limits = Record<string, [number, number]>;

/** Keep only values whose shape matches the defaults, so an old or edited link can never crash a tool. */
export function sanitize<T>(defaults: T, incoming: unknown, limits: Limits = {}, key = ''): T {
  if (Array.isArray(defaults)) {
    if (!Array.isArray(incoming)) return defaults;
    const tpl = defaults[0];
    return incoming.slice(0, 400).map((v, i) => sanitize(defaults[i] ?? tpl, v, limits, key)) as T;
  }
  if (defaults !== null && typeof defaults === 'object') {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return defaults;
    const out: Record<string, unknown> = {};
    for (const [k, d] of Object.entries(defaults)) out[k] = Object.hasOwn(incoming, k) ? sanitize(d, (incoming as Record<string, unknown>)[k], limits, k) : d;
    return out as T;
  }
  if (typeof incoming !== typeof defaults) return defaults;
  if (typeof incoming === 'number') {
    if (!Number.isFinite(incoming)) return defaults;
    const l = limits[key];
    return (l ? Math.min(l[1], Math.max(l[0], incoming)) : incoming) as T;
  }
  return (typeof incoming === 'string' ? incoming.slice(0, 20_000) : incoming) as T;
}

export function encodeState(s: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeState(t: string): unknown {
  try {
    const bin = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

/** localStorage that never throws (private mode, sandboxed frames, full quota). */
export const local = {
  get<T>(k: string): T | null { try { const v = localStorage.getItem(`mvs:${k}`); return v ? (JSON.parse(v) as T) : null; } catch { return null; } },
  set(k: string, v: unknown): boolean { try { localStorage.setItem(`mvs:${k}`, JSON.stringify(v)); return true; } catch { return false; } },
  del(k: string): void { try { localStorage.removeItem(`mvs:${k}`); } catch { /* unavailable */ } },
};

export interface Project { id: string; title: string; path: string; state: Json; updated_at: string; cloud: boolean }

async function user() {
  const c = await supabase();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session ? { c, id: data.session.user.id } : null;
}

export const projects = {
  async list(): Promise<Project[]> {
    const mine = (local.get<Project[]>('projects') ?? []).map((p) => ({ ...p, cloud: false }));
    const u = await user();
    if (!u) return mine;
    const { data, error } = await u.c.from('projects').select('id,title,path,state,updated_at').order('updated_at', { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return [...data.map((p) => ({ ...p, cloud: true }) as Project), ...mine];
  },
  /** Returns where the project went. */
  async save(title: string, path: string, state: Json): Promise<'account' | 'browser'> {
    const u = await user();
    if (u) {
      const { error } = await u.c.from('projects').insert({ owner: u.id, title, path, state });
      if (error) throw new Error(error.message);
      return 'account';
    }
    const all = local.get<Project[]>('projects') ?? [];
    const ok = local.set('projects', [{ id: crypto.randomUUID(), title, path, state, updated_at: new Date().toISOString(), cloud: false }, ...all]);
    if (!ok) throw new Error('This browser is not allowing the app to store data');
    return 'browser';
  },
  async rename(p: Project, title: string): Promise<void> {
    const u = p.cloud ? await user() : null;
    if (u) { const { error } = await u.c.from('projects').update({ title }).eq('id', p.id); if (error) throw new Error(error.message); return; }
    local.set('projects', (local.get<Project[]>('projects') ?? []).map((q) => (q.id === p.id ? { ...q, title } : q)));
  },
  async remove(p: Project): Promise<void> {
    const u = p.cloud ? await user() : null;
    if (u) { const { error } = await u.c.from('projects').delete().eq('id', p.id); if (error) throw new Error(error.message); return; }
    local.set('projects', (local.get<Project[]>('projects') ?? []).filter((q) => q.id !== p.id));
  },
  /** Hand a stored state to the tool page that is about to open. */
  stage(path: string, state: Json): void { local.set(`last:${path}`, state); },
  cloudEnabled,
};
