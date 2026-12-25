/**
 * Everything that depends on where the app runs: file downloads, speech and the AI transport.
 * The preview bundle replaces this file with scripts/preview/platform.ts.
 */
export interface ChatMessage { role: 'user' | 'assistant'; content: string }
export interface TutorRequest { mode: string; messages: ChatMessage[]; context: string; signal?: AbortSignal; onText: (full: string) => void }

/** Address prefix of the site, such as /math-studio. Empty at a domain's root. */
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';

export const canShareLinks = true;
export const apiUrl = API;

export async function saveFile(name: string, blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

let speakingToken = 0;
/** Speak text aloud. Resolves when finished or stopped. */
export async function speak(text: string): Promise<void> {
  if (!('speechSynthesis' in window)) throw new Error('This browser has no speech voices');
  speechSynthesis.cancel();
  const token = ++speakingToken;
  // Chrome cuts long utterances, so read sentence by sentence.
  for (const part of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    if (token !== speakingToken) return;
    await new Promise<void>((done) => {
      const u = new SpeechSynthesisUtterance(part.trim());
      u.lang = 'en-US';
      u.rate = 0.95;
      u.onend = u.onerror = () => done();
      speechSynthesis.speak(u);
    });
  }
}
export function stopSpeaking(): void {
  speakingToken++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/** Name of the AI service behind the tutor, or null when none is set up. */
export async function tutorProvider(): Promise<string | null> {
  if (!API) return null;
  try {
    const r = await fetch(`${API}/health`, { signal: AbortSignal.timeout(6000) });
    return r.ok && (await r.json()).tutor ? 'OpenAI' : null;
  } catch {
    return null;
  }
}

/** Stream an answer from the FastAPI backend, which holds the OpenAI key. */
export async function askTutor(req: TutorRequest): Promise<string> {
  const { accessToken } = await import('./supabase');
  const token = await accessToken();
  const res = await fetch(`${API}/api/tutor`, {
    method: 'POST',
    signal: req.signal,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ mode: req.mode, messages: req.messages, context: req.context }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.json().then((j) => j.detail).catch(() => null);
    throw new Error(typeof detail === 'string' ? detail : `The tutor could not answer (error ${res.status})`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '', full = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return full;
    buf += value;
    const events = buf.split('\n\n');
    buf = events.pop() ?? '';
    for (const ev of events) {
      const data = ev.split('\n').find((l) => l.startsWith('data: '))?.slice(6);
      if (!data) continue;
      const msg = JSON.parse(data) as { delta?: string; error?: string };
      if (msg.error) throw new Error(msg.error);
      if (msg.delta) req.onText((full += msg.delta));
    }
  }
}
