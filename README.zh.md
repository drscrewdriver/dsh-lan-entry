# dsh-lan-entry

一个 DSH 桌面插件：在 **设置 → 局域网接入** 里显示当前宿主的 `dsh web` 入口（端口、进程级 **Auth token**、完整入口 URL），并可一键启动**固定端口反代**——由独立脚本进程监听一个固定端口，把请求转发给桌面宿主当前的随机端口，桌面重启换端口后自动跟随，便于稳定的局域网 / 手机被控。

桌面宿主以 `--host 127.0.0.1 --port 0` 启动（端口每次随机），界面上原本没有任何地方能看到 `dsh web` 入口信息。本插件把这些信息放进设置页，并提供可选的固定端口入口。

## 能做什么

- **显示**：端口、Auth token（默认遮罩，可显示/隐藏/复制）、完整入口 URL、刷新。
- **可选固定端口反代（默认关闭）**：点「启动反代」后，一个独立的 Node 脚本进程在本机固定端口监听（默认 `34568`，可在界面里改；绑定 `0.0.0.0` 以便局域网访问），把 HTTP 请求与 WebSocket 升级请求反代到当前动态端口。
  - 动态端口变化时（例如桌面宿主重启），下一次请求自动跟随新端口。
  - 反代脚本进程脱离桌面宿主运行：桌面退出/重启后仍保持监听（端口固定不变），直到在界面里点「停止反代」或关机。
  - 设置页列出每个局域网 IPv4 地址对应的固定入口 URL 与本机固定入口 URL，可一键复制。
  - **锁定（随桌面版启动自动开启）**：在反代面板勾选锁定后，固定端口会被记住；之后每次桌面版启动都会自动在该端口拉起反代，无需再点「启动反代」。锁定期间端口输入框与「停止反代」按钮禁用（先解锁才能改端口或停止）。
- **不做什么**：不修改 DSH 的监听地址或启动参数，不改变认证方式，不做隧道/中继，不替代 `dsh-client-remote-connection` 或任何登录 UI。

## 使用反代

1. 打开 **设置 → 局域网接入**，确认已显示当前端口 / token / URL。
2. 在「固定端口反代」里填固定端口（默认 `34568`），点 **启动反代**。状态变为「运行中 · 0.0.0.0:34568」。
3. 把「固定入口 URL（局域网）」里对应你电脑局域网 IP 的 URL（`http://<局域网IP>:<固定端口>/?token=<token>`）发到手机浏览器打开即可。token 每次 DSH 进程重启会变，从设置页重新复制即可；固定端口与 URL 的 host:port 不变。
4. 可选：勾选 **「锁定：随桌面版启动自动开启反代」**，此后桌面版每次启动都会自动拉起反代，无需人工点击；解锁后才能改端口或点停止。
5. 不用时点 **停止反代**：反代进程结束、端口释放。
6. 若手机打不开：确认手机与电脑在同一网络，并在 Windows 防火墙中允许该固定端口入站（首次监听时系统可能弹窗询问）。

## 工作原理

- **host 半**（`lib/index.js`）：用 `{ global: true }` 监听宿主的 `webserver/entry-url` 收集事件，缓存第一个带非空 `token` 查询参数且有显式端口的入口 URL；把当前入口端口（仅端口号，不含 token）写入 `<DSH_HOME>/lan-entry/upstream.json`。注册四个精确路由，均为 `auth: required`：

  ```
  GET  /api/dsh-lan-entry/info          -> { available, port, token, url, origin, proxy, lanAddresses, defaultFixedPort, lock }
  POST /api/dsh-lan-entry/proxy/start   { port }  -> 启动/切换固定端口反代
  POST /api/dsh-lan-entry/proxy/stop               -> 停止反代并释放端口（锁定时 409 LOCKED）
  POST /api/dsh-lan-entry/proxy/lock    { locked, port? } -> 保存/取消锁定（锁定时立即启动反代）
  ```

- **反代核心**（`lib/proxy.js`）：`FixedPortProxy` 用 Node 的 `http` / `net` 转发请求。每次请求都重新解析 `upstream.json` 中的当前端口，所以桌面重启换端口后无需重启反代。只把同源请求的 `Host`/`Origin`/`Referer` 权威重写为 loopback 上游；Cookie 与 launch token 原样透传，宿主的认证仍是唯一门槛。
- **锁定 / 自动启动**：`POST .../proxy/lock` 校验并写入 `<DSH_HOME>/lan-entry/lock.json`（`{ locked, port }`，不含 token）。`locked: true` 时，host 半的 `webserver/entry-url` 处理函数在拿到入口后自动按锁定端口启动反代——这就是桌面版启动无需人工点击的原因。启动是幂等的：若独立反代进程在上次退出后仍存活，会直接复用。锁定期间 `proxy/stop` 返回 409 `LOCKED`，`proxy/start` 忽略传入的 `port` 而使用锁定端口；解锁后恢复手动停止与改端口。
- **独立脚本进程**（`lib/lan-proxy.js`）：在设置页点「启动反代」时由 host 半以 detached 方式拉起（Electron 用 `ELECTRON_RUN_AS_NODE=1` 以 Node 模式运行）。它写 `<DSH_HOME>/lan-entry/proxy.json`（pid、端口、监听地址）并在内部路径 `/__dsh_lan_entry_proxy/status` 应答身份与端口，供下一次桌面进程识别「反代仍在运行」。
- **client 半**（`lib/client.js`）：注册 `zh`/`en` 字典，并向 `settings.section` 槽贡献一个条目（`id: dsh-lan-entry`，`order: 55`，标题「局域网接入 / LAN entry」）。设置卡挂载时以 `credentials: same-origin` 请求信息路由；token 默认遮罩，支持显示/隐藏、复制、刷新；反代面板提供固定端口输入、启动/停止按钮、运行状态、固定 URL 列表与复制。

