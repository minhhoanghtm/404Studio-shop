import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
const envDir = path.resolve(__dirname, '..');

function parseEnvPort(raw: string | undefined, name: string): number {
  if (!raw || !String(raw).trim()) {
    throw new Error(`[ViteConfig] Missing required port environment variable: ${name}`);
  }
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`[ViteConfig] Invalid port for ${name}: "${trimmed}"`);
  }
  const port = Number(trimmed);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`[ViteConfig] Port out of range for ${name}: ${port}`);
  }
  return port;
}

function resolveProxyTarget(env: Record<string, string | undefined>): string {
  const direct = (env.VITE_BACKEND_URL || env.BACKEND_URL || '').trim().replace(/\/$/, '');
  if (direct) return direct;
  if (env.BACKEND_HOST && env.BACKEND_PORT) {
    const port = parseEnvPort(env.BACKEND_PORT, 'BACKEND_PORT');
    return `http://${env.BACKEND_HOST.trim()}:${port}`;
  }
  throw new Error('[ViteConfig] Missing VITE_BACKEND_URL (or BACKEND_HOST + BACKEND_PORT) for Vite proxy.');
}

export default defineConfig(({ mode, command }) => {
  const rootEnv = loadEnv(mode, envDir, '');
  const localEnv = loadEnv(mode, __dirname, '');
  const env: Record<string, string | undefined> = {
    ...rootEnv,
    ...localEnv,
    ...process.env,
  };

  const requiresServerEnv = command === 'serve' && mode !== 'test';
  const port = requiresServerEnv
    ? parseEnvPort(env.VITE_PORT || env.FRONTEND_PORT, 'VITE_PORT')
    : Number(env.VITE_PORT || env.FRONTEND_PORT || 0) || undefined;
  const previewPort = requiresServerEnv
    ? parseEnvPort(
        env.VITE_PREVIEW_PORT || env.FRONTEND_PREVIEW_PORT || env.VITE_PORT || env.FRONTEND_PORT,
        'VITE_PREVIEW_PORT'
      )
    : undefined;
  const rawHost = (env.VITE_HOST || env.FRONTEND_HOST || '').trim();
  if (requiresServerEnv && !rawHost) {
    throw new Error('[ViteConfig] Missing required host environment variable: VITE_HOST / FRONTEND_HOST.');
  }
  const host = rawHost === 'true' ? true : rawHost || undefined;
  const strictPort = env.VITE_STRICT_PORT !== 'false';
  const backendTarget = requiresServerEnv ? resolveProxyTarget(env) : undefined;

  return {
    envDir,
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            const norm = id.replace(/\\/g, '/');
            if (norm.includes('/node_modules/')) {
              if (
                norm.includes('/react/') ||
                norm.includes('/react-dom/') ||
                norm.includes('/react-router') ||
                norm.includes('/scheduler/') ||
                norm.includes('/use-sync-external-store/') ||
                norm.includes('/zustand/')
              ) {
                return 'vendor-react';
              }
              if (norm.includes('/lucide-react/')) {
                return 'vendor-icons';
              }
              if (norm.includes('/motion/') || norm.includes('/framer-motion/')) {
                return 'vendor-motion';
              }
              if (norm.includes('/socket.io-client/') || norm.includes('/engine.io-client/')) {
                return 'vendor-socket';
              }
              if (norm.includes('/three/') || norm.includes('/@designcodeio/threeui/')) {
                return 'vendor-three';
              }
              if (norm.includes('/gsap/')) {
                return 'vendor-gsap';
              }
              if (norm.includes('/exceljs/')) {
                return 'vendor-excel';
              }
            }
          },
        },
      },
    },
    ...(requiresServerEnv
      ? {
          server: {
            host,
            port,
            strictPort,
            proxy: {
              '/socket.io': {
                target: backendTarget,
                ws: true,
                changeOrigin: true,
                configure: (proxy) => {
                  proxy.on('error', (err) => {
                    console.warn(`[Vite Proxy WS] ${err.message}`);
                  });
                },
              },
              '/api': {
                target: backendTarget,
                changeOrigin: true,
                secure: false,
                timeout: 120000,
                proxyTimeout: 120000,
                configure: (proxy) => {
                  proxy.on('error', (err, _req, res) => {
                    if (res && 'writeHead' in res && !res.headersSent) {
                      res.writeHead(502, { 'Content-Type': 'application/json' });
                      res.end(
                        JSON.stringify({
                          success: false,
                          code: 'BACKEND_UNAVAILABLE',
                          message: `Máy chủ backend tạm thời không phản hồi (${err.message}).`,
                        })
                      );
                    }
                  });
                },
              },
              '/uploads': {
                target: backendTarget,
                changeOrigin: true,
                secure: false,
                timeout: 120000,
                proxyTimeout: 120000,
              },
            },
          },
          preview: {
            host,
            port: previewPort,
            strictPort,
            proxy: {
              '/api': {
                target: backendTarget,
                changeOrigin: true,
                secure: false,
              },
              '/uploads': {
                target: backendTarget,
                changeOrigin: true,
              },
            },
          },
        }
      : {}),
    test: {
      globals: true,
      environment: 'jsdom',
      pool: process.platform === 'win32' ? 'vmThreads' : 'threads',
      setupFiles: './src/test/setup.ts',
      include: ['src/test/**/*.{test,spec}.{ts,tsx}'],
      exclude: ['e2e/**', 'node_modules/**'],
    },
  };
});
