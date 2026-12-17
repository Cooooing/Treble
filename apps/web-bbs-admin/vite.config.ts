import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import UnoCSS from 'unocss/vite';

export default defineConfig(({ mode }) => {
  const appRoot = fileURLToPath(new URL('.', import.meta.url));
  const env = loadEnv(mode, appRoot, '');
  const prefix = env.VITE_BBS_ADMIN_API_PREFIX || '/api/bbs-admin';
  const bbsBffUrl = new URL(env.BBS_BFF_URL || 'http://127.0.0.1:8001/');
  return {
    plugins: [vue(), UnoCSS()],
    optimizeDeps: {
      force: true,
    },
    resolve: {
      alias: {
        '@': path.join(appRoot, 'src'),
      },
    },
    server: {
      fs: { allow: [appRoot] },
      proxy: {
        '^/api/bbs/': {
          target: bbsBffUrl.origin,
          changeOrigin: true,
          rewrite: path => path.replace(/^\/api\/bbs/, '')
        },
        [prefix]: {
          target: env.BBS_ADMIN_BFF_URL || 'http://127.0.0.1:8002',
          changeOrigin: true,
          rewrite: path => path.replace(new RegExp(`^${prefix}`), '')
        }
      }
    }
  };
});
