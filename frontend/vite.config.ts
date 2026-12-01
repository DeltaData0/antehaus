import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'cache-card-assets',
      configureServer(server) {
        server.middlewares.use('/cards', (_req, res, next) => {
          res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
          next();
        });
      },
    },
  ],
  server: {
    port: 5173,
    proxy: {
      '/ws': {
        target: 'ws://127.0.0.1:8000',
        ws: true,
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});

