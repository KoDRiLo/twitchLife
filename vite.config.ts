import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Served from https://<user>.github.io/twitchLife/ on GitHub Pages.
  base: process.env.GITHUB_PAGES ? '/twitchLife/' : '/',
  build: {
    // Rapier's compat build inlines its WASM as base64 (one ~4.9 MB / ~1.8 MB gzip bundle with Three.js).
    chunkSizeWarningLimit: 5500,
  },
  test: {
    environment: 'node',
    // The city's walk-and-drive tests step a whole physics world for seconds of game time: ~2 s alone,
    // twice that and more with every test file running at once.
    testTimeout: 20_000,
  },
});
