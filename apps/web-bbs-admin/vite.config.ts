import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import UnoCSS from 'unocss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const prefix = env.VITE_BBS_ADMIN_API_PREFIX || '/api/bbs-admin';

  return {
    plugins: [vue(), UnoCSS()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      proxy: {
        [prefix]: {
          target: env.BBS_ADMIN_BFF_URL || 'http://127.0.0.1:8002',
          changeOrigin: true,
          rewrite: path => path.replace(new RegExp(`^${prefix}`), '')
        }
      }
    }
  };
});
