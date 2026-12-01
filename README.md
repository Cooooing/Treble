# Treble

Treble 是 Bass 社区平台的 pnpm workspace。它包含彼此独立发布的 BBS 主站与后台管理端，并通过轻量 `common` 模块复用稳定的跨端资源；业务数据、认证和授权始终由 Bass 服务处理。

公共页面始终匿名 SSR。登录后的浏览器持有仅属于 `bbs` 登录域的双 token：access token 仅留在标签页运行时内存，refresh token 及其有效期保存到同源 `localStorage`，以支持新标签页恢复登录态。Treble 不使用前端 Redis、服务端会话或认证 cookie。

管理端是纯 CSR 静态应用，使用独立的 `bbs_admin` 登录域、独立 API 前缀和独立部署镜像。当前 `bff_bbs_admin` 还未发布认证或业务 OpenAPI 契约，因此管理端交付的是可构建的受限操作壳和部署边界，不伪造业务接口。

## 架构

```mermaid
flowchart LR
  browser[浏览器] -->|匿名页面| treble[Treble SSR / Node]
  browser -->|同源 /api/bbs/v1 + Bearer| proxy[Nginx/Caddy/CDN 反代]
  treble -->|匿名 HTTP| bff[Bass bff_bbs]
  proxy -->|HTTP| bff
  bff -->|gRPC| domain[Bass 领域服务]
  browser -->|WebSocket| realtime[Bass realtime_node]
```

| 边界            | 职责                                                                              |
| --------------- | --------------------------------------------------------------------------------- |
| 浏览器          | 渲染页面、调用同源 `/api/bbs/v1/...`、保管 BBS 双 token，并注入 `Authorization`。 |
| Treble SSR      | 仅匿名渲染公共页面；不读取浏览器 token，不承担认证或授权。                        |
| 同源反向代理    | 转发 `/api/bbs` 到 `bff_bbs`，不保存 token、会话或授权状态。                      |
| `bff_bbs`       | 对外 HTTP 协议适配、账户与社区读模型聚合。                                        |
| Bass 领域服务   | 账户、内容、通知、消息及其他业务事实。                                            |
| `realtime_node` | 向浏览器提供实时通知和私信连接。                                                  |

登录成功后，若地址携带合法的站内 `next` 参数，Treble 返回该页面；未指定、非法或跨站地址均返回首页。

## 仓库结构

```text
Treble/
|- apps/
|  |- web-bbs/       # Vike 匿名 SSR 主站与 Node 运行镜像
|  `- web-bbs-admin/ # Vite CSR 管理端与 Caddy 静态镜像
|- common/            # 仅含稳定的跨端资源，不包含业务或运行时服务
|- package.json       # workspace 工具、聚合命令与版本约束
`- pnpm-workspace.yaml
```

`@bass/bbs-sdk-fetch` 由相邻 Bass 工作区生成。不要手动修改 SDK 产物；Bass API 契约变化后重新生成 SDK。

## 快速开始

### 前置条件

