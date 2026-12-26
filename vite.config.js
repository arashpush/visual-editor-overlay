import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/visual-editor-overlay/',
  plugins: [react()],
});
