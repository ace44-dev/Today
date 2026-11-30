
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: [
      '.localhost',
      'admin.127.0.0.1.nip.io',
      'qabul.127.0.0.1.nip.io',
    ],
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } },
  },
});
