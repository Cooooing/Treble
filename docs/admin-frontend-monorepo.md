# 管理端前端 Monorepo 设计

## 目标

将当前 Treble 主站逐步演进为同一仓库内的两个独立应用：保留主站匿名 SSR；新增纯 CSR 管理端。两个应用独立构建、部署和发布，复用经过明确边界划分的 UI、类型和 BFF SDK 包。

管理端不使用 SSR，以纯静态资源部署；浏览器直接持有仅属于 `bbs_admin` 登录域的双 token。它不复用主站的会话 cookie、网关路径或 API SDK。管理端静态资源与 `/api/admin` 由同源 Nginx 或 Caddy 提供；反向代理直接把 API 请求交给 `bff_bbs_admin`。

## 目标结构

```text
Treble/
|- apps/
|  |- web-bbs/                 # Vike 匿名 SSR 主站
|  `- web-admin/               # Vite + Vue CSR 管理端
|- packages/
|  |- ui/                      # 无业务和无认证语义的 Vue 基础组件与设计令牌
|  |- eslint-config/           # 共享 lint 配置
|  |- tsconfig/                # 共享 TypeScript 基础配置
|  |- bbs-sdk/                 # 从 Bass 生成的主站 BFF SDK 适配包
|  `- admin-sdk/               # 从 Bass 生成的管理 BFF SDK 适配包
|- docs/
|- package.json
|- pnpm-workspace.yaml
`- turbo.json
```

不迁移 Bass 生成 SDK 源码到 Treble。每个 SDK 包只声明对相邻 Bass 生成目录的开发期解析方式，并在 CI 构建前由 Bass 契约生成步骤提供对应 SDK。两个应用不得相互导入页面、路由、认证状态、网关代码或环境变量。

## 运行边界

```text
浏览器 -> web-bbs 匿名 SSR
浏览器 -> Nginx/Caddy/CDN 同源 /api/bbs 反代 -> bff_bbs
浏览器 -> Nginx/Caddy 静态 web-admin + /api/admin 反代 -> bff_bbs_admin
```

| 项目       | web-bbs                                                      | web-admin                                        |
| ---------- | ------------------------------------------------------------ | ------------------------------------------------ |
| 渲染       | 匿名 Vike SSR + 客户端登录态增强                             | 纯 CSR，静态资源托管                             |
| BFF        | `bff_bbs`                                                    | `bff_bbs_admin`                                  |
| 登录域     | `bbs`                                                        | `bbs_admin`                                      |
| 浏览器令牌 | `bbs` access token 仅内存，refresh token 同源 `localStorage` | 直接持有 `bbs_admin` access/refresh token        |
| cookie     | 不使用认证 cookie                                            | 不使用会话 cookie                                |
| API 前缀   | `/api/bbs`                                                   | `/api/admin`                                     |
| 部署       | Node SSR 容器 + 同源 `/api/bbs` 反代至 `bff_bbs`             | Nginx/Caddy 静态容器，同源反代至 `bff_bbs_admin` |

管理端不引入前端会话网关或 Redis。登录和刷新 API 直接返回 `bbs_admin` 双 token；浏览器在每个管理 API 请求的 `Authorization: Bearer <access_token>` 中提交 access token，并以 refresh token 调用刷新 API。Nginx/Caddy 只负责静态文件、TLS 和同源 `/api/admin` 反代，不承载 token、会话或授权决策。`bff_bbs_admin` 验证 token 的登录域，随后在服务端执行 RBAC；前端菜单、路由守卫和 API client 都不是权限边界。

管理端将 access token 只保存在运行时内存；refresh token 连同过期时间仅保存在 `sessionStorage`，用于当前标签页刷新页面后的首个刷新请求。刷新成功后必须轮换并覆盖这两项 token；关闭标签页后 `sessionStorage` 自动丢弃。不得写入 localStorage、IndexedDB、Cookie、URL、持久化状态快照或跨标签页同步通道。这个取舍避免在静态后台引入服务器会话或 Redis，同时避免将长期 refresh token 留在跨会话持久化浏览器存储。所有 token 响应必须使用 `Cache-Control: no-store`；前端不得把 token、认证响应或 `Authorization` 记录到日志、埋点或错误上报。

CDN 只缓存带 fingerprint 的静态资源和 HTML 入口，不缓存 `/api/admin`、登录或刷新响应。推荐把 `admin.example.com` 的静态资源和 `/api/admin` 放在同一源站名下：Nginx/Caddy 对 `/api/admin` 关闭缓存并原样转发 `Authorization`，CDN 规则对该路径使用 bypass/no-store。这样无需 CORS；若 API 必须是另一域名，CORS 仅允许精确后台源站、仅允许 `Authorization` 和必要请求头、禁止 `*`，且不使用凭据模式。CSP 使用严格的 nonce 或 hash，`script-src` 不允许任意第三方脚本；后台禁止第三方脚本、无约束 HTML 注入与未审计的富文本执行环境。

## 共享规则

- `packages/ui` 只包含展示、可访问性和设计令牌；不得读取路由、环境变量、会话、权限或发起 API 调用。
- 每个应用维护自己的 API client 装配和错误文案。主站只依赖 `bbs-sdk`，后台只依赖 `admin-sdk`。客户端 SDK 只负责类型、请求序列化、`Authorization` 注入、刷新合并、刷新后重试一次及错误传递；不得判断角色、权限、领域状态或替代服务端输入校验。
- 管理菜单由当前操作人的权限视图裁剪，但后端授权是唯一权限边界。
- 两个应用可以共享构建脚本、测试配置、图标和基础样式；不得共享后台与主站的页面组件、store、cookie 名称或认证请求路径。
- 日志与埋点必须标记 `surface=bbs` 或 `surface=admin`，管理端不得记录 token、处置原因全文或受限内容正文。

## 迁移步骤

1. 将当前单应用包管理迁移为 pnpm workspace，先保持 `web-bbs` 的匿名 SSR 与 API 反代行为不变。
2. 提取无业务语义的设计令牌、基础组件、lint 与 TypeScript 配置到 `packages/`；每次提取后保持主站匿名 SSR、登录和同源 API 反代回归通过。
3. 创建 `web-admin` 的 Vite CSR 壳、独立环境变量与同源 Nginx/Caddy 反代；在 `bff_bbs_admin` 实现 `/api/admin` 的 `bbs_admin` 登录、刷新和 Bearer token 鉴权。没有运行时令牌时只显示登录页。
4. 接入 Bass 管理端 SDK 后实现“后台登录 -> 当前操作人 -> 内容治理”这一条垂直流程；API、权限和领域状态机就绪前不放置伪造菜单或直连接口。
5. 独立发布静态后台资源和管理 BFF，再逐步增加置顶、资产、IM 和权限管理页面。

## 验收

- 主站公开 SSR 页面、客户端登录恢复、刷新和实时连接在迁移后保持已有行为。
- 后台构建物不包含主站 SSR runtime、主站 SDK 或任何主站会话配置。
- 主站 cookie 和后台令牌彼此不复用；错误的令牌域由 `bff_bbs_admin` 拒绝。
- 管理端静态构建产物、localStorage、IndexedDB、Cookie、URL、日志、埋点和错误上报中不出现 `bbs_admin` access token 或 refresh token；access token 仅在当前 JavaScript 运行时内存，refresh token 仅在当前标签页的 `sessionStorage`。
- 后台首条业务流程覆盖未授权、缺权、会话过期、刷新失败、重复写请求和领域状态冲突。
