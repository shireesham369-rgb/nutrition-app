/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production is served from /nutrition-app/ on GitHub Pages. Pull request
// previews set BASE_PATH to /nutrition-app/pr-preview/pr-<n>/.
const base = process.env.BASE_PATH ?? '/nutrition-app/';

export default defineConfig({
  base,
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'data/scripts/**/*.test.ts'],
  },
});
