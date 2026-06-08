import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import docsWatcher from './vite-plugins/docs-watcher';

export default defineConfig({
  plugins: [react(), docsWatcher()],
  server: {
    port: 5173,
    host: true,
  },
});
