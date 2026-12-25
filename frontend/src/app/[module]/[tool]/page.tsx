import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ToolPage } from '@/components/shell/ToolPage';
import { MODULES, findTool } from '@/modules/registry';

type Props = { params: Promise<{ module: string; tool: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => MODULES.flatMap((m) => m.tools.map((t) => ({ module: m.id, tool: t.id })));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params, f = findTool(p.module, p.tool);
  return f ? { title: f.tool.title, description: f.tool.about } : {};
}
export default async function Page({ params }: Props) {
  const p = await params;
  if (!findTool(p.module, p.tool)) notFound();
  return <ToolPage moduleId={p.module} toolId={p.tool} />;
}
