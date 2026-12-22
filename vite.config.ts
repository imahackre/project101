import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const DOCUMENT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'";
const SERVICE_WORKER_CSP =
  "default-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'";
const PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), interest-cohort=()';

function raquoSecurityHeaders(): Plugin {
  return {
    name: 'raquo-security-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req as { url?: string }).url ?? '/';
        const pathname = rawUrl.split('?')[0];
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        if (pathname === '/sw.js') {
          res.setHeader('Content-Security-Policy', SERVICE_WORKER_CSP);
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Content-Security-Policy', DOCUMENT_CSP);
        }
        next();
      });
    },
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (fileName.endsWith('.css') && output.type === 'asset' && typeof output.source === 'string') {
          output.source = output.source.replace(/\/\*![\s\S]*?https?:\/\/[\s\S]*?\*\//g, '');
        }
      }
    },
  };
}

export default defineConfig({
  build: {
    sourcemap: false,
  },
  plugins: [
    raquoSecurityHeaders(),
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
      ],
      manifest: {
        name: 'Raquo',
        short_name: 'Raquo',
        description: 'Calm, offline-first study and life triage for college students.',
        theme_color: '#2E9E6B',
        background_color: '#F7F6F2',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
});
