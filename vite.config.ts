import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// base './' permite publicar no GitHub Pages em qualquer subpasta (Etapa 6).
export default defineConfig({ base: './', plugins: [react()] });
