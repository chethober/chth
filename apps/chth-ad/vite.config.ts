import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 3003,
    host: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8789', changeOrigin: false },
      '/serve': { target: 'http://127.0.0.1:8789', changeOrigin: false },
      '/track': { target: 'http://127.0.0.1:8789', changeOrigin: false },
    },
  },
});
