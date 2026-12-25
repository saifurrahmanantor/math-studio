/** Exact algebra from the FastAPI backend (SymPy). */
import { apiUrl } from './platform';
import { normalize } from './math/expr';

export type ComputeOp = 'diff' | 'series' | 'integrate' | 'solve' | 'limit' | 'factor' | 'expand' | 'simplify';
export const computeEnabled = apiUrl !== '';

export async function compute(req: { op: ComputeOp; expr: string; at?: number; order?: number }): Promise<{ tex: string; text: string }> {
  const r = await fetch(`${apiUrl}/api/compute`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...req, expr: normalize(req.expr) }), signal: AbortSignal.timeout(20_000) })
    .catch(() => { throw new Error('The algebra server did not answer'); });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(typeof j?.detail === 'string' ? j.detail : `The algebra server reported error ${r.status}`);
  return j;
}
