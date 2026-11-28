# Treble

Treble 是 Bass 社区平台的 SSR Web 客户端，提供社区浏览、账户会话、内容互动、通知与实时消息界面；业务数据和业务规则始终由 Bass 服务处理。

公共页面始终匿名 SSR。登录后的浏览器持有仅属于 `bbs` 登录域的双 token：access token 仅留在标签页运行时内存，refresh token 及其有效期保存到同源 `localStorage`，以支持新标签页恢复登录态。Treble 不使用前端 Redis、服务端会话或认证 cookie。

管理端前端拆分为独立 CSR 应用的目标结构、会话隔离与迁移顺序见[管理端前端 Monorepo 设计](docs/admin-frontend-monorepo.md)。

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
|- pages/       # Vike 路由、页面数据加载与 SSR 守卫
|- components/  # 可复用 Vue 界面
|- services/    # 面向页面的认证、内容、通知与实时状态组合
|- utils/sdk/   # Bass BFF 生成 SDK、代理路径和响应处理
|- server/      # Express/Photon SSR 入口和运行时配置
|- assets/      # 全局样式、图片和图标资源
|- build/       # Vite 配置与构建插件
`- types/       # 应用类型声明
```

`@bass/bbs-sdk-fetch` 由相邻 Bass 工作区生成。不要手动修改 SDK 产物；Bass API 契约变化后重新生成 SDK。

## 快速开始

### 前置条件

- Node.js `22`
- pnpm `10`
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
cp .env.example .env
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
pnpm dev
```

打开 `http://127.0.0.1:2324`。在 Bass Consul UI 中确认后端服务已加入本地环境；浏览器 Network 面板中的 BFF 请求应使用 `/api/bbs/v1/...`，而不是直接访问 BFF 地址。

## 开发与验证

```bash
pnpm format:check  # 检查 Prettier 格式
pnpm lint          # 检查 ESLint 规则
pnpm typecheck     # 检查 TypeScript 类型
pnpm build         # 构建 SSR 客户端与 Node 服务
pnpm preview       # 预览构建结果
```

`prettier.config.js` 是 Vue 与 TypeScript 的唯一格式化配置。`dist/`、`node_modules/`、本机 `.env` 和 IDE 状态均不进入版本控制。

SDK 请求会带有 `X-Request-ID`。使用该值可在浏览器、BFF 与 Bass 服务日志之间关联一次请求。

## 部署

先在可访问 Bass 生成 SDK 的构建环境完成构建，再创建容器镜像：

```bash
pnpm build
docker build -t treble .
```

运行容器时通过环境变量提供 `BBS_BFF_URL`、`REALTIME_NODE_URL` 和 `PORT`。生产环境使用 HTTPS，并以 Nginx、Caddy 或 CDN 将同源 `/api/bbs` 转发到 `bff_bbs`：必须原样转发 `Authorization`，且对该路径、登录响应和刷新响应使用 bypass/no-store，不能以 URL 作为共享缓存键。[Caddy 示例](deploy/Caddyfile.example) 可将入口请求分别转发到 Treble SSR 容器和 `bff_bbs`。不要将 `.env` 复制进镜像。

refresh token 持久化在同源 `localStorage` 是为了新标签页保持登录态，代价是同源 XSS 可读取它。因此主站必须使用严格 CSP、禁止未审计第三方脚本，并把所有富文本不可信内容隔离和净化；`bff_bbs` 仍是唯一的认证、授权与输入校验边界。

## 延伸阅读

- [Bass 后端平台](https://github.com/Cooooing/Bass)
- [Bass 中间件 Compose](https://github.com/Cooooing/Bass/blob/dev/ops/docker/compose-middleware.yaml)
- [Treble 本机配置示例](.env.example)
