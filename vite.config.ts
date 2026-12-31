import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function normalizeBasePath(raw?: string): string {
  if (!raw || raw.trim() === '' || raw.trim() === '/') {
    return '/';
  }
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

interface ResolvedFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
}

function resolveFirebaseConfig(
  getEnv: (key: string) => string,
): ResolvedFirebaseConfig {
  const fromEnv: ResolvedFirebaseConfig = {
    projectId: getEnv('VITE_FIREBASE_PROJECT_ID'),
    appId: getEnv('VITE_FIREBASE_APP_ID'),
    apiKey: getEnv('VITE_FIREBASE_API_KEY'),
    authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    firestoreDatabaseId: getEnv('VITE_FIREBASE_DATABASE_ID') || '(default)',
    storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  };

  if (fromEnv.apiKey && fromEnv.projectId && fromEnv.appId) {
    return fromEnv;
  }

  // Fallback for local AI Studio workspace where firebase-applet-config.json is present
  // (gitignored so credentials are never committed to GitHub).
  const localConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(localConfigPath)) {
    const raw = JSON.parse(
      fs.readFileSync(localConfigPath, 'utf-8'),
    ) as Partial<ResolvedFirebaseConfig>;
    return {
      projectId: fromEnv.projectId || raw.projectId || '',
      appId: fromEnv.appId || raw.appId || '',
      apiKey: fromEnv.apiKey || raw.apiKey || '',
      authDomain: fromEnv.authDomain || raw.authDomain || '',
      firestoreDatabaseId:
        getEnv('VITE_FIREBASE_DATABASE_ID') ||
        raw.firestoreDatabaseId ||
        '(default)',
      storageBucket: fromEnv.storageBucket || raw.storageBucket || '',
      messagingSenderId:
        fromEnv.messagingSenderId || raw.messagingSenderId || '',
    };
  }

  return fromEnv;
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const getEnv = (key: string): string => process.env[key] ?? env[key] ?? '';

  const base = normalizeBasePath(getEnv('VITE_BASE_PATH'));
  const firebaseConfig = resolveFirebaseConfig(getEnv);
  const useCredentials = process.env.GITHUB_ACTIONS ? false : true;

  return {
    base,
    define: {
      'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(
        firebaseConfig.apiKey,
      ),
      'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify(
        firebaseConfig.authDomain,
      ),
      'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(
        firebaseConfig.projectId,
      ),
      'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': JSON.stringify(
        firebaseConfig.storageBucket,
      ),
      'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify(
        firebaseConfig.messagingSenderId,
      ),
      'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify(
        firebaseConfig.appId,
      ),
      'import.meta.env.VITE_FIREBASE_DATABASE_ID': JSON.stringify(
        firebaseConfig.firestoreDatabaseId,
      ),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials,
        includeAssets: [],
        manifest: {
          id: base,
          name: '影藏海報',
          short_name: '影藏海報',
          description:
            '手機優先的電影海報與特典收藏紀錄應用程式，支援離線瀏覽與雲端自動同步。',
          lang: 'zh-Hant-TW',
          theme_color: '#0c0d10',
          background_color: '#0c0d10',
          display: 'standalone',
          orientation: 'portrait',
          prefer_related_applications: false,
          start_url: base,
          scope: base,
          icons: [
            {
              src: `${base}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          // Precache static hashed assets and icons, but keep HTML NetworkFirst
          // so standalone PWAs never get stuck on stale HTML after a redeploy.
          globPatterns: ['**/*.{js,css,ico,png,svg,woff,woff2}'],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: ({request, url}) => {
                const scopePath = new URL('./', self.location.href).pathname;
                return (
                  request.mode === 'navigate' &&
                  url.pathname.startsWith(scopePath) &&
                  !url.pathname.startsWith('/__') &&
                  !url.pathname.startsWith('/api/')
                );
              },
              handler: 'NetworkFirst',
              options: {
                cacheName: 'pages-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Provide SPA fallback for direct visits to subpaths on GitHub Pages.
      {
        name: 'github-pages-spa-fallback',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const indexHtml = path.resolve(distDir, 'index.html');
          const notFoundHtml = path.resolve(distDir, '404.html');
          if (fs.existsSync(indexHtml)) {
            fs.copyFileSync(indexHtml, notFoundHtml);
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
