import type { FC } from 'react';
import type { Limits } from '@/lib/state';

export interface ToolProps<S> { s: S; set: (patch: Partial<S>) => void }
export interface ToolDef<S> {
  defaults: S;
  View: FC<ToolProps<S>>;
  presets?: { name: string; state: Partial<S> }[];
  /** Hard bounds for numbers that decide how much work is done, applied to shared links too. */
  limits?: Limits;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTool = ToolDef<any>;
/** Identity helper that infers the state type from `defaults`. */
export const defineTool = <S,>(d: ToolDef<S>): ToolDef<S> => d;
