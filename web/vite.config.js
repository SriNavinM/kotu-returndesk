import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forward /api to the backend, so the browser stays same-origin (no CORS).
const proxy = { '/api': process.env.API_URL || 'http://localhost:8000' };

export default defineConfig({
  plugins: [react()],
  server: { port: 3000, host: true, proxy },
  preview: { port: 3000, host: true, proxy },
});
