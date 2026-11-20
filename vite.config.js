import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const cesiumSource = 'node_modules/cesium/Build/Cesium';

export default defineConfig({
  define: {
    // Cesium loads its workers and assets at runtime from this path.
    CESIUM_BASE_URL: JSON.stringify('/cesium'),
  },
  plugins: [
    viteStaticCopy({
      targets: ['Workers', 'ThirdParty', 'Assets', 'Widgets'].map((dir) => ({
        src: `${cesiumSource}/${dir}/**/*`,
        dest: `cesium/${dir}`,
        // Drop the node_modules/cesium/Build/Cesium/<dir> prefix but keep nested folders.
        rename: { stripBase: 5 },
      })),
    }),
  ],
  build: {
    // Cesium alone is ~3.8 MB minified and can't be split further: its scene code reaches
    // almost everything (lazy-loading the 3D Tiles path saved nothing).
    chunkSizeWarningLimit: 5000,
    rolldownOptions: {
      output: {
        // Libraries in their own long-cached file, so a deploy that only changes app code
        // costs returning visitors ~60 KB instead of the whole 3.9 MB bundle.
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules/ }],
        },
      },
    },
  },
  server: {
    port: 5173,
    open: true,
    // The market feed: run `npm run feed` alongside `npm run dev`.
    proxy: { '/api': 'http://localhost:8787' },
  },
  preview: {
    proxy: { '/api': 'http://localhost:8787' },
  },
});
