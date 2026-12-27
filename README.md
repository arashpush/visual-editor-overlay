# Visual Editor & Review Overlay

Standalone, zero-coupling UI editor, alignment inspector, and interactive comment pin overlay for React applications.

**Live Demo:** https://arashpush.github.io/visual-editor-overlay/

## Features

- **Select, Move, Rotate & Resize:** Click any element (`Shift/Cmd + Click` for multi-select), drag to move with live edge distances (`px`) and smart snap alignment guides, drag the top handle to rotate (`Shift` for 15° snap), drag corner handles to resize (`Shift` to lock aspect ratio), or nudge with `Arrow` keys (`Shift + Arrow` for 10px).
- **Inline Text Editing:** Double-click any text on the page to edit it directly in place.
- **Grouping & Ungrouping:** Group multiple elements to move or rotate them together while preserving relative spacing.
- **Comment Mode (`C`):** Press `C` to turn your cursor into a comment pin, click anywhere to leave notes, view `New` vs `Solved` comments, and `Solve` resolved items to hide them.
- **Standby Mode (`Done`):** Enter non-intrusive Standby mode without affecting page interactions.
- **Layout Grid:** Toggle a 12-column + 24px baseline grid overlay.
- **Undo (`Ctrl/Cmd + Z`) & Animated Reset:** Full undo history stack and smooth cubic-bezier reset animations.
- **One-Click Patch Export:** Copy a `VISUAL_EDITOR_PATCH_V1` JSON payload containing all edits, offsets, rotations, sizes, groups, and unresolved comments.

## Quick Start

```bash
git clone https://github.com/arashpush/visual-editor-overlay.git
cd visual-editor-overlay
npm install
npm run dev
```

## Usage

### Wrapper Mode

```jsx
import { VisualEditorWrapper } from './components/VisualEditorOverlay';

export default function MyPage() {
  return (
    <VisualEditorWrapper pageLabel="/my-page" enabled={true}>
      {/* Your page content */}
    </VisualEditorWrapper>
  );
}
```

### Overlay Mode

```jsx
import React, { useRef } from 'react';
import VisualEditorOverlay from './components/VisualEditorOverlay';

export default function MyPage() {
  const pageRef = useRef(null);
  return (
    <>
      <div ref={pageRef}>{/* Your page content */}</div>
      <VisualEditorOverlay rootRef={pageRef} pageLabel="/my-page" />
    </>
  );
}
```
