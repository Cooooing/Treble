import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "node:path";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const env = loadEnv(mode, root, "");
  const upstream = env.BBS_ADMIN_BFF_URL || "http://127.0.0.1:8002";

  return {
    root,
    plugins: [vue()],
    server: {
      host: true,
      proxy: {
        "/api/bbs-admin": {
          target: upstream,
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/api\/bbs-admin/, ""),
        },
      },
    },
  };
});
