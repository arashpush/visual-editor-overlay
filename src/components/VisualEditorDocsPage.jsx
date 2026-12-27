import React, { useState, useEffect } from 'react';
import { VisualEditorWrapper } from './VisualEditorOverlay';

const INSTALL_STEPS = [
  {
    num: '01',
    title: 'CLONE & INSTALL',
    subtitle: 'Pull the standalone repository and install dependencies.',
    filename: 'TERMINAL — BASH',
    lang: 'BASH',
    copyId: 'install-1',
    lines: [
      '# Clone the standalone repository',
      'git clone https://github.com/arashpush/visual-editor-overlay.git',
      'cd visual-editor-overlay',
      'npm install && npm run dev',
    ],
  },
  {
    num: '02',
    title: 'WRAP ANY PAGE',
    subtitle: 'Wrap any React route or layout with VisualEditorWrapper.',
    filename: 'MYPAGE.JSX',
    lang: 'JSX',
    copyId: 'install-2',
    lines: [
      "import { VisualEditorWrapper } from './components/VisualEditorOverlay';",
      '',
      'export default function MyPage() {',
      '  return (',
      '    <VisualEditorWrapper pageLabel="/my-page" enabled={true}>',
      '      <LandingContent />',
      '    </VisualEditorWrapper>',
      '  );',
      '}',
    ],
  },
  {
    num: '03',
    title: 'OR USE OVERLAY REF',
    subtitle: 'Mount VisualEditorOverlay next to any container ref or document.body.',
    filename: 'APPOVERLAY.JSX',
    lang: 'JSX',
    copyId: 'install-3',
    lines: [
      "import React, { useRef } from 'react';",
      "import VisualEditorOverlay from './components/VisualEditorOverlay';",
      '',
      'export default function AppWithOverlay() {',
      '  const pageRef = useRef(null);',
      '  return (',
      '    <>',
      '      <div ref={pageRef}><LandingContent /></div>',
      '      <VisualEditorOverlay rootRef={pageRef} pageLabel="/my-page" />',
      '    </>',
      '  );',
      '}',
    ],
  },
];

const FLOW_STEPS = [
  {
    id: 'edit',
    num: '01',
    label: 'WEB EDIT',
    title: 'Drag to snap, then double-click to edit live copy',
    description:
      'First, select any element to inspect pixel distances and drag it onto magnetic alignment guides. Next, double-click any heading or label to rewrite copy directly in place.',
  },
  {
    id: 'comment',
    num: '02',
    label: 'PIN COMMENTS',
    title: 'Press C to drop a review pin, then mark it Solved',
    description:
      'Start with a clean canvas, press C to activate comment mode, click any target to attach a numbered pin with notes, and click Solve to clear resolved feedback.',
  },
  {
    id: 'export',
    num: '03',
    label: 'EXPORT CODE',
    title: 'Trigger Copy Patch Code and inspect the JSON payload',
    description:
      'Click Copy Patch Code in the bottom dock to serialize all offsets, inline text rewrites, groups, and open comments into a structured JSON patch.',
  },
  {
    id: 'apply',
    num: '04',
    label: 'APPLY WITH AI',
    title: 'Stream the diff in your favorite AI and ship the updated UI',
    description:
      'Paste the patch into your favorite AI coding assistant. Watch it apply exact JSX diffs, verify the build, and transform the live component.',
  },
];

const SHORTCUTS = [
  { key: 'C', desc: 'Toggle Comment Mode' },
  { key: 'CTRL / CMD + Z', desc: 'Undo last move, rotate, resize, text edit, group, or comment action' },
  { key: 'ARROW KEYS', desc: 'Nudge selected elements by 1px (hold Shift for 10px)' },
  { key: 'SHIFT + DRAG HANDLE', desc: 'Snap rotation to 15° increments or lock aspect ratio while resizing' },
  { key: 'DOUBLE-CLICK', desc: 'Inline edit any text directly on the page' },
  { key: 'SHIFT / CMD + CLICK', desc: 'Multi-select elements for grouping, moving, or rotating together' },
  { key: 'ESC', desc: 'Close active comment popover, exit Comment Mode, or clear selection' },
];

