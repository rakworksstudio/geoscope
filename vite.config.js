import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' keeps every asset and data URL relative, so the same build works
// at a GitHub Pages project path (https://user.github.io/repo/) and at a domain root.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
  },
});
