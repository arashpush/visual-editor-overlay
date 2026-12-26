import React, { useState } from 'react';
import { VisualEditorWrapper } from './VisualEditorOverlay';

const WRAPPER_SNIPPET = `import { VisualEditorWrapper } from './components/VisualEditorOverlay';

export default function MyPage() {
  return (
    <VisualEditorWrapper pageLabel="/my-page" enabled={true}>
      {/* Your page content */}
    </VisualEditorWrapper>
  );
}`;

const OVERLAY_SNIPPET = `import React, { useRef } from 'react';
import VisualEditorOverlay from './components/VisualEditorOverlay';

export default function MyPage() {
  const pageRef = useRef(null);
  return (
    <>
      <div ref={pageRef}>{/* Your page content */}</div>
      <VisualEditorOverlay rootRef={pageRef} pageLabel="/my-page" />
    </>
  );
}`;

const SHORTCUTS = [
  { key: 'C', desc: 'Toggle Comment Mode (works in EN & FA keyboard layouts)' },
  { key: 'Ctrl / ⌘ + Z', desc: 'Undo last move, text edit, group, or comment action' },
  { key: 'Double-Click', desc: 'Inline edit any text directly on the page' },
  { key: 'Shift / ⌘ + Click', desc: 'Multi-select elements for grouping or moving together' },
  { key: 'Esc', desc: 'Close active comment popover or exit Comment Mode' },
];

export default function VisualEditorDocsPage({ onBackToHub, onOpenLandingEditor }) {
  const [livePreviewEnabled, setLivePreviewEnabled] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <VisualEditorWrapper pageLabel="/visual-editor" enabled={livePreviewEnabled}>
      <div dir="ltr" className="min-h-screen bg-[#f8fafc] text-slate-900 pb-24">
        {/* Top Bar */}
        <header className="border-b border-slate-200 bg-white">
          <div className="max-w-4xl mx-auto px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-mono text-[13px] font-bold">
                VE
              </div>
              <div>
                <h1 className="text-[16px] font-bold text-slate-900 leading-tight">
                  Visual Editor &amp; Review Overlay
                </h1>
                <p className="text-[12px] text-slate-500">
                  Standalone zero-coupling UI editor, alignment inspector &amp; comment pin tool
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLivePreviewEnabled((v) => !v)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                  livePreviewEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {livePreviewEnabled ? 'Live Console: On' : 'Try Console Here'}
              </button>
              {onOpenLandingEditor && (
                <a
                  href="/landing2-editor"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLandingEditor();
                  }}
                  className="rounded-full px-3.5 py-1.5 text-[12px] font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                >
                  Open /landing2-editor
                </a>
              )}
              {onBackToHub && (
                <button
                  type="button"
                  onClick={onBackToHub}
                  className="rounded-full px-3.5 py-1.5 text-[12px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  Back to Hub
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-4xl mx-auto px-5 py-8 flex flex-col gap-8">
          {/* Usage Snippets */}
          <section className="flex flex-col gap-4">
            <h2 className="text-[18px] font-bold text-slate-900">Quick Integration</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold text-slate-800">
                    1. Wrapper Mode (Recommended)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('wrapper', WRAPPER_SNIPPET)}
                    className="rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedId === 'wrapper' ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {WRAPPER_SNIPPET}
                </pre>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold text-slate-800">
                    2. Overlay Mode (Ref or document.body)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('overlay', OVERLAY_SNIPPET)}
                    className="rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedId === 'overlay' ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-sky-300 p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {OVERLAY_SNIPPET}
                </pre>
              </div>
            </div>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-bold text-slate-900">Keyboard Shortcuts &amp; Features</h2>
            <div className="divide-y divide-slate-100">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.key}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                >
                  <span className="text-slate-600">{item.desc}</span>
                  <kbd className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11.5px] font-mono font-bold text-slate-800">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          {/* Workflow Note */}
          <section className="rounded-2xl bg-slate-900 text-white p-5 flex flex-col gap-2">
            <h3 className="text-[15px] font-bold">Patch Export Workflow</h3>
            <p className="text-[13px] text-slate-300 leading-relaxed">
              Click <strong>Done</strong> in the sticky bottom console to generate an{' '}
              <code className="text-emerald-300 font-mono">AMLAKBAZ_VISUAL_PATCH_V1</code> JSON
              containing all text edits, element offsets, groups, and unresolved comments. Paste it
              into chat to apply everything directly to the codebase.
            </p>
          </section>
        </main>
      </div>
    </VisualEditorWrapper>
  );
}
