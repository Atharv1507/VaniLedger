import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, Vite proxies /api to the Express server; in Docker, Express serves the build.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
