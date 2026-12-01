'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types/types';
import {
  BookOpen,
  FileText,
  LayoutTemplate,
  Lock,
  Sparkles,
  Square,
  TriangleAlert,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import ResultPanel from '@/components/ResultPanel';
import { MODES, MODE_LABELS, isMode, type Mode } from '@/lib/modes';
import { expandSelection, toSceneElement } from '@/lib/scene';
import { STORAGE_KEYS, loadJSON, removeKey, saveJSON } from '@/lib/storage';

const Excalidraw = dynamic(() => import('@excalidraw/excalidraw').then((mod) => mod.Excalidraw), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-gray-400">Loading canvas…</div>,
});

const MODE_ICONS: Record<Mode, LucideIcon> = {
  spec: FileText,
  wireframe: LayoutTemplate,
  diagram: Workflow,
  story: BookOpen,
};

interface HealthInfo {
  provider: string;
  model: string;
  configured: boolean;
  accessCodeRequired: boolean;
  image: { maxDimension: number; mimeType: 'image/png' | 'image/jpeg' };
}

interface SavedScene {
  elements: unknown[];
  appState: { viewBackgroundColor?: string };
  files?: Record<string, unknown>;
}

interface SavedResult {
  mode: Mode;
  markdown: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Could not read the exported image.'));
    reader.readAsDataURL(blob);
  });
}

