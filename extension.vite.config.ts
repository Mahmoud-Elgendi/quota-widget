import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({ root: 'extension', plugins: [react(), tailwindcss()], server: { host: '127.0.0.1', port: 1421, strictPort: true } });
