import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const src = new URL('./src', import.meta.url).pathname;

// The SPA is served as Worker static assets at /; the Worker owns /api, /mcp and /admin.
// `--mode demo` swaps the API client for generated data and emits a relative-path static
// build into ../../demo that runs from any folder (`python3 -m http.server`).
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    base: demo ? './' : '/',
    resolve: {
      alias: [
        ...(demo ? [{ find: /^@\/lib\/api$/, replacement: `${src}/lib/demo-api.ts` }] : []),
        { find: '@', replacement: src },
      ],
    },
    plugins: [tailwindcss(), react()],
    build: demo ? { outDir: '../../demo', emptyOutDir: false } : undefined,
    server: {
      port: 5182,
      proxy: {
        '^/(api|admin)(/|[?]|$)': 'http://localhost:8787',
        '^/(mcp|health)([?]|$)': 'http://localhost:8787',
      },
    },
  };
});
