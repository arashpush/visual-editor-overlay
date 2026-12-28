import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function copyExtensionAssets() {
  return {
    name: 'copy-extension-assets',
    closeBundle() {
      const outDir = path.resolve('extension/dist');
      fs.mkdirSync(path.join(outDir, 'icons'), { recursive: true });
      fs.copyFileSync('extension/manifest.json', path.join(outDir, 'manifest.json'));
      fs.copyFileSync('extension/background.js', path.join(outDir, 'background.js'));
      for (const s of [16, 48, 128]) {
        fs.copyFileSync(
          `extension/icons/icon-${s}.png`,
          path.join(outDir, 'icons', `icon-${s}.png`)
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), copyExtensionAssets()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: 'extension/dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: path.resolve('extension/content.jsx'),
      name: 'VisualAIExtension',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        assetFileNames: (assetInfo) =>
          assetInfo.name?.endsWith('.css') ? 'content.css' : '[name].[ext]',
      },
    },
  },
});
