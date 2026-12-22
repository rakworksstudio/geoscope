import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// v11 is served from the domain root (Cloudflare Pages), with pre-rendered static routes
// at /c/{category}/ and /q/{question}/. Assets therefore use root-absolute paths.
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
  },
});
