import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true }
    }
  },
  define: { global: 'globalThis' },
  build: {
    sourcemap: false,
    rollupOptions: {
      onwarn(warning, warn) {
        // Suppress corrupt/missing source map warnings from third-party packages
        if (warning.code === 'SOURCEMAP_ERROR') return;
        if (warning.message?.includes('source map')) return;
        warn(warning);
      }
    }
  },
  // Tell Vite not to load source maps from node_modules
  optimizeDeps: {
    exclude: []
  },
  // Suppress source map errors from node_modules entirely
  css: { devSourcemap: false }
});
