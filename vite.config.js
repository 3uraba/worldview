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
    // Cesium alone is ~4 MB minified; splitting it out doesn't reduce what the globe needs to start.
    chunkSizeWarningLimit: 5000,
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
