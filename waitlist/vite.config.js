import { defineConfig } from 'vite';

export default defineConfig({
  // Its own port so it never clashes with the game (which uses 5173).
  server: { port: 5180 },
  preview: { port: 5180 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
});