- Node.js `26.13.1`
- pnpm `12.23.0`
- Docker Engine 与 Docker Compose v2
- 一个相邻的 [Bass](https://github.com/Cooooing/Bass) 工作区，用于生成 BFF SDK 并启动后端服务

建议目录布局：

```text
workspace/
|- Bass/
`- Treble/
```

### 1. 准备 Bass

按照 [Bass 快速开始](https://github.com/Cooooing/Bass#快速开始) 创建本地环境、启动 middleware，并将开发配置同步到 Consul。至少启动 `bff_bbs` 及其使用的领域服务；需要通知与私信实时更新时，同时启动 `realtime_node`。

首次使用时在 Bass 根目录生成 BFF SDK：

```bash
cd ../Bass
make init
make sdk
```

`make init` 只需在开发机器上全局执行一次。Bass API 契约更新后再次运行 `make sdk`；Treble 会监听相邻工作区的 SDK 源码。

### 2. 创建 Treble 配置

```bash
cd ../Treble
cp apps/web-bbs/.env.example apps/web-bbs/.env
cp apps/web-bbs-admin/.env.example apps/web-bbs-admin/.env
```

开发环境至少填写以下变量：

| 变量                | 说明                                                                    |
| ------------------- | ----------------------------------------------------------------------- |
| `BBS_BFF_URL`       | Bass `bff_bbs` HTTP 地址；本地默认 `http://127.0.0.1:8001`。            |
| `REALTIME_NODE_URL` | 浏览器可访问的 `realtime_node` 地址；本地默认 `http://127.0.0.1:8020`。 |
| `PORT`              | Treble HTTP 端口；默认 `2324`。                                         |
| `BASS_REPO`         | Bass 不在相邻 `../Bass` 时指定其本地路径。                              |

`.env` 只供本机 Node 进程读取，不能提交到 Git。Photon 服务入口会在开发环境将 `/api/bbs` 无状态同源转发到 `BBS_BFF_URL`；生产环境应由边缘反向代理提供同一规则。

### 3. 安装并启动

```bash
pnpm install
pnpm dev:bbs
```

主站打开 `http://127.0.0.1:2324`。后台在独立终端中运行 `pnpm dev:bbs-admin`，固定打开 `http://127.0.0.1:9527`；端口被占用时启动直接失败。在 Bass Consul UI 中确认后端服务已加入本地环境；浏览器 Network 面板中的 BFF 请求应使用同源路径，而不是直接访问 BFF 地址。

## 开发与验证

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
```

workspace 在根目录统一管理 lockfile、格式化、lint 和聚合命令；应用保持独立的构建、运行与部署依赖。`common/` 不承载业务代码或 Node 运行时服务。`dist/`、`node_modules/`、本机 `.env` 和 IDE 状态均不进入版本控制。

SDK 请求会带有 `X-Request-ID`。使用该值可在浏览器、BFF 与 Bass 服务日志之间关联一次请求。

## 部署

两个镜像均在各自 Dockerfile 内完成依赖安装和应用构建，不依赖宿主机预先生成 `dist/`。BBS 构建通过具名 Docker build context 读取 Bass 生成的 SDK：

```bash
docker build --build-context bass-sdk=../Bass/common/proto/gen-sdk/typescript-fetch/bff_bbs -f apps/web-bbs/Dockerfile -t web-bbs .
docker build -f apps/web-bbs-admin/Dockerfile -t web-bbs-admin .
```

CI publishes the BBS image as `web-bbs:latest` and the admin image as
`web-bbs-admin:latest`.

运行 BBS 容器时通过环境变量提供 `BBS_BFF_URL`、`REALTIME_NODE_URL` 和 `PORT`。生产环境使用 HTTPS，并以 Nginx、Caddy 或 CDN 将同源 `/api/bbs` 转发到 `bff_bbs`：必须原样转发 `Authorization`，且对该路径、登录响应和刷新响应使用 bypass/no-store，不能以 URL 作为共享缓存键。不要将 `.env` 复制进镜像。

refresh token 持久化在同源 `localStorage` 是为了新标签页保持登录态，代价是同源 XSS 可读取它。因此主站必须使用严格 CSP、禁止未审计第三方脚本，并把所有富文本不可信内容隔离和净化；`bff_bbs` 仍是唯一的认证、授权与输入校验边界。

后台 Caddy 镜像在同源 `/api/bbs-admin` 转发 `Authorization` 到 `bff_bbs_admin`，并禁用该路径缓存。管理端是 Vite 构建的纯静态 Vue 应用：access token 只保留在内存，refresh token 存于同源 `localStorage`，以便新标签页和页面刷新恢复登录态；两个 token 均不得写入 cookie、URL、日志或埋点。前端只根据 BFF 返回的权限目录渲染菜单和按钮，BFF 与领域服务仍是唯一的权限裁决边界。
