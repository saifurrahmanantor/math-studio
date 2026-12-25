'use client';
import katex from 'katex';
import { Fragment, memo, useMemo, type ReactNode } from 'react';

/** KaTeX output is generated, escaped markup; `trust` stays off so \href and raw HTML are refused. */
export const Tex = memo(function Tex({ children, block = false }: { children: string; block?: boolean }) {
  const html = useMemo(() => katex.renderToString(children, { displayMode: block, throwOnError: false, strict: 'ignore' }), [children, block]);
  return block ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <span dangerouslySetInnerHTML={{ __html: html }} />;
});

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\$[^$\n]+\$|\\\([\s\S]+?\\\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0, k = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={k++}>{inline(t.slice(2, -2))}</strong>);
    else if (t.startsWith('$')) out.push(<Tex key={k++}>{t.slice(1, -1)}</Tex>);
    else if (t.startsWith('\\(')) out.push(<Tex key={k++}>{t.slice(2, -2)}</Tex>);
    else if (t.startsWith('`')) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{inline(t.slice(1, -1))}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** A small Markdown + TeX renderer that builds React elements, so untrusted text is never parsed as HTML. */
export const Prose = memo(function Prose({ children, className = '' }: { children: string; className?: string }) {
  const blocks = useMemo(() => {
    const src = children.replace(/\\\[([\s\S]+?)\\\]/g, (_, t: string) => `\n\n$$${t}$$\n\n`);
    const parts = src.split(/(\$\$[\s\S]+?\$\$|```[\s\S]*?(?:```|$))/g);
    return parts.map((p, i): ReactNode => {
      if (p.startsWith('$$') && p.endsWith('$$') && p.length > 4) return <Tex key={i} block>{p.slice(2, -2)}</Tex>;
      if (p.startsWith('```')) return <pre key={i}>{p.replace(/^```\w*\n?/, '').replace(/```$/, '')}</pre>;
      const rows: ReactNode[] = [];
      let list: { ord: boolean; items: string[]; start: number } | null = null, para: string[] = [];
      const flush = () => {
        if (para.length) rows.push(<p key={rows.length}>{inline(para.join(' '))}</p>);
        if (list) { const li = list.items.map((t, j) => <li key={j}>{inline(t)}</li>); rows.push(list.ord ? <ol key={rows.length} start={list.start}>{li}</ol> : <ul key={rows.length}>{li}</ul>); }
        para = []; list = null;
      };
      for (const line of p.split('\n')) {
        const h = line.match(/^#{1,6}\s+(.*)/), ul = line.match(/^\s*[-*•]\s+(.*)/), ol = line.match(/^\s*(\d+)[.)]\s+(.*)/);
        if (!line.trim()) flush();
        else if (h) { flush(); rows.push(<h3 key={rows.length}>{inline(h[1])}</h3>); }
        else if (ul || ol) {
          const ord = !!ol;
          if (para.length || !list || (list as { ord: boolean }).ord !== ord) { flush(); list = { ord, items: [], start: ol ? +ol[1] : 1 }; }
          (list as { items: string[] }).items.push(ul ? ul[1] : ol![2]);
        } else if (list) (list as { items: string[] }).items[(list as { items: string[] }).items.length - 1] += ` ${line.trim()}`;
        else para.push(line);
      }
      flush();
      return <Fragment key={i}>{rows}</Fragment>;
    });
  }, [children]);
  return <div className={`prose-math ${className}`}>{blocks}</div>;
});

/** Turn explanation text into something a voice can read. */
export function speakable(md: string): string {
  const words: [RegExp, string][] = [
    [/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 over $2 '], [/\\sqrt\{([^{}]*)\}/g, ' the square root of $1 '], [/\\int/g, ' the integral of '], [/\\sum/g, ' the sum of '],
    [/\^\{?2\}?(?![0-9])/g, ' squared '], [/\^\{?3\}?(?![0-9])/g, ' cubed '], [/\^\{([^{}]*)\}/g, ' to the power $1 '], [/\^(\w)/g, ' to the power $1 '], [/_\{([^{}]*)\}/g, ' sub $1 '], [/_(\w)/g, ' sub $1 '],
    [/\\(cdot|times)/g, ' times '], [/\\approx/g, ' is approximately '], [/\\(le|leq)\b/g, ' is at most '], [/\\(ge|geq)\b/g, ' is at least '], [/\\(ne|neq)\b/g, ' is not equal to '], [/\\to/g, ' tends to '], [/\\infty/g, ' infinity '], [/\\pm/g, ' plus or minus '],
    [/=/g, ' equals '], [/([\w)])'/g, '$1 prime '], [/(\s|^)-(?=\s|\w)/g, ' minus '], [/\+/g, ' plus '], [/\\[,;!:]/g, ' '], [/\\(left|right|text|mathbf|quad|operatorname|vec|hat)/g, ' '], [/\\([a-zA-Z]+)/g, ' $1 '], [/[{}\\&]/g, ' '],
  ];
  const math = (t: string) => words.reduce((s, [r, w]) => s.replace(r, w), t);
  return md.replace(/\$\$([\s\S]+?)\$\$/g, (_, t: string) => ` ${math(t)}. `).replace(/\$([^$]+)\$/g, (_, t: string) => ` ${math(t)} `).replace(/[#*`]/g, '').replace(/\s+/g, ' ').replace(/ ([.,;:])/g, '$1').trim();
}
