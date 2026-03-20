import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { join, resolve } from 'path';

const cesiumSource = 'node_modules/cesium/Build/Cesium';

export default defineConfig({
  define: {
    CESIUM_BASE_URL: JSON.stringify('/cesium'),
  },
  plugins: [
    viteStaticCopy({
      targets: [
        { src: join(cesiumSource, 'Workers/**/*'), dest: 'cesium/Workers' },
        { src: join(cesiumSource, 'ThirdParty/**/*'), dest: 'cesium/ThirdParty' },
        { src: join(cesiumSource, 'Assets/**/*'), dest: 'cesium/Assets' },
        { src: join(cesiumSource, 'Widgets/**/*'), dest: 'cesium/Widgets' },
      ],
    }),
  ],
  server: {
    port: 5173,
    open: true,
  },
  resolve: {
    alias: {
      cesium: resolve(__dirname, 'node_modules/cesium'),
    },
  },
});
