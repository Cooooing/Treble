import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import UnoCSS from 'unocss/vite';

export default defineConfig(({ mode }) => {
  const appRoot = fileURLToPath(new URL('.', import.meta.url));
  const workspaceRoot = path.resolve(appRoot, '../..');
  const env = loadEnv(mode, appRoot, '');
  const prefix = env.VITE_BBS_ADMIN_API_PREFIX || '/api/bbs-admin';
  const bassRepo = env.BASS_REPO
    ? path.resolve(workspaceRoot, env.BASS_REPO)
    : path.resolve(workspaceRoot, '..', 'Bass');
  const adminSdkSource = path.join(bassRepo, 'common/proto/gen-sdk/typescript-fetch/bff_bbs_admin/src');

  return {
    plugins: [vue(), UnoCSS()],
    resolve: {
      alias: {
        '@': path.join(appRoot, 'src'),
        '@bass/bbs-admin-sdk-fetch': adminSdkSource,
      },
    },
    server: {
      fs: { allow: [appRoot, bassRepo] },
      watch: { ignored: ['!**/common/proto/gen-sdk/typescript-fetch/bff_bbs_admin/src/**'] },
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
