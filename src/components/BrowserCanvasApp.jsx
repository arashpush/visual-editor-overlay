import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  LayoutGrid,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  X,
  Pencil,
  MessageSquare,
  Undo2,
  RotateCcw,
  Copy,
  Check,
  Smartphone,
  Tablet,
  Monitor,
  Maximize2,
  History,
  Trash2,
  Layers,
  Contrast,
  Palette,
  Settings,
  Send,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  StickyNote,
} from 'lucide-react';
import VisualEditorOverlay from './VisualEditorOverlay';

const SCREEN_DEFS = [
  { variant: 'wide', label: 'Wide', width: 1440, height: 700, icon: Maximize2 },
  { variant: 'desktop', label: 'Desktop', width: 1280, height: 700, icon: Monitor },
  { variant: 'tablet', label: 'Tablet', width: 768, height: 700, icon: Tablet },
  { variant: 'mobile', label: 'Mobile', width: 390, height: 700, icon: Smartphone },
];

function normalizeUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\d{2,5}(\/.*)?$/.test(trimmed)) return `http://localhost:${trimmed}`;
  if (/^:\d{2,5}(\/.*)?$/.test(trimmed)) return `http://localhost${trimmed}`;
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

function getIframeSrc(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (import.meta.env.DEV && parsed.origin !== window.location.origin) {
      return `/visual-editor-overlay/__proxy?url=${encodeURIComponent(rawUrl)}`;
    }
  } catch {
    // ignore
  }
  return rawUrl;
}

function TipBtn({ tooltip, children, className = '', ...props }) {
  return (
    <div className="relative group/tip inline-flex items-center justify-center">
      <button type="button" className={className} {...props}>
        {children}
      </button>
      <div
        role="tooltip"
        className="pointer-events-none opacity-0 -translate-y-1 group-hover/tip:opacity-100 group-hover/tip:translate-y-0 transition-all duration-150 absolute top-full left-1/2 -translate-x-1/2 mt-2 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-xl z-[9999]"
      >
        {tooltip}
      </div>
    </div>
  );
}

