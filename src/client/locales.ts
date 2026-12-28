/** UI dictionaries for the dsh-lan-entry settings section. */
export const NS = 'dsh-lan-entry'

export const zh = {
  title: '局域网接入',
  description: '这里显示当前桌面宿主的网页入口。桌面端只监听 127.0.0.1；手机或局域网访问需自行用 SSH 隧道 / 代理转发后，使用下面的端口与 token。',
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
  onlyDisplayNote: '本插件仅显示入口信息：不修改监听地址，不做端口转发，也不会自动暴露网络。',
  secretWarning: 'token 相当于登录凭据，请勿分享给不信任的人。',
  masked: '••••••••••••',
} as const

export type MessageKey = keyof typeof zh

export const en: Record<MessageKey, string> = {
  title: 'LAN entry',
  description: "This page shows the current desktop host's web entry. The desktop host listens only on 127.0.0.1; to reach it from a phone or your LAN, forward it yourself (SSH tunnel or proxy) and use the port and token below.",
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
  onlyDisplayNote: 'This plugin only displays the entry info. It does not change the listen address, forward ports, or expose anything to the network.',
  secretWarning: 'The token is a login credential — do not share it with anyone you do not trust.',
  masked: '••••••••••••',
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
