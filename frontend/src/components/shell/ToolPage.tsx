'use client';
import { ToolTabs } from './Shell';
import { ToolHost } from './ToolHost';
export function ToolPage({ moduleId, toolId }: { moduleId: string; toolId: string }) {
  return <><ToolTabs moduleId={moduleId} toolId={toolId} /><ToolHost moduleId={moduleId} toolId={toolId} /></>;
}
