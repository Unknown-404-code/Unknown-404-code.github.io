import { defineConfig } from 'vitest/config';
import { devModePlugin } from './scripts/devModePlugin';

export default defineConfig({
  plugins: [devModePlugin()],
  build: {
    // three.js alone is ~600 kB minified; the whole page is ~200 kB gzipped.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { main: 'index.html', classic: 'classic.html' },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
