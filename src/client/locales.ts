/** UI dictionaries for the dsh-lan-entry settings section. */
export const NS = 'dsh-lan-entry'

export const zh = {
  title: '局域网接入',
  description: '这里显示当前桌面宿主的网页入口。桌面端默认只监听 127.0.0.1；可在下方启动固定端口反代，把当前动态端口稳定映射到一个固定端口，供局域网 / 手机被控（默认关闭）。',
  port: '端口',
  token: 'Auth token',
  url: '完整入口 URL',
  copy: '复制',
  copied: '已复制',
  copyFailed: '复制失败',
  show: '显示',
  hide: '隐藏',
  refresh: '刷新',
  refreshing: '读取中…',
  unavailable: '未捕获入口信息',
  unavailableHint: '请重启 DSH 后重新打开此页面。',
  loadError: '读取入口信息失败',
  onlyDisplayNote: '不启动反代时本插件仅显示入口信息：不修改监听地址，不做端口转发，也不会自动暴露网络。',
  secretWarning: 'token 相当于登录凭据，请勿分享给不信任的人。',
  masked: '••••••••••••',
  proxyTitle: '固定端口反代（可选）',
  proxyDescription: '点击「启动反代」后，独立脚本进程在本机固定端口监听，把请求转发到当前动态端口。桌面重启换了端口会自动跟随；反代在桌面退出后仍保持运行，直到你点击停止。',
  proxyPort: '固定端口',
  proxyStart: '启动反代',
  proxyStarting: '启动中…',
  proxyStop: '停止反代',
  proxyStopping: '停止中…',
  proxyRunning: '运行中',
  proxyStopped: '未启动',
  proxyError: '反代操作失败',
  proxyWarning: '注意：反代会把桌面入口暴露到局域网。访问仍需要上面的 Auth token，请只在可信网络开启。',
  proxyLanUrls: '固定入口 URL（局域网）',
  proxyLocalUrl: '固定入口 URL（本机）',
  proxyNoLan: '未检测到局域网 IPv4 地址；可先用下面的本机固定入口。',
  proxyFirewallHint: '手机打不开时，请确认手机与电脑在同一网络，并在 Windows 防火墙中允许该端口入站。',
  proxyNote: '反代是独立脚本进程，只跟随动态端口并做转发，不改变 DSH 的认证方式。停止按钮会结束后台进程并释放端口。',
  proxyLock: '锁定：随桌面版启动自动开启反代',
  proxyLockedHint: '已锁定：桌面版每次启动都会自动在固定端口拉起反代，无需人工开启；解锁后才能修改端口或停止反代。',
  proxyUnlockedHint: '未锁定：需要在本页手动启动反代；锁定后桌面版启动时会自动开启。',
  proxySaving: '处理中…',
} as const

export type MessageKey = keyof typeof zh

export const en: Record<MessageKey, string> = {
  title: 'LAN entry',
  description: "This page shows the current desktop host's web entry. The desktop host listens only on 127.0.0.1; start the optional fixed-port reverse proxy below to map the current dynamic port to a stable port for LAN / phone access (off by default).",
  port: 'Port',
  token: 'Auth token',
  url: 'Full entry URL',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy failed',
  show: 'Show',
  hide: 'Hide',
  refresh: 'Refresh',
  refreshing: 'Loading…',
  unavailable: 'Entry not captured',
  unavailableHint: 'Restart DSH and open this page again.',
  loadError: 'Could not read the entry info',
  onlyDisplayNote: 'While the proxy is not started this plugin only displays the entry info: it does not change the listen address, forward ports, or expose anything to the network.',
  secretWarning: 'The token is a login credential — do not share it with anyone you do not trust.',
  masked: '••••••••••••',
  proxyTitle: 'Fixed-port reverse proxy (optional)',
  proxyDescription: 'After you press Start, a separate proxy process listens on a fixed local port and forwards requests to the current dynamic port. It follows a new port after a desktop restart and keeps running after DSH exits until you press Stop.',
  proxyPort: 'Fixed port',
  proxyStart: 'Start proxy',
  proxyStarting: 'Starting…',
  proxyStop: 'Stop proxy',
  proxyStopping: 'Stopping…',
  proxyRunning: 'Running',
  proxyStopped: 'Stopped',
  proxyError: 'Proxy action failed',
  proxyWarning: 'This exposes the desktop entry to your LAN. Access still requires the Auth token above — only enable it on a trusted network.',
  proxyLanUrls: 'Stable entry URLs (LAN)',
  proxyLocalUrl: 'Stable entry URL (local)',
  proxyNoLan: 'No LAN IPv4 address was found; use the local stable entry below for now.',
  proxyFirewallHint: 'If your phone cannot connect, make sure it is on the same network as this PC and allow inbound traffic to this port in Windows Firewall.',
  proxyNote: 'The proxy is a separate script process that only follows the dynamic port and forwards traffic; it does not change DSH authentication. Stop ends the background process and releases the port.',
  proxyLock: 'Lock: auto-start the proxy with the desktop app',
  proxyLockedHint: 'Locked: every desktop start automatically brings the proxy up on the fixed port, with no manual step. Unlock to change the port or stop the proxy.',
  proxyUnlockedHint: 'Unlocked: start the proxy manually here. Lock it to have it start automatically whenever the desktop app starts.',
  proxySaving: 'Working…',
}

export const dictionaries: Record<string, Record<string, string>> = { zh, en }

const zhRecord: Record<string, string> = zh
let active: (key: string) => string = (key) => zhRecord[key] ?? key

/** Install the live translate function bound to the NS namespace. */
export function setTranslate(fn: (key: string) => string): void {
  active = fn
}

/** Translate one UI key in the active locale. */
export function translate(key: string): string {
  return active(key)
}

/** Keys that must exist in every dictionary (checked by the locale sync test). */
export const MESSAGE_KEYS: MessageKey[] = Object.keys(zh) as MessageKey[]