import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // The web app calls the quote API on the same origin. Vite proxies the calls.
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    commonjsOptions: {
      // @cqa/shared is a linked workspace package. Its real path sits outside
      // node_modules, so include it here for CJS-to-ESM interop.
      include: [/packages[\\/]shared[\\/]dist/, /node_modules/],
    },
  },
});

