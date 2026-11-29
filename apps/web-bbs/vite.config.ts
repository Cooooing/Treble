import { ConfigEnv, defineConfig, loadEnv, UserConfig } from "vite";
import path from "path";
import { fileURLToPath } from "node:url";
import { wrapperEnv } from "./src/build/utils";
import { createVitePlugins } from "./src/build/vite/plugin";
import { exclude, include } from "./src/build/vite/optimizer";
import { runtimeConfigHandler } from "./src/server/runtimeConfig";

export default defineConfig(({ command, mode }: ConfigEnv): UserConfig => {
  const appRoot = path.dirname(fileURLToPath(import.meta.url));
  const sourceRoot = path.join(appRoot, "src");
  const workspaceRoot = path.resolve(appRoot, "..", "..");
  const env = loadEnv(mode, appRoot);
  const serverEnv = loadEnv(mode, appRoot, "");
  const viteEnv = wrapperEnv(env);
  const isBuild = command === "build";
  const bassRepoConfig = serverEnv.BASS_REPO || process.env.BASS_REPO;
  const bassRepo = bassRepoConfig
    ? path.resolve(workspaceRoot, bassRepoConfig)
    : path.resolve(workspaceRoot, "..", "Bass");
  const bbsSdkSource = path.join(bassRepo, "common/proto/gen-sdk/typescript-fetch/bff_bbs/src");
  const bbsBffUrl = new URL(serverEnv.BBS_BFF_URL || "http://127.0.0.1:8001/");
  const realtimeNodeUrl = (serverEnv.REALTIME_NODE_URL || "").replace(/\/$/, "");
  const { VITE_DROP_CONSOLE } = viteEnv;

  return {
    root: sourceRoot,
    envDir: appRoot,
    cacheDir: path.join(appRoot, "node_modules/.vite"),
    build: {
      outDir: path.join(appRoot, "dist"),
      emptyOutDir: true,
    },
    resolve: {
      alias: {
        "~": path.join(sourceRoot, "components"),
        "@": sourceRoot,
        "#": path.join(sourceRoot, "types"),
        "@bass/bbs-sdk-fetch": bbsSdkSource,
      },
    },
    server: {
      host: true,
      strictPort: false,
      open: false,
      cors: true,
      hmr: true,
      allowedHosts: true,
      proxy: {
        "/api/bbs": {
          target: bbsBffUrl.origin,
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/api\/bbs/, ""),
        },
      },
      fs: {
        allow: [appRoot, bassRepo],
      },
      watch: {
        ignored: ["!**/common/proto/gen-sdk/typescript-fetch/bff_bbs/src/**"],
      },
    },
    esbuild: {
      drop: VITE_DROP_CONSOLE ? ["console", "debugger"] : [],
    },
    // Browser and SSR rendering libraries are emitted into dist/server instead of
    // duplicated in the runtime image's node_modules.
    ssr: {
      noExternal: ["lottie-web", "vditor"],
    },

    plugins: [
      ...createVitePlugins(viteEnv, isBuild),
      {
        name: "treble-runtime-config",
        configureServer(server) {
          server.middlewares.use("/runtime-config.json", runtimeConfigHandler(realtimeNodeUrl));
        },
      },
    ],
    optimizeDeps: {
      include,
      exclude,
    },
  };
});
