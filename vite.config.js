import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function visuaiProxyPlugin() {
  return {
    name: 'visuai-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/visual-editor-overlay/__proxy', async (req, res) => {
        try {
          const reqUrl = new URL(req.url, 'http://localhost');
          const target = reqUrl.searchParams.get('url');
          if (!target || !/^https?:\/\//i.test(target)) {
            res.statusCode = 400;
            res.end('Invalid target URL');
            return;
          }

          const upstream = await fetch(target, {
            headers: {
              'user-agent': req.headers['user-agent'] || 'Mozilla/5.0',
              accept: req.headers['accept'] || '*/*',
            },
            redirect: 'follow',
          });

          const contentType = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', contentType);
          res.setHeader('Access-Control-Allow-Origin', '*');

          if (contentType.includes('text/html')) {
            let html = await upstream.text();
            const finalUrl = upstream.url || target;
            const finalUrlObj = new URL(finalUrl);
            // Strip meta CSP tags that could block our navigation bridge script inside the proxied frame
            html = html.replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '');
            const navScript = `<script>(function(){
              var baseOrigin = ${JSON.stringify(finalUrlObj.origin)};
              var proxyOrigin = window.location.origin;
              var initialPath = ${JSON.stringify(finalUrlObj.pathname + finalUrlObj.search + finalUrlObj.hash)};
              var toTargetUrl = function(raw) {
                try {
                  var u = new URL(raw, baseOrigin + window.location.pathname + window.location.search);
                  if (u.origin === proxyOrigin) {
                    return new URL(u.pathname + u.search + u.hash, baseOrigin).href;
                  }
                  return u.href;
                } catch(err) { return raw; }
              };
              var toSafeHistoryUrl = function(url) {
                if (url === undefined || url === null) return url;
                try {
                  var target = toTargetUrl(String(url));
                  var u = new URL(target);
                  return proxyOrigin + u.pathname + u.search + u.hash;
                } catch(err) { return url; }
              };

              try {
                window.__visuaiOrigReplaceState = history.replaceState.bind(history);
                window.__visuaiOrigPushState = history.pushState.bind(history);
                window.__visuaiOrigReplaceState(history.state, '', proxyOrigin + initialPath);
              } catch(err) {}

              var notifySync = function() {
                try {
                  var full = baseOrigin + window.location.pathname + window.location.search + window.location.hash;
                  window.parent.postMessage({ type: 'VISUAI_URL_SYNC', url: full }, '*');
                } catch(err) {}
              };

              if (window.__visuaiOrigPushState) {
                history.pushState = function(state, title, url) {
                  var res = window.__visuaiOrigPushState(state, title, toSafeHistoryUrl(url));
                  notifySync();
                  return res;
                };
              }
              if (window.__visuaiOrigReplaceState) {
                history.replaceState = function(state, title, url) {
                  var res = window.__visuaiOrigReplaceState(state, title, toSafeHistoryUrl(url));
                  notifySync();
                  return res;
                };
              }
              window.addEventListener('popstate', notifySync);
              window.addEventListener('hashchange', notifySync);

              window.open = function(u) {
                if (u) window.parent.postMessage({ type: 'VISUAI_NAVIGATE', url: toTargetUrl(u) }, '*');
                return null;
              };

              // Bubble phase: let SPA routers (React Router, etc.) handle same-origin clicks first;
              // if not prevented by SPA router, intercept and load via proxy!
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
            const baseTag = `<base href="${finalUrl}" />${navScript}`;
            if (/<head[^>]*>/i.test(html)) {
              html = html.replace(/<head[^>]*>/i, (m) => `${m}${baseTag}`);
            } else {
              html = `${baseTag}${html}`;
            }
            res.end(html);
          } else {
            const buf = Buffer.from(await upstream.arrayBuffer());
            res.end(buf);
          }
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(`<div style="font-family:sans-serif;padding:32px;color:#334155">Could not load URL: ${err?.message || 'Error'}</div>`);
        }
      });
    },
  };
}

function visuaiAntigravityPlugin() {
  return {
    name: 'visuai-antigravity-bridge',
    configureServer(server) {
      server.middlewares.use('/visual-editor-overlay/__antigravity', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method === 'GET') {
          res.end(
            JSON.stringify({
              available: Boolean(process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN),
              address: process.env.ANTIGRAVITY_LS_ADDRESS || '',
              projectId: process.env.ANTIGRAVITY_PROJECT_ID || '',
            })
          );
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          const body = JSON.parse(raw || '{}');
          const addr = body.address || process.env.ANTIGRAVITY_LS_ADDRESS;
          const token = body.csrfToken || process.env.ANTIGRAVITY_CSRF_TOKEN;
          const projectId = body.projectId || process.env.ANTIGRAVITY_PROJECT_ID || undefined;
          if (!addr || !token) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing Antigravity LS address or CSRF token' }));
            return;
          }
          const upstream = await fetch(
            `http://${addr}/product.v1.ConversationService/CreateConversation`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Connect-Protocol-Version': '1',
                'x-antigravity-csrf-token': token,
              },
              body: JSON.stringify({
                title: body.title || 'VISUAI Patch',
                ...(projectId ? { projectId } : {}),
                prompt: [{ text: body.prompt || '' }],
              }),
            }
          );
          const text = await upstream.text();
          res.statusCode = upstream.status;
          res.end(text || '{}');
        } catch (err) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: err?.message || 'Bridge error' }));
        }
      });
    },
  };
}

export default defineConfig({
  base: '/visual-editor-overlay/',
  plugins: [react(), visuaiProxyPlugin(), visuaiAntigravityPlugin()],
});