export default function AIWhiteboard() {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [mode, setMode] = useState<Mode>('spec');
  const [resultMode, setResultMode] = useState<Mode>('spec');
  const [markdown, setMarkdown] = useState('');
  const [error, setError] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');
  const [instructions, setInstructions] = useState('');
  const [selectionOnly, setSelectionOnly] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [accessCode, setAccessCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [initialData, setInitialData] = useState<SavedScene | null | undefined>(undefined);

  const abortRef = useRef<AbortController | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- Load saved state + server info once ----
  useEffect(() => {
    setInitialData(loadJSON<SavedScene>(STORAGE_KEYS.scene));
    const saved = loadJSON<SavedResult>(STORAGE_KEYS.result);
    if (saved && isMode(saved.mode) && saved.markdown) {
      setResultMode(saved.mode);
      setMode(saved.mode);
      setMarkdown(saved.markdown);
    }
    setInstructions(loadJSON<string>(STORAGE_KEYS.instructions) ?? '');
    const code = loadJSON<string>(STORAGE_KEYS.accessCode) ?? '';
    setAccessCode(code);

    fetch('/api/health')
      .then((r) => r.json())
      .then((info: HealthInfo) => {
        setHealth(info);
        if (info.accessCodeRequired && !code) setNeedsCode(true);
      })
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    saveJSON(STORAGE_KEYS.instructions, instructions);
  }, [instructions]);

  // ---- Autosave the drawing (debounced) ----
  const pendingSave = useRef<(() => void) | null>(null);

  const flushSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    pendingSave.current?.();
    pendingSave.current = null;
  }, []);

  const handleChange = useCallback((elements: readonly any[], appState: any, files: any) => {
    const selected = Object.keys(appState?.selectedElementIds ?? {}).length;
    setSelectedCount((prev) => (prev === selected ? prev : selected));
    pendingSave.current = () => {
      const live = elements.filter((el) => !el.isDeleted);
      const scene: SavedScene = { elements: live, appState: { viewBackgroundColor: appState?.viewBackgroundColor } };
      // Images can be large; keep them if they fit, otherwise save shapes only.
      if (!saveJSON(STORAGE_KEYS.scene, { ...scene, files })) saveJSON(STORAGE_KEYS.scene, scene);
    };
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushSave, 500);
  }, [flushSave]);

  // Save immediately if the tab is closed, reloaded or hidden.
  useEffect(() => {
    const onHide = () => flushSave();
    const onVisibility = () => document.visibilityState === 'hidden' && flushSave();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushSave]);

  useEffect(() => {
    if (selectedCount === 0 && selectionOnly) setSelectionOnly(false);
  }, [selectedCount, selectionOnly]);

  // ---- Generate ----
  const generate = useCallback(async () => {
    if (!api || generating) return;
    setError('');

    if (health && !health.configured) {
      setPanelOpen(true);
      setError(`AI is not set up on the server yet (${health.provider} API key missing). See README → Setup.`);
      return;
    }
    if (needsCode && !accessCode) {
      setError('');
      document.getElementById('access-code')?.focus();
      return;
    }

    const all = api.getSceneElements();
    const appState = api.getAppState();
    const selectedIds = new Set(Object.keys(appState.selectedElementIds ?? {}));
    const elements = selectionOnly && selectedIds.size ? expandSelection(all, selectedIds) : all;

    if (elements.length === 0) {
      setPanelOpen(true);
      setMarkdown('');
      setError('The canvas is empty. Draw some boxes, arrows or text first.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);
    setPanelOpen(true);
    setResultMode(mode);
    setMarkdown('');
    setStatus(`Generating ${MODE_LABELS[mode].title}…`);

    let text = '';
    try {
      const { exportToBlob } = await import('@excalidraw/excalidraw');
      const imagePrefs = health?.image ?? { maxDimension: 1568, mimeType: 'image/png' as const };
      const blob = await exportToBlob({
        elements,
        appState: { ...appState, exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: '#ffffff' },
        files: api.getFiles(),
        mimeType: imagePrefs.mimeType,
        quality: 0.85,
        maxWidthOrHeight: imagePrefs.maxDimension,
        exportPadding: 20,
      });
      const image = await blobToBase64(blob);

      const res = await fetch('/api/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(accessCode ? { 'x-access-code': accessCode } : {}) },
        body: JSON.stringify({
          image,
          imageType: imagePrefs.mimeType,
          mode,
          instructions,
          elements: elements.map(toSceneElement),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          removeKey(STORAGE_KEYS.accessCode);
          setAccessCode('');
          setNeedsCode(true);
        }
        throw new Error(data.error || `Request failed (${res.status}).`);
      }
      if (!res.body) throw new Error('The server returned an empty response.');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        setMarkdown(text);
      }
      text += decoder.decode();
      setMarkdown(text);
      if (!text.trim()) throw new Error('The AI returned an empty response. Try again or add labels to your sketch.');
      saveJSON(STORAGE_KEYS.result, { mode, markdown: text } satisfies SavedResult);
      setStatus(`${MODE_LABELS[mode].title} ready.`);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setStatus('Generation stopped.');
        if (text) saveJSON(STORAGE_KEYS.result, { mode, markdown: text } satisfies SavedResult);
      } else {
        const message = err instanceof TypeError ? 'Network error — check your connection and try again.' : (err as Error).message;
        setError(message);
        setStatus(`Error: ${message}`);
      }
    } finally {
      abortRef.current = null;
      setGenerating(false);
    }
  }, [api, generating, health, needsCode, accessCode, selectionOnly, mode, instructions]);

  function stop() {
    abortRef.current?.abort();
  }

  // Ctrl/Cmd + Enter = Generate
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        generate();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [generate]);

  function saveAccessCode(e: React.FormEvent) {
    e.preventDefault();
    const code = accessCode.trim();
    if (!code) return;
    saveJSON(STORAGE_KEYS.accessCode, code);
    setAccessCode(code);
    setNeedsCode(false);
    setError('');
  }

  const showPanel = panelOpen && (generating || markdown || error);

  return (
    <div className="flex h-dvh flex-col bg-gray-900">
      {/* Screen-reader announcements (status only, not the streamed text) */}
      <div role="status" aria-live="polite" className="sr-only">
        {status}
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-700 bg-gray-800 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Sparkles className="h-6 w-6 shrink-0 text-purple-400" aria-hidden />
          <h1 className="text-xl font-bold text-white">AI Whiteboard</h1>
          <span className="hidden text-sm text-gray-400 lg:inline">Draw → AI reads it → get specs, wireframes, diagrams or stories</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Output type" className="flex flex-wrap gap-1.5">
            {MODES.map((m) => {
              const Icon = MODE_ICONS[m];
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  aria-pressed={active}
                  title={MODE_LABELS[m].hint}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-400 ${
                    active ? 'bg-purple-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {MODE_LABELS[m].button}
                </button>
              );
            })}
          </div>

          <label
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm ${selectedCount ? 'text-gray-200' : 'text-gray-500'}`}
            title="Only send the shapes you have selected on the canvas"
          >
            <input
              type="checkbox"
              className="accent-purple-500"
              checked={selectionOnly}
              disabled={selectedCount === 0}
              onChange={(e) => setSelectionOnly(e.target.checked)}
            />
            Selection only{selectedCount ? ` (${selectedCount})` : ''}
          </label>

          {!showPanel && markdown && (
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              className="rounded-lg bg-gray-700 px-3 py-2 text-sm text-gray-200 hover:bg-gray-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-400"
            >
              Show last result
            </button>
          )}

          {generating ? (
            <button
              type="button"
              onClick={stop}
              className="inline-flex items-center gap-2 rounded-lg bg-gray-600 px-5 py-2 font-medium text-white hover:bg-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-400"
            >
              <Square className="h-4 w-4" aria-hidden />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={generate}
              disabled={!api}
              title="Ctrl/Cmd + Enter"
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-2 font-medium text-white transition-all hover:from-purple-700 hover:to-pink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              Generate {MODE_LABELS[mode].button}
            </button>
          )}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2">
          <label htmlFor="instructions" className="sr-only">
            Extra context for the AI (optional)
          </label>
          <input
            id="instructions"
            type="text"
            maxLength={2000}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Optional context for the AI, e.g. “mobile app for nurses, must work offline”"
            className="min-w-0 flex-1 rounded-md border border-gray-600 bg-gray-900 px-3 py-1.5 text-sm text-gray-100 placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
          />

          {needsCode && (
            <form onSubmit={saveAccessCode} className="flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-yellow-400" aria-hidden />
              <label htmlFor="access-code" className="sr-only">
                Access code
              </label>
              <input
                id="access-code"
                type="password"
                autoComplete="off"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Access code"
                className="w-36 rounded-md border border-yellow-600 bg-gray-900 px-3 py-1.5 text-sm text-gray-100 focus:outline-none"
              />
              <button type="submit" className="rounded-md bg-yellow-600 px-3 py-1.5 text-sm font-medium text-black hover:bg-yellow-500">
                Unlock
              </button>
            </form>
          )}
        </div>

        {health && !health.configured && (
          <p role="alert" className="flex w-full items-center gap-2 text-sm text-yellow-300">
            <TriangleAlert className="h-4 w-4" aria-hidden />
            AI is not set up yet: add the {health.provider === 'nvidia' ? 'NVIDIA_API_KEY' : 'ANTHROPIC_API_KEY'} on the server (see README).
          </p>
        )}
      </header>

      <main className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className={`${showPanel ? 'h-1/2 md:h-auto md:w-1/2' : 'h-full w-full'} min-h-0 transition-all`}>
          {initialData !== undefined && (
            <Excalidraw
              excalidrawAPI={(instance) => setApi(instance)}
              initialData={(initialData as any) ?? undefined}
              onChange={handleChange}
              theme="dark"
            />
          )}
        </div>

        {showPanel && (
          <div className="h-1/2 min-h-0 border-t border-gray-700 md:h-auto md:w-1/2 md:border-l md:border-t-0">
            <ResultPanel
              mode={resultMode}
              markdown={markdown}
              generating={generating}
              error={error}
              onClose={() => setPanelOpen(false)}
              onRegenerate={generate}
            />
          </div>
        )}
      </main>
    </div>
  );
}
