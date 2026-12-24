import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Relative base: the built site works at https://<owner>.github.io/<repo>/ (or any sub-path) unchanged.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        item: resolve(import.meta.dirname, 'item.html'),
        'whats-new': resolve(import.meta.dirname, 'whats-new.html'),
      },
    },
  },
});
