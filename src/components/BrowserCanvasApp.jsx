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
  Loader2,
  Search,
  StickyNote,
  Sun,
  Moon,
} from 'lucide-react';
import VisualEditorOverlay from './VisualEditorOverlay';

const SCREEN_DEFS = [
  { variant: 'wide', label: 'Wide', width: 1440, height: 700, icon: Maximize2 },
  { variant: 'desktop', label: 'Desktop', width: 1280, height: 700, icon: Monitor },
  { variant: 'tablet', label: 'Tablet', width: 768, height: 700, icon: Tablet },
  { variant: 'mobile', label: 'Mobile', width: 390, height: 700, icon: Smartphone },
];

const BUILT_IN_DEMO_URL = 'https://visuai.demo/landing';

const BUILT_IN_DEMO_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>VISUAI Interactive Demo</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; background: #ffffff; line-height: 1.5; }
  .nav { display: flex; align-items: center; justify-content: space-between; padding: 20px 32px; border-bottom: 1px solid #e2e8f0; gap: 16px; }
  .logo { font-weight: 800; font-size: 16px; letter-spacing: 0.04em; }
  .nav-links { display: flex; gap: 20px; font-size: 14px; color: #475569; }
  .btn { background: #2563eb; color: #ffffff; border: 0; padding: 10px 18px; border-radius: 999px; font-weight: 600; font-size: 13px; cursor: pointer; }
  .hero { max-width: 960px; margin: 0 auto; padding: 64px 32px 48px; text-align: center; }
  .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; background: #eff6ff; color: #93c5fd; font-size: 12px; font-weight: 600; margin-bottom: 16px; }
  h1 { font-size: 42px; line-height: 1.15; font-weight: 800; margin-bottom: 16px; color: #0f172a; }
  .subtitle { font-size: 17px; color: #475569; max-width: 600px; margin: 0 auto 28px; }
  .grid { max-width: 960px; margin: 0 auto; padding: 0 32px 64px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
  .card { border: 1px solid #e2e8f0; border-radius: 16px; padding: 22px; background: #f8fafc; }
  .card h3 { font-size: 16px; font-weight: 700; margin-bottom: 8px; }
  .card p { font-size: 13.5px; color: #64748b; }
  @media (max-width: 720px) { .grid { grid-template-columns: 1fr; } h1 { font-size: 30px; } }
</style>
</head>
<body>
  <header class="nav">
    <div class="logo">ACME STUDIO</div>
    <nav class="nav-links"><span>Product</span><span>Pricing</span><span>Docs</span></nav>
    <button class="btn">Get Started</button>
  </header>
  <section class="hero">
    <span class="badge">Live Visual Sandbox</span>
    <h1>Design, inspect, and ship UI faster.</h1>
    <p class="subtitle">Double-click any heading or paragraph in Edit Mode to change text, drag elements to adjust spacing, or pin comments per viewport.</p>
    <button class="btn">Launch Workspace</button>
  </section>
  <section class="grid">
    <div class="card"><h3>Spatial Viewports</h3><p>Compare Wide, Desktop, Tablet, and Mobile side-by-side in real 1:1 scale.</p></div>
    <div class="card"><h3>Live DOM Editing</h3><p>Move, resize, rotate, and edit copy directly inside the rendered page.</p></div>
    <div class="card"><h3>WCAG & CSS Grid</h3><p>Inspect real CSS Grid tracks, measure Alt-hover redlines, and audit contrast.</p></div>
  </section>
</body>
</html>`;

function normalizeUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^demo$/i.test(trimmed)) return BUILT_IN_DEMO_URL;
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

function injectBridgeHtml(html, targetUrl) {
  try {
    const finalUrlObj = new URL(targetUrl);
    const cleaned = html.replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '');
    const navScript = `<script>(function(){
      var baseOrigin = ${JSON.stringify(finalUrlObj.origin)};
      var toTargetUrl = function(raw) {
        try {
          var u = new URL(raw, baseOrigin + window.location.pathname + window.location.search);
          if (u.origin === window.location.origin) {
            return new URL(u.pathname + u.search + u.hash, baseOrigin).href;
          }
          return u.href;
        } catch(err) { return raw; }
      };
      window.open = function(u) {
        if (u) window.parent.postMessage({ type: 'VISUAI_NAVIGATE', url: toTargetUrl(u) }, '*');
        return null;
      };
      document.addEventListener('click', function(e) {
        if (window.__visuaiBlockNav) return;
        if (e.defaultPrevented) return;
        var el = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
        var a = el && el.closest ? el.closest('a[href]') : null;
        if (!a) return;
        var raw = a.getAttribute('href') || '';
        if (!raw || raw.startsWith('#') || raw.startsWith('javascript:') || raw.startsWith('mailto:') || raw.startsWith('tel:')) return;
        e.preventDefault();
        e.stopPropagation();
        window.parent.postMessage({ type: 'VISUAI_NAVIGATE', url: toTargetUrl(raw) }, '*');
      }, false);
    })();</script>`;
    const baseTag = `<base href="${targetUrl}" />${navScript}`;
    if (/<head[^>]*>/i.test(cleaned)) {
      return cleaned.replace(/<head[^>]*>/i, (m) => `${m}${baseTag}`);
    }
    return `${baseTag}${cleaned}`;
  } catch {
    return html;
  }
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

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('visuai_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const isDark = theme === 'dark';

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

  // Stage multi-screen state (1:1 real size, fixed 4 viewports: wide, desktop, tablet, mobile)
  const [visibleScreens, setVisibleScreens] = useState(['desktop']);
  const [focusedVariant, setFocusedVariant] = useState('desktop');
  const [screenSizes, setScreenSizes] = useState({
    wide: { width: 1440, height: 700 },
    desktop: { width: 1280, height: 700 },
    tablet: { width: 768, height: 700 },
    mobile: { width: 390, height: 700 },
  });
  const [editingSize, setEditingSize] = useState(null); // { variant, w, h } | null
  const [resizingState, setResizingState] = useState(null); // { variant, axis } | null
  const [stagePan, setStagePan] = useState({ x: 0, y: 0 });
  const [isPanningStage, setIsPanningStage] = useState(false);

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

  const iframeRefs = useRef({});
  const stageScrollRef = useRef(null);
  const stageBoxRefs = useRef({});
  const screenBtnRefs = useRef({});
  const srcDocCacheRef = useRef({});
  const [srcDocMap, setSrcDocMap] = useState({});
  const [focusPill, setFocusPill] = useState({ left: 0, width: 0, ready: false });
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
      localStorage.setItem('visuai_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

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

  const bindFocusedIframeRoot = (variant) => {
    const el = iframeRefs.current[variant];
    if (!el) return;
    try {
      const doc = el.contentDocument;
      if (doc?.body && doc.readyState !== 'loading') {
        overlayRootRef.current = doc.body;
        setIframeRoot(doc.body);
        setHasSameOriginDom(true);
        setIsIframeLoading(false);
        return;
      }
    } catch {
      // cross-origin
    }
    if (stageOverlayRef.current) {
      overlayRootRef.current = stageOverlayRef.current;
      setIframeRoot(stageOverlayRef.current);
      setHasSameOriginDom(false);
    }
  };

  useEffect(() => {
    if (!activeLink) return;
    const targetUrl = activeLink.loadedUrl || activeLink.url;
    if (!targetUrl) return;
    if (targetUrl.startsWith(BUILT_IN_DEMO_URL)) {
      srcDocCacheRef.current[targetUrl] = BUILT_IN_DEMO_HTML;
      setSrcDocMap((prev) => ({ ...prev, [targetUrl]: BUILT_IN_DEMO_HTML }));
      return;
    }
    if (import.meta.env.DEV || srcDocCacheRef.current[targetUrl]) return;
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin === window.location.origin || /^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname)) {
        return;
      }
    } catch {
      return;
    }

    let cancelled = false;
    const fetchHtml = async () => {
      const customProxy = (() => {
        try {
          return localStorage.getItem('visuai_custom_proxy') || '';
        } catch {
          return '';
        }
      })();
      const endpoints = [
        ...(customProxy ? [`${customProxy}${encodeURIComponent(targetUrl)}`] : []),
        `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
        `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`,
      ];
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep);
          if (!res.ok) continue;
          const html = await res.text();
          if (html && !cancelled) {
            const wrapped = injectBridgeHtml(html, targetUrl);
            srcDocCacheRef.current[targetUrl] = wrapped;
            setSrcDocMap((prev) => ({ ...prev, [targetUrl]: wrapped }));
            return;
          }
        } catch {
          // try next fallback
        }
      }
    };
    fetchHtml();
    return () => {
      cancelled = true;
    };
  }, [activeLink?.id, activeLink?.loadedUrl, activeLink?.url]);

  // Rebind overlay immediately whenever activeLinkId or focusedVariant changes (even if iframe was already loaded!)
  useEffect(() => {
    if (!activeLinkId) return;
    const t = setTimeout(() => bindFocusedIframeRoot(focusedVariant), 30);
    return () => clearTimeout(t);
  }, [activeLinkId, focusedVariant]);

  useEffect(() => {
    if (!activeLinkId) {
      setFocusPill({ left: 0, width: 0, ready: false });
      return;
    }
    const updatePill = () => {
      const btn = screenBtnRefs.current[focusedVariant];
      if (btn) {
        setFocusPill({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
      }
    };
    const raf = requestAnimationFrame(updatePill);
    return () => cancelAnimationFrame(raf);
  }, [activeLinkId, focusedVariant, visibleScreens]);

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
          loadedUrl: href,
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
    setStagePan({ x: 0, y: 0 });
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

  const scrollScreenToCenter = (variant) => {
    setTimeout(() => {
      stageBoxRefs.current[variant]?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }, 50);
  };

  const focusScreen = (variant) => {
    if (variant !== focusedVariant) {
      setFocusedVariant(variant);
      setStagePan((p) => ({ ...p, x: 0 }));
    }
    scrollScreenToCenter(variant);
  };

  // Top bar screen button: create if not open, then select/focus & scroll to it
  const selectOrOpenScreen = (variant) => {
    if (!visibleScreens.includes(variant)) {
      const curH = screenSizes[focusedVariant]?.height || 700;
      const def = SCREEN_DEFS.find((d) => d.variant === variant);
      setScreenSizes((prev) => ({
        ...prev,
        [variant]: { width: prev[variant]?.width || def.width, height: curH },
      }));
      setVisibleScreens((prev) => [...prev, variant]);
    }
    focusScreen(variant);
  };

  const closeScreen = (variant) => {
    if (visibleScreens.length <= 1) return;
    const next = visibleScreens.filter((v) => v !== variant);
    setVisibleScreens(next);
    if (focusedVariant === variant) {
      focusScreen(next[0]);
    }
  };

  const handleIframeLoad = (variant) => {
    if (variant !== focusedVariant) return;
    setIsIframeLoading(false);
    try {
      const doc = iframeRefs.current[variant]?.contentDocument;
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
    setResizingState({ variant, axis });
    const startX = e.clientX;
    const startY = e.clientY;
    const init = screenSizes[variant];

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      setScreenSizes((prev) => {
        let nextW = prev[variant].width;
        let nextH = prev[variant].height;
        if (axis.includes('e')) nextW = Math.max(280, Math.round(init.width + dx));
        if (axis.includes('w')) nextW = Math.max(280, Math.round(init.width - dx * 2));
        if (axis.includes('s')) nextH = Math.max(300, Math.round(init.height + dy));
        if (axis.includes('n')) nextH = Math.max(300, Math.round(init.height - dy));
        return { ...prev, [variant]: { width: nextW, height: nextH } };
      });
    };

    const cleanup = () => {
      setResizingState(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  const startStagePan = (e) => {
    if (e.button !== 0) return;
    if (e.target !== e.currentTarget && !e.target.dataset?.stageCanvas) return;
    setIsPanningStage(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const initPan = { ...stagePan };

    const onMove = (ev) => {
      const nx = Math.max(-420, Math.min(420, initPan.x + (ev.clientX - startX)));
      const ny = Math.max(-180, Math.min(180, initPan.y + (ev.clientY - startY)));
      setStagePan({ x: nx, y: ny });
    };
    const cleanup = () => {
      setIsPanningStage(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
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
    ? '0 2px 4px rgba(15,23,42,0.06), 0 8px 16px rgba(15,23,42,0.08), 0 20px 40px rgba(15,23,42,0.12), 0 18px 56px rgba(245,158,11,0.18)'
    : isEditActive
      ? '0 2px 4px rgba(15,23,42,0.06), 0 8px 16px rgba(15,23,42,0.08), 0 20px 40px rgba(15,23,42,0.12), 0 18px 56px rgba(37,99,235,0.18)'
      : '0 2px 4px rgba(15,23,42,0.05), 0 8px 16px rgba(15,23,42,0.07), 0 20px 40px rgba(15,23,42,0.11)';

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
        backgroundColor: isDark ? '#0b0f17' : '#f3f5f8',
        backgroundImage: isDark
          ? 'radial-gradient(rgba(255, 255, 255, 0.10) 1.15px, transparent 1.15px)'
          : 'radial-gradient(rgba(15, 23, 42, 0.14) 1.15px, transparent 1.15px)',
        backgroundSize: '24px 24px',
      }}
      className={`fixed inset-0 overflow-hidden select-none flex flex-col transition-colors duration-200 ${
        isDark ? 'text-slate-100' : 'text-slate-900'
      }`}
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

      {/* Transparent drag-capture shield while resizing or panning so iframes never swallow pointerup */}
      {(resizingState || isPanningStage) && (
        <div className="fixed inset-0 z-[9990] cursor-grabbing" />
      )}

      {/* Top Bar (Full-width attached bar in Stage Mode; Capsule in Home Mode) */}
      <div
        className={`fixed z-[60] flex flex-col items-center pointer-events-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          activeLink
            ? 'top-0 left-0 right-0'
            : isCenteredEmpty
              ? 'left-4 right-4 top-[37%] -translate-y-1/2'
              : 'left-4 right-4 top-3 translate-y-0'
        }`}
      >
        <div
          ref={capsuleWrapRef}
          className={`relative pointer-events-auto flex flex-col items-center ${
            activeLink ? 'w-full' : ''
          }`}
        >
          <header
            key={activeLink ? 'stage-bar' : 'home-capsule'}
            style={{
              boxShadow: activeLink
                ? isDark
                  ? '0 2px 14px rgba(0,0,0,0.4)'
                  : '0 2px 12px rgba(15,23,42,0.06)'
                : capsuleShadow,
              transform: activeLink
                ? undefined
                : `translate3d(${capsuleProx.x}px, ${capsuleProx.y}px, 0)`,
            }}
            className={`visuai-capsule-in relative z-20 flex flex-col backdrop-blur-xl transition-[transform,opacity,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isDark
                ? 'bg-slate-900/95 border-white/10 text-slate-100'
                : 'bg-white/95 border-slate-900/10 text-slate-900'
            } ${
              activeLink
                ? 'w-full border-b px-4 py-2'
                : 'inline-flex max-w-[96vw] rounded-[24px] border p-1.5 pl-4'
            } ${isAnyEntering || exitingStage ? '-translate-y-6 opacity-0' : 'translate-y-0 opacity-100'}`}
          >
            <div className={activeLink ? 'w-full flex items-center justify-between gap-2 flex-wrap' : 'inline-flex items-center gap-2 w-max'}>
              {activeLink ? (
                <>
                  {/* Left: Back + VISUAI + Browser Nav + URL Input */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={exitStageWithMotion}
                      title="Back to Links (Cmd+Shift+O)"
                      className={`h-8 pl-2 pr-2.5 rounded-full inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isDark ? 'text-slate-100 hover:bg-white/10' : 'text-slate-800 hover:bg-slate-900/5'
                      }`}
                    >
                      <ArrowLeft size={15} />
                      <span className="text-[13px] font-extrabold tracking-wider">VISUAI</span>
                    </button>

                    <div className={`w-px h-4 mx-0.5 ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />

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
                            iframeRefs.current[focusedVariant]?.contentWindow?.history.back();
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <ArrowLeft size={15} />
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
                            iframeRefs.current[focusedVariant]?.contentWindow?.history.forward();
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <ArrowRight size={15} />
                    </TipBtn>
                    <TipBtn
                      tooltip="Reload"
                      onClick={() => {
                        const el = iframeRefs.current[focusedVariant];
                        if (el) {
                          setIsIframeLoading(true);
                          el.src = getIframeSrc(activeLink.url);
                        }
                      }}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <RotateCw size={14} />
                    </TipBtn>

                    <form
                      className={`relative overflow-hidden w-[180px] sm:w-[240px] h-8 rounded-full flex items-center pl-3 pr-1 gap-1 transition-all ${
                        isDark
                          ? 'bg-white/10 focus-within:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/40'
                          : 'bg-slate-900/5 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/30'
                      }`}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const nextUrl = normalizeUrl(frameUrlInput);
                        if (!nextUrl) return;
                        navigateActiveLinkTo(nextUrl);
                      }}
                    >
                      {isIframeLoading && (
                        <Loader2 size={12} className="animate-spin text-blue-500 shrink-0" />
                      )}
                      <input
                        type="text"
                        value={frameUrlInput}
                        onChange={(e) => setFrameUrlInput(e.target.value)}
                        className={`flex-1 min-w-0 h-7 bg-transparent text-[12px] outline-none ${
                          isDark ? 'text-slate-100' : 'text-slate-900'
                        }`}
                      />
                      <TipBtn
                        tooltip={historyMenuOpen ? 'Close History' : 'URL History'}
                        onClick={() => setHistoryMenuOpen((v) => !v)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          historyMenuOpen
                            ? isDark
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-900/10 text-slate-900'
                            : isDark
                              ? 'text-slate-300 hover:bg-white/10'
                              : 'text-slate-500 hover:bg-slate-900/5'
                        }`}
                      >
                        {historyMenuOpen ? <X size={13} /> : <History size={13} />}
                      </TipBtn>
                      {isIframeLoading && (
                        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-500/20 overflow-hidden">
                          <div className="h-full w-1/2 bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600 animate-pulse rounded-full" />
                        </div>
                      )}
                    </form>
                  </div>

                  {/* Center: 4 Screen Type Buttons with Smooth Sliding Blue Focus Capsule */}
                  <div
                    className={`relative inline-flex items-center gap-0.5 rounded-full p-0.5 ${
                      isDark ? 'bg-white/10' : 'bg-slate-900/5'
                    }`}
                  >
                    {focusPill.ready && (
                      <div
                        aria-hidden="true"
                        style={{ left: focusPill.left, width: focusPill.width }}
                        className="absolute top-0.5 bottom-0.5 rounded-full bg-blue-600 shadow-sm transition-[left,width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                      />
                    )}
                    {SCREEN_DEFS.map((sd) => {
                      const Icon = sd.icon;
                      const isOn = visibleScreens.includes(sd.variant);
                      const isFocus = focusedVariant === sd.variant;
                      return (
                        <button
                          key={sd.variant}
                          ref={(el) => {
                            if (el) screenBtnRefs.current[sd.variant] = el;
                          }}
                          type="button"
                          onClick={() => selectOrOpenScreen(sd.variant)}
                          title={`${isOn ? 'Focus' : 'Open & Focus'} ${sd.label}`}
                          className={`relative z-10 h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors duration-200 ${
                            isFocus
                              ? 'text-white'
                              : isOn
                                ? isDark
                                  ? 'bg-white/15 text-white'
                                  : 'bg-white/90 text-slate-900 shadow-sm'
                                : isDark
                                  ? 'text-slate-400 hover:text-slate-200'
                                  : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <Icon size={12} />
                          <span>{sd.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Edit, Comment, Grid, Audit, Tokens, Bridge, Theme, Undo, Copy Patch */}
                  <div className="flex items-center gap-1">
                    <TipBtn
                      tooltip="Edit Mode"
                      onClick={() => editorCmdRef.current?.('toggleEdit')}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        isEditActive
                          ? 'bg-blue-600 text-white shadow-sm'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Pencil size={14} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Comment Mode"
                      onClick={() => editorCmdRef.current?.('toggleComment')}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        isCommentActive
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <MessageSquare size={14} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Website CSS Grid"
                      onClick={() => editorCmdRef.current?.('toggleGrid')}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        editorUi.showGrid
                          ? 'text-rose-500 bg-rose-500/15'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <LayoutGrid size={14} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="A11y & Contrast Audit"
                      onClick={() => editorCmdRef.current?.('toggleAudit')}
                      className={`relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        editorUi.auditMode
                          ? 'text-rose-500 bg-rose-500/15'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Contrast size={14} strokeWidth={2.1} />
                      {editorUi.auditMode && (editorUi.auditCount || 0) > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                          {editorUi.auditCount}
                        </span>
                      )}
                    </TipBtn>

                    <TipBtn
                      tooltip="Design Tokens"
                      onClick={() => editorCmdRef.current?.('toggleTokens')}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        editorUi.tokensOpen
                          ? 'text-indigo-500 bg-indigo-500/15'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Palette size={14} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip="Antigravity Bridge"
                      onClick={() => setAgySettingsOpen(true)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Settings size={14} strokeWidth={2.1} />
                    </TipBtn>

                    <TipBtn
                      tooltip={isDark ? 'Light Theme' : 'Dark Theme'}
                      onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isDark ? 'text-amber-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      {isDark ? <Sun size={14} /> : <Moon size={14} />}
                    </TipBtn>

                    <TipBtn
                      tooltip="Undo (Ctrl+Z)"
                      disabled={(editorUi.undoCount || 0) === 0}
                      onClick={() => editorCmdRef.current?.('undo')}
                      className={`w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer ${
                        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Undo2 size={14} />
                    </TipBtn>

                    {(editorUi.totalChangesCount || 0) > 0 && (
                      <TipBtn
                        tooltip="Reset All Changes"
                        onClick={() => editorCmdRef.current?.('reset')}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-amber-500 hover:bg-amber-500/15 cursor-pointer"
                      >
                        <RotateCcw size={14} />
                      </TipBtn>
                    )}

                    <div className={`w-px h-4 mx-0.5 ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />

                    <TipBtn
                      tooltip="Copy Patch Code"
                      onClick={() => {
                        editorCmdRef.current?.('copyPatch');
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1600);
                      }}
                      className={`h-8 px-3.5 rounded-full flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer transition-all shadow-sm ${
                        copied ? 'bg-emerald-500 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                      }`}
                    >
                      {copied ? <Check size={13} strokeWidth={2.4} /> : <Copy size={13} strokeWidth={2.1} />}
                      <span>{copied ? 'Copied' : 'Copy Patch'}</span>
                    </TipBtn>
                  </div>
                </>
              ) : (
                <div className="inline-flex items-center gap-2.5">
                  <span className="text-[13.5px] font-extrabold tracking-wider shrink-0">
                    VISUAI
                  </span>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCreateLink(urlInput);
                    }}
                    className={`w-[240px] sm:w-[360px] h-9 rounded-full flex items-center pl-4 pr-1.5 transition-all ${
                      isDark
                        ? 'bg-white/10 focus-within:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/40'
                        : 'bg-slate-900/5 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/30'
                    }`}
                  >
                    <input
                      type="text"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="Enter URL"
                      className={`flex-1 h-8 bg-transparent text-[13px] outline-none ${
                        isDark ? 'text-slate-100 placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                    <TipBtn
                      tooltip={historyMenuOpen ? 'Close History' : 'URL History'}
                      onClick={() => setHistoryMenuOpen((v) => !v)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        historyMenuOpen
                          ? isDark
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-900/10 text-slate-900'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-500 hover:bg-slate-900/5'
                      }`}
                    >
                      {historyMenuOpen ? <X size={14} /> : <History size={14} />}
                    </TipBtn>
                    <TipBtn
                      tooltip="Add Link"
                      type="submit"
                      className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                        isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                      }`}
                    >
                      <Plus size={15} />
                    </TipBtn>
                  </form>
                  <TipBtn
                    tooltip="Try Interactive Demo"
                    onClick={() => handleCreateLink(BUILT_IN_DEMO_URL)}
                    className={`h-8 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      isDark ? 'bg-blue-500/20 text-blue-300 hover:bg-blue-500/30' : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                    }`}
                  >
                    Demo
                  </TipBtn>
                  <TipBtn
                    tooltip={isDark ? 'Light Theme' : 'Dark Theme'}
                    onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                    className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      isDark ? 'text-amber-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-900/5'
                    }`}
                  >
                    {isDark ? <Sun size={14} /> : <Moon size={14} />}
                  </TipBtn>
                </div>
              )}
            </div>

            {/* Expanding Inside-Capsule URL History */}
            <div
              className={`w-0 min-w-full transition-[max-height,opacity,margin,padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden ${
                historyMenuOpen
                  ? `max-h-64 opacity-100 mt-2 pt-2 border-t ${isDark ? 'border-white/10' : 'border-slate-900/10'}`
                  : 'max-h-0 opacity-0 mt-0 pt-0'
              }`}
            >
              <div className="flex items-center justify-between px-2 pb-1.5">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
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
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-[12px] truncate cursor-pointer transition-colors ${
                        isDark
                          ? 'text-slate-200 hover:bg-white/10 hover:text-blue-400'
                          : 'text-slate-700 hover:bg-blue-50 hover:text-blue-600'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </header>

          {/* 3 Compact Feature Cards (Empty State Only) */}
          {isCenteredEmpty && (
            <div className="absolute top-[64px] left-1/2 -translate-x-1/2 z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 w-[min(740px,92vw)] pointer-events-auto">
              {[
                {
                  icon: Layers,
                  iconBg: isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-900/5 text-slate-700',
                  title: 'Multi-Viewport Library',
                  desc: 'Organize links with notes, then inspect Wide, Desktop, Tablet, and Mobile side-by-side.',
                },
                {
                  icon: Pencil,
                  iconBg: isDark ? 'bg-blue-500/20 text-blue-400' : 'bg-blue-50 text-blue-600',
                  title: 'Live Visual Editing',
                  desc: 'Focus any screen to move, resize, rotate, edit text, or inspect real CSS grids and WCAG contrast.',
                },
                {
                  icon: MessageSquare,
                  iconBg: isDark ? 'bg-amber-500/20 text-amber-400' : 'bg-amber-50 text-amber-600',
                  title: 'Screen-Aware Patch',
                  desc: 'Pin comments per screen size and export a clean patch stating exactly which viewport each note targets.',
                },
              ].map((card) => {
                const CardIcon = card.icon;
                return (
                  <div
                    key={card.title}
                    className={`rounded-2xl backdrop-blur-md border p-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.05)] ${
                      isDark ? 'bg-slate-900/90 border-white/10' : 'bg-white/90 border-slate-900/10'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-xl flex items-center justify-center mb-2 ${card.iconBg}`}>
                      <CardIcon size={15} />
                    </div>
                    <div className="text-[12.5px] font-semibold mb-0.5">{card.title}</div>
                    <p className={`text-[11.5px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {card.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {activeLink ? (
        <>
          {/* 1:1 Real-Size Multi-Screen Horizontal Stage with Limited Background Pan */}
          <div
            ref={stageScrollRef}
            onPointerDown={startStagePan}
            className={`pt-24 pb-16 flex-1 w-full overflow-x-auto overflow-y-auto px-[22vw] cursor-grab active:cursor-grabbing ${
              exitingStage ? 'visuai-stage-exit' : 'visuai-stage-enter'
            }`}
          >
            <div
              data-stage-canvas="true"
              style={{ transform: `translate3d(${stagePan.x}px, ${stagePan.y}px, 0)` }}
              className="min-w-max mx-auto flex items-start justify-center gap-10 py-6"
            >
              {SCREEN_DEFS.filter((sd) => visibleScreens.includes(sd.variant)).map((sd) => {
                const isFocused = focusedVariant === sd.variant;
                const logical = screenSizes[sd.variant] || { width: sd.width, height: sd.height };
                const visW = logical.width;
                const visH = logical.height;
                const sbRect = stageBoxRefs.current[sd.variant]?.getBoundingClientRect();
                const isResizingThis = resizingState?.variant === sd.variant;

                // All 8 resize handles (4 edge centers + 4 corners, spaced cleanly away from frame edges)
                const handles = [
                  {
                    axis: 'n',
                    cx: sbRect ? sbRect.left + sbRect.width / 2 : -9999,
                    cy: sbRect ? sbRect.top - 14 : -9999,
                    posClass: '-top-5 left-1/2 -translate-x-1/2 w-14 h-5 cursor-ns-resize',
                    pillClass: 'w-10 h-2 rounded-full',
                  },
                  {
                    axis: 's',
                    cx: sbRect ? sbRect.left + sbRect.width / 2 : -9999,
                    cy: sbRect ? sbRect.bottom + 14 : -9999,
                    posClass: '-bottom-5 left-1/2 -translate-x-1/2 w-14 h-5 cursor-ns-resize',
                    pillClass: 'w-10 h-2 rounded-full',
                  },
                  {
                    axis: 'w',
                    cx: sbRect ? sbRect.left - 14 : -9999,
                    cy: sbRect ? sbRect.top + sbRect.height / 2 : -9999,
                    posClass: 'top-1/2 -left-5 -translate-y-1/2 w-5 h-14 cursor-ew-resize',
                    pillClass: 'w-2 h-10 rounded-full',
                  },
                  {
                    axis: 'e',
                    cx: sbRect ? sbRect.right + 14 : -9999,
                    cy: sbRect ? sbRect.top + sbRect.height / 2 : -9999,
                    posClass: 'top-1/2 -right-5 -translate-y-1/2 w-5 h-14 cursor-ew-resize',
                    pillClass: 'w-2 h-10 rounded-full',
                  },
                  {
                    axis: 'nw',
                    cx: sbRect ? sbRect.left - 12 : -9999,
                    cy: sbRect ? sbRect.top - 12 : -9999,
                    posClass: '-top-4 -left-4 w-6 h-6 cursor-nwse-resize',
                    pillClass: 'w-3 h-3 rounded-full',
                  },
                  {
                    axis: 'ne',
                    cx: sbRect ? sbRect.right + 12 : -9999,
                    cy: sbRect ? sbRect.top - 12 : -9999,
                    posClass: '-top-4 -right-4 w-6 h-6 cursor-nesw-resize',
                    pillClass: 'w-3 h-3 rounded-full',
                  },
                  {
                    axis: 'sw',
                    cx: sbRect ? sbRect.left - 12 : -9999,
                    cy: sbRect ? sbRect.bottom + 12 : -9999,
                    posClass: '-bottom-4 -left-4 w-6 h-6 cursor-nesw-resize',
                    pillClass: 'w-3 h-3 rounded-full',
                  },
                  {
                    axis: 'se',
                    cx: sbRect ? sbRect.right + 12 : -9999,
                    cy: sbRect ? sbRect.bottom + 12 : -9999,
                    posClass: '-bottom-4 -right-4 w-6 h-6 cursor-nwse-resize',
                    pillClass: 'w-3 h-3 rounded-full',
                  },
                ];

                return (
                  <div
                    key={sd.variant}
                    style={{ width: visW }}
                    className={`flex flex-col items-center shrink-0 ${
                      isResizingThis
                        ? ''
                        : 'transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]'
                    }`}
                  >
                    {/* Centered above screen; sticks at viewport edges only when screen scrolls partially off-screen */}
                    <div className="sticky left-4 right-4 z-10 mb-3 inline-flex items-center">
                      <div
                        onClick={() => !isFocused && focusScreen(sd.variant)}
                        className={`h-7 pl-3 pr-1.5 rounded-full inline-flex items-center gap-2 text-[11.5px] font-semibold transition-all shadow-sm ${
                          isFocused
                            ? 'bg-blue-600 text-white'
                            : isDark
                              ? 'bg-slate-800 border border-white/10 text-slate-200 hover:border-blue-400 cursor-pointer'
                              : 'bg-white border border-slate-900/10 text-slate-700 hover:border-blue-400 cursor-pointer'
                        }`}
                      >
                        <span>{sd.label}</span>
                        <span>•</span>
                        {editingSize?.variant === sd.variant ? (
                          <form
                            onClick={(e) => e.stopPropagation()}
                            onBlur={(e) => {
                              if (!e.currentTarget.contains(e.relatedTarget)) {
                                setEditingSize(null);
                              }
                            }}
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
                              closeScreen(sd.variant);
                            }}
                            className={`w-4 h-4 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              isFocused
                                ? 'hover:bg-white/20 text-white/90'
                                : isDark
                                  ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                                  : 'hover:bg-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                            title={`Close ${sd.label}`}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Screen Frame Box */}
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
                      className={`relative bg-white shrink-0 ${
                        isResizingThis
                          ? 'transition-[box-shadow,border-color] duration-150'
                          : 'transition-[width,height,box-shadow,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]'
                      } ${
                        isFocused
                          ? 'border-2 border-blue-600'
                          : isDark
                            ? 'border border-white/15 opacity-90 hover:opacity-100 hover:border-blue-400 cursor-pointer'
                            : 'border border-slate-900/10 opacity-90 hover:opacity-100 hover:border-blue-400 cursor-pointer'
                      }`}
                    >
                      <div className="relative w-full h-full overflow-hidden rounded-[8px]">
                        {(() => {
                          const targetUrl = activeLink.loadedUrl || activeLink.url;
                          const prodSrcDoc =
                            targetUrl === BUILT_IN_DEMO_URL
                              ? BUILT_IN_DEMO_HTML
                              : !import.meta.env.DEV
                                ? srcDocMap[targetUrl]
                                : undefined;
                          return (
                            <iframe
                              ref={(el) => {
                                if (el) iframeRefs.current[sd.variant] = el;
                              }}
                              src={prodSrcDoc ? undefined : getIframeSrc(targetUrl)}
                              srcDoc={prodSrcDoc}
                              onLoad={() => handleIframeLoad(sd.variant)}
                              title={`${activeLink.title}-${sd.variant}`}
                              style={{ width: logical.width, height: logical.height }}
                              className={`border-0 bg-white ${
                                !isFocused || resizingState || isPanningStage ? 'pointer-events-none' : ''
                              }`}
                            />
                          );
                        })()}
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

                      {/* All 8 Proximity Resize Handles (centered on edges & corners, enlarge when grabbed) */}
                      {handles.map((h) => {
                        const isGrabbed =
                          resizingState?.variant === sd.variant && resizingState?.axis === h.axis;
                        const dx = stageMouse.x - h.cx;
                        const dy = stageMouse.y - h.cy;
                        const dist = Math.hypot(dx, dy);
                        const isNear = isGrabbed || dist < 56;
                        const prox = isGrabbed ? 1 : isNear ? Math.max(0, 1 - dist / 56) : 0;
                        const pullX = !isGrabbed && isNear ? Math.round(dx * 0.14) : 0;
                        const pullY = !isGrabbed && isNear ? Math.round(dy * 0.14) : 0;
                        return (
                          <div
                            key={`${sd.variant}-${h.axis}`}
                            onPointerDown={(e) => startScreenResize(e, sd.variant, h.axis)}
                            style={{
                              opacity: isNear ? Math.min(1, 0.4 + prox * 0.6) : 0,
                              transform: isGrabbed
                                ? 'scale(1.3)'
                                : isNear
                                  ? `translate(${pullX}px, ${pullY}px) scale(${1 + prox * 0.15})`
                                  : 'scale(0.65)',
                              pointerEvents: isNear ? 'auto' : 'none',
                            }}
                            className={`absolute ${h.posClass} flex items-center justify-center transition-[opacity,transform] duration-150 ease-out z-20`}
                          >
                            <span
                              className={`${h.pillClass} shadow-md block transition-colors ${
                                isGrabbed
                                  ? 'bg-blue-600 border-2 border-white'
                                  : 'bg-white border-2 border-blue-600'
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cross-origin notice when running on static GitHub Pages without proxy */}
          {!hasSameOriginDom && (isEditActive || editorUi.showGrid) && (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9998] px-4 py-2 rounded-full bg-slate-900/90 text-white text-[11.5px] shadow-xl flex items-center gap-3 backdrop-blur-md">
              <span>
                External site DOM is restricted on static hosting. Run <code className="px-1.5 py-0.5 rounded bg-white/15">npm run dev</code> locally for live editing, or test with the interactive demo.
              </span>
              <button
                type="button"
                onClick={() => navigateActiveLinkTo(BUILT_IN_DEMO_URL)}
                className="px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer shrink-0"
              >
                Open Demo
              </button>
            </div>
          )}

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
            <div className="mb-6 flex items-center justify-center">
              <div className="relative w-full max-w-md">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search links, titles, or notes..."
                  className={`w-full h-9 pl-9 pr-3.5 rounded-full border text-[12.5px] outline-none focus:border-blue-500 shadow-sm ${
                    isDark
                      ? 'bg-slate-900/90 border-white/10 text-slate-100 placeholder:text-slate-500'
                      : 'bg-white/95 border-slate-900/10 text-slate-800 placeholder:text-slate-400'
                  }`}
                />
              </div>
            </div>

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
                      className={`group visuai-card-add rounded-2xl border shadow-[0_4px_16px_rgba(15,23,42,0.05)] hover:shadow-[0_14px_32px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all duration-200 flex flex-col overflow-hidden ${
                        isDark ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-900/10'
                      } ${
                        isDeleting ? 'opacity-0 scale-90 pointer-events-none' : isEntering ? 'scale-105 opacity-0' : ''
                      }`}
                    >
                      <div
                        onClick={() => enterStageWithMotion(item.id)}
                        className={`relative w-full aspect-[16/10] border-b overflow-hidden cursor-pointer ${
                          isDark ? 'bg-slate-800 border-white/5' : 'bg-slate-50 border-slate-900/5'
                        }`}
                      >
                        <iframe
                          src={item.url === BUILT_IN_DEMO_URL ? undefined : getIframeSrc(item.url)}
                          srcDoc={item.url === BUILT_IN_DEMO_URL ? BUILT_IN_DEMO_HTML : undefined}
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

                      <div className="p-3.5 flex flex-col gap-2.5">
                        <button
                          type="button"
                          onClick={() => enterStageWithMotion(item.id)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <div className="text-[13px] font-bold truncate hover:text-blue-500 transition-colors">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{item.url}</div>
                        </button>

                        <div
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${
                            isDark
                              ? 'bg-white/5 border-white/10'
                              : 'bg-slate-50 border-slate-900/[0.06]'
                          }`}
                        >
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
                            className={`w-full bg-transparent text-[11.5px] outline-none ${
                              isDark ? 'text-slate-200 placeholder:text-slate-500' : 'text-slate-700 placeholder:text-slate-400'
                            }`}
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
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${
              isDark ? 'bg-slate-900 border-white/10 text-slate-100' : 'bg-white border-slate-900/10 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-[14px] font-bold">Antigravity Bridge</h3>
                <p className={`text-[11.5px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Connect VISUAI directly to local Antigravity ConversationService (HTTP+JSON).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAgySettingsOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-500/10 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 mb-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Server Address (ANTIGRAVITY_LS_ADDRESS)
                </label>
                <input
                  type="text"
                  value={agyConfig.address}
                  onChange={(e) => setAgyConfig((c) => ({ ...c, address: e.target.value }))}
                  placeholder="127.0.0.1:xxxxx (auto-detected if running inside Antigravity)"
                  className={`w-full h-9 rounded-xl border px-3 text-[12px] outline-none focus:border-blue-600 ${
                    isDark ? 'bg-slate-800 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  CSRF Token (ANTIGRAVITY_CSRF_TOKEN)
                </label>
                <input
                  type="password"
                  value={agyConfig.csrfToken}
                  onChange={(e) => setAgyConfig((c) => ({ ...c, csrfToken: e.target.value }))}
                  placeholder="Optional if Vite started by Antigravity"
                  className={`w-full h-9 rounded-xl border px-3 text-[12px] outline-none focus:border-blue-600 ${
                    isDark ? 'bg-slate-800 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Project ID (optional)
                </label>
                <input
                  type="text"
                  value={agyConfig.projectId}
                  onChange={(e) => setAgyConfig((c) => ({ ...c, projectId: e.target.value }))}
                  placeholder="ANTIGRAVITY_PROJECT_ID"
                  className={`w-full h-9 rounded-xl border px-3 text-[12px] outline-none focus:border-blue-600 ${
                    isDark ? 'bg-slate-800 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                />
              </div>
            </div>

            {agyStatus && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-blue-500/10 text-[11.5px] font-medium text-blue-500">
                {agyStatus}
              </div>
            )}

            <div
              className={`mb-4 rounded-xl border p-3 text-[11px] ${
                isDark ? 'bg-slate-800/70 border-white/10 text-slate-300' : 'bg-slate-50 border-slate-900/10 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold">How to get these values</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                    agyEnvDetected?.available
                      ? 'bg-emerald-500/20 text-emerald-500'
                      : 'bg-slate-500/15 text-slate-400'
                  }`}
                >
                  {agyEnvDetected?.available ? 'Auto-detected' : 'Manual / Env'}
                </span>
              </div>
              <p className="leading-relaxed mb-2">
                When <code className="px-1 py-0.5 rounded bg-slate-500/15">npm run dev</code> is started from Antigravity, values are auto-detected. Otherwise run this in your Antigravity terminal:
              </p>
              <div
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] ${
                  isDark ? 'bg-slate-900 border-white/10 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <span>env | grep ANTIGRAVITY_</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText('env | grep ANTIGRAVITY_');
                    setCopiedAgyCmd(true);
                    setTimeout(() => setCopiedAgyCmd(false), 1400);
                  }}
                  className="text-[10px] font-sans font-semibold text-blue-500 hover:text-blue-400 cursor-pointer shrink-0"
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
                className={`h-9 px-4 rounded-full text-[12px] font-semibold cursor-pointer ${
                  isDark ? 'bg-white text-slate-900 hover:bg-slate-200' : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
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
