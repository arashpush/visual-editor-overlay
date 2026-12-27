import React from 'react';
import { createRoot } from 'react-dom/client';
import VisualEditorOverlay from '../src/components/VisualEditorOverlay.jsx';
import overlayCss from './overlay.css?inline';

(function mountVisualEditorOverlay() {
  const HOST_ID = '__ve_desktop_overlay_host__';
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute('data-visual-editor-ui', 'true');
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.width = '0';
  host.style.height = '0';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';

  const shadow = host.attachShadow({ mode: 'open' });

  try {
    if (shadow.adoptedStyleSheets !== undefined && typeof CSSStyleSheet !== 'undefined') {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(overlayCss);
      shadow.adoptedStyleSheets = [sheet];
    } else {
      const style = document.createElement('style');
      style.textContent = overlayCss;
      shadow.appendChild(style);
    }
  } catch {
    const style = document.createElement('style');
    style.textContent = overlayCss;
    shadow.appendChild(style);
  }

  const mountNode = document.createElement('div');
  mountNode.setAttribute('data-visual-editor-ui', 'true');
  mountNode.style.pointerEvents = 'auto';
  shadow.appendChild(mountNode);

  (document.documentElement || document.body).appendChild(host);

  const root = createRoot(mountNode);
  root.render(<VisualEditorOverlay pageLabel={window.location.href} hideConsole={true} />);
})();
