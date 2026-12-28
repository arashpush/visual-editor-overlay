import React, { useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Pencil,
  MessageSquare,
  LayoutGrid,
  Contrast,
  Palette,
  Undo2,
  RotateCcw,
  Copy,
  Check,
  X,
} from 'lucide-react';
import '../src/index.css';
import VisualEditorOverlay from '../src/components/VisualEditorOverlay';

function VisualAIExtensionApp({ onClose }) {
  const [editorUi, setEditorUi] = useState({});
  const [copied, setCopied] = useState(false);
  const editorCmdRef = useRef(null);

  const isEditActive = Boolean(editorUi.editMode);
  const isCommentActive = Boolean(editorUi.commentMode);

  const capsuleShadow = isCommentActive
    ? '0 2px 4px rgba(15,23,42,0.06), 0 8px 16px rgba(15,23,42,0.08), 0 20px 40px rgba(15,23,42,0.12), 0 18px 56px rgba(245,158,11,0.18)'
    : isEditActive
      ? '0 2px 4px rgba(15,23,42,0.06), 0 8px 16px rgba(15,23,42,0.08), 0 20px 40px rgba(15,23,42,0.12), 0 18px 56px rgba(37,99,235,0.18)'
      : '0 2px 4px rgba(15,23,42,0.05), 0 8px 16px rgba(15,23,42,0.07), 0 20px 40px rgba(15,23,42,0.11)';

  return (
    <div
      data-visual-editor-ui="true"
      style={{
        fontFamily:
          "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      }}
    >
      {/* Floating Top Capsule */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[2147483646] pointer-events-auto">
        <header
          style={{ boxShadow: capsuleShadow }}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-xl border border-slate-900/10 p-1.5 pl-4 text-slate-900"
        >
          <span className="text-[13px] font-extrabold tracking-wider text-slate-900 mr-1 select-none">
            VisualAI
          </span>

          <div className="w-px h-4 bg-slate-900/10 mx-0.5" />

          <button
            type="button"
            title="Edit Mode"
            onClick={() => editorCmdRef.current?.('toggleEdit')}
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all ${
              isEditActive
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-900/5'
            }`}
          >
            <Pencil size={14} strokeWidth={2.1} />
          </button>

          <button
            type="button"
            title="Comment Mode"
            onClick={() => editorCmdRef.current?.('toggleComment')}
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all ${
              isCommentActive
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-600 hover:bg-slate-900/5'
            }`}
          >
            <MessageSquare size={14} strokeWidth={2.1} />
          </button>

          <button
            type="button"
            title="Website CSS Grid"
            onClick={() => editorCmdRef.current?.('toggleGrid')}
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
              editorUi.showGrid
                ? 'text-rose-600 bg-rose-50'
                : 'text-slate-600 hover:bg-slate-900/5'
            }`}
          >
            <LayoutGrid size={14} strokeWidth={2.1} />
          </button>

          <button
            type="button"
            title="A11y & Contrast Audit"
            onClick={() => editorCmdRef.current?.('toggleAudit')}
            className={`relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
              editorUi.auditMode
                ? 'text-rose-600 bg-rose-50'
                : 'text-slate-600 hover:bg-slate-900/5'
            }`}
          >
            <Contrast size={14} strokeWidth={2.1} />
            {editorUi.auditMode && (editorUi.auditCount || 0) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                {editorUi.auditCount}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Design Tokens"
            onClick={() => editorCmdRef.current?.('toggleTokens')}
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
              editorUi.tokensOpen
                ? 'text-indigo-600 bg-indigo-50'
                : 'text-slate-600 hover:bg-slate-900/5'
            }`}
          >
            <Palette size={14} strokeWidth={2.1} />
          </button>

          <button
            type="button"
            title="Undo (Ctrl+Z)"
            disabled={(editorUi.undoCount || 0) === 0}
            onClick={() => editorCmdRef.current?.('undo')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 size={14} />
          </button>

          {(editorUi.totalChangesCount || 0) > 0 && (
            <button
              type="button"
              title="Reset All Changes"
              onClick={() => editorCmdRef.current?.('reset')}
              className="w-8 h-8 rounded-full flex items-center justify-center text-amber-600 hover:bg-amber-50 cursor-pointer"
            >
              <RotateCcw size={14} />
            </button>
          )}

          <div className="w-px h-4 bg-slate-900/10 mx-0.5" />

          <button
            type="button"
            title="Copy Patch Code"
            onClick={() => {
              editorCmdRef.current?.('copyPatch');
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }}
            className={`h-8 px-3.5 rounded-full flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer transition-all shadow-sm ${
              copied
                ? 'bg-emerald-500 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            {copied ? <Check size={13} strokeWidth={2.4} /> : <Copy size={13} strokeWidth={2.1} />}
            <span>{copied ? 'Copied' : 'Copy Patch'}</span>
          </button>

          <button
            type="button"
            title="Close VisualAI"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-900/5 hover:text-slate-800 cursor-pointer ml-0.5"
          >
            <X size={14} />
          </button>
        </header>
      </div>

      <VisualEditorOverlay
        pageLabel={window.location.href}
        viewportInfo={{
          variant: window.innerWidth <= 480 ? 'mobile' : window.innerWidth <= 900 ? 'tablet' : 'desktop',
          width: window.innerWidth,
          height: window.innerHeight,
        }}
        hideConsole={true}
        initialEditMode={false}
        commandRef={editorCmdRef}
        onUiStateChange={setEditorUi}
      />
    </div>
  );
}

const HOST_ID = 'visualai-ext-host';
let rootInstance = null;
let isVisible = true;

function mountExtension() {
  let host = document.getElementById(HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('data-visual-editor-ui', 'true');
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483645;pointer-events:none;';
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = chrome.runtime.getURL('content.css');
    shadow.appendChild(link);

    const mountNode = document.createElement('div');
    mountNode.setAttribute('data-visual-editor-ui', 'true');
    shadow.appendChild(mountNode);

    rootInstance = createRoot(mountNode);
    const renderApp = () => {
      if (!isVisible) {
        host.style.display = 'none';
        rootInstance.render(null);
      } else {
        host.style.display = 'block';
        rootInstance.render(
          <VisualAIExtensionApp
            onClose={() => {
              isVisible = false;
              renderApp();
            }}
          />
        );
      }
    };

    window.__visualAiToggle = () => {
      isVisible = !isVisible;
      renderApp();
    };

    renderApp();
  }
}

if (!window.__visualAiListenerRegistered) {
  window.__visualAiListenerRegistered = true;
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'VISUALAI_PING') {
      sendResponse({ mounted: true });
      return true;
    }
    if (msg?.type === 'VISUALAI_TOGGLE') {
      window.__visualAiToggle?.();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });
}

mountExtension();
