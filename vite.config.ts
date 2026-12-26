import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { offline } from './vite-offline';

export default defineConfig({
  base: './',
  // MSW is the backend and only one worker can own the page, so sw.js loads MSW's inside it.
  plugins: [
    svelte(),
    offline({
      name: 'batalha-naval',
      bypass: /\/api\//,
      precache: /\.(js|css|woff2|wasm|svg|png|webp|wav|mp3|ogg)$/,
      importScript: './mockServiceWorker.js',
      background: true,
    }),
  ],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2023',
    sourcemap: true,
    // PixiJS alone is ~450 kB minified (~140 kB gzip); it is split into its own long-cached chunk.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'pixi', test: /node_modules[\\/](pixi\.js|@pixi)/ },
            { name: 'svelte', test: /node_modules[\\/](svelte)[\\/]/ },
            { name: 'data', test: /node_modules[\\/](@tanstack|axios)/ },
            { name: 'msw', test: /node_modules[\\/](msw|@mswjs|@bundled-es-modules|headers-polyfill|outvariant|strict-event-emitter|is-node-process|graphql)/ },
          ],
        },
      },
    },
  },
});