状态文件只包含端口 / pid / 监听地址，**绝不写入 token**。token 仍是 `@deepseek-ai/dsh-host-authentication-token` 持有的进程级 launch token；`webserver/entry-url` 事件是它唯一的对外途径，插件只从该事件读取，不落盘、不打日志。

### 晚加载

`webserver/entry-url` 在启动后只广播一次。如果插件是之后热装/重载的，就错过了这次广播，`available: false`，卡片提示「未捕获入口信息」并请你重启 DSH。已经启动的反代进程不受影响，桌面重启后设置页仍能识别它在运行。

## 安全

- token 是宿主网页 GUI 的登录凭据，完整 URL 等同于密码，请勿外泄。
- 四个路由都用 `auth: required` 注册；没有已认证会话的请求会被宿主拒绝（401/403）。响应带 `cache-control: no-store`、`x-content-type-options: nosniff`。
- **启动或锁定反代会新增一个监听在 `0.0.0.0:<固定端口>` 的入口**：这是你有意的显式操作（锁定后每次桌面启动都会自动恢复该监听，直到解锁并停止）。访问仍需 token，且反代不绕过宿主认证；请只在可信局域网内开启，不用时点「停止反代」。
- 反代对同源请求重写 Host/Origin/Referer 到 loopback 上游；来自其它源的 `Origin` 保持原样交给宿主判定。不会把 token 写入日志或磁盘。

## 环境要求

- DSH 桌面版 `0.3.0-rc.5`（本插件开发与实机验收所针对的宿主版本），engines 范围 `>=0.3.0-rc.5 <0.5.0-0`。
- 从源码构建需要 Node `>=22.19.0 || >=24.0.0`。

## 安装

### 从 npm 安装

包以 `dsh-lan-entry` 发布在 npm 公共源上。装进 desktop profile（它是 pnpm workspace root，必须带 `-w`）并重启 DeepSeek Harness：

```bash
dsh plugin --profile desktop add dsh-lan-entry -w
```

如果本机 npm 配置指向的镜像尚未同步新版本，显式钉公共源：

```bash
dsh plugin --profile desktop add dsh-lan-entry -w --registry=https://registry.npmjs.org
```

确认 `~/.dsh/profiles/desktop/package.json` 的 `dsh.profile.bundles` 里有 `dsh-lan-entry`（插件 CLI 通常会自动补上）。

### 从本地构建 / tarball 安装

先在本仓库构建/打包，再把 tarball 装进 desktop profile（`C:\Users\<you>\.dsh\profiles\desktop`）：

```bash
npm install
npm run gate
npm pack
```

在 profile 的 `package.json` 中把 tarball 加进 `dependencies`、把 `dsh-lan-entry` 加进 `dsh.profile.bundles`，再用 pnpm 安装并重启桌面应用：

```json
{
  "dependencies": { "dsh-lan-entry": "file:E:/path/to/dsh-lan-entry-0.3.0.tgz" },
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "@deepseek-ai/dsh-desktop-host", "dsh-lan-entry"] } }
}
```

```bash
cd ~/.dsh/profiles/desktop
pnpm install --ignore-scripts
```

重启 DeepSeek Harness，打开 **设置 → 局域网接入 / LAN entry** 核对端口、token 与 URL。插件必须在进程启动时加载才能收到一次性的 entry-url 广播；热装之后请重启 DSH。

## 开发

```bash
npm install
npm run typecheck   # host + client 类型面
npm run build       # tsc 编译 host -> lib/*.js；tsdown 打包 client -> lib/client.js
npm test            # vitest：host 路由、FixedPortProxy 核心、分离进程控制
npm run gate        # typecheck + build + test
```

目录：

```
src/index.ts               host 半（entry-url 监听 + 信息路由 + 反代控制路由）
src/proxy.ts               FixedPortProxy：HTTP + WebSocket 反代核心
src/proxy-control.ts       ProxyController：分离进程的启动/停止/状态探测
src/lan-proxy.ts           被拉起的独立反代脚本进程
src/shared.ts              共享常量、状态文件名与协议类型
src/client/index.tsx       client 半（locale 注册 + settings.section）
src/client/section.tsx     设置卡片组件
src/client/proxy-panel.tsx 固定端口反代面板（按钮/状态/URL 列表）
src/client/styles.ts       共享内联样式
src/client/locales.ts      zh/en 界面字典
locale/*.json              包元数据（title/description）
test/host.test.ts          host 路由单测
test/proxy.test.ts         FixedPortProxy 单测（含 WebSocket、动态端口、端口冲突）
test/proxy-control.test.ts 分离脚本进程的生命周期与重启跟随测试
```

## 许可证

MIT