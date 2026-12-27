# VISUAI

A spatial multi-frame browser canvas with live visual editing and viewport-aware comment pins that export directly as structured AI code patches.

**Live Demo:** https://arashpush.github.io/visual-editor-overlay/

---

## Why VISUAI Exists

Reviewing responsive UI, explaining exact layout tweaks, and translating visual feedback into code usually means jumping between Figma, browser DevTools, screenshots, and chat prompts.

VISUAI brings those steps into one canvas:
- Open live websites or local dev servers side-by-side at any viewport size.
- Adjust layout, spacing, rotation, size, or copy directly on the rendered page.
- Pin or drag-select comments tied to the exact element and viewport size (`mobile`, `tablet`, `desktop`, or `universal`).
- Copy a single structured `VISUAL_EDITOR_PATCH_V1` payload to apply changes directly in code or hand off to an AI coding agent.

---

## How It Works

1. **Launch Frames on the Canvas**
   - Enter any URL or local port (e.g. `3000`, `localhost:8080`, `https://example.com`) in the top capsule.
   - Drag frames to arrange them, resize corners with magnetic proximity handles and alignment guides, clone frames across viewports (`Mobile`, `Tablet`, `Desktop`), or hold `Alt` and drag to group frames together.

2. **Enter Frame Mode**
   - Click inside any frame to focus on it while keeping top controls persistent.
   - Switch between **Browse**, **Edit Mode**, **Comment Mode**, and **Frame Grid** (`12-column + 24px baseline`).

3. **Edit & Comment Visually**
   - **Edit Mode:** Select, move, resize (`Shift` for aspect ratio), rotate (`Shift` for 15° snap), or double-click any text to edit inline.
   - **Comment Mode:** Click any element or drag-select a region to pin a comment. Pins stay anchored to their target element across viewport resizes and record the active viewport size & React component metadata (when available).

4. **Export Code Patch**
   - Click **Copy Patch** to copy a structured JSON patch containing selectors, offsets, sizes, rotations, text diffs, viewport dimensions, and unresolved comments.

---

## Run Locally

```bash
git clone https://github.com/arashpush/visual-editor-overlay.git
cd visual-editor-overlay
npm install
npm run dev
```
