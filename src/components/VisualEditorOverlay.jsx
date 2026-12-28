import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MousePointer2,
  MessageSquare,
  ListFilter,
  LayoutGrid,
  Group,
  Ungroup,
  Undo2,
  RotateCcw,
  Copy,
  Check,
  X,
  RotateCw,
  Play,
  Minimize2,
  FileJson,
  Layers,
} from 'lucide-react';

/**
 * Reusable Visual Editor & Comment Overlay.
 *
 * Usage anywhere in the project:
 * 1) Wrapper mode:
 *    <VisualEditorWrapper pageLabel="/my-page">
 *      <MyPage />
 *    </VisualEditorWrapper>
 *
 * 2) Overlay mode (pass `rootRef`, or omit to target `document.body`):
 *    <VisualEditorOverlay rootRef={containerRef} pageLabel="/my-page" />
 */
export function VisualEditorWrapper({ children, pageLabel = '/', enabled = true }) {
  const containerRef = useRef(null);
  return (
    <>
      <div ref={containerRef}>{children}</div>
      {enabled && <VisualEditorOverlay rootRef={containerRef} pageLabel={pageLabel} />}
    </>
  );
}

/**
 * Console button with custom floating tooltip (no native browser title delay)
 */
function ConsoleTipButton({ tooltip, shortcut, children, className = '', ...props }) {
  return (
    <div className="relative group/tip inline-flex">
      <button type="button" className={className} {...props}>
        {children}
      </button>
      <div
        role="tooltip"
        className="pointer-events-none opacity-0 translate-y-1 group-hover/tip:opacity-100 group-hover/tip:translate-y-0 transition-all duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-xl border border-white/10 flex items-center gap-1.5 z-[9999]"
      >
        <span>{tooltip}</span>
        {shortcut && (
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[9.5px] font-mono text-slate-200">
            {shortcut}
          </kbd>
        )}
      </div>
    </div>
  );
}

