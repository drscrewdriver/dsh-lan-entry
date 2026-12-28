# dsh-lan-entry

一个**纯显示**的 DSH 桌面插件：在 **设置 → 局域网接入** 里显示当前宿主 `dsh web` 入口的监听端口、进程级 **Auth token**，以及完整入口 URL（`http://127.0.0.1:<port>/?token=<token>`）。

桌面宿主以 `--host 127.0.0.1 --port 0` 启动（端口每次随机），界面上没有任何地方能看到 `dsh web` 入口信息。本插件把这些信息放进设置页，方便你自行接隧道或端口转发。

## 范围 —— 仅显示

- **不**修改监听地址或启动参数。
- **不**做端口转发、不开隧道、不起代理、不把宿主暴露到局域网。
- **不**替代 `dsh-client-remote-connection` 或任何登录 UI。
- 手机/局域网能否访问，仍由你自己用 SSH 隧道或代理转发决定。

## 工作原理

- **host 半**（`lib/index.js`）：用 `{ global: true }` 监听宿主的 `webserver/entry-url` 收集事件，缓存第一个带非空 `token` 查询参数且有显式端口的入口 URL；通过精确路由返回：

  ```
  GET /api/dsh-lan-entry/info   (auth: required)
  -> 200 application/json; charset=utf-8, cache-control: no-store
  { available, port, token, url, origin }
  ```

  token 是 `@deepseek-ai/dsh-host-authentication-token` 持有的进程级 launch token；`webserver/entry-url` 事件是它唯一的对外途径，因此插件只从该事件读取，不去磁盘/配置里找。token 不写日志、不落盘。
- **client 半**（`lib/client.js`）：注册 `zh`/`en` 字典，并向 `settings.section` 槽贡献一个条目（`id: dsh-lan-entry`，`order: 55`，标题「局域网接入 / LAN entry」）。设置卡挂载时以 `credentials: same-origin` 请求上面的路由；token 默认遮罩，支持显示/隐藏、复制、刷新。

### 晚加载

`webserver/entry-url` 在启动后只广播一次。如果插件是之后热装/重载的，就错过了这次广播，路由返回 `available: false`，卡片提示「未捕获入口信息」并请你重启 DSH。之后重新打开或点刷新会实时读取，端口和 token 始终与当前进程一致。

## 环境要求

- DSH 桌面版 `0.3.0-rc.5`（本插件开发与实机验收所针对的宿主版本），engines 范围 `>=0.3.0-rc.5 <0.5.0-0`。
- 从源码构建需要 Node `>=22.19.0 || >=24.0.0`。

## 安装

先在本仓库构建/打包，再把 tarball 装进 desktop profile（`C:\Users\<you>\.dsh\profiles\desktop`）：

```bash
npm install
npm run gate
npm pack
```

在 profile 的 `package.json` 中把 tarball 加进 `dependencies`、把 `dsh-lan-entry` 加进 `dsh.profile.bundles`，再用 pnpm 安装并重启桌面应用：

```json
{
  "dependencies": { "dsh-lan-entry": "file:E:/path/to/dsh-lan-entry-0.1.0.tgz" },
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "@deepseek-ai/dsh-desktop-host", "dsh-lan-entry"] } }
}
```

```bash
cd ~/.dsh/profiles/desktop
pnpm install --ignore-scripts
```

重启 DeepSeek Harness，打开 **设置 → 局域网接入 / LAN entry** 核对端口、token 与 URL。插件必须在进程启动时加载才能收到一次性的 entry-url 广播；热装之后请重启 DSH。

web profile 可用 `dsh plugin --profile <name> add <tarball>` 完成同样的依赖与 bundle 登记。

## 安全

- token 是宿主网页 GUI 的登录凭据，完整 URL 等同于密码，请勿外泄。
- 信息路由用 `auth: required`（默认）注册；没有已认证会话的请求会被宿主拒绝（401/403）。
- 响应带 `cache-control: no-store` 与 `x-content-type-options: nosniff`；插件不打印 token。
- 设置卡默认遮罩 token；显示/复制完整 URL 都是用户的显式操作。
- 桌面宿主只监听 `127.0.0.1`，除非*你*自己转发端口，否则 token 不出本机；插件本身不增加任何暴露面。

## 开发

```bash
npm install
npm run typecheck   # host + client 类型面
npm run build       # tsc 编译 host -> lib/*.js；tsdown 打包 client -> lib/client.js
npm test            # vitest：test/host.test.ts
npm run gate        # typecheck + build + test
```

目录：

```
src/index.ts             host 半（entry-url 监听 + 信息路由）
src/shared.ts            共享常量与协议类型
src/client/index.tsx     client 半（locale 注册 + settings.section）
src/client/section.tsx   设置卡片组件
src/client/locales.ts    zh/en 界面字典
locale/*.json            包元数据（title/description）
test/host.test.ts        host 单测（mock ctx.on/webServer/effect）
```

## 许可证

MIT
