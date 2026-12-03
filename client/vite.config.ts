
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['.localhost', '.nip.io', '10.196.47.127', '.trycloudflare.com'],
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } },
  },
});
