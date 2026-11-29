import { apply, serve } from "@photonjs/express";
import express from "express";
import dotenv from "dotenv";
import { pageStatusMiddleware } from "./pageStatus";
import { runtimeConfigHandler } from "./runtimeConfig";

export default await startServer();

function createDevelopmentBbsProxy(bffUrl: string) {
  return async (request: express.Request, response: express.Response, next: express.NextFunction) => {
    const headers = new Headers();
    Object.entries(request.headers).forEach(([name, value]) => {
      if (!value || ["connection", "host"].includes(name.toLowerCase())) return;
      headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    });
    const path = (request.originalUrl || "/").replace(/^\/api\/bbs(?=\/|$)/, "") || "/";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const upstream = await fetch(new URL(path, bffUrl), {
        method: request.method,
        headers,
        body,
        signal: controller.signal,
      });
      upstream.headers.forEach((value, name) => {
        if (!["connection", "content-length"].includes(name.toLowerCase())) response.setHeader(name, value);
      });
      response.status(upstream.status).end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      next(error);
    } finally {
      clearTimeout(timeout);
    }
  };
}

async function startServer() {
  dotenv.config();
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 2324;
  const app = express();

  const bbsBffUrl = process.env.BBS_BFF_URL;
  if (!bbsBffUrl) {
    throw new Error("必须配置 BBS_BFF_URL");
  }
  const realtimeNodeUrl = (process.env.REALTIME_NODE_URL || process.env.VITE_REALTIME_NODE_URL || "").replace(
    /\/$/,
    "",
  );
  if (realtimeNodeUrl) {
    const realtimeNodeEndpoint = new URL(realtimeNodeUrl);
    if (!["http:", "https:"].includes(realtimeNodeEndpoint.protocol)) {
      throw new Error("REALTIME_NODE_URL 必须使用 HTTP 或 HTTPS");
    }
  }

  console.log(`BBS SSR 数据源：${bbsBffUrl}`);
  if (process.env.NODE_ENV !== "production") {
    // Photon owns the local dev listener, so Vite's proxy hook is not reached.
    // This only preserves the same-origin edge contract locally; it keeps no
    // session state and forwards Authorization without inspecting it.
    app.use("/api/bbs", createDevelopmentBbsProxy(bbsBffUrl));
  }
  app.get("/runtime-config.json", runtimeConfigHandler(realtimeNodeUrl));
  await apply(app, [pageStatusMiddleware]);

  return serve(app, {
    port,
    onReady: () => {
      console.log(`服务已启动：http://localhost:${port}`);
    },
  });
}
