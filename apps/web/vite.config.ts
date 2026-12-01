import { readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { edgeSecretsFromText, setQuoteApiKeyHeader } from './server/edge-secrets';

const repoRoot = path.resolve(__dirname, '../..');
const secretsFile = path.join(repoRoot, '.local-secrets');

/** Reads the edge secrets on demand. A production build does not need them. */
function loadEdgeSecrets() {
  let secretsText = '';
  try {
    secretsText = readFileSync(secretsFile, 'utf8');
  } catch {
    throw new Error(
      'QUOTE_API_KEY is not set. Copy .local-secrets.example to .local-secrets and set the edge secrets.',
    );
  }
  return edgeSecretsFromText(secretsText);
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // The web app calls the quote API on the same origin. Vite proxies the calls.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        configure: (proxy) => {
          const { quoteApiKey } = loadEdgeSecrets();
          proxy.on('proxyReq', (proxyReq) => {
            // The staff Authorization header goes to the quote API, which checks
            // it. The proxy key is the other gate and never reaches the browser.
            setQuoteApiKeyHeader(proxyReq, quoteApiKey);
          });
        },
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
