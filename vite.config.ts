import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { offline } from './vite-offline';
import { splashFirst } from './vite-splash';

export default defineConfig({
  base: './',
  // MSW is the backend and only one worker can own the page, so sw.js loads MSW's inside it.
  plugins: [
    svelte(),
    splashFirst([
      { file: /kiln-[^/]+\.wasm$/, as: 'fetch' },
      { file: /fredoka-latin-700-normal-[^/]+\.woff2$/, as: 'font' },
      { file: /fredoka-latin-500-normal-[^/]+\.woff2$/, as: 'font' },
    ]),
    offline({
      name: 'batalha-naval',
      bypass: /\/api\//,
      precache: /\.(js|css|woff2|wasm|svg|png|webp|avif|wav|mp3|ogg)$/,
      importScript: './mockServiceWorker.js',
      background: true,
    }),
  ],
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2023',
    sourcemap: true,
    // Three.js is split into its own long-cached chunk; it is the largest file of the game.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'svelte', test: /node_modules[\\/](svelte)[\\/]/ },
            { name: 'data', test: /node_modules[\\/](@tanstack|axios)/ },
            { name: 'msw', test: /node_modules[\\/](msw|@mswjs|@bundled-es-modules|headers-polyfill|outvariant|strict-event-emitter|is-node-process|graphql)/ },
          ],
        },
      },
    },
  },
});
