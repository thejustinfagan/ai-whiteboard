'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Download, LoaderCircle, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { MODE_LABELS, type Mode } from '@/lib/modes';

interface Props {
  mode: Mode;
  markdown: string;
  generating: boolean;
  error: string;
  onClose: () => void;
  onRegenerate: () => void;
}

export default function ResultPanel({ mode, markdown, generating, error, onClose, onRegenerate }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    let ok = false;
    try {
      // Only available on https:// or localhost.
      await navigator.clipboard.writeText(markdown);
      ok = true;
    } catch {
      // Fallback for plain http:// on the local network (e.g. http://mac-mini.local:3000).
      const area = document.createElement('textarea');
      area.value = markdown;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
    }
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2000);
  }

  function download() {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-whiteboard-${mode}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const hasContent = markdown.trim().length > 0;
  const btn =
    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-gray-200 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-400';

  return (
    <section
      aria-label={`${MODE_LABELS[mode].title} result`}
      aria-busy={generating}
      className="flex h-full flex-col bg-gray-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-700 px-4 py-2">
        <h2 className="text-lg font-semibold text-white">{MODE_LABELS[mode].title}</h2>
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" className={btn} onClick={copy} disabled={!hasContent || generating}>
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" className={btn} onClick={download} disabled={!hasContent || generating}>
            <Download className="h-4 w-4" aria-hidden />
            Download .md
          </button>
          <button type="button" className={btn} onClick={onRegenerate} disabled={generating}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            Regenerate
          </button>
          <button type="button" className={btn} onClick={onClose} aria-label="Close result panel">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {error && (
          <div role="alert" className="mb-4 flex gap-2 rounded-md border border-red-700 bg-red-950/60 p-3 text-sm text-red-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </div>
        )}

        {generating && !hasContent && (
          <p className="flex items-center gap-2 text-gray-400">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
            Reading your sketch… this can take up to a minute.
          </p>
        )}

        {hasContent && (
          <article className="prose prose-invert prose-sm max-w-none prose-headings:text-white prose-table:text-sm">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
          </article>
        )}
      </div>
    </section>
  );
}