export default function BrowserCanvasApp() {
  const initialLibrary = (() => {
    try {
      const raw = localStorage.getItem('visuai_library_v2');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const [links, setLinks] = useState(() =>
    Array.isArray(initialLibrary?.links) ? initialLibrary.links : []
  );
  const [activeLinkId, setActiveLinkId] = useState(null);
  const [enteringId, setEnteringId] = useState(null);
  const [exitingStage, setExitingStage] = useState(false);
  const [deletingIds, setDeletingIds] = useState([]);

  const [urlInput, setUrlInput] = useState('');
  const [frameUrlInput, setFrameUrlInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Stage multi-screen state (1:1 real size, fixed 4 toggleable viewports: wide, desktop, tablet, mobile)
  const [visibleScreens, setVisibleScreens] = useState(['desktop']);
  const [focusedVariant, setFocusedVariant] = useState('desktop');
  const [screenSizes, setScreenSizes] = useState({
    wide: { width: 1440, height: 700 },
    desktop: { width: 1280, height: 700 },
    tablet: { width: 768, height: 700 },
    mobile: { width: 390, height: 700 },
  });
  const [editingSize, setEditingSize] = useState(null); // { variant, w, h } | null

  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const [urlHistory, setUrlHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('visuai_url_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isIframeLoading, setIsIframeLoading] = useState(false);
  const [capsuleProx, setCapsuleProx] = useState({ x: 0, y: 0 });
  const [stageMouse, setStageMouse] = useState({ x: -9999, y: -9999 });
  const [editorUi, setEditorUi] = useState({});
  const [copied, setCopied] = useState(false);

  const [agySettingsOpen, setAgySettingsOpen] = useState(false);
  const [agyStatus, setAgyStatus] = useState('');
  const [agyEnvDetected, setAgyEnvDetected] = useState(null);
  const [copiedAgyCmd, setCopiedAgyCmd] = useState(false);
  const [agyConfig, setAgyConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('visuai_agy_bridge');
      return saved ? JSON.parse(saved) : { address: '', csrfToken: '', projectId: '' };
    } catch {
      return { address: '', csrfToken: '', projectId: '' };
    }
  });

  const iframeRef = useRef(null);
  const stageBoxRefs = useRef({});
  const stageOverlayRef = useRef(null);
  const overlayRootRef = useRef(null);
  const editorCmdRef = useRef(null);
  const capsuleWrapRef = useRef(null);
  const [iframeRoot, setIframeRoot] = useState(null);
  const [hasSameOriginDom, setHasSameOriginDom] = useState(false);
  const idCounterRef = useRef((initialLibrary?.links?.length || 0) + 10);

  const activeLink = links.find((l) => l.id === activeLinkId) || null;
  const isAnyEntering = Boolean(enteringId);
  const isCenteredEmpty = links.length === 0 && !activeLink && !isAnyEntering;
  const isEditActive = Boolean(editorUi.editMode);
  const isCommentActive = Boolean(editorUi.commentMode);

  useEffect(() => {
    try {
      localStorage.setItem('visuai_library_v2', JSON.stringify({ links }));
    } catch {
      // ignore
    }
  }, [links]);

  useEffect(() => {
    if (activeLink) setFrameUrlInput(activeLink.url);
  }, [activeLinkId, activeLink?.url]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (activeLinkId) exitStageWithMotion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!agySettingsOpen) return;
    fetch('/visual-editor-overlay/__antigravity')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAgyEnvDetected(d))
      .catch(() => setAgyEnvDetected(null));
  }, [agySettingsOpen]);

  const addToUrlHistory = (url) => {
    if (!url) return;
    setUrlHistory((prev) => {
      const next = [url, ...prev.filter((u) => u !== url)].slice(0, 15);
      try {
        localStorage.setItem('visuai_url_history', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const navigateRef = useRef(null);
  const syncUrlRef = useRef(null);

  const navigateActiveLinkTo = (href) => {
    if (!href || !activeLinkId) return;
    setIsIframeLoading(true);
    addToUrlHistory(href);
    setFrameUrlInput(href);
    setLinks((prev) =>
      prev.map((l) => {
        if (l.id !== activeLinkId) return l;
        const hist = Array.isArray(l.history)
          ? l.history.slice(0, (l.historyIndex ?? 0) + 1)
          : [l.url];
        if (hist[hist.length - 1] !== href) hist.push(href);
        return {
          ...l,
          url: href,
          loadedUrl: href,
          title: href.replace(/^https?:\/\//i, '').slice(0, 36),
          history: hist,
          historyIndex: hist.length - 1,
        };
      })
    );
  };
  navigateRef.current = navigateActiveLinkTo;

  const syncActiveLinkUrl = (href) => {
    if (!href || !activeLinkId) return;
    addToUrlHistory(href);
    setFrameUrlInput(href);
    setLinks((prev) =>
      prev.map((l) => {
        if (l.id !== activeLinkId || l.url === href) return l;
        const hist = Array.isArray(l.history)
          ? l.history.slice(0, (l.historyIndex ?? 0) + 1)
          : [l.url];
        if (hist[hist.length - 1] !== href) hist.push(href);
        return {
          ...l,
          url: href,
          title: href.replace(/^https?:\/\//i, '').slice(0, 36),
          history: hist,
          historyIndex: hist.length - 1,
        };
      })
    );
  };
  syncUrlRef.current = syncActiveLinkUrl;

  useEffect(() => {
    const onMsg = (e) => {
      if (e.data?.type === 'VISUAI_NAVIGATE' && typeof e.data.url === 'string') {
        navigateRef.current?.(e.data.url);
      } else if (e.data?.type === 'VISUAI_URL_SYNC' && typeof e.data.url === 'string') {
        syncUrlRef.current?.(e.data.url);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const handleCreateLink = (rawUrl) => {
    const url = normalizeUrl(rawUrl);
    if (!url) return;
    addToUrlHistory(url);
    const id = `link-${idCounterRef.current++}`;
    setLinks((prev) => [
      {
        id,
        title: url.replace(/^https?:\/\//i, '').slice(0, 36),
        url,
        loadedUrl: url,
        history: [url],
        historyIndex: 0,
        category: 'Landing',
        note: '',
      },
      ...prev,
    ]);
    setUrlInput('');
  };

  const handleDeleteLink = (id) => {
    setDeletingIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setTimeout(() => {
      setLinks((prev) => prev.filter((l) => l.id !== id));
      setDeletingIds((prev) => prev.filter((d) => d !== id));
    }, 200);
  };

  const enterStageWithMotion = (id) => {
    if (enteringId) return;
    setEnteringId(id);
    setIsIframeLoading(true);
    setVisibleScreens(['desktop']);
    setFocusedVariant('desktop');
    setScreenSizes({
      wide: { width: 1440, height: 700 },
      desktop: { width: 1280, height: 700 },
      tablet: { width: 768, height: 700 },
      mobile: { width: 390, height: 700 },
    });
    setTimeout(() => {
      setActiveLinkId(id);
      setEnteringId(null);
    }, 200);
  };

  const exitStageWithMotion = () => {
    if (exitingStage) return;
    setExitingStage(true);
    setEditingSize(null);
    setTimeout(() => {
      setActiveLinkId(null);
      setIframeRoot(null);
      setHasSameOriginDom(false);
      setIsIframeLoading(false);
      setExitingStage(false);
    }, 200);
  };

  const orderedVisibleVariants = SCREEN_DEFS.map((d) => d.variant).filter((v) =>
    visibleScreens.includes(v)
  );

  const focusScreen = (variant) => {
    if (variant === focusedVariant) return;
    setFocusedVariant(variant);
    setIframeRoot(null);
    setIsIframeLoading(true);
    setTimeout(() => {
      stageBoxRefs.current[variant]?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }, 40);
  };

  const stepFocusedScreen = (dir) => {
    const list = orderedVisibleVariants;
    if (list.length <= 1) return;
    const idx = list.indexOf(focusedVariant);
    const nextIdx = (idx + dir + list.length) % list.length;
    focusScreen(list[nextIdx]);
  };

  const toggleScreen = (variant) => {
    if (visibleScreens.includes(variant)) {
      if (visibleScreens.length <= 1) return; // keep at least 1 screen open
      const next = visibleScreens.filter((v) => v !== variant);
      setVisibleScreens(next);
      if (focusedVariant === variant) {
        focusScreen(next[0]);
      }
    } else {
      // Match initial height of the currently focused screen
      const curH = screenSizes[focusedVariant]?.height || 700;
      const def = SCREEN_DEFS.find((d) => d.variant === variant);
      setScreenSizes((prev) => ({
        ...prev,
        [variant]: { width: prev[variant]?.width || def.width, height: curH },
      }));
      setVisibleScreens((prev) => [...prev, variant]);
      setTimeout(() => {
        stageBoxRefs.current[variant]?.scrollIntoView({
          behavior: 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      }, 60);
    }
  };

  const handleIframeLoad = () => {
    setIsIframeLoading(false);
    try {
      const doc = iframeRef.current?.contentDocument;
      if (doc?.body) {
        overlayRootRef.current = doc.body;
        setIframeRoot(doc.body);
        setHasSameOriginDom(true);
      } else {
        overlayRootRef.current = stageOverlayRef.current;
        setIframeRoot(stageOverlayRef.current);
        setHasSameOriginDom(false);
      }
    } catch {
      overlayRootRef.current = stageOverlayRef.current;
      setIframeRoot(stageOverlayRef.current);
      setHasSameOriginDom(false);
    }
  };

  const startScreenResize = (e, variant, axis) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const init = screenSizes[variant];
    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      setScreenSizes((prev) => {
        let nextW = prev[variant].width;
        let nextH = prev[variant].height;
        if (axis === 'e' || axis === 'se') nextW = Math.max(280, Math.round(init.width + dx));
        if (axis === 'w') nextW = Math.max(280, Math.round(init.width - dx * 2));
        if (axis === 's' || axis === 'se') nextH = Math.max(300, Math.round(init.height + dy));
        return { ...prev, [variant]: { width: nextW, height: nextH } };
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const sendPatchToAntigravity = async () => {
    const patch = editorCmdRef.current?.('getPatchCode');
    if (!patch) return;
    setAgyStatus('Sending...');
    try {
      const res = await fetch('/visual-editor-overlay/__antigravity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...agyConfig,
          title: `VISUAI: ${activeLink?.title || 'Visual Patch'}`,
          prompt: `Apply the following visual edits and comments from VISUAI:\n\n\`\`\`json\n${patch}\n\`\`\``,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAgyStatus(data.error || 'Bridge not connected');
        setAgySettingsOpen(true);
      } else {
        setAgyStatus('Sent to Antigravity!');
        setTimeout(() => setAgyStatus(''), 2500);
      }
    } catch {
      setAgyStatus('Bridge unreachable (dev server only)');
      setAgySettingsOpen(true);
    }
  };

  const capsuleShadow = isCommentActive
    ? '0 2px 4px rgba(15,23,42,0.04), 0 8px 16px rgba(15,23,42,0.06), 0 20px 40px rgba(15,23,42,0.10), 0 18px 56px rgba(245,158,11,0.16)'
    : isEditActive
      ? '0 2px 4px rgba(15,23,42,0.04), 0 8px 16px rgba(15,23,42,0.06), 0 20px 40px rgba(15,23,42,0.10), 0 18px 56px rgba(37,99,235,0.15)'
      : '0 2px 4px rgba(15,23,42,0.04), 0 8px 16px rgba(15,23,42,0.06), 0 20px 40px rgba(15,23,42,0.10)';

  const filteredLinks = links.filter((l) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      l.title.toLowerCase().includes(q) ||
      l.url.toLowerCase().includes(q) ||
      (l.note || '').toLowerCase().includes(q)
    );
  });

  const focusedSize = screenSizes[focusedVariant] || { width: 1280, height: 700 };

  return (
    <div
      onMouseMove={(e) => {
        if (activeLink) setStageMouse({ x: e.clientX, y: e.clientY });
        if (capsuleWrapRef.current) {
          const cr = capsuleWrapRef.current.getBoundingClientRect();
          const cx = cr.left + cr.width / 2;
          const cy = cr.top + cr.height / 2;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < cr.width / 2 + 160) {
            setCapsuleProx({
              x: Math.max(-3.5, Math.min(3.5, dx * 0.015)),
              y: Math.max(-2.5, Math.min(2.5, dy * 0.02)),
            });
          } else if (capsuleProx.x !== 0 || capsuleProx.y !== 0) {
            setCapsuleProx({ x: 0, y: 0 });
          }
        }
      }}
      style={{
        backgroundColor: '#f3f5f8',
        backgroundImage: 'radial-gradient(rgba(15, 23, 42, 0.14) 1.15px, transparent 1.15px)',
        backgroundSize: '24px 24px',
      }}
      className="fixed inset-0 overflow-hidden select-none flex flex-col"
    >
      <style>{`
        @keyframes stageEnterMotion {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes stageExitMotion {
          from { opacity: 1; transform: scale(1); }
          to { opacity: 0; transform: scale(0.94); }
        }
        @keyframes capsuleContentIn {
          from { opacity: 0; transform: translateY(-14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes cardAddScaleUp {
          from { opacity: 0; transform: scale(0.9); }
          to { opacity: 1; transform: scale(1); }
        }
        .visuai-stage-enter { animation: stageEnterMotion 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .visuai-stage-exit { animation: stageExitMotion 0.2s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .visuai-capsule-in { animation: capsuleContentIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .visuai-card-add { animation: cardAddScaleUp 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      `}</style>

      {/* Top Capsule(s) */}
      <div
        className={`fixed left-4 right-4 z-[60] flex flex-col items-center pointer-events-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCenteredEmpty ? 'top-[37%] -translate-y-1/2' : 'top-3 translate-y-0'
        }`}
      >
        <div ref={capsuleWrapRef} className="relative pointer-events-auto flex flex-col items-center">
          {/* Main Top Capsule */}
          <header
            key={activeLink ? 'stage-capsule' : 'home-capsule'}
            style={{
              boxShadow: capsuleShadow,
              transform: `translate3d(${capsuleProx.x}px, ${capsuleProx.y}px, 0)`,
            }}
            className={`visuai-capsule-in relative z-20 inline-flex flex-col max-w-[96vw] rounded-[24px] bg-white/95 backdrop-blur-xl border border-slate-900/10 transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              activeLink ? 'p-1.5 pl-2.5' : 'p-1.5 pl-4'
            } ${isAnyEntering || exitingStage ? '-translate-y-6 opacity-0' : 'translate-y-0 opacity-100'}`}
          >
            <div className="inline-flex items-center gap-2 w-max">
              {activeLink ? (
                <>
                  <div className="flex items-center gap-1">
                    <TipBtn
                      tooltip="Back to Links (Cmd+Shift+O)"
                      onClick={exitStageWithMotion}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                    >
                      <LayoutGrid size={16} />
                    </TipBtn>
                    <div className="w-px h-4 bg-slate-900/10 mx-0.5" />
                    <TipBtn
                      tooltip="Back (Website)"
                      onClick={() => {
                        const idx = activeLink.historyIndex ?? 0;
                        if (idx > 0 && Array.isArray(activeLink.history)) {
                          const prevUrl = activeLink.history[idx - 1];
                          setIsIframeLoading(true);
                          setLinks((prev) =>
                            prev.map((l) =>
                              l.id === activeLink.id
                                ? {
                                    ...l,
                                    url: prevUrl,
                                    loadedUrl: prevUrl,
                                    title: prevUrl.replace(/^https?:\/\//i, '').slice(0, 36),
                                    historyIndex: idx - 1,
                                  }
                                : l
                            )
                          );
                          setFrameUrlInput(prevUrl);
                        } else {
                          try {
                            iframeRef.current?.contentWindow?.history.back();
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                    >
                      <ArrowLeft size={16} />
                    </TipBtn>
                    <TipBtn
                      tooltip="Forward (Website)"
                      onClick={() => {
                        const idx = activeLink.historyIndex ?? 0;
                        if (Array.isArray(activeLink.history) && idx < activeLink.history.length - 1) {
                          const nextUrl = activeLink.history[idx + 1];
                          setIsIframeLoading(true);
                          setLinks((prev) =>
                            prev.map((l) =>
                              l.id === activeLink.id
                                ? {
                                    ...l,
                                    url: nextUrl,
                                    loadedUrl: nextUrl,
                                    title: nextUrl.replace(/^https?:\/\//i, '').slice(0, 36),
                                    historyIndex: idx + 1,
                                  }
                                : l
                            )
                          );
                          setFrameUrlInput(nextUrl);
                        } else {
                          try {
                            iframeRef.current?.contentWindow?.history.forward();
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                    >
                      <ArrowRight size={16} />
                    </TipBtn>
                    <TipBtn
                      tooltip="Reload"
                      onClick={() => {
                        if (iframeRef.current) {
                          setIsIframeLoading(true);
                          iframeRef.current.src = getIframeSrc(activeLink.url);
                        }
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                    >
                      <RotateCw size={15} />
                    </TipBtn>
                  </div>

                  <form
                    className="relative overflow-hidden w-[220px] sm:w-[290px] h-8 rounded-full bg-slate-900/5 flex items-center pl-3.5 pr-1 gap-1 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/30 transition-all"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const nextUrl = normalizeUrl(frameUrlInput);
                      if (!nextUrl) return;
                      navigateActiveLinkTo(nextUrl);
                    }}
                  >
                    {isIframeLoading && (
                      <Loader2 size={12} className="animate-spin text-blue-600 shrink-0" />
                    )}
                    <input
                      type="text"
                      value={frameUrlInput}
                      onChange={(e) => setFrameUrlInput(e.target.value)}
                      className="flex-1 min-w-0 h-7 bg-transparent text-[12.5px] text-slate-900 outline-none"
                    />
                    <TipBtn
                      tooltip={historyMenuOpen ? 'Close History' : 'URL History'}
                      onClick={() => setHistoryMenuOpen((v) => !v)}
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        historyMenuOpen
                          ? 'bg-slate-900/10 text-slate-900'
                          : 'text-slate-500 hover:bg-slate-900/5 hover:text-slate-900'
                      }`}
                    >
                      {historyMenuOpen ? <X size={13} /> : <History size={13} />}
                    </TipBtn>
                    {isIframeLoading && (
                      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-100 overflow-hidden">
                        <div className="h-full w-1/2 bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600 animate-pulse rounded-full" />
                      </div>
                    )}
                  </form>

                  <div className="flex items-center gap-1">
                    <TipBtn
                      tooltip="Edit Mode"
                      onClick={() => editorCmdRef.current?.('toggleEdit')}
                      className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        isEditActive ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Pencil size={15} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Comment Mode"
                      onClick={() => editorCmdRef.current?.('toggleComment')}
                      className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        isCommentActive
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <MessageSquare size={15} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Website CSS Grid"
                      onClick={() => editorCmdRef.current?.('toggleGrid')}
                      className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        editorUi.showGrid ? 'text-rose-600 bg-rose-50/80' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <LayoutGrid size={15} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="A11y & Contrast Audit"
                      onClick={() => editorCmdRef.current?.('toggleAudit')}
                      className={`relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        editorUi.auditMode ? 'text-rose-600 bg-rose-50/90' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Contrast size={15} strokeWidth={2.1} />
                      {editorUi.auditMode && (editorUi.auditCount || 0) > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                          {editorUi.auditCount}
                        </span>
                      )}
                    </TipBtn>

                    <TipBtn
                      tooltip="Design Tokens"
                      onClick={() => editorCmdRef.current?.('toggleTokens')}
                      className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        editorUi.tokensOpen
                          ? 'text-indigo-600 bg-indigo-50/90'
                          : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Palette size={15} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Antigravity Bridge"
                      onClick={() => setAgySettingsOpen(true)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 cursor-pointer transition-colors"
                    >
                      <Settings size={15} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Undo (Ctrl+Z)"
                      disabled={(editorUi.undoCount || 0) === 0}
                      onClick={() => editorCmdRef.current?.('undo')}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 disabled:opacity-30 cursor-pointer"
                    >
                      <Undo2 size={15} />
                    </TipBtn>

                    {(editorUi.totalChangesCount || 0) > 0 && (
                      <TipBtn
                        tooltip="Reset All Changes"
                        onClick={() => editorCmdRef.current?.('reset')}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-amber-600 hover:bg-amber-50 cursor-pointer"
                      >
                        <RotateCcw size={15} />
                      </TipBtn>
                    )}

                    <div className="w-px h-4 bg-slate-900/10 mx-1" />

                    <TipBtn
                      tooltip="Copy Patch Code"
                      onClick={() => {
                        editorCmdRef.current?.('copyPatch');
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1600);
                      }}
                      className={`h-9 px-4 rounded-full flex items-center gap-1.5 text-[12.5px] font-semibold cursor-pointer transition-all shadow-sm ${
                        copied ? 'bg-emerald-500 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                      }`}
                    >
                      {copied ? <Check size={14} strokeWidth={2.4} /> : <Copy size={14} strokeWidth={2.1} />}
                      <span>{copied ? 'Copied' : 'Copy Patch'}</span>
                    </TipBtn>
                  </div>
                </>
              ) : (
                <div className="inline-flex items-center gap-3">
                  <span className="text-[13.5px] font-extrabold tracking-wider text-slate-900 shrink-0">
                    VISUAI
                  </span>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCreateLink(urlInput);
                    }}
                    className="w-[260px] sm:w-[380px] h-9 rounded-full bg-slate-900/5 flex items-center pl-4 pr-1.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/30 transition-all"
                  >
                    <input
                      type="text"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="Enter URL"
                      className="flex-1 h-8 bg-transparent text-[13px] text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                    <TipBtn
                      tooltip={historyMenuOpen ? 'Close History' : 'URL History'}
                      onClick={() => setHistoryMenuOpen((v) => !v)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        historyMenuOpen
                          ? 'bg-slate-900/10 text-slate-900'
                          : 'text-slate-500 hover:bg-slate-900/5 hover:text-slate-900'
                      }`}
                    >
                      {historyMenuOpen ? <X size={14} /> : <History size={14} />}
                    </TipBtn>
                    <TipBtn
                      tooltip="Add Link"
                      type="submit"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                    >
                      <Plus size={15} />
                    </TipBtn>
                  </form>
                </div>
              )}
            </div>

            {/* Expanding Inside-Capsule URL History */}
            <div
              className={`w-0 min-w-full transition-[max-height,opacity,margin,padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden ${
                historyMenuOpen ? 'max-h-64 opacity-100 mt-2 pt-2 border-t border-slate-900/10' : 'max-h-0 opacity-0 mt-0 pt-0'
              }`}
            >
              <div className="flex items-center justify-between px-2 pb-1.5">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  URL History
                </span>
                {urlHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlHistory([]);
                      try {
                        localStorage.removeItem('visuai_url_history');
                      } catch {
                        // ignore
                      }
                    }}
                    className="text-[11px] text-rose-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={11} />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              {urlHistory.length === 0 ? (
                <div className="py-3 text-center text-[12px] text-slate-400">
                  No visited URLs yet.
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto flex flex-col gap-0.5 pr-1">
                  {urlHistory.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => {
                        setHistoryMenuOpen(false);
                        if (activeLink) {
                          navigateActiveLinkTo(u);
                        } else {
                          handleCreateLink(u);
                        }
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl text-[12px] text-slate-700 hover:bg-blue-50 hover:text-blue-600 truncate cursor-pointer transition-colors"
                    >
                      {u}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Merged Secondary Controls Row inside Main Top Capsule (Left/Right Screen Focus, 4 Screen Toggles, Editable Size) */}
            {activeLink && !exitingStage && (
              <div className="mt-1.5 pt-1.5 border-t border-slate-900/[0.06] flex items-center justify-between gap-2 px-1 text-[11px]">
                <TipBtn
                  tooltip="Previous Screen"
                  disabled={orderedVisibleVariants.length <= 1}
                  onClick={() => stepFocusedScreen(-1)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </TipBtn>

                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                  {editingSize?.variant === focusedVariant ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const w = Math.max(280, Math.min(2400, Number(editingSize.w) || focusedSize.width));
                        const h = Math.max(300, Math.min(2400, Number(editingSize.h) || focusedSize.height));
                        setScreenSizes((prev) => ({ ...prev, [focusedVariant]: { width: w, height: h } }));
                        setEditingSize(null);
                      }}
                      className="inline-flex items-center gap-1 bg-slate-100 rounded-full px-2 py-0.5"
                    >
                      <input
                        autoFocus
                        type="number"
                        value={editingSize.w}
                        onChange={(e) => setEditingSize((s) => ({ ...s, w: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Escape' && setEditingSize(null)}
                        className="w-12 bg-white rounded px-1 text-center font-mono text-[10.5px] outline-none border border-blue-400"
                      />
                      <span className="text-slate-400">×</span>
                      <input
                        type="number"
                        value={editingSize.h}
                        onChange={(e) => setEditingSize((s) => ({ ...s, h: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Escape' && setEditingSize(null)}
                        className="w-12 bg-white rounded px-1 text-center font-mono text-[10.5px] outline-none border border-blue-400"
                      />
                      <button type="submit" className="hidden" />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onDoubleClick={() =>
                        setEditingSize({
                          variant: focusedVariant,
                          w: String(focusedSize.width),
                          h: String(focusedSize.height),
                        })
                      }
                      title="Double-click to edit width × height"
                      className="px-2 py-0.5 rounded-full bg-slate-900/5 hover:bg-slate-900/10 font-mono text-[10.5px] text-slate-600 cursor-text"
                    >
                      {focusedSize.width}×{focusedSize.height}
                    </button>
                  )}

                  <div className="w-px h-3.5 bg-slate-900/10 mx-0.5" />

                  {SCREEN_DEFS.map((sd) => {
                    const Icon = sd.icon;
                    const isOn = visibleScreens.includes(sd.variant);
                    const isFocus = focusedVariant === sd.variant;
                    return (
                      <button
                        key={sd.variant}
                        type="button"
                        onClick={() => toggleScreen(sd.variant)}
                        title={`Toggle ${sd.label} (${sd.width}px)`}
                        className={`h-6 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                          isFocus
                            ? 'bg-blue-600 text-white shadow-sm'
                            : isOn
                              ? 'bg-slate-900/10 text-slate-900'
                              : 'text-slate-500 hover:bg-slate-900/5 hover:text-slate-800'
                        }`}
                      >
                        <Icon size={11} />
                        <span>{sd.label}</span>
                      </button>
                    );
                  })}
                </div>

                <TipBtn
                  tooltip="Next Screen"
                  disabled={orderedVisibleVariants.length <= 1}
                  onClick={() => stepFocusedScreen(1)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight size={14} />
                </TipBtn>
              </div>
            )}
          </header>

          {/* 3 Compact Feature Cards (Empty State Only) */}
          {isCenteredEmpty && (
            <div className="absolute top-[64px] left-1/2 -translate-x-1/2 z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 w-[min(740px,92vw)] pointer-events-auto">
              <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-900/10 p-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.05)]">
                <div className="w-7 h-7 rounded-xl bg-slate-900/5 text-slate-700 flex items-center justify-center mb-2">
                  <Layers size={15} />
                </div>
                <div className="text-[12.5px] font-semibold text-slate-800 mb-0.5">
                  Multi-Viewport Library
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-500">
                  Organize links with categories and notes, then inspect Wide, Desktop, Tablet, and Mobile side-by-side.
                </p>
              </div>
              <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-900/10 p-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.05)]">
                <div className="w-7 h-7 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                  <Pencil size={15} />
                </div>
                <div className="text-[12.5px] font-semibold text-slate-800 mb-0.5">
                  Live Visual Editing
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-500">
                  Focus any screen to move, resize, rotate, edit text, or inspect real CSS grids and WCAG contrast.
                </p>
              </div>
              <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-900/10 p-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.05)]">
                <div className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-2">
                  <MessageSquare size={15} />
                </div>
                <div className="text-[12.5px] font-semibold text-slate-800 mb-0.5">
                  Screen-Aware Patch
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-500">
                  Pin comments per screen size and export a clean patch stating exactly which viewport each note targets.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {activeLink ? (
        <>
          {/* 1:1 Real-Size Multi-Screen Horizontal Stage (No Canvas Zoom/Pan, Sticky Screen Pills) */}
          <div
            className={`pt-28 pb-10 flex-1 w-full overflow-x-auto overflow-y-auto px-8 ${
              exitingStage ? 'visuai-stage-exit' : 'visuai-stage-enter'
            }`}
          >
            <div className="min-w-max mx-auto flex items-start justify-center gap-8">
              {SCREEN_DEFS.filter((sd) => visibleScreens.includes(sd.variant)).map((sd) => {
                const isFocused = focusedVariant === sd.variant;
                const logical = screenSizes[sd.variant] || { width: sd.width, height: sd.height };
                const visW = logical.width;
                const visH = logical.height;
                const sbRect = stageBoxRefs.current[sd.variant]?.getBoundingClientRect();

                const handles = [
                  {
                    axis: 'w',
                    cx: sbRect ? sbRect.left - 18 : -9999,
                    cy: sbRect ? sbRect.top + sbRect.height / 2 : -9999,
                    posClass: 'top-1/2 -left-5 -translate-y-1/2 w-5 h-14 cursor-ew-resize',
                    pillClass: 'w-2 h-11 rounded-full',
                  },
                  {
                    axis: 'e',
                    cx: sbRect ? sbRect.right + 18 : -9999,
                    cy: sbRect ? sbRect.top + sbRect.height / 2 : -9999,
                    posClass: 'top-1/2 -right-5 -translate-y-1/2 w-5 h-14 cursor-ew-resize',
                    pillClass: 'w-2 h-11 rounded-full',
                  },
                  {
                    axis: 's',
                    cx: sbRect ? sbRect.left + sbRect.width / 2 : -9999,
                    cy: sbRect ? sbRect.bottom + 18 : -9999,
                    posClass: '-bottom-5 left-1/2 -translate-x-1/2 w-14 h-5 cursor-ns-resize',
                    pillClass: 'w-11 h-2 rounded-full',
                  },
                  {
                    axis: 'se',
                    cx: sbRect ? sbRect.right + 16 : -9999,
                    cy: sbRect ? sbRect.bottom + 16 : -9999,
                    posClass: '-bottom-5 -right-5 w-6 h-6 cursor-nwse-resize',
                    pillClass: 'w-3 h-3 rounded-full',
                  },
                ];

                return (
                  <div
                    key={sd.variant}
                    style={{ width: visW }}
                    className="flex flex-col items-start shrink-0"
                  >
                    {/* Horizontally Sticky Screen Label Capsule (stays visible while part of screen scrolls off-left) */}
                    <div className="sticky left-4 z-10 mb-2.5 inline-flex items-center">
                      <div
                        onClick={() => !isFocused && focusScreen(sd.variant)}
                        className={`h-7 pl-3 pr-1.5 rounded-full inline-flex items-center gap-2 text-[11.5px] font-semibold transition-all shadow-sm ${
                          isFocused
                            ? 'bg-blue-600 text-white'
                            : 'bg-white border border-slate-900/10 text-slate-700 hover:border-blue-400 cursor-pointer'
                        }`}
                      >
                        <span>{sd.label}</span>
                        <span>•</span>
                        {editingSize?.variant === sd.variant ? (
                          <form
                            onClick={(e) => e.stopPropagation()}
                            onSubmit={(e) => {
                              e.preventDefault();
                              const w = Math.max(280, Math.min(2400, Number(editingSize.w) || logical.width));
                              const h = Math.max(300, Math.min(2400, Number(editingSize.h) || logical.height));
                              setScreenSizes((prev) => ({ ...prev, [sd.variant]: { width: w, height: h } }));
                              setEditingSize(null);
                            }}
                            className="inline-flex items-center gap-0.5 text-slate-900"
                          >
                            <input
                              autoFocus
                              type="number"
                              value={editingSize.w}
                              onChange={(e) => setEditingSize((s) => ({ ...s, w: e.target.value }))}
                              onKeyDown={(e) => e.key === 'Escape' && setEditingSize(null)}
                              className="w-11 bg-white rounded px-1 text-center font-mono text-[10.5px] outline-none"
                            />
                            <span>×</span>
                            <input
                              type="number"
                              value={editingSize.h}
                              onChange={(e) => setEditingSize((s) => ({ ...s, h: e.target.value }))}
                              onKeyDown={(e) => e.key === 'Escape' && setEditingSize(null)}
                              className="w-11 bg-white rounded px-1 text-center font-mono text-[10.5px] outline-none"
                            />
                            <button type="submit" className="hidden" />
                          </form>
                        ) : (
                          <span
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setEditingSize({
                                variant: sd.variant,
                                w: String(logical.width),
                                h: String(logical.height),
                              });
                            }}
                            title="Double-click to edit size"
                            className="font-mono text-[10.5px] opacity-90 cursor-text"
                          >
                            {logical.width}×{logical.height}
                          </span>
                        )}
                        {visibleScreens.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleScreen(sd.variant);
                            }}
                            className={`w-4 h-4 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              isFocused
                                ? 'hover:bg-white/20 text-white/90'
                                : 'hover:bg-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                            title={`Close ${sd.label}`}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Screen Frame Box (1:1 real size, pushing neighbors on resize) */}
                    <div
                      ref={(el) => {
                        stageBoxRefs.current[sd.variant] = el;
                      }}
                      onClick={() => !isFocused && focusScreen(sd.variant)}
                      style={{
                        width: visW,
                        height: visH,
                        borderRadius: 10,
                        boxShadow: isFocused
                          ? '0 1px 2px rgba(15,23,42,0.03), 0 4px 8px rgba(15,23,42,0.04), 0 12px 24px rgba(15,23,42,0.06), 0 28px 56px rgba(15,23,42,0.09), 0 48px 96px rgba(15,23,42,0.08)'
                          : '0 2px 6px rgba(15,23,42,0.04), 0 12px 28px rgba(15,23,42,0.07)',
                      }}
                      className={`relative bg-white shrink-0 transition-[box-shadow,border-color] duration-150 ${
                        isFocused
                          ? 'border-2 border-blue-600'
                          : 'border border-slate-900/10 opacity-90 hover:opacity-100 hover:border-blue-400 cursor-pointer'
                      }`}
                    >
                      <div className="relative w-full h-full overflow-hidden rounded-[8px]">
                        <iframe
                          ref={isFocused ? iframeRef : undefined}
                          src={getIframeSrc(activeLink.loadedUrl || activeLink.url)}
                          onLoad={isFocused ? handleIframeLoad : undefined}
                          title={`${activeLink.title}-${sd.variant}`}
                          style={{ width: logical.width, height: logical.height }}
                          className={`border-0 bg-white ${!isFocused ? 'pointer-events-none' : ''}`}
                        />
                        {isFocused && (
                          <div
                            ref={stageOverlayRef}
                            data-ve-stage-overlay="true"
                            className={`absolute inset-0 ${
                              !hasSameOriginDom && isCommentActive ? 'pointer-events-auto' : 'pointer-events-none'
                            }`}
                          />
                        )}
                      </div>

                      {/* Unscaled Proximity Resize Handles */}
                      {handles.map((h) => {
                        const dx = stageMouse.x - h.cx;
                        const dy = stageMouse.y - h.cy;
                        const dist = Math.hypot(dx, dy);
                        const isNear = dist < 56;
                        const prox = isNear ? Math.max(0, 1 - dist / 56) : 0;
                        const pullX = isNear ? Math.round(dx * 0.16) : 0;
                        const pullY = isNear ? Math.round(dy * 0.16) : 0;
                        return (
                          <div
                            key={`${sd.variant}-${h.axis}`}
                            onMouseDown={(e) => startScreenResize(e, sd.variant, h.axis)}
                            style={{
                              opacity: isNear ? Math.min(1, 0.35 + prox * 0.65) : 0,
                              transform: isNear
                                ? `translate(${pullX}px, ${pullY}px) scale(${1 + prox * 0.15})`
                                : 'scale(0.65)',
                              pointerEvents: isNear ? 'auto' : 'none',
                            }}
                            className={`absolute ${h.posClass} flex items-center justify-center transition-[opacity,transform] duration-150 ease-out z-20`}
                          >
                            <span className={`${h.pillClass} bg-white border-2 border-blue-600 shadow-md block`} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Overlay ONLY attached to the focused screen */}
          {iframeRoot && (
            <VisualEditorOverlay
              key={`${activeLink.id}-${focusedVariant}`}
              rootRef={overlayRootRef}
              rootNode={iframeRoot}
              pageLabel={activeLink.url}
              viewportInfo={{
                variant: focusedVariant,
                width: focusedSize.width,
                height: focusedSize.height,
              }}
              hideConsole={true}
              initialEditMode={false}
              commandRef={editorCmdRef}
              onUiStateChange={setEditorUi}
            />
          )}
        </>
      ) : links.length > 0 ? (
        /* Clean Link Library Home View (Search with animated results + Notes, No Categories) */
        <div className="flex-1 w-full overflow-y-auto pt-20 pb-12 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto">
            {/* Search Bar */}
            <div className="mb-6 flex items-center justify-center">
              <div className="relative w-full max-w-md">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search links, titles, or notes..."
                  className="w-full h-9 pl-9 pr-3.5 rounded-full bg-white/95 border border-slate-900/10 text-[12.5px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 shadow-sm"
                />
              </div>
            </div>

            {/* Links Grid */}
            {filteredLinks.length === 0 ? (
              <div className="py-16 text-center text-[13px] text-slate-400">
                No matching links found.
              </div>
            ) : (
              <div
                key={searchQuery}
                className="visuai-capsule-in grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
              >
                {filteredLinks.map((item) => {
                  const isEntering = enteringId === item.id;
                  const isDeleting = deletingIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`group visuai-card-add rounded-2xl bg-white border border-slate-900/10 shadow-[0_4px_16px_rgba(15,23,42,0.05)] hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)] hover:-translate-y-1 transition-all duration-200 flex flex-col overflow-hidden ${
                        isDeleting ? 'opacity-0 scale-90 pointer-events-none' : isEntering ? 'scale-105 opacity-0' : ''
                      }`}
                    >
                      {/* Live Screenshot Preview */}
                      <div
                        onClick={() => enterStageWithMotion(item.id)}
                        className="relative w-full aspect-[16/10] bg-slate-50 border-b border-slate-900/5 overflow-hidden cursor-pointer"
                      >
                        <iframe
                          src={getIframeSrc(item.url)}
                          title={item.title}
                          style={{
                            width: 1280,
                            height: 800,
                            transform: 'scale(0.3)',
                            transformOrigin: 'top left',
                          }}
                          className="border-0 pointer-events-none bg-white"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteLink(item.id);
                          }}
                          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/95 border border-slate-900/10 text-slate-500 hover:text-rose-600 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                          title="Remove link"
                        >
                          <X size={13} />
                        </button>
                      </div>

                      {/* Card Body: Title & Note */}
                      <div className="p-3.5 flex flex-col gap-2.5">
                        <button
                          type="button"
                          onClick={() => enterStageWithMotion(item.id)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <div className="text-[13px] font-bold text-slate-900 truncate hover:text-blue-600 transition-colors">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{item.url}</div>
                        </button>

                        <div className="flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-900/[0.06] px-2.5 py-1.5">
                          <StickyNote size={12} className="text-slate-400 shrink-0" />
                          <input
                            type="text"
                            value={item.note || ''}
                            onChange={(e) => {
                              const note = e.target.value;
                              setLinks((prev) =>
                                prev.map((l) => (l.id === item.id ? { ...l, note } : l))
                              );
                            }}
                            placeholder="Add a note..."
                            dir="auto"
                            className="w-full bg-transparent text-[11.5px] text-slate-700 placeholder:text-slate-400 outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Antigravity Bridge Settings Modal */}
      {agySettingsOpen && (
        <div
          onClick={() => setAgySettingsOpen(false)}
          className="fixed inset-0 bg-slate-900/25 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-900/10 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-[14px] font-bold text-slate-900">Antigravity Bridge</h3>
                <p className="text-[11.5px] text-slate-500">
                  Connect VISUAI directly to local Antigravity ConversationService (HTTP+JSON).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAgySettingsOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 mb-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Server Address (ANTIGRAVITY_LS_ADDRESS)
                </label>
                <input
                  type="text"
                  value={agyConfig.address}
                  onChange={(e) => setAgyConfig((c) => ({ ...c, address: e.target.value }))}
                  placeholder="127.0.0.1:xxxxx (auto-detected if running inside Antigravity)"
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  CSRF Token (ANTIGRAVITY_CSRF_TOKEN)
                </label>
                <input
                  type="password"
                  value={agyConfig.csrfToken}
                  onChange={(e) => setAgyConfig((c) => ({ ...c, csrfToken: e.target.value }))}
                  placeholder="Optional if Vite started by Antigravity"
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Project ID (optional)
                </label>
                <input
                  type="text"
                  value={agyConfig.projectId}
                  onChange={(e) => setAgyConfig((c) => ({ ...c, projectId: e.target.value }))}
                  placeholder="ANTIGRAVITY_PROJECT_ID"
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {agyStatus && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-slate-100 text-[11.5px] font-medium text-slate-700">
                {agyStatus}
              </div>
            )}

            <div className="mb-4 rounded-xl bg-slate-50 border border-slate-900/10 p-3 text-[11px] text-slate-600">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-slate-700">How to get these values</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                    agyEnvDetected?.available
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {agyEnvDetected?.available ? 'Auto-detected' : 'Manual / Env'}
                </span>
              </div>
              <p className="leading-relaxed mb-2">
                When <code className="px-1 py-0.5 rounded bg-white border border-slate-200">npm run dev</code> is started from Antigravity, values are auto-detected. Otherwise run this in your Antigravity terminal:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 font-mono text-[10.5px] text-slate-800">
                <span>env | grep ANTIGRAVITY_</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText('env | grep ANTIGRAVITY_');
                    setCopiedAgyCmd(true);
                    setTimeout(() => setCopiedAgyCmd(false), 1400);
                  }}
                  className="text-[10px] font-sans font-semibold text-blue-600 hover:text-blue-700 cursor-pointer shrink-0"
                >
                  {copiedAgyCmd ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              {activeLink ? (
                <button
                  type="button"
                  onClick={sendPatchToAntigravity}
                  className="h-9 px-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send size={13} />
                  <span>Send Patch to Antigravity</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem('visuai_agy_bridge', JSON.stringify(agyConfig));
                  } catch {
                    // ignore
                  }
                  setAgySettingsOpen(false);
                }}
                className="h-9 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
