import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: 'index.html', classic: 'classic.html' },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
