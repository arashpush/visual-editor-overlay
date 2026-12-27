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
            const baseTag = `<base href="${target}" />`;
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

export default defineConfig({
  base: '/visual-editor-overlay/',
  plugins: [react(), visuaiProxyPlugin()],
});
