import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  ZoomIn,
  ZoomOut,
  LayoutGrid,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  MoreHorizontal,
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
  History,
  Trash2,
  Layers,
  Contrast,
  Palette,
  Settings,
  Send,
  ChevronDown,
  Loader2,
  ArrowLeftRight,
} from 'lucide-react';
import VisualEditorOverlay from './VisualEditorOverlay';

const GRID_STEP = 24;
const GROUP_PAD = 26;
const FRAME_RADIUS = 18;
const MIN_FRAME_GAP = 10;
const snapToGrid = (v) => Math.round(v / GRID_STEP) * GRID_STEP;

// Prevent frames from overlapping and maintain at least 10px clearance by pushing neighbors
function resolveFrameCollisions(framesList, anchorId, minGap = MIN_FRAME_GAP) {
  const next = framesList.map((f) => ({ ...f }));
  const queue = anchorId ? [anchorId] : next.map((f) => f.id);
  const visited = new Set();
  let iterations = 0;

  while (queue.length > 0 && iterations < 40) {
    iterations += 1;
    const curId = queue.shift();
    const cur = next.find((f) => f.id === curId);
    if (!cur) continue;

    for (const other of next) {
      if (other.id === cur.id) continue;
      const overlapX =
        Math.min(cur.x + cur.width + minGap, other.x + other.width + minGap) -
        Math.max(cur.x, other.x);
      const overlapY =
        Math.min(cur.y + cur.height + minGap, other.y + other.height + minGap) -
        Math.max(cur.y, other.y);

      if (overlapX > 0 && overlapY > 0) {
        if (overlapX <= overlapY) {
          const curCx = cur.x + cur.width / 2;
          const otherCx = other.x + other.width / 2;
          if (otherCx >= curCx) {
            other.x = cur.x + cur.width + minGap;
          } else {
            other.x = cur.x - other.width - minGap;
          }
        } else {
          const curCy = cur.y + cur.height / 2;
          const otherCy = other.y + other.height / 2;
          if (otherCy >= curCy) {
            other.y = cur.y + cur.height + minGap;
          } else {
            other.y = cur.y - other.height - minGap;
          }
        }
        if (!visited.has(other.id)) {
          visited.add(other.id);
          queue.push(other.id);
        }
      }
    }
  }
  return next;
}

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
    <div className="relative group/tip inline-flex">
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
  const initialWorkspace = (() => {
    try {
      const raw = localStorage.getItem('visuai_workspace_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const [frames, setFrames] = useState(() =>
    Array.isArray(initialWorkspace?.frames) ? initialWorkspace.frames : []
  );
  const [groups, setGroups] = useState(() =>
    Array.isArray(initialWorkspace?.groups) ? initialWorkspace.groups : []
  );
  const [activeFrameId, setActiveFrameId] = useState(null);
  const [enteringFrameId, setEnteringFrameId] = useState(null);
  const [exitingFrame, setExitingFrame] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [frameUrlInput, setFrameUrlInput] = useState('');
  const [canvasScale, setCanvasScale] = useState(() =>
    typeof initialWorkspace?.canvasScale === 'number' ? initialWorkspace.canvasScale : 0.45
  );
  const [pan, setPan] = useState(() =>
    initialWorkspace?.pan && typeof initialWorkspace.pan.x === 'number'
      ? initialWorkspace.pan
      : { x: 60, y: 110 }
  );
  const [altHeld, setAltHeld] = useState(false);
  const [marquee, setMarquee] = useState(null);
  const [groupPrompt, setGroupPrompt] = useState(null);
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const [urlHistory, setUrlHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('visuai_url_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [hoveredFrameId, setHoveredFrameId] = useState(null);
  const [isIframeLoading, setIsIframeLoading] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [stageExtraIds, setStageExtraIds] = useState([]);
  const [stagePan, setStagePan] = useState({ x: 0, y: 0 });
  const [stageScale, setStageScale] = useState(1);
  const [capsuleProx, setCapsuleProx] = useState({ x: 0, y: 0 });
  const [stageMouse, setStageMouse] = useState({ x: -9999, y: -9999 });
  const capsuleWrapRef = useRef(null);
  const stageBoxRefs = useRef({});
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
  const [deletingFrameIds, setDeletingFrameIds] = useState([]);
  const [canvasAlignGuides, setCanvasAlignGuides] = useState([]);
  const [mousePos, setMousePos] = useState({ x: -9999, y: -9999 });
  const [iframeZoom, setIframeZoom] = useState(1);
  const [editorUi, setEditorUi] = useState({});
  const [copied, setCopied] = useState(false);

  const iframeRef = useRef(null);
  const stageBoxRef = useRef(null);
  const stageDimsRef = useRef(null);
  const stageOverlayRef = useRef(null);
  const overlayRootRef = useRef(null);
  const editorCmdRef = useRef(null);
  const [iframeRoot, setIframeRoot] = useState(null);
  const [hasSameOriginDom, setHasSameOriginDom] = useState(false);
  const idCounterRef = useRef(
    (initialWorkspace?.frames?.length || 0) + 10
  );
  const familyCounterRef = useRef(
    (initialWorkspace?.frames?.length || 0) + 10
  );
  const groupCounterRef = useRef(
    (initialWorkspace?.groups?.length || 0) + 10
  );
  const canvasHistoryRef = useRef([]);

  const pushCanvasUndo = () => {
    canvasHistoryRef.current.push({
      frames: JSON.parse(JSON.stringify(frames)),
      groups: JSON.parse(JSON.stringify(groups)),
    });
    if (canvasHistoryRef.current.length > 30) canvasHistoryRef.current.shift();
  };

  useEffect(() => {
    try {
      localStorage.setItem(
        'visuai_workspace_v1',
        JSON.stringify({ frames, groups, pan, canvasScale })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [frames, groups, pan, canvasScale]);

  const activeFrame = frames.find((f) => f.id === activeFrameId) || null;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Alt') setAltHeld(true);
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setActiveFrameId(null);
        setIframeRoot(null);
        return;
      }
      if (
        !activeFrameId &&
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z'
      ) {
        const active = document.activeElement;
        const isTyping =
          active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
        if (!isTyping && canvasHistoryRef.current.length > 0) {
          e.preventDefault();
          const snap = canvasHistoryRef.current.pop();
          setFrames(snap.frames);
          setGroups(snap.groups);
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.key === 'Alt') setAltHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (activeFrame) {
      setFrameUrlInput(activeFrame.url);
    }
  }, [activeFrameId, activeFrame?.url]);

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

  const navigateActiveFrameTo = (href) => {
    if (!href || !activeFrameId) return;
    setIsIframeLoading(true);
    addToUrlHistory(href);
    setFrameUrlInput(href);
    setFrames((prev) =>
      prev.map((f) => {
        if (f.id !== activeFrameId) return f;
        const hist = Array.isArray(f.history)
          ? f.history.slice(0, (f.historyIndex ?? 0) + 1)
          : [f.url];
        if (hist[hist.length - 1] !== href) {
          hist.push(href);
        }
        return {
          ...f,
          url: href,
          loadedUrl: href,
          title: href.replace(/^https?:\/\//i, '').slice(0, 32),
          history: hist,
          historyIndex: hist.length - 1,
        };
      })
    );
  };
  navigateRef.current = navigateActiveFrameTo;

  const syncActiveFrameUrl = (href) => {
    if (!href || !activeFrameId) return;
    addToUrlHistory(href);
    setFrameUrlInput(href);
    setFrames((prev) =>
      prev.map((f) => {
        if (f.id !== activeFrameId) return f;
        if (f.url === href) return f;
        const hist = Array.isArray(f.history)
          ? f.history.slice(0, (f.historyIndex ?? 0) + 1)
          : [f.url];
        if (hist[hist.length - 1] !== href) {
          hist.push(href);
        }
        return {
          ...f,
          url: href,
          title: href.replace(/^https?:\/\//i, '').slice(0, 32),
          history: hist,
          historyIndex: hist.length - 1,
        };
      })
    );
  };
  syncUrlRef.current = syncActiveFrameUrl;

  // Listen for VISUAI_NAVIGATE / VISUAI_URL_SYNC postMessage from proxied iframes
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

  const enterFrameWithMotion = (id) => {
    if (enteringFrameId) return;
    setEnteringFrameId(id);
    setIsIframeLoading(true);
    setStageExtraIds([]);
    setStagePan({ x: 0, y: 0 });
    setStageScale(1);
    setTimeout(() => {
      setActiveFrameId(id);
      setIframeZoom(1);
      setEnteringFrameId(null);
    }, 200);
  };

  const exitFrameWithMotion = () => {
    if (exitingFrame) return;
    setExitingFrame(true);
    setPresetMenuOpen(false);
    setZoomMenuOpen(false);
    setStageExtraIds([]);
    setStagePan({ x: 0, y: 0 });
    setStageScale(1);
    setTimeout(() => {
      setActiveFrameId(null);
      setIframeRoot(null);
      setHasSameOriginDom(false);
      setIsIframeLoading(false);
      setExitingFrame(false);
    }, 200);
  };

  const toggleStageViewport = (variant) => {
    if (!activeFrame) return;
    const existingExtraId = stageExtraIds.find((id) => {
      const f = frames.find((fr) => fr.id === id);
      return f && f.variant === variant;
    });
    if (existingExtraId) {
      setStageExtraIds((prev) => prev.filter((id) => id !== existingExtraId));
      return;
    }
    const existingInFamily = frames.find(
      (f) => f.familyId === activeFrame.familyId && f.variant === variant && f.id !== activeFrame.id
    );
    if (existingInFamily) {
      setStageExtraIds((prev) => [...prev, existingInFamily.id]);
      return;
    }
    const width = variant === 'mobile' ? 390 : 768;
    const height = activeFrame.height; // Same initial height as active frame
    const id = `frame-${idCounterRef.current++}`;
    setFrames((prev) =>
      resolveFrameCollisions(
        [
          ...prev,
          {
            id,
            familyId: activeFrame.familyId,
            variant,
            title: activeFrame.title,
            url: activeFrame.url,
            loadedUrl: activeFrame.loadedUrl || activeFrame.url,
            history: [activeFrame.url],
            historyIndex: 0,
            x: snapToGrid(activeFrame.x + activeFrame.width + 48),
            y: snapToGrid(activeFrame.y),
            width,
            height,
          },
        ],
        id
      )
    );
    setStageExtraIds((prev) => [...prev, id]);
  };

  const focusStageFrame = (targetId) => {
    if (!activeFrame || targetId === activeFrame.id) return;
    setStageExtraIds((prev) => [
      ...prev.filter((id) => id !== targetId),
      activeFrame.id,
    ]);
    setIsIframeLoading(true);
    setActiveFrameId(targetId);
    setIframeRoot(null);
  };

  const startStageFrameResize = (e, targetFrame, axis) => {
    if (!targetFrame) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const initW = targetFrame.width;
    const initH = targetFrame.height;
    let curW = initW;
    let curH = initH;

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / stageScale;
      const dy = (ev.clientY - startY) / stageScale;
      if (axis === 'e' || axis === 'se') curW = Math.max(280, Math.round(initW + dx));
      if (axis === 'w') curW = Math.max(280, Math.round(initW - dx * 2));
      if (axis === 's' || axis === 'se') curH = Math.max(300, Math.round(initH + dy));
      setFrames((prev) =>
        prev.map((f) => (f.id === targetFrame.id ? { ...f, width: curW, height: curH } : f))
      );
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setFrames((prev) => resolveFrameCollisions(prev, targetFrame.id));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const applyFramePreset = (width, height, variant) => {
    if (!activeFrame) return;
    setFrames((prev) =>
      resolveFrameCollisions(
        prev.map((f) => (f.id === activeFrame.id ? { ...f, width, height, variant } : f)),
        activeFrame.id
      )
    );
  };

  const handleCreateFrame = (rawUrl) => {
    const url = normalizeUrl(rawUrl);
    if (!url) return;
    pushCanvasUndo();
    addToUrlHistory(url);
    const id = `frame-${idCounterRef.current++}`;
    const familyId = `family-${familyCounterRef.current++}`;
    setFrames((prev) => {
      const nextX =
        prev.length === 0
          ? snapToGrid(120)
          : snapToGrid(Math.max(...prev.map((f) => f.x + f.width)) + 48);
      const nextY = prev.length === 0 ? snapToGrid(120) : prev[0].y;
      const newFrame = {
        id,
        familyId,
        variant: 'universal',
        title: url.replace(/^https?:\/\//i, '').slice(0, 32),
        url,
        loadedUrl: url,
        history: [url],
        historyIndex: 0,
        x: nextX,
        y: nextY,
        width: 1120,
        height: 700,
      };
      return resolveFrameCollisions([...prev, newFrame], id);
    });
    setUrlInput('');
  };

  const handleDeleteFrame = (id) => {
    pushCanvasUndo();
    setDeletingFrameIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setTimeout(() => {
      setFrames((prev) => prev.filter((item) => item.id !== id));
      setDeletingFrameIds((prev) => prev.filter((item) => item !== id));
    }, 200);
  };

  const handleCloneFrame = (src, preset) => {
    const PRESETS = {
      mobile: { width: 390, height: 844, variant: 'mobile' },
      tablet: { width: 768, height: 1024, variant: 'tablet' },
      desktop: { width: 1280, height: 800, variant: 'desktop' },
      duplicate: { width: src.width, height: src.height, variant: src.variant },
    };
    const cfg = PRESETS[preset] || PRESETS.mobile;
    const id = `frame-${idCounterRef.current++}`;
    setFrames((prev) =>
      resolveFrameCollisions(
        [
          ...prev,
          {
            id,
            familyId: src.familyId,
            variant: cfg.variant,
            title: src.title,
            url: src.url,
            history: [src.url],
            historyIndex: 0,
            x: snapToGrid(src.x + src.width + 48),
            y: snapToGrid(src.y),
            width: cfg.width,
            height: cfg.height,
          },
        ],
        id
      )
    );
    setOpenMenuId(null);
  };

  const getFrameScreenBox = (f) => ({
    left: Math.round(pan.x + f.x * canvasScale),
    top: Math.round(pan.y + f.y * canvasScale),
    width: Math.max(140, Math.round(f.width * canvasScale)),
    height: Math.max(140, Math.round(f.height * canvasScale)),
  });

  const computeCanvasAlignGuides = (box, movingId, allFrames) => {
    const tol = Math.max(6, Math.round(10 / canvasScale));
    const guides = [];
    const bCx = box.x + box.width / 2;
    const bCy = box.y + box.height / 2;
    const bR = box.x + box.width;
    const bB = box.y + box.height;

    allFrames.forEach((other) => {
      if (other.id === movingId) return;
      const oCx = other.x + other.width / 2;
      const oCy = other.y + other.height / 2;
      const oR = other.x + other.width;
      const oB = other.y + other.height;

      const xPairs = [
        [box.x, other.x],
        [box.x, oR],
        [bR, other.x],
        [bR, oR],
        [bCx, oCx],
      ];
      xPairs.forEach(([a, b]) => {
        if (Math.abs(a - b) <= tol) {
          const sx = Math.round(pan.x + b * canvasScale);
          const sy1 = Math.round(pan.y + Math.min(box.y, other.y) * canvasScale) - 16;
          const sy2 = Math.round(pan.y + Math.max(bB, oB) * canvasScale) + 16;
          guides.push({ type: 'v', x1: sx, y1: sy1, x2: sx, y2: sy2 });
        }
      });

      const yPairs = [
        [box.y, other.y],
        [box.y, oB],
        [bB, other.y],
        [bB, oB],
        [bCy, oCy],
      ];
      yPairs.forEach(([a, b]) => {
        if (Math.abs(a - b) <= tol) {
          const sy = Math.round(pan.y + b * canvasScale);
          const sx1 = Math.round(pan.x + Math.min(box.x, other.x) * canvasScale) - 16;
          const sx2 = Math.round(pan.x + Math.max(bR, oR) * canvasScale) + 16;
          guides.push({ type: 'h', x1: sx1, y1: sy, x2: sx2, y2: sy });
        }
      });
    });
    return guides;
  };

  // Figma-like corner resize in Canvas Mode (supports Shift aspect lock & Alt center resize)
  const startCanvasFrameResize = (e, f, corner) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = f.x;
    const initY = f.y;
    const initW = f.width;
    const initH = f.height;
    const cx = initX + initW / 2;
    const cy = initY + initH / 2;
    const aspect = initW / initH;

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / canvasScale;
      const dy = (ev.clientY - startY) / canvasScale;
      const mult = ev.altKey ? 2 : 1;

      let nextW = corner.includes('e') ? initW + dx * mult : initW - dx * mult;
      let nextH = corner.includes('s') ? initH + dy * mult : initH - dy * mult;

      if (ev.shiftKey) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          nextH = nextW / aspect;
        } else {
          nextW = nextH * aspect;
        }
      }

      nextW = Math.max(320, snapToGrid(nextW));
      nextH = Math.max(320, snapToGrid(nextH));

      let nextX = initX;
      let nextY = initY;
      if (ev.altKey) {
        nextX = snapToGrid(cx - nextW / 2);
        nextY = snapToGrid(cy - nextH / 2);
      } else {
        if (corner.includes('w')) nextX = snapToGrid(initX + (initW - nextW));
        if (corner.includes('n')) nextY = snapToGrid(initY + (initH - nextH));
      }

      setCanvasAlignGuides(
        computeCanvasAlignGuides({ x: nextX, y: nextY, width: nextW, height: nextH }, f.id, frames)
      );
      setFrames((prev) =>
        prev.map((item) =>
          item.id === f.id ? { ...item, x: nextX, y: nextY, width: nextW, height: nextH } : item
        )
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setCanvasAlignGuides([]);
      setFrames((prev) => resolveFrameCollisions(prev, f.id));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleCanvasMouseDown = (e) => {
    if (e.target !== e.currentTarget) return;
    setOpenMenuId(null);

    if (e.altKey) {
      const startX = e.clientX;
      const startY = e.clientY;
      setMarquee({ startX, startY, curX: startX, curY: startY });
      const onMove = (ev) => {
        setMarquee((prev) => (prev ? { ...prev, curX: ev.clientX, curY: ev.clientY } : null));
      };
      const onUp = (ev) => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        const left = Math.min(startX, ev.clientX);
        const top = Math.min(startY, ev.clientY);
        const right = Math.max(startX, ev.clientX);
        const bottom = Math.max(startY, ev.clientY);
        setMarquee(null);

        if (right - left < 12 && bottom - top < 12) return;
        const hitIds = frames
          .filter((f) => {
            const box = getFrameScreenBox(f);
            return !(
              box.left + box.width < left ||
              box.left > right ||
              box.top + box.height < top ||
              box.top > bottom
            );
          })
          .map((f) => f.id);

        if (hitIds.length > 0) {
          setGroupPrompt({ frameIds: hitIds, name: `Group ${groupCounterRef.current}` });
        }
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      return;
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const initPan = { ...pan };
    const onMove = (ev) => {
      setPan({ x: initPan.x + (ev.clientX - startX), y: initPan.y + (ev.clientY - startY) });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleWheel = (e) => {
    if (activeFrame) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const oldScale = canvasScale;
      const nextScale = Math.min(1.5, Math.max(0.15, oldScale - e.deltaY * 0.0025));
      const wx = (e.clientX - pan.x) / oldScale;
      const wy = (e.clientY - pan.y) / oldScale;
      setCanvasScale(nextScale);
      setPan({ x: e.clientX - wx * nextScale, y: e.clientY - wy * nextScale });
    } else {
      setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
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

  const startStageResize = (e, axis) => {
    if (!activeFrame) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const initW = Math.min(window.innerWidth - 48, Math.max(320, activeFrame.width));
    const initH = Math.min(window.innerHeight - 140, Math.max(320, activeFrame.height));
    let nextW = initW;
    let nextH = initH;

    if (iframeRef.current) {
      iframeRef.current.style.pointerEvents = 'none';
    }
    if (stageBoxRef.current) {
      stageBoxRef.current.style.transition = 'none';
    }
    document.body.style.userSelect = 'none';

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (axis.includes('e')) {
        nextW = Math.min(window.innerWidth - 48, Math.max(320, Math.round(initW + dx * 2)));
      }
      if (axis.includes('w')) {
        nextW = Math.min(window.innerWidth - 48, Math.max(320, Math.round(initW - dx * 2)));
      }
      if (axis.includes('s')) {
        nextH = Math.min(window.innerHeight - 140, Math.max(320, Math.round(initH + dy)));
      }
      if (stageBoxRef.current) {
        stageBoxRef.current.style.width = `${nextW}px`;
        stageBoxRef.current.style.height = `${nextH}px`;
      }
      if (stageDimsRef.current) {
        stageDimsRef.current.textContent = `${nextW} × ${nextH}`;
      }
    };
    const onUp = () => {
      if (iframeRef.current) {
        iframeRef.current.style.pointerEvents = 'auto';
      }
      if (stageBoxRef.current) {
        stageBoxRef.current.style.transition = '';
      }
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setFrames((prev) =>
        resolveFrameCollisions(
          prev.map((f) => (f.id === activeFrame.id ? { ...f, width: nextW, height: nextH } : f)),
          activeFrame.id
        )
      );
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const isAnyEntering = Boolean(enteringFrameId);
  const isEditActive = Boolean(activeFrame && editorUi.editMode && !editorUi.commentMode);
  const isCommentActive = Boolean(activeFrame && editorUi.commentMode);
  const isCenteredEmpty = !activeFrame && frames.length === 0 && !isAnyEntering;

  const fw = activeFrame ? Math.min(window.innerWidth - 48, Math.max(320, activeFrame.width)) : 0;
  const fh = activeFrame ? Math.min(window.innerHeight - 140, Math.max(320, activeFrame.height)) : 0;

  useEffect(() => {
    if (!agySettingsOpen) return;
    fetch('/visual-editor-overlay/__antigravity')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAgyEnvDetected(d))
      .catch(() => setAgyEnvDetected(null));
  }, [agySettingsOpen]);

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
          title: `VISUAI: ${activeFrame?.title || 'Visual Patch'}`,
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

  const bgSize = activeFrame
    ? exitingFrame
      ? `${Math.max(8, GRID_STEP * canvasScale)}px ${Math.max(8, GRID_STEP * canvasScale)}px`
      : '24px 24px'
    : isAnyEntering
      ? '24px 24px'
      : `${Math.max(8, GRID_STEP * canvasScale)}px ${Math.max(8, GRID_STEP * canvasScale)}px`;

  const bgPos = activeFrame
    ? exitingFrame
      ? `${pan.x}px ${pan.y}px`
      : '0px 0px'
    : isAnyEntering
      ? '0px 0px'
      : `${pan.x}px ${pan.y}px`;

  return (
    <div
      onMouseDown={!activeFrame ? handleCanvasMouseDown : undefined}
      onMouseMove={(e) => {
        if (!activeFrame && frames.length > 0) setMousePos({ x: e.clientX, y: e.clientY });
        if (activeFrame) setStageMouse({ x: e.clientX, y: e.clientY });
        if (capsuleWrapRef.current) {
          const cr = capsuleWrapRef.current.getBoundingClientRect();
          const cx = cr.left + cr.width / 2;
          const cy = cr.top + cr.height / 2;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < cr.width / 2 + 120) {
            setCapsuleProx({
              x: Math.max(-1.8, Math.min(1.8, dx * 0.008)),
              y: Math.max(-1.5, Math.min(1.5, dy * 0.012)),
            });
          } else if (capsuleProx.x !== 0 || capsuleProx.y !== 0) {
            setCapsuleProx({ x: 0, y: 0 });
          }
        }
      }}
      onWheel={!activeFrame ? handleWheel : undefined}
      style={{
        backgroundColor: '#f3f5f8',
        backgroundImage: 'radial-gradient(rgba(15, 23, 42, 0.17) 1.2px, transparent 1.2px)',
        backgroundSize: bgSize,
        backgroundPosition: bgPos,
        transition:
          isAnyEntering || exitingFrame
            ? 'background-size 220ms cubic-bezier(0.22,1,0.36,1), background-position 220ms cubic-bezier(0.22,1,0.36,1)'
            : 'none',
      }}
      className={`fixed inset-0 overflow-hidden select-none ${
        activeFrame ? 'flex flex-col items-center' : altHeld ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <style>{`
        @keyframes frameEnterMotion {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes frameExitMotion {
          from { opacity: 1; transform: scale(1); }
          to { opacity: 0; transform: scale(0.92); }
        }
        @keyframes capsuleContentIn {
          from { opacity: 0; transform: translateY(-16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes frameAddScaleUp {
          from { opacity: 0; transform: scale(0.84); }
          to { opacity: 1; transform: scale(1); }
        }
        .visuai-frame-enter {
          animation: frameEnterMotion 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .visuai-frame-exit {
          animation: frameExitMotion 0.21s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .visuai-capsule-in {
          animation: capsuleContentIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .visuai-frame-add {
          animation: frameAddScaleUp 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* Single Persistent Animated Top Capsule (centered when no frames exist) */}
      <div
        className={`fixed left-4 right-4 z-[60] flex justify-center pointer-events-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCenteredEmpty ? 'top-[37%] -translate-y-1/2' : 'top-3 translate-y-0'
        }`}
      >
        <div ref={capsuleWrapRef} className="relative pointer-events-auto flex flex-col items-center">
          <header
            key={activeFrame ? 'frame-capsule' : 'canvas-capsule'}
            style={{
              boxShadow: capsuleShadow,
              transform: `translate3d(${capsuleProx.x}px, ${capsuleProx.y}px, 0)`,
            }}
            className={`visuai-capsule-in relative z-20 inline-flex flex-col max-w-[96vw] rounded-[24px] bg-white/95 backdrop-blur-xl border border-slate-900/10 transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              activeFrame ? 'p-1.5 pl-2.5' : 'p-1.5 pl-4'
            } ${
              isAnyEntering || exitingFrame ? '-translate-y-6 opacity-0' : 'translate-y-0 opacity-100'
            }`}
          >
            <div className="inline-flex items-center gap-2 w-max">
            {activeFrame ? (
              <div
                className={`visuai-capsule-in inline-flex items-center gap-2 transition-opacity duration-100 ${
                  exitingFrame ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <div className="flex items-center gap-1">
                  <TipBtn
                    tooltip="Back to Canvas (Cmd+Shift+O)"
                    onClick={exitFrameWithMotion}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                  >
                    <LayoutGrid size={16} />
                  </TipBtn>
                  <div className="w-px h-4 bg-slate-900/10 mx-0.5" />
                  <TipBtn
                    tooltip="Back (Website)"
                    onClick={() => {
                      const idx = activeFrame.historyIndex ?? 0;
                      if (idx > 0 && Array.isArray(activeFrame.history)) {
                        const prevUrl = activeFrame.history[idx - 1];
                        setIsIframeLoading(true);
                        setFrames((prev) =>
                          prev.map((f) =>
                            f.id === activeFrame.id
                              ? {
                                  ...f,
                                  url: prevUrl,
                                  loadedUrl: prevUrl,
                                  title: prevUrl.replace(/^https?:\/\//i, '').slice(0, 32),
                                  historyIndex: idx - 1,
                                }
                              : f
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
                      const idx = activeFrame.historyIndex ?? 0;
                      if (Array.isArray(activeFrame.history) && idx < activeFrame.history.length - 1) {
                        const nextUrl = activeFrame.history[idx + 1];
                        setIsIframeLoading(true);
                        setFrames((prev) =>
                          prev.map((f) =>
                            f.id === activeFrame.id
                              ? {
                                  ...f,
                                  url: nextUrl,
                                  loadedUrl: nextUrl,
                                  title: nextUrl.replace(/^https?:\/\//i, '').slice(0, 32),
                                  historyIndex: idx + 1,
                                }
                              : f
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
                        iframeRef.current.src = getIframeSrc(activeFrame.url);
                      }
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCw size={15} />
                  </TipBtn>
                </div>

                <form
                  className="relative overflow-hidden w-[210px] sm:w-[270px] h-8 rounded-full bg-slate-900/5 flex items-center pl-3.5 pr-1 gap-1 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/30 transition-all"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const nextUrl = normalizeUrl(frameUrlInput);
                    if (!nextUrl) return;
                    navigateActiveFrameTo(nextUrl);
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
                  {/* Viewport Preset Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setPresetMenuOpen((v) => !v);
                        setZoomMenuOpen(false);
                      }}
                      className="h-8 px-2.5 rounded-full bg-slate-900/5 hover:bg-slate-900/10 text-slate-700 inline-flex items-center gap-1.5 text-[11.5px] font-semibold cursor-pointer transition-colors"
                      title="Viewport Preset"
                    >
                      {activeFrame.variant === 'mobile' ? (
                        <Smartphone size={13} />
                      ) : activeFrame.variant === 'tablet' ? (
                        <Tablet size={13} />
                      ) : (
                        <Monitor size={13} />
                      )}
                      <span className="capitalize">{activeFrame.variant || 'universal'}</span>
                      <ChevronDown size={12} className="text-slate-400" />
                    </button>
                    {presetMenuOpen && (
                      <div className="absolute top-full left-0 mt-1.5 w-44 rounded-2xl bg-white border border-slate-900/10 shadow-xl p-1.5 z-[80] flex flex-col gap-0.5">
                        {[
                          { label: 'Mobile', sub: '390×844', w: 390, h: 844, variant: 'mobile', icon: Smartphone },
                          { label: 'Tablet', sub: '768×1024', w: 768, h: 1024, variant: 'tablet', icon: Tablet },
                          { label: 'Desktop', sub: '1280×800', w: 1280, h: 800, variant: 'desktop', icon: Monitor },
                          { label: 'Universal', sub: '1120×700', w: 1120, h: 700, variant: 'universal', icon: Monitor },
                        ].map((p) => {
                          const Icon = p.icon;
                          const isCur = activeFrame.width === p.w && activeFrame.height === p.h;
                          return (
                            <button
                              key={p.variant}
                              type="button"
                              onClick={() => {
                                applyFramePreset(p.w, p.h, p.variant);
                                setPresetMenuOpen(false);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between text-[12px] cursor-pointer transition-colors ${
                                isCur ? 'bg-blue-50 text-blue-600 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <Icon size={13} />
                                {p.label}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">{p.sub}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Zoom Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setZoomMenuOpen((v) => !v);
                        setPresetMenuOpen(false);
                      }}
                      className="h-8 px-2.5 rounded-full bg-slate-900/5 hover:bg-slate-900/10 text-slate-700 inline-flex items-center gap-1 text-[11px] font-mono font-semibold cursor-pointer transition-colors"
                      title="Frame Zoom"
                    >
                      <span>{Math.round(iframeZoom * 100)}%</span>
                      <ChevronDown size={12} className="text-slate-400" />
                    </button>
                    {zoomMenuOpen && (
                      <div className="absolute top-full left-0 mt-1.5 w-28 rounded-2xl bg-white border border-slate-900/10 shadow-xl p-1.5 z-[80] flex flex-col gap-0.5">
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((z) => (
                          <button
                            key={z}
                            type="button"
                            onClick={() => {
                              setIframeZoom(z);
                              setZoomMenuOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-left font-mono text-[11.5px] cursor-pointer transition-colors ${
                              Math.abs(iframeZoom - z) < 0.01
                                ? 'bg-blue-50 text-blue-600 font-semibold'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {Math.round(z * 100)}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="w-px h-4 bg-slate-900/10 mx-1" />

                  <TipBtn
                    tooltip="Edit Mode"
                    onClick={() => editorCmdRef.current?.('toggleEdit')}
                    className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                      isEditActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-900/5'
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
                    tooltip="Frame Grid"
                    onClick={() => editorCmdRef.current?.('toggleGrid')}
                    className={`relative overflow-hidden w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      editorUi.showGrid
                        ? 'text-rose-600 bg-rose-50/80'
                        : 'text-slate-600 hover:bg-slate-900/5'
                    }`}
                  >
                    <LayoutGrid size={15} strokeWidth={2.1} />
                  </TipBtn>

                  <TipBtn
                    tooltip="A11y & Contrast Audit"
                    onClick={() => editorCmdRef.current?.('toggleAudit')}
                    className={`relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      editorUi.auditMode
                        ? 'text-rose-600 bg-rose-50/90'
                        : 'text-slate-600 hover:bg-slate-900/5'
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
                    tooltip="Antigravity Bridge Settings"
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
                      copied
                        ? 'bg-emerald-500 text-white'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {copied ? <Check size={14} strokeWidth={2.4} /> : <Copy size={14} strokeWidth={2.1} />}
                    <span>{copied ? 'Copied' : 'Copy Patch'}</span>
                  </TipBtn>
                </div>
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-3"
              >
                <span className="text-[13.5px] font-extrabold tracking-wider text-slate-900 shrink-0">
                  VISUAI
                </span>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateFrame(urlInput);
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
                    tooltip="Launch Frame"
                    type="submit"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                  >
                    <Plus size={15} />
                  </TipBtn>
                </form>
              </div>
            )}
            </div>

            {/* Expanding Inside-Capsule URL History (expands strictly downward without shifting top row) */}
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
                        if (activeFrame) {
                          navigateActiveFrameTo(u);
                        } else {
                          handleCreateFrame(u);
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
          </header>

          {/* 3 Compact Feature & How-It-Works Cards (Empty State Only, stays behind expanding history) */}
          {isCenteredEmpty && (
            <div className="absolute top-[64px] left-1/2 -translate-x-1/2 z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 w-[min(740px,92vw)] pointer-events-auto">
              <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-900/10 p-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.05)]">
                <div className="w-7 h-7 rounded-xl bg-slate-900/5 text-slate-700 flex items-center justify-center mb-2">
                  <Layers size={15} />
                </div>
                <div className="text-[12.5px] font-semibold text-slate-800 mb-0.5">
                  Multi-Frame Canvas
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-500">
                  Launch websites or local ports side-by-side, resize viewports, and organize frames.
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
                  Click into any frame and turn on Edit Mode to move, resize, rotate, or edit text.
                </p>
              </div>
              <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-900/10 p-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.05)]">
                <div className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-2">
                  <MessageSquare size={15} />
                </div>
                <div className="text-[12.5px] font-semibold text-slate-800 mb-0.5">
                  Pinned Comments & Patch
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-500">
                  Click or drag-select any area to pin feedback, then copy a ready-to-use code patch.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {activeFrame ? (
        <>
          {/* Canvas-Style Multi-Frame Stage (Desktop + Mobile + Tablet all open & focusable side-by-side) */}
          <div
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setStageScale((s) => Math.min(1.4, Math.max(0.35, Number((s - e.deltaY * 0.002).toFixed(2)))));
              } else {
                setStagePan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
              }
            }}
            onMouseDown={(e) => {
              if (e.target !== e.currentTarget && !e.target.dataset?.stageCanvas) return;
              const startX = e.clientX;
              const startY = e.clientY;
              const initPan = { ...stagePan };
              const onMove = (ev) => {
                setStagePan({ x: initPan.x + (ev.clientX - startX), y: initPan.y + (ev.clientY - startY) });
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            className={`pt-16 flex-1 w-full flex flex-col items-center justify-center p-4 overflow-hidden cursor-grab active:cursor-grabbing ${
              exitingFrame ? 'visuai-frame-exit' : 'visuai-frame-enter'
            }`}
          >
            {/* Stage Controls Bar: Active Frame Info + Open Mobile/Tablet Side-by-Side + Canvas Reset */}
            <div className="mb-3 flex items-center gap-2 text-[12px] z-10">
              <span className="font-semibold text-slate-800">{activeFrame.title}</span>
              <span
                ref={stageDimsRef}
                className="px-2 py-0.5 rounded-full bg-white border border-slate-900/10 font-mono text-[10.5px] text-slate-500 shadow-sm"
              >
                {activeFrame.width} × {activeFrame.height}
              </span>
              <div className="inline-flex items-center gap-1 ml-1 bg-white/90 border border-slate-900/10 rounded-full p-0.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => toggleStageViewport('mobile')}
                  className={`h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer transition-colors ${
                    stageExtraIds.some((id) => frames.find((f) => f.id === id)?.variant === 'mobile') || activeFrame.variant === 'mobile'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Smartphone size={11} />
                  <span>Mobile</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleStageViewport('tablet')}
                  className={`h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer transition-colors ${
                    stageExtraIds.some((id) => frames.find((f) => f.id === id)?.variant === 'tablet') || activeFrame.variant === 'tablet'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Tablet size={11} />
                  <span>Tablet</span>
                </button>
              </div>
              {(stagePan.x !== 0 || stagePan.y !== 0 || stageScale !== 1) && (
                <button
                  type="button"
                  onClick={() => {
                    setStagePan({ x: 0, y: 0 });
                    setStageScale(1);
                  }}
                  className="h-6 px-2 rounded-full bg-white border border-slate-900/10 text-[10.5px] font-mono text-slate-600 hover:bg-slate-100 cursor-pointer shadow-sm"
                  title="Reset stage pan & zoom"
                >
                  {Math.round(stageScale * 100)}% Reset
                </button>
              )}
            </div>

            {/* Pan/Zoom Multi-Frame Canvas Row */}
            <div
              data-stage-canvas="true"
              style={{
                transform: `translate(${stagePan.x}px, ${stagePan.y}px) scale(${stageScale})`,
                transformOrigin: 'center center',
              }}
              className="flex items-start justify-center gap-10"
            >
              {frames
                .filter((f) => f.id === activeFrame.id || stageExtraIds.includes(f.id))
                .map((sf) => {
                  const isFocused = sf.id === activeFrame.id;
                  const sfW = Math.max(280, sf.width);
                  const sfH = Math.min(window.innerHeight - 150, Math.max(300, sf.height));
                  const sbRect = stageBoxRefs.current[sf.id]?.getBoundingClientRect();
                  const stageHandles = [
                    {
                      axis: 'w',
                      cx: sbRect ? sbRect.left - 20 : -9999,
                      cy: sbRect ? sbRect.top + sbRect.height / 2 : -9999,
                      posClass: 'top-1/2 -left-5 -translate-y-1/2 w-5 h-14 cursor-ew-resize',
                      pillClass: 'w-2 h-11 rounded-full',
                      title: 'Drag to resize width',
                    },
                    {
                      axis: 'e',
                      cx: sbRect ? sbRect.right + 20 : -9999,
                      cy: sbRect ? sbRect.top + sbRect.height / 2 : -9999,
                      posClass: 'top-1/2 -right-5 -translate-y-1/2 w-5 h-14 cursor-ew-resize',
                      pillClass: 'w-2 h-11 rounded-full',
                      title: 'Drag to resize width',
                    },
                    {
                      axis: 's',
                      cx: sbRect ? sbRect.left + sbRect.width / 2 : -9999,
                      cy: sbRect ? sbRect.bottom + 20 : -9999,
                      posClass: '-bottom-5 left-1/2 -translate-x-1/2 w-14 h-5 cursor-ns-resize',
                      pillClass: 'w-11 h-2 rounded-full',
                      title: 'Drag to resize height',
                    },
                    {
                      axis: 'se',
                      cx: sbRect ? sbRect.right + 18 : -9999,
                      cy: sbRect ? sbRect.bottom + 18 : -9999,
                      posClass: '-bottom-5 -right-5 w-6 h-6 cursor-nwse-resize',
                      pillClass: 'w-3 h-3 rounded-full',
                      title: 'Drag to resize',
                    },
                  ];

                  return (
                    <div key={sf.id} className="flex flex-col items-center shrink-0">
                      <div className="mb-1.5 flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => !isFocused && focusStageFrame(sf.id)}
                          className={`px-2 py-0.5 rounded-full font-semibold capitalize transition-colors ${
                            isFocused
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'bg-white border border-slate-900/10 text-slate-600 hover:border-blue-400 hover:text-blue-600 cursor-pointer'
                          }`}
                        >
                          {sf.variant || 'universal'} • {sf.width}×{sf.height}
                        </button>
                        {!isFocused && (
                          <button
                            type="button"
                            onClick={() => setStageExtraIds((prev) => prev.filter((id) => id !== sf.id))}
                            className="w-5 h-5 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                            title="Hide from side-by-side"
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>

                      <div
                        ref={(el) => {
                          stageBoxRefs.current[sf.id] = el;
                          if (isFocused) stageBoxRef.current = el;
                        }}
                        onClick={() => !isFocused && focusStageFrame(sf.id)}
                        style={{
                          width: sfW,
                          height: sfH,
                          borderRadius: 10,
                          boxShadow: isFocused
                            ? '0 1px 2px rgba(15,23,42,0.03), 0 4px 8px rgba(15,23,42,0.04), 0 12px 24px rgba(15,23,42,0.06), 0 28px 56px rgba(15,23,42,0.09), 0 48px 96px rgba(15,23,42,0.08)'
                            : '0 2px 6px rgba(15,23,42,0.04), 0 12px 28px rgba(15,23,42,0.07)',
                        }}
                        className={`relative bg-white transition-[width,height,box-shadow,border-color] duration-200 ease-out shrink-0 ${
                          isFocused
                            ? 'border-[1.5px] border-blue-500/40'
                            : 'border border-slate-900/[0.06] opacity-90 hover:opacity-100 hover:border-blue-400/50 cursor-pointer'
                        }`}
                      >
                        <div className="relative w-full h-full overflow-hidden rounded-[10px]">
                          <iframe
                            ref={isFocused ? iframeRef : undefined}
                            src={getIframeSrc(sf.loadedUrl || sf.url)}
                            onLoad={isFocused ? handleIframeLoad : undefined}
                            title={sf.title}
                            style={{
                              width: `${100 / (isFocused ? iframeZoom : 1)}%`,
                              height: `${100 / (isFocused ? iframeZoom : 1)}%`,
                              transform: `scale(${isFocused ? iframeZoom : 1})`,
                              transformOrigin: '0 0',
                            }}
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

                        {stageHandles.map((h) => {
                          const dx = stageMouse.x - h.cx;
                          const dy = stageMouse.y - h.cy;
                          const dist = Math.hypot(dx, dy);
                          const isNear = dist < 56;
                          const prox = isNear ? Math.max(0, 1 - dist / 56) : 0;
                          const pullX = isNear ? Math.round(dx * 0.16) : 0;
                          const pullY = isNear ? Math.round(dy * 0.16) : 0;
                          return (
                            <div
                              key={`${sf.id}-${h.axis}`}
                              onMouseDown={(e) => startStageFrameResize(e, sf, h.axis)}
                              title={h.title}
                              style={{
                                opacity: isNear ? Math.min(1, 0.35 + prox * 0.65) : 0,
                                transform: isNear
                                  ? `translate(${pullX}px, ${pullY}px) scale(${1 + prox * 0.15})`
                                  : 'scale(0.65)',
                                pointerEvents: isNear ? 'auto' : 'none',
                              }}
                              className={`absolute ${h.posClass} flex items-center justify-center transition-[opacity,transform] duration-150 ease-out`}
                            >
                              <span
                                className={`${h.pillClass} bg-white border-2 border-blue-600 shadow-md block`}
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

          {iframeRoot && (
            <VisualEditorOverlay
              rootRef={overlayRootRef}
              rootNode={iframeRoot}
              pageLabel={activeFrame.url}
              viewportInfo={{
                variant: activeFrame.variant || 'universal',
                width: activeFrame.width,
                height: activeFrame.height,
              }}
              hideConsole={true}
              initialEditMode={false}
              commandRef={editorCmdRef}
              onUiStateChange={setEditorUi}
            />
          )}
        </>
      ) : (
        <>
          {/* Separate Canvas Zoom Capsule (Bottom-Right) */}
          <div
            style={{
              boxShadow:
                '0 2px 4px rgba(15,23,42,0.04), 0 8px 16px rgba(15,23,42,0.06), 0 20px 40px rgba(15,23,42,0.10)',
            }}
            className="fixed bottom-5 right-5 z-50 h-10 rounded-full bg-white/95 backdrop-blur-xl border border-slate-900/10 inline-flex items-center gap-0.5 px-2"
          >
            <TipBtn
              tooltip="Zoom Out Canvas"
              onClick={() => setCanvasScale((s) => Math.max(0.15, Number((s - 0.08).toFixed(2))))}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 cursor-pointer"
            >
              <ZoomOut size={15} />
            </TipBtn>
            <TipBtn
              tooltip="Reset Canvas View"
              onClick={() => {
                setCanvasScale(0.45);
                setPan({ x: 60, y: 110 });
              }}
              className="px-1.5 h-8 rounded-full flex items-center justify-center text-[11px] font-mono text-slate-600 hover:bg-slate-900/5 cursor-pointer"
            >
              {Math.round(canvasScale * 100)}%
            </TipBtn>
            <TipBtn
              tooltip="Zoom In Canvas"
              onClick={() => setCanvasScale((s) => Math.min(1.5, Number((s + 0.08).toFixed(2))))}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-900/5 cursor-pointer"
            >
              <ZoomIn size={15} />
            </TipBtn>
          </div>

      {/* Group Containers: Solid rounded box on grid + hover-expanding capsule */}
      {groups.map((g) => {
        const members = frames.filter((f) => g.frameIds.includes(f.id));
        if (members.length === 0) return null;
        const boxes = members.map(getFrameScreenBox);
        const minL = Math.min(...boxes.map((b) => b.left));
        const minT = Math.min(...boxes.map((b) => b.top));
        const maxR = Math.max(...boxes.map((b) => b.left + b.width));
        const maxB = Math.max(...boxes.map((b) => b.top + b.height));
        const gLeft = Math.round(minL - GROUP_PAD);
        const gTop = Math.round(minT - GROUP_PAD);

        const startGroupDrag = (e) => {
          if (e.target.closest('button') || e.target.closest('input')) return;
          e.stopPropagation();
          const startX = e.clientX;
          const startY = e.clientY;
          const initPositions = new Map(members.map((m) => [m.id, { x: m.x, y: m.y }]));

          const onMove = (ev) => {
            const dx = snapToGrid((ev.clientX - startX) / canvasScale);
            const dy = snapToGrid((ev.clientY - startY) / canvasScale);
            setFrames((prev) =>
              prev.map((f) => {
                const init = initPositions.get(f.id);
                return init ? { ...f, x: init.x + dx, y: init.y + dy } : f;
              })
            );
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        };

        return (
          <div
            key={g.id}
            onMouseDown={startGroupDrag}
            style={{
              left: gLeft,
              top: gTop,
              width: Math.round(maxR - minL + GROUP_PAD * 2),
              height: Math.round(maxB - minT + GROUP_PAD * 2),
              borderRadius: FRAME_RADIUS + 20,
            }}
            className="fixed border-[1.5px] border-blue-600/35 bg-blue-600/[0.04] cursor-grab active:cursor-grabbing z-[2]"
          >
            <div
              onMouseDown={startGroupDrag}
              className="group/gcap absolute -top-11 left-0 h-7 px-3 rounded-full bg-white shadow-md inline-flex items-center text-[11.5px] font-semibold text-blue-700 cursor-grab active:cursor-grabbing transition-all duration-200"
            >
              {editingGroupId === g.id ? (
                <input
                  autoFocus
                  value={editingGroupName}
                  onChange={(e) => setEditingGroupName(e.target.value)}
                  onBlur={() => {
                    setGroups((prev) =>
                      prev.map((item) =>
                        item.id === g.id ? { ...item, name: editingGroupName.trim() || item.name } : item
                      )
                    );
                    setEditingGroupId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') setEditingGroupId(null);
                  }}
                  className="w-28 bg-transparent outline-none text-blue-700"
                />
              ) : (
                <span
                  onDoubleClick={() => {
                    setEditingGroupId(g.id);
                    setEditingGroupName(g.name);
                  }}
                  className="cursor-grab active:cursor-grabbing select-none"
                >
                  {g.name}
                </span>
              )}
              <button
                type="button"
                onClick={() => setGroups((prev) => prev.filter((item) => item.id !== g.id))}
                className="overflow-hidden max-w-0 opacity-0 group-hover/gcap:max-w-[20px] group-hover/gcap:opacity-100 group-hover/gcap:ml-1.5 text-slate-400 hover:text-rose-600 transition-all duration-200 cursor-pointer flex items-center"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        );
      })}

      {/* Artboard Frames (zero transition on pan/zoom; magnetic corner dots emerging from behind) */}
      {frames.map((f) => {
        const box = getFrameScreenBox(f);
        const bodyH = Math.max(40, box.height - 50);
        const frameScale = box.width / f.width;
        const scaledIframeH = Math.round(bodyH / frameScale);
        const isEntering = enteringFrameId === f.id;
        const isHovered = hoveredFrameId === f.id;

        const corners = [
          {
            id: 'nw',
            cx: box.left - 12,
            cy: box.top - 12,
            restOffset: 'translate(22px, 22px)',
            posClass: '-top-5 -left-5 cursor-nwse-resize',
          },
          {
            id: 'ne',
            cx: box.left + box.width + 12,
            cy: box.top - 12,
            restOffset: 'translate(-22px, 22px)',
            posClass: '-top-5 -right-5 cursor-nesw-resize',
          },
          {
            id: 'sw',
            cx: box.left - 12,
            cy: box.top + box.height + 12,
            restOffset: 'translate(22px, -22px)',
            posClass: '-bottom-5 -left-5 cursor-nesw-resize',
          },
          {
            id: 'se',
            cx: box.left + box.width + 12,
            cy: box.top + box.height + 12,
            restOffset: 'translate(-22px, -22px)',
            posClass: '-bottom-5 -right-5 cursor-nwse-resize',
          },
        ];

        return (
          <div
            key={f.id}
            onMouseEnter={() => setHoveredFrameId(f.id)}
            onMouseLeave={() => setHoveredFrameId((cur) => (cur === f.id ? null : cur))}
            style={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
            }}
            className={`group fixed z-[5] hover:z-[15] visuai-frame-add transition-[opacity,transform] duration-200 ease-out ${
              deletingFrameIds.includes(f.id)
                ? 'opacity-0 scale-90 pointer-events-none'
                : isEntering
                  ? 'scale-105 opacity-0'
                  : ''
            }`}
          >
            {/* Corner Resize Dots behind frame layer (z-0): hidden on frame hover, emerge only on corner proximity */}
            {corners.map((c) => {
              const dx = mousePos.x - c.cx;
              const dy = mousePos.y - c.cy;
              const dist = Math.hypot(dx, dy);
              const isNear = dist < 56;
              const proximity = isNear ? Math.max(0, 1 - dist / 56) : 0;
              const pullX = isNear ? Math.round(dx * 0.28) : 0;
              const pullY = isNear ? Math.round(dy * 0.28) : 0;

              return (
                <div
                  key={c.id}
                  onMouseDown={(e) => startCanvasFrameResize(e, f, c.id)}
                  title="Resize (Shift: Lock Ratio, Alt: Center)"
                  style={{
                    transform: isNear
                      ? `translate(${pullX}px, ${pullY}px) scale(${1 + proximity * 0.3})`
                      : `${c.restOffset} scale(0.4)`,
                    opacity: isNear ? Math.min(1, 0.3 + proximity * 0.7) : 0,
                    pointerEvents: isNear ? 'auto' : 'none',
                  }}
                  className={`absolute ${c.posClass} w-7 h-7 flex items-center justify-center z-0 transition-[transform,opacity] duration-150 ease-out`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full bg-white border-2 border-blue-600 shadow-sm transition-transform duration-150 ${
                      isNear ? 'scale-110 bg-blue-600' : ''
                    }`}
                  />
                </div>
              );
            })}

            {/* Frame Surface (above the emerging corner dots, lifts on hover) */}
            <div
              style={{
                boxShadow: isHovered
                  ? '0 12px 24px rgba(15,23,42,0.08), 0 28px 60px rgba(15,23,42,0.16), 0 44px 90px rgba(15,23,42,0.14)'
                  : '0 2px 6px rgba(15,23,42,0.04), 0 10px 24px rgba(15,23,42,0.07), 0 26px 56px rgba(15,23,42,0.10)',
              }}
              className="relative z-[5] w-full h-full rounded-[18px] bg-white border border-slate-900/10 group-hover:border-blue-600/55 group-hover:-translate-y-1.5 group-hover:scale-[1.012] flex flex-col transition-[transform,box-shadow,border-color] duration-200 ease-out"
            >

            {/* 2-line Header */}
            <div
              onMouseDown={(e) => {
                if (e.target.closest('button')) return;
                e.stopPropagation();
                const startX = e.clientX;
                const startY = e.clientY;
                const initX = f.x;
                const initY = f.y;
                const onMove = (ev) => {
                  const nx = snapToGrid(initX + (ev.clientX - startX) / canvasScale);
                  const ny = snapToGrid(initY + (ev.clientY - startY) / canvasScale);
                  setCanvasAlignGuides(
                    computeCanvasAlignGuides(
                      { x: nx, y: ny, width: f.width, height: f.height },
                      f.id,
                      frames
                    )
                  );
                  setFrames((prev) =>
                    prev.map((item) => (item.id === f.id ? { ...item, x: nx, y: ny } : item))
                  );
                };
                const onUp = () => {
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                  setCanvasAlignGuides([]);
                  setFrames((prev) => resolveFrameCollisions(prev, f.id));
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              className="min-h-[50px] px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-900/5 rounded-t-[18px] cursor-grab active:cursor-grabbing shrink-0"
            >
              <div className="min-w-0 flex-1 overflow-hidden flex flex-col items-start gap-0.5">
                <span className="text-[12px] font-semibold text-slate-900 truncate w-full block">
                  {f.title}
                </span>
                <div className="flex items-center gap-1.5 max-w-full overflow-hidden">
                  <span
                    className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded-full shrink-0 ${
                      f.variant === 'universal'
                        ? 'bg-blue-600/10 text-blue-600'
                        : 'bg-slate-900/5 text-slate-600'
                    }`}
                  >
                    {f.variant}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 truncate">
                    {f.width}×{f.height}
                  </span>
                </div>
              </div>

              {/* Pinned Right-Edge 3-Dot & Close (Hover-Only) */}
              <div className="relative ml-auto flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuId(openMenuId === f.id ? null : f.id);
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                >
                  <MoreHorizontal size={14} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteFrame(f.id);
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                >
                  <X size={14} />
                </button>

                {openMenuId === f.id && (
                  <div className="absolute top-7 right-0 w-48 rounded-2xl bg-white border border-slate-900/10 shadow-xl p-1.5 z-50 flex flex-col gap-0.5">
                    {[
                      { label: 'Clone as Mobile', sub: '390×844', preset: 'mobile' },
                      { label: 'Clone as Tablet', sub: '768×1024', preset: 'tablet' },
                      { label: 'Clone as Desktop', sub: '1280×800', preset: 'desktop' },
                    ].map((opt) => (
                      <button
                        key={opt.preset}
                        type="button"
                        onClick={() => handleCloneFrame(f, opt.preset)}
                        className="px-2.5 py-1.5 rounded-xl text-left text-[12px] font-medium text-slate-800 hover:bg-blue-50 hover:text-blue-600 flex items-center justify-between cursor-pointer"
                      >
                        <span>{opt.label}</span>
                        <span className="text-[10px] font-mono text-slate-400">{opt.sub}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Frame Body (grabbable anywhere to move; click without drag to enter frame) */}
            <div
              onMouseDown={(e) => {
                e.stopPropagation();
                const startX = e.clientX;
                const startY = e.clientY;
                const initX = f.x;
                const initY = f.y;
                let moved = false;

                const onMove = (ev) => {
                  const dx = ev.clientX - startX;
                  const dy = ev.clientY - startY;
                  if (!moved && Math.hypot(dx, dy) > 4) moved = true;
                  if (!moved) return;
                  const nx = snapToGrid(initX + dx / canvasScale);
                  const ny = snapToGrid(initY + dy / canvasScale);
                  setFrames((prev) =>
                    prev.map((item) => (item.id === f.id ? { ...item, x: nx, y: ny } : item))
                  );
                };
                const onUp = () => {
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                  if (!moved) {
                    enterFrameWithMotion(f.id);
                  } else {
                    setFrames((prev) => resolveFrameCollisions(prev, f.id));
                  }
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              className="flex-1 relative overflow-hidden rounded-b-[18px] bg-slate-50 cursor-grab active:cursor-grabbing flex items-center justify-center"
            >
              <iframe
                src={getIframeSrc(f.url)}
                title={f.title}
                style={{
                  width: f.width,
                  height: scaledIframeH,
                  transform: `scale(${frameScale})`,
                  transformOrigin: 'top left',
                }}
                className="absolute top-0 left-0 border-0 pointer-events-none bg-white"
              />
            </div>
            </div>
          </div>
        );
      })}
        </>
      )}

      {/* Canvas Frame Alignment Guide Lines */}
      {!activeFrame &&
        canvasAlignGuides.map((g, idx) => (
          <div
            key={`cguide-${idx}`}
            style={
              g.type === 'v'
                ? { left: g.x1, top: g.y1, width: 1, height: Math.max(1, g.y2 - g.y1) }
                : { left: g.x1, top: g.y1, width: Math.max(1, g.x2 - g.x1), height: 1 }
            }
            className="fixed z-40 pointer-events-none bg-blue-500/80 shadow-[0_0_6px_rgba(37,99,235,0.45)]"
          />
        ))}

      {/* Marquee Selection Box */}
      {marquee && (
        <div
          style={{
            left: Math.min(marquee.startX, marquee.curX),
            top: Math.min(marquee.startY, marquee.curY),
            width: Math.abs(marquee.curX - marquee.startX),
            height: Math.abs(marquee.curY - marquee.startY),
          }}
          className="fixed rounded-lg border-[1.5px] border-blue-600 bg-blue-600/10 pointer-events-none z-50"
        />
      )}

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
              {activeFrame ? (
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

      {/* Group Name Modal */}
      {groupPrompt && (
        <div className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-50 flex items-center justify-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setGroups((prev) => [
                ...prev,
                {
                  id: `cgroup-${groupCounterRef.current++}`,
                  name: groupPrompt.name.trim() || `Group ${groupCounterRef.current - 1}`,
                  frameIds: groupPrompt.frameIds,
                },
              ]);
              setGroupPrompt(null);
            }}
            className="w-72 rounded-2xl bg-white p-4 shadow-2xl border border-slate-900/10"
          >
            <h3 className="text-[14px] font-bold text-slate-900 mb-2.5">Name Frame Group</h3>
            <input
              autoFocus
              value={groupPrompt.name}
              onChange={(e) => setGroupPrompt((p) => ({ ...p, name: e.target.value }))}
              className="w-full h-9 rounded-xl border border-slate-200 px-3 text-[13px] outline-none focus:border-blue-600 mb-3"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupPrompt(null)}
                className="h-8 px-3.5 rounded-full bg-slate-100 text-slate-600 text-[12px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-full bg-blue-600 text-white text-[12px] font-semibold cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
