import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
const friendlyPaths = {
  '/9in1scrubber': '/hot-deals.html',
  '/carvisor': '/car-visor.html',
  '/admin': '/admin.html',
  '/track': '/track.html',
  '/thank-you': '/thank-you.html',
};
function serveFriendlyPaths(server) {
  server.middlewares.use((req, _res, next) => {
    const url = new URL(req.url, 'http://localhost');
    if (friendlyPaths[url.pathname]) req.url = friendlyPaths[url.pathname] + url.search;
    next();
  });
}
export default defineConfig({
  // Saved reference pages are not part of the published site; only referenced assets are bundled.
  publicDir: false,
  plugins: [
    {
      name: 'friendly-page-paths',
      configureServer: serveFriendlyPaths,
      configurePreviewServer: serveFriendlyPaths,
    },
    {
      name: 'brand-metadata-assets',
      generateBundle() {
        for (const name of ['vendra-icon-180.png', 'vendra-logo.png'])
          this.emitFile({
            type: 'asset',
            fileName: name,
            source: readFileSync(resolve('public', name)),
          });
      },
    },
  ],
  build: {
    rollupOptions: {
      input: {
        shop: resolve('index.html'),
        deals: resolve('hot-deals.html'),
        visor: resolve('car-visor.html'),
        admin: resolve('admin.html'),
        track: resolve('track.html'),
        thankYou: resolve('thank-you.html'),
      },
    },
  },
});