export default function VisualEditorOverlay({
  rootRef,
  pageLabel = '/landing2',
  hideConsole = false,
  initialEditMode = true,
  commandRef = null,
  onUiStateChange = null,
  viewportInfo = null,
  rootNode = null,
}) {
  const [editMode, setEditMode] = useState(initialEditMode);
  const [showGrid, setShowGrid] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [hoveredRect, setHoveredRect] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [snapGuides, setSnapGuides] = useState([]);
  const [distanceGuides, setDistanceGuides] = useState([]);
  const [lockLabels, setLockLabels] = useState([]);
  const [groups, setGroups] = useState({});
  const [editsMap, setEditsMap] = useState({});
  const [exportOpen, setExportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [commentMode, setCommentMode] = useState(false);
  const [comments, setComments] = useState([]); // { id, text, docX, docY, elId, relX, relY, region, resolved, target, section }
  const [commentDraft, setCommentDraft] = useState(null);
  const [commentSelectionBox, setCommentSelectionBox] = useState(null);
  const [activeCommentId, setActiveCommentId] = useState(null);
  const [commentsPanelOpen, setCommentsPanelOpen] = useState(false);
  const [auditMode, setAuditMode] = useState(false);
  const [auditIssues, setAuditIssues] = useState([]);
  const [tokensOpen, setTokensOpen] = useState(false);
  const [extractedTokens, setExtractedTokens] = useState(null);
  const [copiedTokens, setCopiedTokens] = useState(false);
  const [commentsTab, setCommentsTab] = useState('open'); // 'open' | 'solved'
  const [undoCount, setUndoCount] = useState(0);
  const [isStandby, setIsStandby] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [, forceTick] = useState(0);

  const elRegistryRef = useRef(new Map());
  const reverseRegistryRef = useRef(new WeakMap());
  const idCounterRef = useRef(1);
  const commentCounterRef = useRef(1);
  const dragStateRef = useRef(null);
  const commentDragRef = useRef(null);
  const historyRef = useRef([]);
  const isApplyingExternalRef = useRef(false);

  const isEditorUi = (node) => {
    if (!node || node.nodeType !== 1 || typeof node.closest !== 'function') return true;
    return Boolean(node.closest('[data-visual-editor-ui="true"]'));
  };

  const getReactSourceInfo = (el) => {
    try {
      if (!el) return null;
      const fiberKey = Object.keys(el).find(
        (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
      );
      let fiber = fiberKey ? el[fiberKey] : null;
      let steps = 0;
      while (fiber && steps < 12) {
        const src = fiber._debugSource;
        const name =
          typeof fiber.type === 'function'
            ? fiber.type.displayName || fiber.type.name
            : typeof fiber.type === 'object' && fiber.type?.render
              ? fiber.type.render.displayName || fiber.type.render.name
              : null;
        if (src || (name && /^[A-Z]/.test(name))) {
          return {
            component: name || undefined,
            fileName: src?.fileName || undefined,
            lineNumber: src?.lineNumber || undefined,
          };
        }
        fiber = fiber.return;
        steps += 1;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const getUniqueSelector = (el) => {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return `#${el.id}`;
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && cur !== document.body && depth < 5) {
      let part = cur.tagName.toLowerCase();
      if (cur.parentElement) {
        const siblings = Array.from(cur.parentElement.children).filter(
          (c) => c.tagName === cur.tagName
        );
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(part);
      cur = cur.parentElement;
      depth += 1;
    }
    return parts.join(' > ');
  };

  const ensureElementId = useCallback((el) => {
    if (!el) return null;
    const existing = reverseRegistryRef.current.get(el);
    if (existing) return existing;
    const newId = `ve-el-${idCounterRef.current++}`;
    reverseRegistryRef.current.set(el, newId);
    elRegistryRef.current.set(newId, el);
    return newId;
  }, []);

  const findGroupForId = useCallback(
    (elId) => {
      for (const [gId, members] of Object.entries(groups)) {
        if (members.includes(elId)) return gId;
      }
      return null;
    },
    [groups]
  );

  const expandWithGroups = useCallback(
    (ids) => {
      const result = new Set(ids);
      ids.forEach((id) => {
        const gId = findGroupForId(id);
        if (gId && groups[gId]) {
          groups[gId].forEach((m) => result.add(m));
        }
      });
      return Array.from(result);
    },
    [findGroupForId, groups]
  );

  const applyTransformToEl = (el, dx = 0, dy = 0, rotate = 0) => {
    if (!el) return;
    if (el.dataset.veBaseTransform === undefined) {
      el.dataset.veBaseTransform = el.style.transform || '';
    }
    const base = el.dataset.veBaseTransform;
    const parts = [];
    if (base) parts.push(base);
    if (dx !== 0 || dy !== 0) {
      parts.push(`translate(${Math.round(dx)}px, ${Math.round(dy)}px)`);
    }
    if (rotate !== 0) {
      parts.push(`rotate(${Math.round(rotate)}deg)`);
    }
    el.style.transform = parts.join(' ');
  };

  const applySizeToEl = (el, width, height) => {
    if (!el) return;
    if (el.dataset.veBaseWidth === undefined) {
      el.dataset.veBaseWidth = el.style.width || '';
      el.dataset.veBaseHeight = el.style.height || '';
      el.dataset.veBaseDisplay = el.style.display || '';
    }
    if (width == null && height == null) {
      el.style.width = el.dataset.veBaseWidth;
      el.style.height = el.dataset.veBaseHeight;
      el.style.display = el.dataset.veBaseDisplay;
      return;
    }
    const computedDisplay = window.getComputedStyle(el).display;
    if (computedDisplay === 'inline') {
      el.style.display = 'inline-block';
    }
    if (width != null) el.style.width = `${Math.max(16, Math.round(width))}px`;
    if (height != null) el.style.height = `${Math.max(16, Math.round(height))}px`;
  };

  const pushHistory = useCallback(
    (snapEdits = editsMap, snapGroups = groups, snapComments = comments) => {
      historyRef.current.push({
        editsMap: JSON.parse(JSON.stringify(snapEdits)),
        groups: JSON.parse(JSON.stringify(snapGroups)),
        comments: JSON.parse(JSON.stringify(snapComments)),
      });
      setUndoCount(historyRef.current.length);
    },
    [editsMap, groups, comments]
  );

  const handleUndo = useCallback(() => {
    if (historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    setUndoCount(historyRef.current.length);

    // Sync DOM transforms, sizes & texts back to snapshot
    elRegistryRef.current.forEach((el, id) => {
      const snap = prev.editsMap[id];
      if (snap && (snap.dx || snap.dy || snap.rotate)) {
        applyTransformToEl(el, snap.dx || 0, snap.dy || 0, snap.rotate || 0);
      } else if (el.dataset.veBaseTransform !== undefined) {
        el.style.transform = el.dataset.veBaseTransform;
      } else {
        el.style.transform = '';
      }

      if (snap && (snap.width !== undefined || snap.height !== undefined)) {
        applySizeToEl(el, snap.width ?? null, snap.height ?? null);
      } else if (el.dataset.veBaseWidth !== undefined) {
        applySizeToEl(el, null, null);
      }

      if (snap && snap.newText !== undefined) {
        el.innerText = snap.newText;
      } else if (el.dataset.veOriginalText !== undefined) {
        el.innerText = el.dataset.veOriginalText;
      }
      el.contentEditable = 'false';
    });

    setEditsMap(prev.editsMap);
    setGroups(prev.groups);
    setComments(prev.comments);
    setEditingId(null);
    setActiveCommentId(null);
    setCommentDraft(null);
    setDistanceGuides([]);
    forceTick((n) => n + 1);
  }, []);

  // Cross-frame coordinate helpers (when rootRef lives inside an <iframe>)
  const getTargetContext = useCallback(() => {
    const rootEl = rootRef !== undefined ? rootRef.current : document.body;
    const targetDoc = rootEl?.ownerDocument || null;
    const targetWin = targetDoc?.defaultView || null;
    const frameEl = targetWin && targetWin !== window ? targetWin.frameElement : null;
    return { rootEl, targetDoc, targetWin, frameEl };
  }, [rootRef]);

  const toHostRect = useCallback(
    (r) => {
      const { targetWin, frameEl } = getTargetContext();
      if (!frameEl || !frameEl.isConnected) {
        return { top: r.top, left: r.left, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
      }
      const fr = frameEl.getBoundingClientRect();
      const scale = targetWin.innerWidth > 0 ? fr.width / targetWin.innerWidth : 1;
      const top = fr.top + r.top * scale;
      const left = fr.left + r.left * scale;
      const width = r.width * scale;
      const height = r.height * scale;
      return { top, left, width, height, right: left + width, bottom: top + height };
    },
    [getTargetContext]
  );

  const toHostPoint = useCallback(
    (cx, cy) => {
      const { targetWin, frameEl } = getTargetContext();
      if (!frameEl || !frameEl.isConnected) return { x: cx, y: cy };
      const fr = frameEl.getBoundingClientRect();
      const scale = targetWin.innerWidth > 0 ? fr.width / targetWin.innerWidth : 1;
      return { x: fr.left + cx * scale, y: fr.top + cy * scale };
    },
    [getTargetContext]
  );

  const computeDistanceGuides = useCallback(
    (targetEl) => {
      if (!targetEl) {
        setDistanceGuides([]);
        return;
      }
      const { targetDoc } = getTargetContext();
      const r = toHostRect(targetEl.getBoundingClientRect());
      const parent = targetEl.parentElement || targetDoc.body;
      const pr = toHostRect(parent.getBoundingClientRect());
    const guides = [];

    const topDist = Math.round(r.top - pr.top);
    const bottomDist = Math.round(pr.bottom - r.bottom);
    const leftDist = Math.round(r.left - pr.left);
    const rightDist = Math.round(pr.right - r.right);

    if (topDist > 2 && topDist < 600) {
      guides.push({
        x1: r.left + r.width / 2,
        y1: pr.top,
        x2: r.left + r.width / 2,
        y2: r.top,
        label: `${topDist}px`,
      });
    }
    if (bottomDist > 2 && bottomDist < 600) {
      guides.push({
        x1: r.left + r.width / 2,
        y1: r.bottom,
        x2: r.left + r.width / 2,
        y2: pr.bottom,
        label: `${bottomDist}px`,
      });
    }
    if (leftDist > 2 && leftDist < 900) {
      guides.push({
        x1: pr.left,
        y1: r.top + r.height / 2,
        x2: r.left,
        y2: r.top + r.height / 2,
        label: `${leftDist}px`,
      });
    }
    if (rightDist > 2 && rightDist < 900) {
      guides.push({
        x1: r.right,
        y1: r.top + r.height / 2,
        x2: pr.right,
        y2: r.top + r.height / 2,
        label: `${rightDist}px`,
      });
    }
    setDistanceGuides(guides);
    },
    [getTargetContext, toHostRect]
  );

  // Keyboard shortcuts: 'C' (Comment Mode) & 'Ctrl/Cmd+Z' (Undo) & 'Escape'
  useEffect(() => {
    const onKeyDown = (e) => {
      const active = document.activeElement;
      const isTyping =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable);

      if (e.key === 'Escape') {
        if (commentDraft) {
          setCommentDraft(null);
          return;
        }
        if (activeCommentId) {
          setActiveCommentId(null);
          return;
        }
        if (commentsPanelOpen) {
          setCommentsPanelOpen(false);
          return;
        }
        if (commentMode) {
          setCommentMode(false);
          return;
        }
        if (selectedIds.length > 0) {
          setSelectedIds([]);
          return;
        }
      }

      if (!isTyping && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (
        !isTyping &&
        !isStandby &&
        editMode &&
        !commentMode &&
        selectedIds.length > 0 &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const ndx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const ndy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        pushHistory();
        setEditsMap((prev) => {
          const next = { ...prev };
          selectedIds.forEach((id) => {
            const el = elRegistryRef.current.get(id);
            if (!el) return;
            const existing = next[id] || {};
            const finalDx = (existing.dx || 0) + ndx;
            const finalDy = (existing.dy || 0) + ndy;
            const rotate = existing.rotate || 0;
            applyTransformToEl(el, finalDx, finalDy, rotate);
            next[id] = {
              ...existing,
              selector: existing.selector || getUniqueSelector(el),
              tag: el.tagName.toLowerCase(),
              dx: finalDx,
              dy: finalDy,
            };
          });
          return next;
        });
        const primary = elRegistryRef.current.get(selectedIds[0]);
        if (primary) computeDistanceGuides(primary);
        forceTick((n) => n + 1);
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    commentMode,
    commentDraft,
    activeCommentId,
    commentsPanelOpen,
    handleUndo,
    selectedIds,
    editMode,
    isStandby,
    pushHistory,
    computeDistanceGuides,
  ]);

  // Custom comment bubble cursor when Comment Mode is active (disabled in standby)
  useEffect(() => {
    const { targetDoc } = getTargetContext();
    if (!targetDoc?.body) return undefined;
    if (!commentMode || isStandby) {
      targetDoc.body.style.cursor = '';
      return undefined;
    }
    const svgCursor =
      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='%23f59e0b' stroke='%230f172a' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'/%3E%3C/svg%3E\") 3 20, crosshair";
    targetDoc.body.style.cursor = svgCursor;
    return () => {
      if (targetDoc?.body) targetDoc.body.style.cursor = '';
    };
  }, [commentMode, isStandby, getTargetContext, rootNode]);

  useEffect(() => {
    const { targetWin, targetDoc, frameEl } = getTargetContext();
    if (!targetWin) return undefined;
    const refresh = () => {
      if (selectedIds.length === 1) {
        const el = elRegistryRef.current.get(selectedIds[0]);
        if (el) computeDistanceGuides(el);
      }
      forceTick((n) => n + 1);
    };
    targetWin.addEventListener('scroll', refresh, { passive: true });
    window.addEventListener('resize', refresh);
    let ro;
    if (typeof ResizeObserver !== 'undefined' && (frameEl || targetDoc?.documentElement)) {
      ro = new ResizeObserver(refresh);
      ro.observe(frameEl || targetDoc.documentElement);
    }
    return () => {
      targetWin.removeEventListener('scroll', refresh);
      window.removeEventListener('resize', refresh);
      if (ro) ro.disconnect();
    };
  }, [selectedIds, computeDistanceGuides, getTargetContext, rootNode]);

  useEffect(() => {
    if (!editMode || selectedIds.length === 0) {
      setDistanceGuides([]);
      return;
    }
    const primary = elRegistryRef.current.get(selectedIds[0]);
    if (primary) computeDistanceGuides(primary);
  }, [editMode, selectedIds, computeDistanceGuides]);

  useEffect(() => {
    const { rootEl, targetDoc, targetWin } = getTargetContext();
    if (targetWin) {
      targetWin.__visuaiBlockNav = Boolean(!isStandby && (editMode || commentMode));
    }
    if (isStandby || (!editMode && !commentMode)) {
      setHoveredRect(null);
      setSnapGuides([]);
      setLockLabels([]);
      return;
    }

    if (!rootEl || !targetDoc || !targetWin) return undefined;

    const handleMouseMove = (e) => {
      if (commentMode) {
        if (commentDragRef.current) {
          const cd = commentDragRef.current;
          cd.curX = e.clientX;
          cd.curY = e.clientY;
          if (!cd.moved && Math.hypot(e.clientX - cd.startX, e.clientY - cd.startY) >= 6) {
            cd.moved = true;
          }
          if (cd.moved) {
            const left = Math.min(cd.startX, cd.curX);
            const top = Math.min(cd.startY, cd.curY);
            const width = Math.abs(cd.curX - cd.startX);
            const height = Math.abs(cd.curY - cd.startY);
            setCommentSelectionBox(toHostRect({ left, top, width, height }));
          }
          return;
        }
        const target = targetDoc.elementFromPoint(e.clientX, e.clientY);
        if (!target || isEditorUi(target) || !rootEl.contains(target) || target === rootEl) {
          setHoveredRect(null);
          return;
        }
        const r = toHostRect(target.getBoundingClientRect());
        setHoveredRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
          tag: target.tagName.toLowerCase(),
        });
        return;
      }

      if (dragStateRef.current) {
        const drag = dragStateRef.current;

        if (drag.mode === 'rotate') {
          const pointerAngle =
            Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX) * (180 / Math.PI);
          let deltaAngle = pointerAngle - drag.startPointerAngle;
          if (!drag.moved && Math.abs(deltaAngle) < 0.5) return;
          drag.moved = true;

          let nextAngle = drag.primaryBaseRotate + deltaAngle;
          if (e.shiftKey) {
            nextAngle = Math.round(nextAngle / 15) * 15;
            deltaAngle = nextAngle - drag.primaryBaseRotate;
          }

          drag.currentDeltaAngle = deltaAngle;
          drag.items.forEach((item) => {
            const rawAngle = item.baseRotate + deltaAngle;
            const normAngle = Math.round((((rawAngle % 360) + 540) % 360) - 180);
            item.currentRotate = normAngle;
            applyTransformToEl(item.el, item.baseDx, item.baseDy, normAngle);
          });

          setLockLabels([
            `Rotate: ${drag.items[0]?.currentRotate ?? 0}°${e.shiftKey ? ' (15° snap)' : ''}`,
          ]);
          forceTick((n) => n + 1);
          return;
        }

        if (drag.mode === 'resize') {
          const rawDx = e.clientX - drag.startX;
          const rawDy = e.clientY - drag.startY;
          if (!drag.moved && Math.hypot(rawDx, rawDy) < 2) return;
          drag.moved = true;

          const { corner, initWidth, initHeight, baseDx, baseDy, baseRotate, el } = drag;
          let newWidth = initWidth + (corner.includes('e') ? rawDx : -rawDx);
          let newHeight = initHeight + (corner.includes('s') ? rawDy : -rawDy);

          if (e.shiftKey && initHeight > 0) {
            const aspect = initWidth / initHeight;
            if (Math.abs(rawDx) >= Math.abs(rawDy)) {
              newHeight = newWidth / aspect;
            } else {
              newWidth = newHeight * aspect;
            }
          }

          newWidth = Math.max(20, Math.round(newWidth));
          newHeight = Math.max(20, Math.round(newHeight));

          const nextDx = corner.includes('w') ? baseDx + (initWidth - newWidth) : baseDx;
          const nextDy = corner.includes('n') ? baseDy + (initHeight - newHeight) : baseDy;

          drag.currentWidth = newWidth;
          drag.currentHeight = newHeight;
          drag.currentDx = nextDx;
          drag.currentDy = nextDy;

          applySizeToEl(el, newWidth, newHeight);
          applyTransformToEl(el, nextDx, nextDy, baseRotate);
          setLockLabels([`Size: ${newWidth}×${newHeight}px`]);
          computeDistanceGuides(el);
          forceTick((n) => n + 1);
          return;
        }

        const rawDx = e.clientX - drag.startX;
        const rawDy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(rawDx, rawDy) < 3) return;
        drag.moved = true;

        let dx = rawDx;
        let dy = rawDy;
        const activeGuides = [];
        const activeLocks = [];
        const SNAP_THRESHOLD = 6;

        const pInit = drag.primaryInitRect;
        const proposedLeft = pInit.left + rawDx;
        const proposedRight = pInit.right + rawDx;
        const proposedCenterX = proposedLeft + pInit.width / 2;
        const proposedTop = pInit.top + rawDy;
        const proposedBottom = pInit.bottom + rawDy;
        const proposedCenterY = proposedTop + pInit.height / 2;

        const vw = window.innerWidth;
        const vCenter = vw / 2;
        if (Math.abs(proposedCenterX - vCenter) <= SNAP_THRESHOLD) {
          dx += vCenter - proposedCenterX;
          activeGuides.push({ type: 'v', pos: vCenter });
          activeLocks.push('Snap: Viewport Center X');
        }

        let snappedX = activeGuides.some((g) => g.type === 'v');
        let snappedY = false;

        for (const cand of drag.snapTargets) {
          if (!snappedX) {
            if (Math.abs(proposedLeft - cand.left) <= SNAP_THRESHOLD) {
              dx += cand.left - proposedLeft;
              activeGuides.push({ type: 'v', pos: cand.left });
              activeLocks.push('Snap: Left Edge');
              snappedX = true;
            } else if (Math.abs(proposedRight - cand.right) <= SNAP_THRESHOLD) {
              dx += cand.right - proposedRight;
              activeGuides.push({ type: 'v', pos: cand.right });
              activeLocks.push('Snap: Right Edge');
              snappedX = true;
            } else if (Math.abs(proposedCenterX - cand.cx) <= SNAP_THRESHOLD) {
              dx += cand.cx - proposedCenterX;
              activeGuides.push({ type: 'v', pos: cand.cx });
              activeLocks.push('Snap: Center X');
              snappedX = true;
            }
          }
          if (!snappedY) {
            if (Math.abs(proposedTop - cand.top) <= SNAP_THRESHOLD) {
              dy += cand.top - proposedTop;
              activeGuides.push({ type: 'h', pos: cand.top });
              activeLocks.push('Snap: Top Edge');
              snappedY = true;
            } else if (Math.abs(proposedBottom - cand.bottom) <= SNAP_THRESHOLD) {
              dy += cand.bottom - proposedBottom;
              activeGuides.push({ type: 'h', pos: cand.bottom });
              activeLocks.push('Snap: Bottom Edge');
              snappedY = true;
            } else if (Math.abs(proposedCenterY - cand.cy) <= SNAP_THRESHOLD) {
              dy += cand.cy - proposedCenterY;
              activeGuides.push({ type: 'h', pos: cand.cy });
              activeLocks.push('Snap: Center Y');
              snappedY = true;
            }
          }
          if (snappedX && snappedY) break;
        }

        drag.currentDx = dx;
        drag.currentDy = dy;

        drag.items.forEach((item) => {
          applyTransformToEl(item.el, item.baseDx + dx, item.baseDy + dy, item.baseRotate);
        });

        setSnapGuides(activeGuides);
        setLockLabels(activeLocks);
        if (drag.items[0]) computeDistanceGuides(drag.items[0].el);
        forceTick((n) => n + 1);
        return;
      }

      const target = targetDoc.elementFromPoint(e.clientX, e.clientY);
      if (!target || isEditorUi(target) || !rootEl.contains(target) || target === rootEl) {
        setHoveredRect(null);
        return;
      }
      const r = toHostRect(target.getBoundingClientRect());
      setHoveredRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
        tag: target.tagName.toLowerCase(),
      });

      // Alt-Hover Redlines: measure exact px distances between selected element and hovered element
      if (e.altKey && selectedIds.length >= 1) {
        const primaryEl = elRegistryRef.current.get(selectedIds[0]);
        if (primaryEl && primaryEl !== target) {
          const a = toHostRect(primaryEl.getBoundingClientRect());
          const b = r;
          const guides = [];
          const aMidX = a.left + a.width / 2;
          const aMidY = a.top + a.height / 2;
          const bMidX = b.left + b.width / 2;
          const bMidY = b.top + b.height / 2;

          if (a.right < b.left) {
            const dist = Math.round(b.left - a.right);
            guides.push({ type: 'h', x1: a.right, y1: aMidY, x2: b.left, y2: aMidY, label: `${dist}px` });
          } else if (b.right < a.left) {
            const dist = Math.round(a.left - b.right);
            guides.push({ type: 'h', x1: b.right, y1: aMidY, x2: a.left, y2: aMidY, label: `${dist}px` });
          } else {
            const leftDiff = Math.round(Math.abs(a.left - b.left));
            if (leftDiff > 0) {
              guides.push({
                type: 'h',
                x1: Math.min(a.left, b.left),
                y1: Math.min(a.top, b.top) - 8,
                x2: Math.max(a.left, b.left),
                y2: Math.min(a.top, b.top) - 8,
                label: `${leftDiff}px`,
              });
            }
          }

          if (a.bottom < b.top) {
            const dist = Math.round(b.top - a.bottom);
            guides.push({ type: 'v', x1: aMidX, y1: a.bottom, x2: aMidX, y2: b.top, label: `${dist}px` });
          } else if (b.bottom < a.top) {
            const dist = Math.round(a.top - b.bottom);
            guides.push({ type: 'v', x1: aMidX, y1: b.bottom, x2: aMidX, y2: a.top, label: `${dist}px` });
          } else {
            const topDiff = Math.round(Math.abs(a.top - b.top));
            if (topDiff > 0) {
              guides.push({
                type: 'v',
                x1: Math.min(a.left, b.left) - 8,
                y1: Math.min(a.top, b.top),
                x2: Math.min(a.left, b.left) - 8,
                y2: Math.max(a.top, b.top),
                label: `${topDiff}px`,
              });
            }
          }
          setDistanceGuides(guides);
        }
      } else if (selectedIds.length === 1) {
        const primaryEl = elRegistryRef.current.get(selectedIds[0]);
        if (primaryEl) computeDistanceGuides(primaryEl);
      }
    };

    const handleMouseDown = (e) => {
      if (e.button !== 0) return;
      const rawTarget = e.target;
      const target = rawTarget?.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      const isStageOverlay = rootEl?.dataset?.veStageOverlay === 'true' && target === rootEl;
      if (!isStageOverlay && (isEditorUi(target) || !rootEl.contains(target) || (!commentMode && target === rootEl))) return;

      if (commentMode) {
        e.preventDefault();
        e.stopPropagation();
        commentDragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          curX: e.clientX,
          curY: e.clientY,
          moved: false,
          target,
        };
        setCommentSelectionBox(null);
        return;
      }

      if (editingId) {
        const editingEl = elRegistryRef.current.get(editingId);
        if (editingEl && (editingEl === target || editingEl.contains(target))) {
          return;
        }
      }

      e.preventDefault();
      e.stopPropagation();

      const elId = ensureElementId(target);
      const isMulti = e.shiftKey || e.metaKey || e.ctrlKey;

      let nextSelected;
      if (isMulti) {
        const base = selectedIds.includes(elId)
          ? selectedIds.filter((id) => id !== elId)
          : [...selectedIds, elId];
        nextSelected = expandWithGroups(base);
      } else if (selectedIds.includes(elId)) {
        nextSelected = expandWithGroups(selectedIds);
      } else {
        nextSelected = expandWithGroups([elId]);
      }

      setSelectedIds(nextSelected);
      if (editingId && editingId !== elId) {
        const prevEditEl = elRegistryRef.current.get(editingId);
        if (prevEditEl) prevEditEl.contentEditable = 'false';
        setEditingId(null);
      }

      const items = nextSelected
        .map((id) => {
          const el = elRegistryRef.current.get(id);
          if (!el) return null;
          const prev = editsMap[id] || {};
          return {
            id,
            el,
            baseDx: prev.dx || 0,
            baseDy: prev.dy || 0,
            baseRotate: prev.rotate || 0,
          };
        })
        .filter(Boolean);

      if (items.length === 0) return;

      const primaryEl = items[0].el;
      const primaryInitRect = primaryEl.getBoundingClientRect();

      const snapTargets = [];
      const parent = primaryEl.parentElement;
      if (parent) {
        const pr = parent.getBoundingClientRect();
        snapTargets.push({
          top: pr.top,
          bottom: pr.bottom,
          left: pr.left,
          right: pr.right,
          cx: pr.left + pr.width / 2,
          cy: pr.top + pr.height / 2,
        });
        Array.from(parent.children).forEach((sib) => {
          if (sib === primaryEl || isEditorUi(sib)) return;
          const sr = sib.getBoundingClientRect();
          if (sr.width === 0 || sr.height === 0) return;
          snapTargets.push({
            top: sr.top,
            bottom: sr.bottom,
            left: sr.left,
            right: sr.right,
            cx: sr.left + sr.width / 2,
            cy: sr.top + sr.height / 2,
          });
        });
      }

      dragStateRef.current = {
        mode: 'move',
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        currentDx: 0,
        currentDy: 0,
        primaryInitRect,
        items,
        snapTargets,
      };
    };

    const handleMouseUp = () => {
      if (commentDragRef.current) {
        const cd = commentDragRef.current;
        commentDragRef.current = null;
        setCommentSelectionBox(null);

        const cx = cd.moved ? (cd.startX + cd.curX) / 2 : cd.startX;
        const cy = cd.moved ? (cd.startY + cd.curY) / 2 : cd.startY;
        const hitEl = cd.moved
          ? targetDoc.elementFromPoint(cx, cy) || cd.target
          : cd.target;
        const attachEl =
          hitEl && !isEditorUi(hitEl) && rootEl.contains(hitEl) && hitEl !== rootEl
            ? hitEl
            : cd.target;

        const elId = attachEl ? ensureElementId(attachEl) : null;
        const elRect = attachEl?.getBoundingClientRect?.();
        const relX =
          elRect && elRect.width > 0
            ? Math.min(1, Math.max(0, (cx - elRect.left) / elRect.width))
            : 0.5;
        const relY =
          elRect && elRect.height > 0
            ? Math.min(1, Math.max(0, (cy - elRect.top) / elRect.height))
            : 0.5;

        const sectionEl = attachEl?.closest?.('section, header, footer');
        const headingEl = sectionEl ? sectionEl.querySelector('h1, h2, h3') : null;
        const hostPt = toHostPoint(cx, cy);
        const vp = viewportInfo
          ? { variant: viewportInfo.variant || 'universal', width: viewportInfo.width, height: viewportInfo.height }
          : { variant: 'desktop', width: targetWin.innerWidth, height: targetWin.innerHeight };
        setActiveCommentId(null);
        setCommentDraft({
          docX: Math.round(cx + targetWin.scrollX),
          docY: Math.round(cy + targetWin.scrollY),
          elId,
          relX,
          relY,
          viewport: vp,
          reactSource: getReactSourceInfo(attachEl),
          region: cd.moved
            ? {
                width: Math.round(Math.abs(cd.curX - cd.startX)),
                height: Math.round(Math.abs(cd.curY - cd.startY)),
              }
            : null,
          clientX: hostPt.x,
          clientY: hostPt.y,
          text: '',
          target: {
            selector: attachEl ? getUniqueSelector(attachEl) : '',
            tag: attachEl?.tagName ? attachEl.tagName.toLowerCase() : 'area',
            textSnippet: (attachEl?.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 90),
          },
          section: {
            selector: sectionEl ? getUniqueSelector(sectionEl) : '',
            heading: headingEl ? headingEl.innerText.trim().slice(0, 80) : '',
          },
        });
        return;
      }

      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      setSnapGuides([]);
      setLockLabels([]);

      if (drag.mode === 'rotate') {
        if (drag.moved && drag.currentDeltaAngle !== 0) {
          pushHistory();
          setEditsMap((prev) => {
            const next = { ...prev };
            drag.items.forEach((item) => {
              const rect = item.el.getBoundingClientRect();
              const existing = next[item.id] || {};
              next[item.id] = {
                ...existing,
                selector: existing.selector || getUniqueSelector(item.el),
                tag: item.el.tagName.toLowerCase(),
                rotate: item.currentRotate ?? item.baseRotate,
                rect: {
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                },
              };
            });
            return next;
          });
        }
        return;
      }

      if (drag.mode === 'resize') {
        if (drag.moved) {
          pushHistory();
          setEditsMap((prev) => {
            const existing = prev[drag.id] || {};
            return {
              ...prev,
              [drag.id]: {
                ...existing,
                selector: existing.selector || getUniqueSelector(drag.el),
                tag: drag.el.tagName.toLowerCase(),
                prevWidth: existing.prevWidth ?? Math.round(drag.initWidth),
                prevHeight: existing.prevHeight ?? Math.round(drag.initHeight),
                width: drag.currentWidth,
                height: drag.currentHeight,
                dx: Math.round(drag.currentDx),
                dy: Math.round(drag.currentDy),
                rect: {
                  width: drag.currentWidth,
                  height: drag.currentHeight,
                },
              },
            };
          });
        }
        return;
      }

      if (drag.moved && (drag.currentDx !== 0 || drag.currentDy !== 0)) {
        pushHistory();
        setEditsMap((prev) => {
          const next = { ...prev };
          drag.items.forEach((item) => {
            const finalDx = Math.round(item.baseDx + drag.currentDx);
            const finalDy = Math.round(item.baseDy + drag.currentDy);
            const rect = item.el.getBoundingClientRect();
            const existing = next[item.id] || {};
            next[item.id] = {
              ...existing,
              selector: existing.selector || getUniqueSelector(item.el),
              tag: item.el.tagName.toLowerCase(),
              dx: finalDx,
              dy: finalDy,
              rect: {
                width: Math.round(rect.width),
                height: Math.round(rect.height),
              },
            };
          });
          return next;
        });
      }
    };

    const handleDoubleClick = (e) => {
      if (commentMode) return;
      const rawTarget = e.target;
      const target = rawTarget?.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      const isStageOverlay = rootEl?.dataset?.veStageOverlay === 'true' && target === rootEl;
      if (!isStageOverlay && (isEditorUi(target) || !rootEl.contains(target) || target === rootEl)) return;
      e.preventDefault();
      e.stopPropagation();

      const elId = ensureElementId(target);
      if (target.dataset.veOriginalText === undefined) {
        target.dataset.veOriginalText = target.innerText;
      }
      const textBeforeEdit = target.innerText;
      target.contentEditable = 'true';
      target.focus();
      setEditingId(elId);

      const onBlur = () => {
        target.contentEditable = 'false';
        const orig = target.dataset.veOriginalText || '';
        const updated = target.innerText;
        if (updated !== textBeforeEdit) {
          pushHistory();
          setEditsMap((prev) => ({
            ...prev,
            [elId]: {
              ...(prev[elId] || {}),
              selector: (prev[elId] && prev[elId].selector) || getUniqueSelector(target),
              tag: target.tagName.toLowerCase(),
              originalText: orig,
              newText: updated,
            },
          }));
        }
        setEditingId((cur) => (cur === elId ? null : cur));
        target.removeEventListener('blur', onBlur);
      };
      target.addEventListener('blur', onBlur);
    };

    const handleClickCapture = (e) => {
      const target = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
      if (isEditorUi(target)) return;
      if (rootEl.contains(target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    targetWin.addEventListener('mousemove', handleMouseMove, true);
    targetWin.addEventListener('mousedown', handleMouseDown, true);
    targetWin.addEventListener('mouseup', handleMouseUp, true);
    window.addEventListener('mouseup', handleMouseUp, true);
    targetWin.addEventListener('dblclick', handleDoubleClick, true);
    targetWin.addEventListener('click', handleClickCapture, true);

    return () => {
      targetWin.removeEventListener('mousemove', handleMouseMove, true);
      targetWin.removeEventListener('mousedown', handleMouseDown, true);
      targetWin.removeEventListener('mouseup', handleMouseUp, true);
      window.removeEventListener('mouseup', handleMouseUp, true);
      targetWin.removeEventListener('dblclick', handleDoubleClick, true);
      targetWin.removeEventListener('click', handleClickCapture, true);
    };
  }, [
    isStandby,
    editMode,
    commentMode,
    rootRef,
    rootNode,
    selectedIds,
    editingId,
    editsMap,
    ensureElementId,
    expandWithGroups,
    computeDistanceGuides,
    pushHistory,
    getTargetContext,
    toHostRect,
    toHostPoint,
  ]);

  const handleGroupSelected = () => {
    if (selectedIds.length < 2) return;
    pushHistory();
    const gId = `group-${Object.keys(groups).length + 1}`;
    setGroups((prev) => ({ ...prev, [gId]: [...selectedIds] }));
  };

  const handleUngroupSelected = () => {
    const activeGroup = selectedIds.map(findGroupForId).find(Boolean);
    if (!activeGroup) return;
    pushHistory();
    setGroups((prev) => {
      const next = { ...prev };
      delete next[activeGroup];
      return next;
    });
  };

  const animateElTransformReset = (el, targetTransform) => {
    if (!el) return;
    const prevTransition = el.dataset.veBaseTransition ?? el.style.transition ?? '';
    if (el.dataset.veBaseTransition === undefined) {
      el.dataset.veBaseTransition = el.style.transition || '';
    }
    el.style.transition = 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)';
    requestAnimationFrame(() => {
      el.style.transform = targetTransform;
    });
    setTimeout(() => {
      el.style.transition = prevTransition;
    }, 450);
  };

  const startRotate = (e, primaryId) => {
    e.preventDefault();
    e.stopPropagation();
    const primaryEl = elRegistryRef.current.get(primaryId);
    if (!primaryEl) return;
    const rect = toHostRect(primaryEl.getBoundingClientRect());
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const startPointerAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);

    const items = selectedIds
      .map((id) => {
        const el = elRegistryRef.current.get(id);
        if (!el) return null;
        const prev = editsMap[id] || {};
        return {
          id,
          el,
          baseDx: prev.dx || 0,
          baseDy: prev.dy || 0,
          baseRotate: prev.rotate || 0,
          currentRotate: prev.rotate || 0,
        };
      })
      .filter(Boolean);

    if (items.length === 0) return;

    dragStateRef.current = {
      mode: 'rotate',
      moved: false,
      centerX,
      centerY,
      startPointerAngle,
      primaryBaseRotate: items[0].baseRotate,
      currentDeltaAngle: 0,
      items,
    };

    const { targetWin } = getTargetContext();
    const onWinMove = (ev) => {
      const drag = dragStateRef.current;
      if (!drag || drag.mode !== 'rotate') return;
      const pt = ev.view === targetWin ? toHostPoint(ev.clientX, ev.clientY) : { x: ev.clientX, y: ev.clientY };
      const pointerAngle = Math.atan2(pt.y - drag.centerY, pt.x - drag.centerX) * (180 / Math.PI);
      let deltaAngle = pointerAngle - drag.startPointerAngle;
      if (!drag.moved && Math.abs(deltaAngle) < 0.5) return;
      drag.moved = true;

      let nextAngle = drag.primaryBaseRotate + deltaAngle;
      if (ev.shiftKey) {
        nextAngle = Math.round(nextAngle / 15) * 15;
        deltaAngle = nextAngle - drag.primaryBaseRotate;
      }
      drag.currentDeltaAngle = deltaAngle;
      drag.items.forEach((item) => {
        const rawAngle = item.baseRotate + deltaAngle;
        const normAngle = Math.round((((rawAngle % 360) + 540) % 360) - 180);
        item.currentRotate = normAngle;
        applyTransformToEl(item.el, item.baseDx, item.baseDy, normAngle);
      });
      setLockLabels([`Rotate: ${drag.items[0]?.currentRotate ?? 0}°${ev.shiftKey ? ' (15° snap)' : ''}`]);
      forceTick((n) => n + 1);
    };
    const onWinUp = () => {
      window.removeEventListener('mousemove', onWinMove, true);
      window.removeEventListener('mouseup', onWinUp, true);
      targetWin.removeEventListener('mousemove', onWinMove, true);
      targetWin.removeEventListener('mouseup', onWinUp, true);
      const drag = dragStateRef.current;
      if (!drag || drag.mode !== 'rotate') return;
      dragStateRef.current = null;
      setLockLabels([]);
      if (drag.moved && drag.currentDeltaAngle !== 0) {
        pushHistory();
        setEditsMap((prev) => {
          const next = { ...prev };
          drag.items.forEach((item) => {
            const r = item.el.getBoundingClientRect();
            const existing = next[item.id] || {};
            next[item.id] = {
              ...existing,
              selector: existing.selector || getUniqueSelector(item.el),
              tag: item.el.tagName.toLowerCase(),
              rotate: item.currentRotate ?? item.baseRotate,
              rect: { width: Math.round(r.width), height: Math.round(r.height) },
            };
          });
          return next;
        });
      }
    };
    window.addEventListener('mousemove', onWinMove, true);
    window.addEventListener('mouseup', onWinUp, true);
    if (targetWin !== window) {
      targetWin.addEventListener('mousemove', onWinMove, true);
      targetWin.addEventListener('mouseup', onWinUp, true);
    }
  };

  const startResize = (e, id, corner) => {
    e.preventDefault();
    e.stopPropagation();
    const el = elRegistryRef.current.get(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const prev = editsMap[id] || {};
    dragStateRef.current = {
      mode: 'resize',
      moved: false,
      id,
      el,
      corner,
      startX: e.clientX,
      startY: e.clientY,
      initWidth: rect.width,
      initHeight: rect.height,
      baseDx: prev.dx || 0,
      baseDy: prev.dy || 0,
      baseRotate: prev.rotate || 0,
      currentWidth: Math.round(rect.width),
      currentHeight: Math.round(rect.height),
      currentDx: prev.dx || 0,
      currentDy: prev.dy || 0,
    };

    const { targetWin } = getTargetContext();
    const onWinMove = (ev) => {
      const drag = dragStateRef.current;
      if (!drag || drag.mode !== 'resize') return;
      const pt = ev.view === targetWin ? toHostPoint(ev.clientX, ev.clientY) : { x: ev.clientX, y: ev.clientY };
      const rawDx = pt.x - drag.startX;
      const rawDy = pt.y - drag.startY;
      if (!drag.moved && Math.hypot(rawDx, rawDy) < 2) return;
      drag.moved = true;

      let newWidth = drag.initWidth + (drag.corner.includes('e') ? rawDx : -rawDx);
      let newHeight = drag.initHeight + (drag.corner.includes('s') ? rawDy : -rawDy);
      if (ev.shiftKey && drag.initHeight > 0) {
        const aspect = drag.initWidth / drag.initHeight;
        if (Math.abs(rawDx) >= Math.abs(rawDy)) newHeight = newWidth / aspect;
        else newWidth = newHeight * aspect;
      }
      newWidth = Math.max(20, Math.round(newWidth));
      newHeight = Math.max(20, Math.round(newHeight));
      const nextDx = drag.corner.includes('w') ? drag.baseDx + (drag.initWidth - newWidth) : drag.baseDx;
      const nextDy = drag.corner.includes('n') ? drag.baseDy + (drag.initHeight - newHeight) : drag.baseDy;
      drag.currentWidth = newWidth;
      drag.currentHeight = newHeight;
      drag.currentDx = nextDx;
      drag.currentDy = nextDy;

      applySizeToEl(drag.el, newWidth, newHeight);
      applyTransformToEl(drag.el, nextDx, nextDy, drag.baseRotate);
      setLockLabels([`Size: ${newWidth}×${newHeight}px`]);
      computeDistanceGuides(drag.el);
      forceTick((n) => n + 1);
    };
    const onWinUp = () => {
      window.removeEventListener('mousemove', onWinMove, true);
      window.removeEventListener('mouseup', onWinUp, true);
      targetWin.removeEventListener('mousemove', onWinMove, true);
      targetWin.removeEventListener('mouseup', onWinUp, true);
      const drag = dragStateRef.current;
      if (!drag || drag.mode !== 'resize') return;
      dragStateRef.current = null;
      setLockLabels([]);
      if (drag.moved) {
        pushHistory();
        setEditsMap((prevMap) => {
          const existing = prevMap[drag.id] || {};
          return {
            ...prevMap,
            [drag.id]: {
              ...existing,
              selector: existing.selector || getUniqueSelector(drag.el),
              tag: drag.el.tagName.toLowerCase(),
              width: drag.currentWidth,
              height: drag.currentHeight,
              dx: Math.round(drag.currentDx),
              dy: Math.round(drag.currentDy),
              rect: { width: drag.currentWidth, height: drag.currentHeight },
            },
          };
        });
      }
    };
    window.addEventListener('mousemove', onWinMove, true);
    window.addEventListener('mouseup', onWinUp, true);
    if (targetWin !== window) {
      targetWin.addEventListener('mousemove', onWinMove, true);
      targetWin.addEventListener('mouseup', onWinUp, true);
    }
  };

  const handleResetAll = () => {
    pushHistory();
    elRegistryRef.current.forEach((el) => {
      const targetTransform =
        el.dataset.veBaseTransform !== undefined ? el.dataset.veBaseTransform : '';
      animateElTransformReset(el, targetTransform);
      if (el.dataset.veBaseWidth !== undefined) {
        applySizeToEl(el, null, null);
      }
      if (el.dataset.veOriginalText !== undefined) {
        el.innerText = el.dataset.veOriginalText;
      }
      el.contentEditable = 'false';
    });
    setEditsMap({});
    setGroups({});
    setComments([]);
    setCommentDraft(null);
    setActiveCommentId(null);
    setSelectedIds([]);
    setEditingId(null);
    setDistanceGuides([]);
  };

  const handleSaveCommentDraft = () => {
    if (!commentDraft || !commentDraft.text.trim()) return;
    pushHistory();
    if (commentDraft.editingCommentId) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentDraft.editingCommentId ? { ...c, text: commentDraft.text.trim() } : c
        )
      );
    } else {
      const id = `c-${commentCounterRef.current++}`;
      setComments((prev) => [
        ...prev,
        {
          id,
          text: commentDraft.text.trim(),
          docX: commentDraft.docX,
          docY: commentDraft.docY,
          elId: commentDraft.elId || null,
          relX: commentDraft.relX ?? 0.5,
          relY: commentDraft.relY ?? 0.5,
          viewport: commentDraft.viewport || null,
          reactSource: commentDraft.reactSource || null,
          region: commentDraft.region || null,
          resolved: false,
          target: commentDraft.target,
          section: commentDraft.section,
        },
      ]);
    }
    setCommentDraft(null);
  };

  const handleResolveComment = (id) => {
    pushHistory();
    setComments((prev) => prev.map((c) => (c.id === id ? { ...c, resolved: true } : c)));
    if (activeCommentId === id) setActiveCommentId(null);
  };

  const handleReopenComment = (id) => {
    pushHistory();
    setComments((prev) => prev.map((c) => (c.id === id ? { ...c, resolved: false } : c)));
  };

  const handleDeleteComment = (id) => {
    pushHistory();
    setComments((prev) => prev.filter((c) => c.id !== id));
    if (activeCommentId === id) setActiveCommentId(null);
  };

  const openComments = comments.filter((c) => !c.resolved);
  const solvedComments = comments.filter((c) => c.resolved);

  const buildPatchPayload = useCallback(() => {
    const formatScreen = (vp) =>
      vp ? `${vp.variant || 'desktop'} (${vp.width}×${vp.height})` : undefined;

    const changes = Object.entries(editsMap).map(([id, data]) => ({
      id,
      screen: formatScreen(data.viewport || viewportInfo),
      selector: data.selector,
      tag: data.tag,
      ...(data.newText !== undefined
        ? { originalText: data.originalText, newText: data.newText }
        : {}),
      ...(data.dx || data.dy ? { offset: { dx: data.dx || 0, dy: data.dy || 0 } } : {}),
      ...(data.rotate ? { rotate: data.rotate } : {}),
      ...(data.width !== undefined || data.height !== undefined
        ? { size: { width: data.width, height: data.height } }
        : {}),
      groupId: findGroupForId(id) || undefined,
    }));

    return {
      type: 'VISUAL_EDITOR_PATCH_V1',
      page: pageLabel,
      screen: formatScreen(viewportInfo),
      generatedAt: new Date().toISOString(),
      ...(Object.keys(groups).length > 0
        ? {
            groups: Object.entries(groups).map(([groupId, memberIds]) => ({
              groupId,
              members: memberIds.map((mId) => {
                const el = elRegistryRef.current.get(mId);
                return (editsMap[mId] && editsMap[mId].selector) || getUniqueSelector(el);
              }),
            })),
          }
        : {}),
      changes,
      comments: openComments.map((c) => {
        const vp = c.viewport || viewportInfo;
        return {
          id: c.id,
          screen: formatScreen(vp),
          comment: c.text,
          where: {
            selector: c.target?.selector,
            tag: c.target?.tag,
            ...(c.target?.textSnippet ? { text: c.target.textSnippet } : {}),
            ...(c.section?.heading || c.section?.selector
              ? { section: c.section.heading || c.section.selector }
              : {}),
            ...(c.reactSource?.component ? { component: c.reactSource.component } : {}),
          },
        };
      }),
    };
  }, [editsMap, groups, openComments, pageLabel, findGroupForId, viewportInfo]);

  const runA11yAudit = useCallback(() => {
    const { rootEl, targetWin } = getTargetContext();
    if (!rootEl || !targetWin) return [];

    const parseRgba = (str) => {
      const m = (str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] !== undefined ? Number(m[4]) : 1 };
    };
    const relLum = ({ r, g, b }) => {
      const f = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const contrastRatio = (c1, c2) => {
      const l1 = relLum(c1);
      const l2 = relLum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const resolveBg = (el) => {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const bg = parseRgba(targetWin.getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0.15) return bg;
        cur = cur.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    };

    const rgbToHex = ({ r, g, b }) =>
      '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

    const issues = [];
    const isMobileVp = (viewportInfo?.width || targetWin.innerWidth) <= 480;
    const nodes = rootEl.querySelectorAll('h1,h2,h3,h4,h5,h6,p,a,button,span,label,li,img,input,select');
    let count = 0;
    for (const el of nodes) {
      if (count >= 40 || isEditorUi(el)) break;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const style = targetWin.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;

      const tag = el.tagName.toLowerCase();
      const selector = getUniqueSelector(el);
      const textSnippet = (el.innerText || el.getAttribute('alt') || el.getAttribute('src') || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 48);

      if (tag === 'img') {
        if (!el.hasAttribute('alt')) {
          issues.push({
            id: `a11y-${count++}`,
            kind: 'alt',
            label: 'Missing alt',
            detail: `${Math.round(rect.width)}×${Math.round(rect.height)}px • Add descriptive alt attribute`,
            tag,
            selector,
            textSnippet,
            el,
            rect: toHostRect(rect),
          });
        }
        continue;
      }

      if (isMobileVp && ['a', 'button', 'input', 'select'].includes(tag)) {
        if (rect.width < 44 || rect.height < 44) {
          issues.push({
            id: `a11y-${count++}`,
            kind: 'touch',
            label: `Small tap ${Math.round(rect.width)}×${Math.round(rect.height)}`,
            detail: `Current ${Math.round(rect.width)}×${Math.round(rect.height)}px • Recommended ≥ 44×44px`,
            tag,
            selector,
            textSnippet,
            el,
            rect: toHostRect(rect),
          });
        }
      }

      const hasDirectText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (hasDirectText) {
        const fg = parseRgba(style.color);
        const bg = resolveBg(el);
        if (fg && bg) {
          const ratio = contrastRatio(fg, bg);
          const fontSize = parseFloat(style.fontSize) || 14;
          const fontWeight = style.fontWeight || '400';
          const isLarge = fontSize >= 24 || (fontSize >= 18.66 && Number(fontWeight) >= 700);
          const minRatio = isLarge ? 3 : 4.5;
          if (ratio < minRatio) {
            issues.push({
              id: `a11y-${count++}`,
              kind: 'contrast',
              label: `Contrast ${ratio.toFixed(1)}:1`,
              detail: `${ratio.toFixed(2)}:1 (requires ≥ ${minRatio}:1) • ${Math.round(fontSize)}px / ${fontWeight}`,
              fgHex: rgbToHex(fg),
              bgHex: rgbToHex(bg),
              tag,
              selector,
              textSnippet,
              el,
              rect: toHostRect(rect),
            });
          }
        }
      }
    }
    setAuditIssues(issues);
    return issues;
  }, [getTargetContext, toHostRect, viewportInfo?.width]);

  const extractDesignTokens = useCallback(() => {
    const { rootEl, targetWin } = getTargetContext();
    if (!rootEl || !targetWin) return;
    const toHex = (str) => {
      const m = (str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
      if (!m) return null;
      if (m[4] !== undefined && Number(m[4]) === 0) return null;
      return (
        '#' +
        [m[1], m[2], m[3]]
          .map((n) => Number(n).toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      );
    };

    const colorCounts = new Map();
    const fontCounts = new Map();
    const radiusCounts = new Map();

    const all = rootEl.querySelectorAll('*');
    const limit = Math.min(all.length, 350);
    for (let i = 0; i < limit; i++) {
      const el = all[i];
      if (isEditorUi(el)) continue;
      const st = targetWin.getComputedStyle(el);
      const fg = toHex(st.color);
      const bg = toHex(st.backgroundColor);
      if (fg) colorCounts.set(fg, (colorCounts.get(fg) || 0) + 1);
      if (bg) colorCounts.set(bg, (colorCounts.get(bg) || 0) + 1);
      const fam = (st.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
      if (fam) fontCounts.set(fam, (fontCounts.get(fam) || 0) + 1);
      const rad = st.borderRadius;
      if (rad && rad !== '0px') radiusCounts.set(rad, (radiusCounts.get(rad) || 0) + 1);
    }

    const topColors = [...colorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    const topFonts = [...fontCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topRadii = [...radiusCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    setExtractedTokens({ colors: topColors, fonts: topFonts, radii: topRadii });
  }, [getTargetContext]);

  const buildPatchCode = () => JSON.stringify(buildPatchPayload(), null, 2);

  // Sync current page edits & comments + UI state to Desktop host
  useEffect(() => {
    if (isApplyingExternalRef.current) {
      isApplyingExternalRef.current = false;
      return;
    }
    if (typeof window !== 'undefined' && window.__veHostBridge?.syncTabState) {
      const payload = buildPatchPayload();
      const hasGrp = selectedIds.some((id) => Boolean(findGroupForId(id)));
      window.__veHostBridge.syncTabState({
        ...payload,
        uiState: {
          editMode,
          commentMode,
          commentsPanelOpen,
          showGrid,
          selectedCount: selectedIds.length,
          hasActiveGroup: hasGrp,
          undoCount,
          totalChangesCount:
            Object.keys(editsMap).length + Object.keys(groups).length + openComments.length,
          openCommentsCount: openComments.length,
          solvedCommentsCount: solvedComments.length,
          isStandby,
        },
      });
    }
  }, [
    buildPatchPayload,
    editMode,
    commentMode,
    commentsPanelOpen,
    showGrid,
    auditMode,
    auditIssues.length,
    tokensOpen,
    selectedIds,
    findGroupForId,
    undoCount,
    editsMap,
    groups,
    openComments.length,
    solvedComments.length,
    isStandby,
  ]);

  // Expose command dispatcher to parent (e.g. BrowserCanvasApp merged top bar)
  useEffect(() => {
    const dispatch = (cmd) => {
      switch (cmd) {
        case 'toggleEdit':
          setEditMode((v) => !v);
          setCommentMode(false);
          break;
        case 'toggleComment':
          setCommentMode((v) => !v);
          setCommentDraft(null);
          break;
        case 'toggleCommentsPanel':
          setCommentsPanelOpen((v) => !v);
          break;
        case 'toggleGrid':
          setShowGrid((v) => !v);
          break;
        case 'toggleAudit':
          setAuditMode((v) => {
            const next = !v;
            if (next) runA11yAudit();
            else setAuditIssues([]);
            return next;
          });
          break;
        case 'toggleTokens':
          setTokensOpen((v) => {
            const next = !v;
            if (next) extractDesignTokens();
            return next;
          });
          break;
        case 'getPatchCode':
          return buildPatchCode();
        case 'group':
          handleGroupSelected();
          break;
        case 'ungroup':
          handleUngroupSelected();
          break;
        case 'undo':
          handleUndo();
          break;
        case 'reset':
          handleResetAll();
          break;
        case 'openExport':
          setExportOpen(true);
          break;
        case 'copyPatch':
          handleCopyCode();
          break;
        case 'enterStandby':
          setIsStandby(true);
          setCommentMode(false);
          setCommentDraft(null);
          setActiveCommentId(null);
          setCommentsPanelOpen(false);
          setSelectedIds([]);
          setHoveredRect(null);
          setSnapGuides([]);
          setDistanceGuides([]);
          setLockLabels([]);
          break;
        case 'resumeStandby':
          setIsStandby(false);
          break;
        default:
          break;
      }
    };

    if (commandRef) {
      commandRef.current = dispatch;
    }
    if (typeof window !== 'undefined' && window.__veHostBridge?.onEditorCommand) {
      window.__veHostBridge.onEditorCommand(dispatch);
    }
  });

  // Notify parent of UI state changes + vertical rail markers when onUiStateChange is provided
  useEffect(() => {
    if (!onUiStateChange) return;
    const { targetDoc, targetWin } = getTargetContext();
    const scrollH = Math.max(
      1,
      targetDoc.documentElement?.scrollHeight || targetDoc.body?.scrollHeight || 1
    );
    const markers = [];

    Object.entries(editsMap).forEach(([id]) => {
      const el = elRegistryRef.current.get(id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const docY = r.top + r.height / 2 + targetWin.scrollY;
      const yPct = Math.min(98, Math.max(2, (docY / scrollH) * 100));
      markers.push({ id: `edit-${id}`, type: 'edit', yPct });
    });

    openComments.forEach((c) => {
      const yPct = Math.min(98, Math.max(2, (c.docY / scrollH) * 100));
      markers.push({ id: `comment-${c.id}`, type: 'comment', yPct });
    });

    const hasGrp = selectedIds.some((id) => Boolean(findGroupForId(id)));
    onUiStateChange({
      editMode,
      commentMode,
      commentsPanelOpen,
      showGrid,
      auditMode,
      auditCount: auditIssues.length,
      tokensOpen,
      selectedCount: selectedIds.length,
      hasActiveGroup: hasGrp,
      undoCount,
      totalChangesCount:
        Object.keys(editsMap).length + Object.keys(groups).length + openComments.length,
      openCommentsCount: openComments.length,
      solvedCommentsCount: solvedComments.length,
      isStandby,
      markers,
    });
  }, [
    onUiStateChange,
    getTargetContext,
    editMode,
    commentMode,
    commentsPanelOpen,
    showGrid,
    auditMode,
    auditIssues.length,
    tokensOpen,
    selectedIds,
    findGroupForId,
    undoCount,
    editsMap,
    groups,
    comments,
    solvedComments.length,
    isStandby,
  ]);

  // Apply Universal edits/comments pushed from Desktop host onto variant frames
  useEffect(() => {
    if (typeof window === 'undefined' || !window.__veHostBridge?.onUniversalSync) return;
    window.__veHostBridge.onUniversalSync((universalPatch) => {
      if (!universalPatch) return;
      isApplyingExternalRef.current = true;

      if (Array.isArray(universalPatch.changes)) {
        setEditsMap((prev) => {
          const next = { ...prev };
          universalPatch.changes.forEach((ch) => {
            if (!ch.selector) return;
            let el = null;
            try {
              el = document.querySelector(ch.selector);
            } catch {
              el = null;
            }
            if (!el) return;
            const id = ensureElementId(el);
            const dx = ch.offset?.dx || 0;
            const dy = ch.offset?.dy || 0;
            const rotate = ch.rotate || 0;
            applyTransformToEl(el, dx, dy, rotate);
            if (ch.size) {
              applySizeToEl(el, ch.size.width ?? null, ch.size.height ?? null);
            }
            if (ch.newText !== undefined) {
              if (el.dataset.veOriginalText === undefined) {
                el.dataset.veOriginalText = el.innerText;
              }
              el.innerText = ch.newText;
            }
            next[id] = {
              ...(next[id] || {}),
              selector: ch.selector,
              tag: ch.tag || el.tagName.toLowerCase(),
              dx,
              dy,
              rotate,
              ...(ch.size ? { width: ch.size.width, height: ch.size.height } : {}),
              ...(ch.newText !== undefined
                ? { originalText: ch.originalText, newText: ch.newText }
                : {}),
            };
          });
          return next;
        });
      }

      if (Array.isArray(universalPatch.comments)) {
        setComments((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const merged = [...prev];
          universalPatch.comments.forEach((uc) => {
            if (!existingIds.has(uc.id)) {
              merged.push({
                id: uc.id,
                text: uc.comment,
                docX: uc.position?.x || 100,
                docY: uc.position?.y || 100,
                resolved: false,
                target: uc.target,
                section: uc.section,
              });
            }
          });
          return merged;
        });
      }
      forceTick((n) => n + 1);
    });
  }, [ensureElementId]);

  const handleCopyAllTabsCode = async () => {
    try {
      if (window.__veHostBridge?.requestAllTabsPatch) {
        const allPayload = await window.__veHostBridge.requestAllTabsPatch();
        await navigator.clipboard.writeText(JSON.stringify(allPayload, null, 2));
      } else {
        await navigator.clipboard.writeText(buildPatchCode());
      }
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(buildPatchCode());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const { targetWin: curTargetWin, frameEl: curFrameEl } = getTargetContext();
  const selectedBoxes = selectedIds
    .map((id) => {
      const el = elRegistryRef.current.get(id);
      if (!el) return null;
      const r = toHostRect(el.getBoundingClientRect());
      const pr = toHostRect((el.parentElement || document.body).getBoundingClientRect());
      const ratio = r.height > 0 ? (r.width / r.height).toFixed(2) : '—';
      const pctW = pr.width > 0 ? Math.round((r.width / pr.width) * 100) : 100;
      const rotate = editsMap[id]?.rotate || 0;
      return {
        id,
        rect: r,
        ratio,
        pctW,
        rotate,
        tag: el.tagName.toLowerCase(),
        groupId: findGroupForId(id),
      };
    })
    .filter(Boolean);

  const primaryBox = selectedBoxes[0];
  const hasActiveGroup = selectedIds.some((id) => Boolean(findGroupForId(id)));
  const totalChangesCount =
    Object.keys(editsMap).length + Object.keys(groups).length + openComments.length;

  return (
    <div
      data-visual-editor-ui="true"
      dir="ltr"
      style={{
        fontFamily:
          "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      }}
    >
      {/* Real Website CSS Grid & Flex Track Overlay (reads actual DOM layout containers) */}
      {!isStandby && showGrid && (() => {
        const { rootEl: gRoot, targetWin: gWin } = getTargetContext();
        if (!gRoot || !gWin) return null;
        const gridBoxes = [];
        const allNodes = gRoot.querySelectorAll('*');
        const limit = Math.min(allNodes.length, 400);
        for (let i = 0; i < limit; i++) {
          const el = allNodes[i];
          if (isEditorUi(el)) continue;
          const st = gWin.getComputedStyle(el);
          const isGrid = st.display === 'grid' || st.display === 'inline-grid';
          const isFlex = (st.display === 'flex' || st.display === 'inline-flex') && parseFloat(st.gap || st.columnGap || '0') > 0;
          if (!isGrid && !isFlex) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 20 || r.height < 20) continue;
          const hostR = toHostRect(r);
          const scale = curFrameEl ? curFrameEl.getBoundingClientRect().width / Math.max(1, curFrameEl.clientWidth) : 1;
          const colTracks = isGrid
            ? st.gridTemplateColumns
                .split(/\s+/)
                .map((v) => parseFloat(v))
                .filter((n) => Number.isFinite(n) && n > 0)
            : [];
          const colGap = (parseFloat(st.columnGap) || 0) * scale;
          const rowGap = (parseFloat(st.rowGap) || 0) * scale;
          const padL = (parseFloat(st.paddingLeft) || 0) * scale;
          const padT = (parseFloat(st.paddingTop) || 0) * scale;
          gridBoxes.push({
            key: `wgrid-${i}`,
            isGrid,
            hostR,
            colTracks: colTracks.map((w) => w * scale),
            colGap,
            rowGap,
            padL,
            padT,
            label: isGrid
              ? `grid • ${colTracks.length || 1} cols${colGap ? ` • gap ${Math.round(parseFloat(st.columnGap))}px` : ''}`
              : `flex • gap ${Math.round(parseFloat(st.gap || st.columnGap || '0'))}px`,
          });
        }

        if (gridBoxes.length === 0) {
          return (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9990] px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-[11px] font-medium shadow-lg pointer-events-none">
              No CSS Grid / gap Flex containers detected on this page
            </div>
          );
        }

        return (
          <div aria-hidden="true" className="fixed inset-0 z-[9990] pointer-events-none overflow-hidden">
            {gridBoxes.map((gb) => {
              let curX = gb.hostR.left + gb.padL;
              return (
                <React.Fragment key={gb.key}>
                  <div
                    style={{
                      top: gb.hostR.top,
                      left: gb.hostR.left,
                      width: gb.hostR.width,
                      height: gb.hostR.height,
                    }}
                    className={`fixed border border-dashed ${
                      gb.isGrid ? 'border-rose-500/70' : 'border-indigo-500/60'
                    }`}
                  >
                    <span
                      className={`absolute -top-4 left-0 px-1.5 py-0.5 rounded text-[9px] font-mono text-white leading-none ${
                        gb.isGrid ? 'bg-rose-500/90' : 'bg-indigo-500/90'
                      }`}
                    >
                      {gb.label}
                    </span>
                  </div>
                  {gb.colTracks.map((tw, ci) => {
                    const left = curX;
                    curX += tw + gb.colGap;
                    return (
                      <div
                        key={`${gb.key}-c-${ci}`}
                        style={{
                          top: gb.hostR.top + gb.padT,
                          left,
                          width: tw,
                          height: Math.max(4, gb.hostR.height - gb.padT * 2),
                        }}
                        className="fixed bg-rose-500/[0.08] border-x border-rose-500/25"
                      />
                    );
                  })}
                </React.Fragment>
              );
            })}
          </div>
        );
      })()}

      {/* A11y & WCAG Contrast Audit Badges + Clickable Issue Locator Panel */}
      {!isStandby && auditMode && auditIssues.map((issue, idx) => {
        const liveRect = issue.el ? toHostRect(issue.el.getBoundingClientRect()) : issue.rect;
        return (
          <div
            key={issue.id}
            style={{
              top: liveRect.top,
              left: liveRect.left,
              width: liveRect.width,
              height: liveRect.height,
            }}
            className="fixed z-[9992] pointer-events-none rounded border-[1.5px] border-rose-500/80 bg-rose-500/[0.05]"
          >
            <span className="absolute -top-4 left-0 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-semibold whitespace-nowrap shadow">
              #{idx + 1} {issue.label}
            </span>
          </div>
        );
      })}

      {!isStandby && auditMode && (() => {
        const contrastCnt = auditIssues.filter((i) => i.kind === 'contrast').length;
        const altCnt = auditIssues.filter((i) => i.kind === 'alt').length;
        const touchCnt = auditIssues.filter((i) => i.kind === 'touch').length;
        return (
          <div
            data-visual-editor-ui="true"
            className="fixed top-20 right-4 z-[9998] w-[320px] max-h-[68vh] flex flex-col rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-900/10 p-4 shadow-2xl pointer-events-auto"
          >
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-bold text-slate-900">A11y & Contrast Audit</span>
                <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10.5px] font-bold">
                  {auditIssues.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuditMode(false);
                  setAuditIssues([]);
                }}
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>

            {auditIssues.length > 0 && (
              <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold">
                  Contrast: {contrastCnt}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">
                  Missing Alt: {altCnt}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                  Touch Target: {touchCnt}
                </span>
              </div>
            )}

            {rootEl?.dataset?.veStageOverlay === 'true' ? (
              <div className="py-4 px-2 text-center text-[11.5px] text-amber-700 bg-amber-50 rounded-xl border border-amber-200 leading-relaxed">
                Cross-origin DOM is restricted by the browser on static hosting. Run locally (<code className="px-1 bg-white rounded">npm run dev</code>) or open the built-in <strong>demo</strong> page for live A11y scanning.
              </div>
            ) : auditIssues.length === 0 ? (
              <div className="py-5 text-center text-[12px] text-emerald-600 font-medium">
                All scanned elements pass WCAG AA contrast, alt text, and tap target checks.
              </div>
            ) : (
              <div className="overflow-y-auto flex flex-col gap-2 pr-0.5">
                {auditIssues.map((issue, idx) => (
                  <button
                    key={`list-${issue.id}`}
                    type="button"
                    onClick={() => {
                      try {
                        issue.el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      } catch {
                        // ignore
                      }
                      setTimeout(() => forceTick((n) => n + 1), 220);
                    }}
                    className="w-full text-left rounded-xl border border-slate-900/10 bg-white hover:border-rose-400 hover:bg-rose-50/30 p-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-bold text-rose-600">
                        #{idx + 1} • {issue.label}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-500">
                        &lt;{issue.tag}&gt;
                      </span>
                    </div>
                    {issue.detail && (
                      <div className="text-[10.5px] text-slate-500 mb-1.5">{issue.detail}</div>
                    )}
                    {issue.fgHex && issue.bgHex && (
                      <div className="flex items-center gap-2 mb-1.5 text-[10px] font-mono text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <span style={{ backgroundColor: issue.fgHex }} className="w-3 h-3 rounded-full border border-slate-900/15" />
                          {issue.fgHex}
                        </span>
                        <span className="text-slate-400">on</span>
                        <span className="inline-flex items-center gap-1">
                          <span style={{ backgroundColor: issue.bgHex }} className="w-3 h-3 rounded-full border border-slate-900/15" />
                          {issue.bgHex}
                        </span>
                      </div>
                    )}
                    {issue.textSnippet && (
                      <div className="text-[11px] text-slate-700 truncate font-medium" dir="auto">
                        “{issue.textSnippet}”
                      </div>
                    )}
                    <div className="text-[9.5px] font-mono text-slate-400 truncate mt-1">
                      {issue.selector}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Design System & Token Extractor Panel */}
      {!isStandby && tokensOpen && extractedTokens && (
        <div
          data-visual-editor-ui="true"
          className="fixed top-20 right-4 z-[9998] w-[300px] rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-900/10 p-4 shadow-2xl pointer-events-auto"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[12.5px] font-bold text-slate-900">Design Tokens</span>
            <button
              type="button"
              onClick={() => setTokensOpen(false)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          <div className="mb-3">
            <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Colors
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {extractedTokens.colors.map(([hex]) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(hex)}
                  title={`Copy ${hex}`}
                  className="flex flex-col items-center gap-1 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <span
                    style={{ backgroundColor: hex }}
                    className="w-6 h-6 rounded-full border border-slate-900/10 shadow-sm"
                  />
                  <span className="text-[9px] font-mono text-slate-600">{hex}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="mb-3">
            <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Fonts
            </div>
            <div className="flex flex-wrap gap-1">
              {extractedTokens.fonts.map(([f]) => (
                <span key={f} className="px-2 py-0.5 rounded-full bg-slate-100 text-[10.5px] text-slate-700">
                  {f}
                </span>
              ))}
            </div>
          </div>
          <div className="mb-3">
            <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Radii
            </div>
            <div className="flex flex-wrap gap-1">
              {extractedTokens.radii.map(([r]) => (
                <span key={r} className="px-2 py-0.5 rounded-full bg-slate-100 text-[10.5px] font-mono text-slate-700">
                  {r}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const cssVars = `:root {\n${extractedTokens.colors
                .map(([hex], i) => `  --color-${i + 1}: ${hex};`)
                .join('\n')}\n${extractedTokens.fonts
                .map(([f], i) => `  --font-${i + 1}: "${f}";`)
                .join('\n')}\n}`;
              navigator.clipboard?.writeText(cssVars);
              setCopiedTokens(true);
              setTimeout(() => setCopiedTokens(false), 1500);
            }}
            className="w-full h-8 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
          >
            {copiedTokens ? 'Copied :root CSS!' : 'Copy CSS Variables'}
          </button>
        </div>
      )}

      {/* Hover Outline */}
      {!isStandby && (editMode || commentMode) && hoveredRect && (
        <div
          aria-hidden="true"
          className={`fixed z-[9991] pointer-events-none border border-dashed rounded-sm ${
            commentMode ? 'border-amber-500 bg-amber-500/[0.04]' : 'border-sky-500/80'
          }`}
          style={{
            top: hoveredRect.top,
            left: hoveredRect.left,
            width: hoveredRect.width,
            height: hoveredRect.height,
          }}
        >
          <span
            className={`absolute -top-5 left-0 rounded text-white text-[10px] font-mono px-1.5 py-0.5 leading-none ${
              commentMode ? 'bg-amber-500 text-slate-950 font-semibold' : 'bg-sky-600'
            }`}
          >
            {commentMode ? `Comment on <${hoveredRect.tag}>` : hoveredRect.tag}
          </span>
        </div>
      )}

      {/* Comment Drag-Selection Marquee */}
      {!isStandby && commentSelectionBox && (
        <div
          style={{
            left: commentSelectionBox.left,
            top: commentSelectionBox.top,
            width: commentSelectionBox.width,
            height: commentSelectionBox.height,
          }}
          className="fixed z-[9995] pointer-events-none rounded-lg border-2 border-amber-500 bg-amber-400/15 shadow-sm"
        />
      )}

      {/* Unresolved Comment Pins (Solved comments & standby mode hide canvas overlays) */}
      {!isStandby && openComments.map((c, idx) => {
        const { targetDoc: pinDoc } = getTargetContext();
        const boundEl =
          (c.elId && elRegistryRef.current.get(c.elId)) ||
          (c.target?.selector && pinDoc ? pinDoc.querySelector(c.target.selector) : null);
        const boundRect = boundEl?.getBoundingClientRect?.();
        const pt =
          boundRect && boundRect.width > 0 && boundRect.height > 0
            ? toHostPoint(
                boundRect.left + boundRect.width * (c.relX ?? 0.5),
                boundRect.top + boundRect.height * (c.relY ?? 0.5)
              )
            : toHostPoint(c.docX - curTargetWin.scrollX, c.docY - curTargetWin.scrollY);
        const vx = pt.x;
        const vy = pt.y;
        const isActive = activeCommentId === c.id;
        return (
          <div
            key={c.id}
            style={{ left: vx, top: vy }}
            className="fixed z-[9996] -translate-x-1/2 -translate-y-full"
          >
            <button
              type="button"
              onClick={() => {
                setCommentDraft(null);
                setActiveCommentId(isActive ? null : c.id);
              }}
              className={`w-7 h-7 rounded-full rounded-bl-sm flex items-center justify-center text-[11px] font-bold shadow-lg border-2 border-white transition-transform cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white scale-110'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              {idx + 1}
            </button>

            {isActive && (
              <div className="mt-2 w-64 rounded-2xl bg-white text-slate-900 p-3.5 shadow-2xl border border-slate-200 text-left">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-bold text-slate-700 truncate">
                      Comment #{idx + 1} • &lt;{c.target?.tag || 'el'}&gt;
                    </span>
                    {c.viewport && (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[9.5px] font-mono text-slate-500 shrink-0">
                        {c.viewport.variant} {c.viewport.width}×{c.viewport.height}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveCommentId(null)}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <X size={14} strokeWidth={2.2} />
                  </button>
                </div>
                <p
                  dir="auto"
                  className="text-[12.5px] text-slate-700 leading-relaxed mb-3 whitespace-pre-wrap"
                >
                  {c.text}
                </p>
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleResolveComment(c.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    <Check size={12} strokeWidth={2.5} />
                    <span>Solve</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCommentId(null);
                        setCommentDraft({
                          docX: c.docX,
                          docY: c.docY,
                          clientX: vx,
                          clientY: vy,
                          text: c.text,
                          target: c.target,
                          section: c.section,
                          editingCommentId: c.id,
                        });
                      }}
                      className="rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(c.id)}
                      className="rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Comment Composer Popover */}
      {commentDraft && (
        <div
          style={{
            left: Math.min(Math.max(16, commentDraft.clientX - 140), window.innerWidth - 300),
            top: Math.min(Math.max(16, commentDraft.clientY + 10), window.innerHeight - 210),
          }}
          className="fixed z-[9997] w-[280px] rounded-2xl bg-white text-slate-900 p-3.5 shadow-2xl border border-amber-300 text-left"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11.5px] font-bold text-slate-800">
              Add comment on &lt;{commentDraft.target?.tag || 'element'}&gt;
            </span>
            <button
              type="button"
              onClick={() => setCommentDraft(null)}
              className="text-slate-400 hover:text-slate-700 text-[16px] leading-none cursor-pointer"
            >
              ×
            </button>
          </div>
          <textarea
            autoFocus
            dir="auto"
            rows={3}
            value={commentDraft.text}
            onChange={(e) =>
              setCommentDraft((prev) => (prev ? { ...prev, text: e.target.value } : null))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSaveCommentDraft();
              }
            }}
            placeholder="Describe the change or note..."
            className="w-full rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-600 p-2.5 text-[12.5px] text-slate-900 outline-none resize-none"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[10.5px] text-slate-400">Enter to save</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCommentDraft(null)}
                className="rounded-full px-3 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCommentDraft}
                className="rounded-full px-3.5 py-1 text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comments Panel (New/Open vs Solved) */}
      {commentsPanelOpen && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9998] w-[340px] max-w-[94vw] rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 overflow-hidden text-left">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100 bg-slate-50">
            <div className="inline-flex rounded-full bg-slate-200/70 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setCommentsTab('open')}
                className={`rounded-full px-3 py-1 transition-colors cursor-pointer ${
                  commentsTab === 'open' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                New ({openComments.length})
              </button>
              <button
                type="button"
                onClick={() => setCommentsTab('solved')}
                className={`rounded-full px-3 py-1 transition-colors cursor-pointer ${
                  commentsTab === 'solved' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Solved ({solvedComments.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCommentsPanelOpen(false)}
              className="text-slate-400 hover:text-slate-700 text-[16px] leading-none cursor-pointer"
            >
              ×
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto p-2.5 flex flex-col gap-2">
            {(commentsTab === 'open' ? openComments : solvedComments).length === 0 ? (
              <div className="py-6 text-center text-[12px] text-slate-400">
                {commentsTab === 'open'
                  ? 'No open comments. Press C and click anywhere.'
                  : 'No solved comments yet.'}
              </div>
            ) : (
              (commentsTab === 'open' ? openComments : solvedComments).map((c, idx) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                    <span className="font-mono">
                      #{idx + 1} &lt;{c.target?.tag || 'el'}&gt;
                    </span>
                    <div className="flex items-center gap-1.5">
                      {commentsTab === 'open' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              window.scrollTo({
                                top: Math.max(0, c.docY - 180),
                                behavior: 'smooth',
                              });
                              setActiveCommentId(c.id);
                            }}
                            className="text-blue-600 hover:underline font-semibold cursor-pointer"
                          >
                            Locate
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveComment(c.id)}
                            className="text-emerald-600 hover:underline font-semibold cursor-pointer"
                          >
                            Solve
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleReopenComment(c.id)}
                          className="text-blue-600 hover:underline font-semibold cursor-pointer"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                  <p dir="auto" className="text-[12px] text-slate-800 leading-snug">
                    {c.text}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Selected Element Outlines + Dimensions, Rotation & Resize Handles */}
      {!isStandby &&
        editMode &&
        !commentMode &&
        selectedBoxes.map((box, idx) => (
          <div
            key={box.id}
            aria-hidden="true"
            className={`fixed z-[9992] pointer-events-none rounded-sm ${
              box.groupId
                ? 'border-2 border-violet-500 bg-violet-500/[0.04]'
                : 'border-2 border-blue-500 bg-blue-500/[0.04]'
            }`}
            style={{
              top: box.rect.top,
              left: box.rect.left,
              width: box.rect.width,
              height: box.rect.height,
            }}
          >
            {idx === 0 && (
              <>
                {/* Dimensions & Angle HUD */}
                <div className="absolute -top-7 left-0 flex items-center gap-1.5 rounded-full bg-slate-950/95 border border-white/10 text-white text-[10.5px] font-mono px-2.5 py-0.5 shadow-lg whitespace-nowrap">
                  <span>
                    {Math.round(box.rect.width)}×{Math.round(box.rect.height)}px
                  </span>
                  {box.rotate !== 0 && (
                    <>
                      <span className="text-slate-500">•</span>
                      <span className="text-amber-300">{box.rotate}°</span>
                    </>
                  )}
                  <span className="text-slate-500">•</span>
                  <span className="text-sky-300">ratio {box.ratio}</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-emerald-300">{box.pctW}% w</span>
                  {box.groupId && (
                    <>
                      <span className="text-slate-500">•</span>
                      <span className="text-violet-300">{box.groupId}</span>
                    </>
                  )}
                </div>

                {/* Top Rotation Handle */}
                <div className="absolute -top-9 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                  <button
                    type="button"
                    title="Drag to rotate (Hold Shift for 15° snap)"
                    onMouseDown={(e) => startRotate(e, box.id)}
                    className="pointer-events-auto w-6 h-6 rounded-full bg-white text-blue-600 border-2 border-blue-500 shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                  >
                    <RotateCw size={12} strokeWidth={2.5} />
                  </button>
                  <div className="w-[1.5px] h-3 bg-blue-500" />
                </div>

                {/* 4 Corner Resize Handles */}
                <div
                  onMouseDown={(e) => startResize(e, box.id, 'nw')}
                  title="Drag to resize (Hold Shift to lock aspect ratio)"
                  className="pointer-events-auto absolute -top-1.5 -left-1.5 w-3 h-3 rounded-sm bg-white border-2 border-blue-500 shadow cursor-nwse-resize hover:scale-125 transition-transform"
                />
                <div
                  onMouseDown={(e) => startResize(e, box.id, 'ne')}
                  title="Drag to resize (Hold Shift to lock aspect ratio)"
                  className="pointer-events-auto absolute -top-1.5 -right-1.5 w-3 h-3 rounded-sm bg-white border-2 border-blue-500 shadow cursor-nesw-resize hover:scale-125 transition-transform"
                />
                <div
                  onMouseDown={(e) => startResize(e, box.id, 'sw')}
                  title="Drag to resize (Hold Shift to lock aspect ratio)"
                  className="pointer-events-auto absolute -bottom-1.5 -left-1.5 w-3 h-3 rounded-sm bg-white border-2 border-blue-500 shadow cursor-nesw-resize hover:scale-125 transition-transform"
                />
                <div
                  onMouseDown={(e) => startResize(e, box.id, 'se')}
                  title="Drag to resize (Hold Shift to lock aspect ratio)"
                  className="pointer-events-auto absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-sm bg-white border-2 border-blue-500 shadow cursor-nwse-resize hover:scale-125 transition-transform"
                />
              </>
            )}
          </div>
        ))}

      {/* Live Edge Distance Measurement Lines */}
      {!isStandby &&
        editMode &&
        distanceGuides.map((g, idx) => {
          const isVertical = g.x1 === g.x2;
          return (
            <div
              key={idx}
              aria-hidden="true"
              className="fixed z-[9993] pointer-events-none"
              style={{
                left: Math.min(g.x1, g.x2),
                top: Math.min(g.y1, g.y2),
                width: isVertical ? 1 : Math.abs(g.x2 - g.x1),
                height: isVertical ? Math.abs(g.y2 - g.y1) : 1,
                backgroundColor: '#f43f5e',
              }}
            >
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-rose-500 text-white text-[9.5px] font-mono px-1 py-0.5 leading-none shadow">
                {g.label}
              </span>
            </div>
          );
        })}

      {/* Live Snap / Alignment Lock Lines */}
      {!isStandby &&
        editMode &&
        snapGuides.map((sg, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="fixed z-[9994] pointer-events-none bg-fuchsia-500"
            style={
              sg.type === 'v'
                ? { left: sg.pos, top: 0, bottom: 0, width: 1.5 }
                : { top: sg.pos, left: 0, right: 0, height: 1.5 }
            }
          />
        ))}

      {/* Live Lock Indicator Pill */}
      {!isStandby && editMode && lockLabels.length > 0 && primaryBox && (
        <div
          aria-hidden="true"
          className="fixed z-[9995] pointer-events-none rounded-full bg-fuchsia-600 text-white text-[11px] font-semibold px-3 py-1 shadow-lg"
          style={{
            top: Math.max(12, primaryBox.rect.bottom + 8),
            left: Math.max(12, primaryBox.rect.left),
          }}
        >
          {lockLabels[0]}
        </div>
      )}

      {/* Sticky Bottom Floating Visual Editor Console (hidden when Electron app layer renders it) */}
      {!hideConsole && (isCollapsed ? (
        <div className="fixed bottom-4 left-5 z-[9998] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
          <ConsoleTipButton
            tooltip="Open Visual Editor"
            onClick={() => setIsCollapsed(false)}
            style={{
              boxShadow:
                '0 2px 4px rgba(15,23,42,0.05), 0 8px 16px rgba(15,23,42,0.08), 0 20px 40px rgba(15,23,42,0.12)',
            }}
            className="relative w-11 h-11 rounded-full bg-white/95 hover:bg-white backdrop-blur-xl text-slate-800 flex items-center justify-center border border-slate-900/10 transition-all duration-300 hover:scale-110 active:scale-95 cursor-pointer"
          >
            <MousePointer2 size={17} strokeWidth={2.1} />
            {totalChangesCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono font-bold flex items-center justify-center border-2 border-white">
                {totalChangesCount}
              </span>
            )}
          </ConsoleTipButton>
        </div>
      ) : (
      <div
        data-ve-console-box="true"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9998] max-w-[96vw] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      >
        {isStandby ? (
          <div
            style={{
              boxShadow:
                '0 2px 4px rgba(15,23,42,0.04), 0 8px 16px rgba(15,23,42,0.06), 0 20px 40px rgba(15,23,42,0.10), 0 40px 80px rgba(15,23,42,0.08)',
            }}
            className="inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-xl text-slate-800 px-3 py-2 border border-slate-900/10"
          >
            <ConsoleTipButton
              tooltip="Minimize to Left Dot"
              onClick={() => setIsCollapsed(true)}
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-slate-900/5 text-slate-500 hover:text-slate-900 transition-all cursor-pointer"
            >
              <Minimize2 size={15} strokeWidth={2} />
            </ConsoleTipButton>
            <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-slate-500 px-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span>Standby</span>
            </span>
            <ConsoleTipButton
              tooltip="Copy Patch Code"
              onClick={handleCopyCode}
              className={`h-8 rounded-full px-3 inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold transition-all cursor-pointer ${
                copied
                  ? 'bg-sky-500 text-white'
                  : 'hover:bg-slate-900/5 text-slate-700'
              }`}
            >
              {copied ? <Check size={15} strokeWidth={2.2} /> : <Copy size={15} strokeWidth={2} />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </ConsoleTipButton>
            <ConsoleTipButton
              tooltip="Resume Visual Editor"
              onClick={() => setIsStandby(false)}
              className="h-8 rounded-full px-3.5 inline-flex items-center justify-center gap-1.5 text-[12.5px] font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all cursor-pointer shadow-sm"
            >
              <Play size={13} strokeWidth={2.4} />
              <span>Resume</span>
            </ConsoleTipButton>
          </div>
        ) : (
        <div
          style={{
            boxShadow:
              '0 2px 4px rgba(15,23,42,0.04), 0 8px 16px rgba(15,23,42,0.06), 0 20px 40px rgba(15,23,42,0.10), 0 40px 80px rgba(15,23,42,0.08)',
          }}
          className="inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur-xl text-slate-800 px-2.5 py-1.5 border border-slate-900/10"
        >
          {/* Collapse to Left Dot */}
          <ConsoleTipButton
            tooltip="Minimize to Left Dot"
            onClick={() => setIsCollapsed(true)}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-slate-900/5 text-slate-500 hover:text-slate-900 transition-all cursor-pointer"
          >
            <Minimize2 size={16} strokeWidth={2} />
          </ConsoleTipButton>

          <div className="w-px h-5 bg-slate-900/10 mx-0.5" />

          {/* Select / Edit Mode */}
          <ConsoleTipButton
            tooltip={editMode && !commentMode ? 'Select & Transform (Active)' : 'Select & Transform'}
            onClick={() => {
              setEditMode((v) => !v);
              setCommentMode(false);
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              editMode && !commentMode
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
            }`}
          >
            <MousePointer2 size={17} strokeWidth={2} />
          </ConsoleTipButton>

          {/* Comment Mode (Shortcut: C) */}
          <ConsoleTipButton
            tooltip="Comment Mode"
            shortcut="C"
            onClick={() => {
              setCommentMode((v) => !v);
              setCommentDraft(null);
            }}
            className={`h-9 px-3 rounded-full flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              commentMode
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
            }`}
          >
            <MessageSquare size={16} strokeWidth={2} />
            <span className="text-[11px] font-mono font-bold opacity-80 leading-none">C</span>
          </ConsoleTipButton>

          {/* Comments List (New / Solved) */}
          <ConsoleTipButton
            tooltip="View New & Solved Comments"
            onClick={() => setCommentsPanelOpen((v) => !v)}
            className={`h-9 px-3 rounded-full flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              commentsPanelOpen
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
            }`}
          >
            <ListFilter size={16} strokeWidth={2} />
            <span className="text-[11.5px] font-mono font-bold leading-none">
              {openComments.length}/{solvedComments.length}
            </span>
          </ConsoleTipButton>

          {/* Grid Toggle */}
          <ConsoleTipButton
            tooltip={showGrid ? 'Hide Layout Grid' : 'Layout Grid'}
            onClick={() => setShowGrid((v) => !v)}
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              showGrid
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
            }`}
          >
            <LayoutGrid size={17} strokeWidth={2} />
          </ConsoleTipButton>

          {/* Group Selected */}
          <ConsoleTipButton
            tooltip="Group Selected"
            disabled={selectedIds.length < 2}
            onClick={handleGroupSelected}
            className={`h-9 rounded-full flex items-center justify-center gap-1.5 shrink-0 hover:bg-violet-600 text-slate-600 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer ${
              selectedIds.length > 0 ? 'px-3' : 'w-9'
            }`}
          >
            <Group size={17} strokeWidth={2} />
            {selectedIds.length > 0 && (
              <span className="text-[11px] font-mono font-bold leading-none">
                {selectedIds.length}
              </span>
            )}
          </ConsoleTipButton>

          {/* Ungroup */}
          {hasActiveGroup && (
            <ConsoleTipButton
              tooltip="Ungroup"
              onClick={handleUngroupSelected}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-violet-600 hover:bg-violet-500 text-white transition-all cursor-pointer"
            >
              <Ungroup size={17} strokeWidth={2} />
            </ConsoleTipButton>
          )}

          {/* Undo (Ctrl/Cmd+Z) */}
          <ConsoleTipButton
            tooltip="Undo"
            shortcut="Ctrl+Z"
            disabled={undoCount === 0}
            onClick={handleUndo}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
          >
            <Undo2 size={17} strokeWidth={2} />
          </ConsoleTipButton>

          {/* Reset All */}
          {totalChangesCount > 0 && (
            <ConsoleTipButton
              tooltip={`Reset All (${totalChangesCount})`}
              onClick={handleResetAll}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-amber-50 text-amber-600 transition-all cursor-pointer"
            >
              <RotateCcw size={17} strokeWidth={2} />
            </ConsoleTipButton>
          )}

          <div className="w-px h-5 bg-slate-900/10 mx-0.5" />

          {/* Copy All Tabs Patch (when inside Desktop app) */}
          {typeof window !== 'undefined' && window.__veHostBridge && (
            <ConsoleTipButton
              tooltip="Copy All Open Frames Patch"
              onClick={handleCopyAllTabsCode}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                copiedAll
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
              }`}
            >
              {copiedAll ? <Check size={16} strokeWidth={2.2} /> : <Layers size={16} strokeWidth={2} />}
            </ConsoleTipButton>
          )}

          {/* Inspect / Export Patch Modal */}
          <ConsoleTipButton
            tooltip="Inspect Patch JSON"
            onClick={() => setExportOpen(true)}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 transition-all cursor-pointer"
          >
            <FileJson size={16} strokeWidth={2} />
          </ConsoleTipButton>

          {/* Copy Patch Code */}
          <ConsoleTipButton
            tooltip="Copy Patch Code"
            onClick={handleCopyCode}
            className={`h-9 rounded-full px-3.5 flex items-center justify-center gap-1.5 shrink-0 text-[12.5px] font-semibold transition-all cursor-pointer ${
              copied
                ? 'bg-sky-500 text-white'
                : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-950'
            }`}
          >
            {copied ? <Check size={15} strokeWidth={2.3} /> : <Copy size={15} strokeWidth={2} />}
            <span>{copied ? 'Copied' : 'Copy Patch'}</span>
          </ConsoleTipButton>

          {/* Done (Enter Standby Mode) */}
          <ConsoleTipButton
            tooltip="Done — Enter Standby Mode"
            onClick={() => {
              setIsStandby(true);
              setCommentMode(false);
              setCommentDraft(null);
              setActiveCommentId(null);
              setCommentsPanelOpen(false);
              setSelectedIds([]);
              setHoveredRect(null);
              setSnapGuides([]);
              setDistanceGuides([]);
              setLockLabels([]);
            }}
            className="h-9 rounded-full px-3.5 flex items-center justify-center gap-1.5 shrink-0 text-[12.5px] font-bold bg-emerald-500 hover:bg-emerald-400 text-white transition-all cursor-pointer shadow-sm"
          >
            <Check size={15} strokeWidth={2.5} />
            <span>Done</span>
          </ConsoleTipButton>
        </div>
        )}
      </div>
      ))}

      {/* Export Patch Code Modal */}
      {exportOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white text-slate-900 p-6 shadow-2xl border border-slate-200 flex flex-col gap-4 text-left">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[17px] font-bold text-slate-900">
                  Visual Patch Code Ready
                </h3>
                <p className="text-[12.5px] text-slate-500 mt-0.5">
                  Copy and paste this code in chat to apply your edits and comments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-[18px] cursor-pointer"
              >
                ×
              </button>
            </div>

            <pre className="w-full max-h-[320px] overflow-auto rounded-2xl bg-slate-950 text-emerald-300 p-4 text-[11.5px] font-mono leading-relaxed text-left">
              {buildPatchCode()}
            </pre>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-slate-500">
                {Object.keys(editsMap).length} edits • {Object.keys(groups).length} groups •{' '}
                {openComments.length} open comments
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExportOpen(false)}
                  className="rounded-full px-4 py-2 text-[12.5px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="rounded-full px-5 py-2 text-[12.5px] font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                >
                  {copied ? 'Copied ✓' : 'Copy Patch Code'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
