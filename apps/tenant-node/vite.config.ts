import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const nm = (p: string) => fileURLToPath(new URL(`./node_modules/${p}`, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^react$/, replacement: nm('react') },
      { find: /^react\/(.+)$/, replacement: `${nm('react')}/$1` },
      { find: /^react-dom$/, replacement: nm('react-dom') },
      { find: /^react-dom\/(.+)$/, replacement: `${nm('react-dom')}/$1` },
      { find: /^lucide-react$/, replacement: nm('lucide-react') },
      { find: /^@chth\/ui$/, replacement: fileURLToPath(new URL('../../packages/ui/src/index.ts', import.meta.url)) },
      { find: /^@chth\/offline\/react$/, replacement: fileURLToPath(new URL('../../packages/offline/src/react.ts', import.meta.url)) },
      { find: /^@chth\/offline$/, replacement: fileURLToPath(new URL('../../packages/offline/src/index.ts', import.meta.url)) },
      { find: /^@chth\/types$/, replacement: fileURLToPath(new URL('../../packages/types/src/index.ts', import.meta.url)) },
    ],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
        },
      },
    },
  },
  server: {
    port: 3001,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: false,
      },
    },
  },
});
