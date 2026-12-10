import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

import { resolveWebManualChunk } from './vite.manualChunks';

function resolveProductVersion(): string {
  const rootPackageJson = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8')
  ) as { version?: string };

  return rootPackageJson.version?.trim() || process.env.npm_package_version?.trim() || '0.0.0';
}

export default defineConfig(({ command, isPreview, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:3000';
  const appVersion =
    env.VITE_APP_VERSION?.trim() || process.env.VITE_APP_VERSION?.trim() || resolveProductVersion();
  // Cached bundles retain the date of the build that produced them.
  const appBuildDate =
    command === 'build' ? env.VITE_APP_BUILD_DATE?.trim() || new Date().toISOString() : '';
  const devStartedAt = command === 'serve' && !isPreview ? new Date().toISOString() : '';
  const allowedHosts = env.VITE_ALLOWED_HOSTS?.split(',')
    .map((host) => host.trim())
    .filter((host) => host.length > 0) ?? ['host.docker.internal'];

  return {
    plugins: [
      // The React and Tailwind plugins are both required for Make, even if
      // Tailwind is not being actively used - do not remove them
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      allowedHosts,
      watch: {
        ignored: ['**/cypress/downloads/**', '**/cypress/screenshots/**', '**/cypress/videos/**'],
      },
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/api/, ''),
        },
      },
    },
    preview: {
      allowedHosts,
    },

    // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
    assetsInclude: ['**/*.svg', '**/*.csv'],

    build: {
      rollupOptions: {
        output: {
          manualChunks: resolveWebManualChunk,
        },
      },
    },
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
      'import.meta.env.VITE_APP_BUILD_DATE': JSON.stringify(appBuildDate),
      'import.meta.env.VITE_APP_DEV_STARTED_AT': JSON.stringify(devStartedAt),
    },
  };
});
