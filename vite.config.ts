import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = `http://127.0.0.1:${env.PORT || 3001}`;
  return {
    root: 'web', publicDir: '../public', cacheDir: '.vite', plugins: [react()],
    build: { outDir: '../dist-web', emptyOutDir: true },
    server: {
      host: '0.0.0.0', port: 5173, strictPort: true,
      // Match API routes, without intercepting the source module /api.ts.
      proxy: { '^/api(?:/|$)': target, '^/banco(?:/|$)': target }
    }
  };
});