function IdeCodeWindow({ filename, lang, lines, copyId, copiedId, onCopy }) {
  const fullText = lines.join('\n');
  const isCopied = copiedId === copyId;

  return (
    <div className="rounded-2xl bg-[#0d1117] border border-slate-800 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.7)] overflow-hidden text-left">
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#161b22] border-b border-slate-800/90">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
          </div>
          <span className="mono-upper text-[11px] text-slate-300 bg-[#0d1117] px-2.5 py-0.5 rounded-md border border-slate-800">
            {filename}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="mono-upper text-[10px] tracking-wider text-slate-500">{lang}</span>
          <button
            type="button"
            onClick={() => onCopy(copyId, fullText)}
            className={`mono-upper rounded-md px-2.5 py-1 text-[10.5px] transition-colors cursor-pointer ${
              isCopied
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
            }`}
          >
            {isCopied ? 'COPIED ✓' : 'COPY'}
          </button>
        </div>
      </div>

      <div
        className="p-4 overflow-x-auto text-[12px] leading-[1.75]"
        style={{ fontFamily: "'JetBrains Mono', monospace" }}
      >
        {lines.map((line, idx) => {
          const isComment = line.trim().startsWith('#') || line.trim().startsWith('//');
          const isImport = line.trim().startsWith('import ') || line.trim().startsWith('export ');
          return (
            <div key={idx} className="flex items-start gap-4 min-w-max">
              <span className="select-none w-5 text-right text-slate-600 text-[11px]">
                {idx + 1}
              </span>
              <span
                className={
                  isComment
                    ? 'text-slate-500 italic'
                    : isImport
                      ? 'text-sky-300'
                      : line.includes('<VisualEditor')
                        ? 'text-emerald-300'
                        : 'text-slate-200'
                }
              >
                {line || ' '}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function VisualEditorDocsPage() {
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [installStepIdx, setInstallStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [copiedId, setCopiedId] = useState(null);
  const [liveTestEnabled, setLiveTestEnabled] = useState(false);

  useEffect(() => {
    if (!autoPlay) return undefined;
    const timer = setInterval(() => {
      setActiveStepIdx((prev) => (prev + 1) % FLOW_STEPS.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [autoPlay]);

  const handleSelectStep = (idx) => {
    setAutoPlay(false);
    setActiveStepIdx(idx);
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const activeStep = FLOW_STEPS[activeStepIdx];
  const activeInstall = INSTALL_STEPS[installStepIdx];
  const lineProgressPct = (activeStepIdx / (FLOW_STEPS.length - 1)) * 100;

  return (
    <VisualEditorWrapper pageLabel="/visual-editor" enabled={liveTestEnabled}>
      <div
        dir="ltr"
        className="ve-docs-root min-h-screen text-slate-100 pb-24"
        style={{
          backgroundColor: '#070b14',
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Syne:wght@600;700;800&display=swap');

          .ve-docs-root,
          .ve-docs-root * {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          }
          .ve-docs-root .font-expanded {
            font-family: 'Syne', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          }
          .ve-docs-root .mono-upper,
          .ve-docs-root pre,
          .ve-docs-root pre *,
          .ve-docs-root code,
          .ve-docs-root kbd {
            font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          }
          .mono-upper {
            text-transform: uppercase;
          }
          @keyframes stepMotionEnter {
            from { opacity: 0; transform: translateY(12px) scale(0.985); }
            to { opacity: 1; transform: translateY(0) scale(1); }
          }

          /* Step 1 (7.5s): Event 1 = Drag & Snap, Event 2 = Inline Text Edit */
          @keyframes s1DragCard {
            0%, 10% { transform: translate(-24px, 10px); }
            32%, 90% { transform: translate(20px, -10px); }
            100% { transform: translate(-24px, 10px); }
          }
          @keyframes s1SnapLine {
            0%, 26% { opacity: 0; }
            32%, 52% { opacity: 1; }
            58%, 100% { opacity: 0; }
          }
          @keyframes s1OldText {
            0%, 54% { opacity: 1; }
            60%, 94% { opacity: 0; }
            100% { opacity: 1; }
          }
          @keyframes s1NewText {
            0%, 56% { opacity: 0; }
            62%, 94% { opacity: 1; }
            100% { opacity: 0; }
          }
          @keyframes s1Cursor {
            0%, 8% { transform: translate(60px, 210px); }
            18% { transform: translate(190px, 140px); }
            32%, 50% { transform: translate(234px, 120px); }
            62%, 88% { transform: translate(265px, 138px); }
            100% { transform: translate(60px, 210px); }
          }

          /* Step 2 (7.5s): Empty start -> C active -> Pin drops -> Solve clears */
          @keyframes s2KeyBadge {
            0%, 14% { opacity: 0; transform: scale(0.9); }
            20%, 88% { opacity: 1; transform: scale(1); }
            96%, 100% { opacity: 0; }
          }
          @keyframes s2CommentPin {
            0%, 24% { opacity: 0; transform: translateY(-22px) scale(0.5); }
            32%, 72% { opacity: 1; transform: translateY(0) scale(1); }
            80%, 100% { opacity: 0; transform: translateY(-8px) scale(0.85); }
          }
          @keyframes s2SolvedToast {
            0%, 74% { opacity: 0; transform: translateY(8px); }
            80%, 95% { opacity: 1; transform: translateY(0); }
            100% { opacity: 0; }
          }
          @keyframes s2Cursor {
            0%, 12% { transform: translate(40px, 210px); }
            24%, 64% { transform: translate(210px, 155px); }
            72%, 84% { transform: translate(355px, 68px); }
            100% { transform: translate(40px, 210px); }
          }

          /* Step 3 (7.5s): Event 1 = Copy click, Event 2 = JSON reveal + Copied badge */
          @keyframes s3JsonSlide {
            0%, 14% { opacity: 0; transform: translateY(18px) scale(0.96); }
            24%, 92% { opacity: 1; transform: translateY(0) scale(1); }
            100% { opacity: 0; }
          }
          @keyframes s3CopiedPill {
            0%, 52% { opacity: 0; transform: scale(0.85); }
            60%, 92% { opacity: 1; transform: scale(1); }
            100% { opacity: 0; }
          }

          /* Step 4 (7.5s): Event 1 = AI Diff + Build, Event 2 = Updated UI morph */
          @keyframes s4DiffCard {
            0%, 8% { opacity: 0; transform: translateY(10px); }
            18%, 94% { opacity: 1; transform: translateY(0); }
            100% { opacity: 0; }
          }
          @keyframes s4BtnMorph {
            0%, 45% { border-radius: 8px; background-color: #1e293b; transform: scale(1); }
            60%, 95% { border-radius: 9999px; background-color: #2563eb; transform: scale(1.05); }
            100% { border-radius: 8px; background-color: #1e293b; transform: scale(1); }
          }
          @keyframes s4ShaftGrow {
            0%, 45% { transform: scaleX(1); }
            60%, 95% { transform: scaleX(1.4); }
            100% { transform: scaleX(1); }
          }
          @keyframes s4HeadPush {
            0%, 45% { transform: translateX(0); }
            60%, 95% { transform: translateX(5.5px); }
            100% { transform: translateX(0); }
          }

          .step-motion-enter { animation: stepMotionEnter 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
          .s1-drag-card { animation: s1DragCard 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
          .s1-snap-line { animation: s1SnapLine 7.5s ease-in-out infinite; }
          .s1-old-text { animation: s1OldText 7.5s ease-in-out infinite; }
          .s1-new-text { animation: s1NewText 7.5s ease-in-out infinite; }
          .s1-cursor { animation: s1Cursor 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }

          .s2-key-badge { animation: s2KeyBadge 7.5s ease-in-out infinite; }
          .s2-comment-pin { animation: s2CommentPin 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
          .s2-solved-toast { animation: s2SolvedToast 7.5s ease-out infinite; }
          .s2-cursor { animation: s2Cursor 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }

          .s3-json-slide { animation: s3JsonSlide 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
          .s3-copied-pill { animation: s3CopiedPill 7.5s ease-out infinite; }

          .s4-diff-card { animation: s4DiffCard 7.5s ease-out infinite; }
          .s4-btn-morph { animation: s4BtnMorph 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
          .s4-shaft-grow { animation: s4ShaftGrow 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
          .s4-head-push { animation: s4HeadPush 7.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        `}</style>

        {/* Hero Section: Empty top space, NO logo, Dark Mode */}
        <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-16 sm:pt-24 pb-12 text-center">
          <span className="mono-upper inline-flex items-center gap-2 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-200 px-4 py-1.5 text-[11px] font-bold tracking-[0.12em] shadow-lg mb-6">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            <span>VISUAL EDITOR &amp; REVIEW OVERLAY</span>
          </span>

          <h1 className="font-expanded text-[32px] sm:text-[46px] lg:text-[52px] font-extrabold text-white leading-[1.12] tracking-[-0.02em] max-w-4xl mx-auto">
            Edit live UI, pin feedback &amp; ship changes with your favorite AI.
          </h1>

          <p className="mt-4 text-[15.5px] sm:text-[17.5px] text-slate-400 leading-[1.65] max-w-2xl mx-auto">
            A zero-coupling React overlay for adjusting spacing, rewriting copy, and dropping review
            comments directly on your live page—then exporting a structured patch any AI can apply.
          </p>

          {/* Large Live Test CTA Button */}
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setLiveTestEnabled((v) => !v)}
              className={`group/cta inline-flex items-center justify-center gap-3 rounded-full px-8 py-4 text-[15px] sm:text-[16px] font-bold transition-all duration-300 cursor-pointer ${
                liveTestEnabled
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_18px_45px_-10px_rgba(16,185,129,0.5)]'
                  : 'bg-blue-600 hover:bg-blue-500 text-white shadow-[0_18px_45px_-10px_rgba(37,99,235,0.55)] hover:-translate-y-0.5'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  liveTestEnabled ? 'bg-slate-950 animate-ping' : 'bg-white animate-pulse'
                }`}
              />
              <span>
                {liveTestEnabled
                  ? 'Live Test Active — Click to Disable Console'
                  : 'Try Live Visual Editor on This Page'}
              </span>
            </button>
          </div>

          {/* Connected Step Capsules with Animated Connecting Line */}
          <div className="mt-12 max-w-3xl mx-auto relative">
            <div
              aria-hidden="true"
              className="hidden sm:block absolute top-1/2 left-10 right-10 -translate-y-1/2 h-[2px] bg-slate-800 rounded-full"
            >
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${lineProgressPct}%` }}
              />
            </div>

            <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center justify-center sm:justify-between gap-2.5">
              {FLOW_STEPS.map((step, idx) => {
                const isActive = idx === activeStepIdx;
                const isDone = idx < activeStepIdx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => handleSelectStep(idx)}
                    className={`rounded-full px-3.5 py-2 text-[11.5px] font-semibold transition-all duration-300 cursor-pointer flex items-center gap-2 ${
                      isActive
                        ? 'bg-white text-slate-950 shadow-[0_12px_30px_-8px_rgba(255,255,255,0.25)] scale-[1.03]'
                        : isDone
                          ? 'bg-blue-600 text-white border border-blue-500'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className={`mono-upper text-[10px] ${
                        isActive ? 'text-blue-600' : isDone ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {isDone ? '✓' : step.num}
                    </span>
                    <span className="mono-upper whitespace-nowrap">{step.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Large Dark Studio Monitor Display Frame */}
          <div className="mt-8 max-w-5xl mx-auto">
            <div className="rounded-[30px] bg-slate-900 p-3 sm:p-4 shadow-[0_40px_100px_-20px_rgba(0,0,0,0.8)] border border-slate-800">
              {/* Monitor Top Bezel */}
              <div className="flex items-center justify-between px-4 pb-3 text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                </div>
                <span className="mono-upper text-[10px] tracking-[0.14em] text-slate-400">
                  LOCALHOST:5173 • {activeStep.label}
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/90" />
              </div>

              {/* Large Dark Monitor Viewport */}
              <div
                key={activeStep.id}
                className="step-motion-enter relative h-[380px] sm:h-[460px] rounded-[20px] bg-[#0b1120] border border-slate-800/80 overflow-hidden flex flex-col items-center justify-center p-6"
                style={{
                  backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.12) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              >
                {/* STEP 1: Drag & Snap -> Inline Text Rewrite */}
                {activeStepIdx === 0 && (
                  <div className="relative w-full max-w-2xl h-[300px] flex items-center justify-center">
                    <div className="s1-snap-line absolute inset-y-4 left-1/2 w-[1.5px] bg-fuchsia-500" />
                    <span className="s1-snap-line mono-upper absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-fuchsia-600 text-white text-[10px] font-bold px-3 py-0.5 shadow">
                      SNAP: CENTER X
                    </span>

                    <div className="s1-drag-card relative w-[310px] rounded-2xl bg-slate-900 border-2 border-blue-500 p-5 text-left shadow-[0_22px_50px_-14px_rgba(59,130,246,0.35)]">
                      <span className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-slate-950 border-2 border-blue-500" />
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-slate-950 border-2 border-blue-500" />
                      <span className="absolute -bottom-1 -left-1 w-2.5 h-2.5 bg-slate-950 border-2 border-blue-500" />
                      <span className="absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-slate-950 border-2 border-blue-500" />

                      <div className="mono-upper absolute -top-7 left-0 rounded-full bg-slate-800 border border-slate-700 text-white text-[9.5px] px-3 py-0.5 whitespace-nowrap">
                        310X112PX • RATIO 2.77 • 100% W
                      </div>
                      <div className="absolute -left-10 top-1/2 w-10 h-[1px] bg-rose-500">
                        <span className="mono-upper absolute -top-4 left-1.5 rounded bg-rose-500 text-white text-[8.5px] px-1.5">
                          28PX
                        </span>
                      </div>

                      <div className="mono-upper text-[10px] text-sky-400 mb-1.5">
                        SECTION.HERO &gt; H2
                      </div>
                      <div className="relative h-7">
                        <div className="s1-old-text absolute inset-0 text-[16px] font-bold text-white">
                          Smart Property Network
                        </div>
                        <div className="s1-new-text absolute inset-0 text-[16px] font-bold text-sky-300">
                          Verified Real Estate Network|
                        </div>
                      </div>
                      <div className="text-[12.5px] text-slate-400 mt-1">
                        1. Drag to align • 2. Double-click to edit copy
                      </div>
                    </div>

                    <div className="s1-cursor absolute top-0 left-0 z-20 pointer-events-none">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8">
                        <path d="M4 2l14 10-6 1.5-2.5 6.5z" />
                      </svg>
                    </div>
                  </div>
                )}

                {/* STEP 2: Starts Empty -> Key C Active -> Pin Drops -> Solve Clears */}
                {activeStepIdx === 1 && (
                  <div className="relative w-full max-w-2xl h-[300px] flex items-center justify-center">
                    <div className="relative rounded-2xl bg-slate-900 border border-slate-800 p-6 text-left shadow-xl w-[340px]">
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-[14px] font-bold text-white">Hero Action Card</span>
                        <span className="s2-key-badge mono-upper rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10px] font-bold px-2.5 py-0.5">
                          KEY C ACTIVE
                        </span>
                      </div>
                      <div className="relative inline-flex items-center gap-2 rounded-lg border border-dashed border-amber-400 bg-slate-800 text-white text-[13px] font-semibold px-5 py-2.5">
                        <span>Open Workspace</span>
                        <span className="s2-key-badge mono-upper absolute -top-5 left-0 rounded bg-amber-400 text-slate-950 text-[9px] font-bold px-1.5 py-0.5 whitespace-nowrap">
                          COMMENT ON BUTTON
                        </span>
                      </div>

                      <div className="s2-comment-pin absolute -top-8 -right-10 flex flex-col items-end">
                        <div className="mb-1.5 rounded-2xl bg-slate-900 border border-amber-400/50 shadow-2xl p-3.5 text-left w-[240px]">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mb-1.5">
                            <span className="mono-upper text-amber-300">COMMENT #1</span>
                            <span className="mono-upper rounded-full bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5">
                              ✓ SOLVE
                            </span>
                          </div>
                          <p className="text-[12px] text-slate-200 leading-snug">
                            Make CTA rounded-full with brand blue and extending arrow.
                          </p>
                        </div>
                        <div className="w-7 h-7 rounded-full rounded-bl-sm bg-amber-400 border-2 border-slate-950 shadow-md flex items-center justify-center text-[11px] font-bold text-slate-950">
                          1
                        </div>
                      </div>
                    </div>

                    <div className="s2-solved-toast mono-upper absolute top-4 right-8 rounded-full bg-emerald-500 text-slate-950 text-[10.5px] font-bold px-3.5 py-1.5 shadow-lg">
                      COMMENT #1 SOLVED • HIDDEN ✓
                    </div>

                    <div className="s2-cursor absolute top-0 left-0 z-20 pointer-events-none">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    </div>
                  </div>
                )}

                {/* STEP 3: Copy Click -> JSON Patch Reveal + Copied Badge */}
                {activeStepIdx === 2 && (
                  <div className="w-full max-w-xl text-left">
                    <div className="s3-json-slide rounded-2xl bg-[#0d1117] border border-slate-800 shadow-2xl overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-[#161b22] border-b border-slate-800">
                        <span className="mono-upper text-[10.5px] text-slate-300">
                          VISUAL_EDITOR_PATCH_V1.JSON
                        </span>
                        <span className="s3-copied-pill mono-upper rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 px-2.5 py-0.5 text-[10px]">
                          COPIED TO CLIPBOARD ✓
                        </span>
                      </div>
                      <pre
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        className="p-4 text-[11.5px] leading-[1.7] overflow-x-auto text-slate-200"
                      >
                        <span className="text-slate-500">{'{\n'}</span>
                        {'  '}<span className="text-sky-300">"type"</span>: <span className="text-emerald-300">"VISUAL_EDITOR_PATCH_V1"</span>,{'\n'}
                        {'  '}<span className="text-sky-300">"page"</span>: <span className="text-emerald-300">"/my-page"</span>,{'\n'}
                        {'  '}<span className="text-sky-300">"changes"</span>: [{'\n'}
                        {'    '}{'{ '}<span className="text-sky-300">"selector"</span>: <span className="text-emerald-300">"section.hero &gt; h2"</span>, <span className="text-sky-300">"offset"</span>: {'{ '}<span className="text-sky-300">"dx"</span>: <span className="text-amber-300">28</span>, <span className="text-sky-300">"dy"</span>: <span className="text-amber-300">-10</span>{' } }'},{'\n'}
                        {'  '}],{'\n'}
                        {'  '}<span className="text-sky-300">"comments"</span>: [{'\n'}
                        {'    '}{'{ '}<span className="text-sky-300">"id"</span>: <span className="text-emerald-300">"c-1"</span>, <span className="text-sky-300">"comment"</span>: <span className="text-emerald-300">"Make CTA rounded-full"</span>{' }'}{'\n'}
                        {'  '}]{'\n'}
                        <span className="text-slate-500">{'}'}</span>
                      </pre>
                    </div>
                  </div>
                )}

                {/* STEP 4: Applied in Your Favorite AI -> Live UI Morph */}
                {activeStepIdx === 3 && (
                  <div className="w-full max-w-xl flex flex-col gap-5 items-center">
                    <div className="s4-diff-card w-full rounded-2xl bg-[#0d1117] border border-slate-800 p-4 text-left shadow-xl">
                      <div className="flex items-center justify-between mb-3">
                        <span className="mono-upper text-[10.5px] font-semibold text-sky-300">
                          YOUR FAVORITE AI • APPLYING PATCH TO JSX
                        </span>
                        <span className="mono-upper text-[10.5px] text-emerald-400 font-semibold">
                          BUILD PASSED ✓
                        </span>
                      </div>
                      <div
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        className="text-[11.5px] space-y-1.5 rounded-xl bg-slate-950 p-3.5 border border-slate-800"
                      >
                        <div className="text-rose-400">- className="rounded-lg bg-slate-800 px-4 py-2"</div>
                        <div className="text-emerald-400">+ className="rounded-full bg-blue-600 px-5 py-2.5"</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 rounded-full bg-slate-900 border border-slate-800 px-5 py-2.5 shadow-lg">
                      <span className="mono-upper text-[10.5px] text-slate-400 font-semibold">
                        UPDATED COMPONENT
                      </span>
                      <span className="s4-btn-morph inline-flex items-center gap-2 text-white text-[13px] font-semibold px-5 py-2 shadow-md">
                        <span>Open Workspace</span>
                        <svg
                          width="18"
                          height="16"
                          viewBox="0 0 26 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="overflow-visible"
                        >
                          <line
                            x1="4"
                            y1="12"
                            x2="18"
                            y2="12"
                            style={{ transformBox: 'fill-box', transformOrigin: '0% 50%' }}
                            className="s4-shaft-grow"
                          />
                          <polyline
                            points="13 6.5 18.5 12 13 17.5"
                            className="s4-head-push"
                          />
                        </svg>
                      </span>
                    </div>
                  </div>
                )}

                {/* Mini Sticky Console Bar inside Monitor */}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/95 text-white px-3.5 py-1.5 flex items-center gap-2.5 text-[10px] shadow-lg border border-slate-800">
                  <span className={`w-2 h-2 rounded-full ${activeStepIdx === 0 ? 'bg-blue-500' : 'bg-slate-600'}`} />
                  <span className={`mono-upper ${activeStepIdx === 1 ? 'text-amber-300 font-bold' : 'text-slate-400'}`}>
                    C
                  </span>
                  <span className="text-slate-700">|</span>
                  <span className={`mono-upper ${activeStepIdx === 2 ? 'text-sky-300 font-bold' : 'text-slate-300'}`}>
                    COPY PATCH CODE
                  </span>
                  <span className="mono-upper rounded-full bg-emerald-500 text-slate-950 font-bold px-2.5 py-0.5">
                    DONE
                  </span>
                </div>
              </div>
            </div>

            {/* Monitor Stand */}
            <div aria-hidden="true" className="hidden sm:flex flex-col items-center">
              <div className="w-24 h-6 bg-gradient-to-b from-slate-800 to-slate-900" />
              <div className="w-48 h-2.5 rounded-full bg-slate-800 border border-slate-700/60 shadow-lg" />
            </div>

            {/* Step Explanation Text */}
            <div key={`${activeStep.id}-text`} className="step-motion-enter mt-6 max-w-xl mx-auto">
              <h2 className="font-expanded text-[20px] sm:text-[23px] font-bold text-white">
                {activeStep.title}
              </h2>
              <p className="mt-2 text-[14.5px] text-slate-400 leading-[1.7]">{activeStep.description}</p>
            </div>
          </div>
        </section>

        {/* Main Documentation Content (No "Why We Built This" section) */}
        <main className="max-w-4xl mx-auto px-5 sm:px-8 flex flex-col gap-10 mt-6">
          {/* Step-by-Step Animated Installation & Usage */}
          <section className="flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="mono-upper text-[11px] font-bold tracking-wider text-blue-400 block mb-1">
                  STEP-BY-STEP GUIDE
                </span>
                <h2 className="font-expanded text-[22px] sm:text-[24px] font-bold text-white">
                  Installation &amp; Usage
                </h2>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 border border-slate-800 p-1 shadow-sm">
                {INSTALL_STEPS.map((st, idx) => {
                  const active = idx === installStepIdx;
                  return (
                    <button
                      key={st.num}
                      type="button"
                      onClick={() => setInstallStepIdx(idx)}
                      className={`mono-upper rounded-full px-3 py-1.5 text-[10.5px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      STEP {st.num}
                    </button>
                  );
                })}
              </div>
            </div>

            <div key={activeInstall.num} className="step-motion-enter flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <span className="mono-upper text-[11px] font-bold text-blue-400 mr-2">
                    {activeInstall.num} /
                  </span>
                  <span className="text-[15px] font-bold text-slate-100">
                    {activeInstall.subtitle}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={installStepIdx === 0}
                    onClick={() => setInstallStepIdx((i) => Math.max(0, i - 1))}
                    className="mono-upper rounded-full px-3 py-1 text-[10.5px] font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    PREV
                  </button>
                  <button
                    type="button"
                    disabled={installStepIdx === INSTALL_STEPS.length - 1}
                    onClick={() => setInstallStepIdx((i) => Math.min(INSTALL_STEPS.length - 1, i + 1))}
                    className="mono-upper rounded-full px-3 py-1 text-[10.5px] font-semibold bg-white text-slate-950 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    NEXT
                  </button>
                </div>
              </div>

              <IdeCodeWindow
                filename={activeInstall.filename}
                lang={activeInstall.lang}
                lines={activeInstall.lines}
                copyId={activeInstall.copyId}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="rounded-3xl bg-slate-900/80 border border-slate-800 p-6 sm:p-7 flex flex-col gap-3 shadow-xl">
            <h2 className="font-expanded text-[18px] font-bold text-white">Keyboard Shortcuts</h2>
            <div className="divide-y divide-slate-800">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.key}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-[13.5px]"
                >
                  <span className="text-slate-300">{item.desc}</span>
                  <kbd className="mono-upper rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </section>
        </main>

        {/* Minimal Footer: GitHub & License only */}
        <footer className="max-w-4xl mx-auto px-5 sm:px-8 mt-14 pt-8 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <a
            href="https://github.com/arashpush/visual-editor-overlay"
            target="_blank"
            rel="noopener noreferrer"
            className="mono-upper text-[11.5px] text-slate-400 hover:text-white transition-colors"
          >
            GITHUB.COM/ARASHPUSH/VISUAL-EDITOR-OVERLAY
          </a>
          <span className="mono-upper text-[11.5px] text-slate-500">
            MIT LICENSE
          </span>
        </footer>
      </div>
    </VisualEditorWrapper>
  );
}
