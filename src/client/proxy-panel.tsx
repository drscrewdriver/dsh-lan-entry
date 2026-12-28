/**
 * dsh-lan-entry — optional fixed-port reverse proxy panel.
 *
 * Renders inside the "LAN entry" settings section once the dynamic entry is
 * known. Starting / stopping posts to the authenticated same-origin routes;
 * every POST is explicit user action and the proxy stays off until then.
 */
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { PROXY_LOCK_PATH, PROXY_START_PATH, PROXY_STOP_PATH, type InfoResponse } from '../shared'
import {
  BORDER, buttonStyle, DANGER, disabledStyle, inputStyle, MUTED, noticeStyle, SUCCESS, TEXT, valueStyle,
} from './styles'

export interface ProxyPanelProps {
  info: InfoResponse
  tr: (key: string) => string
  copyField: (field: string, value: string) => void
  copyLabel: (field: string) => string
  onRefresh: () => Promise<void>
}

type Busy = 'start' | 'stop' | 'lock' | null

interface ActionPayload {
  ok?: boolean
  error?: { code?: string; message?: string }
}

function UrlRow(props: { url: string; copyText: string; onCopy: () => void }): ReactNode {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ ...valueStyle, flex: '1 1 auto' }}>{props.url}</span>
      <button type="button" onClick={props.onCopy} style={buttonStyle}>
        {props.copyText}
      </button>
    </div>
  )
}

export function ProxyPanel(props: ProxyPanelProps): ReactNode {
  const { info, tr } = props
  const proxy = info.proxy
  const running = proxy.running && proxy.port !== null
  const locked = info.lock.locked
  const [portText, setPortText] = useState(String(proxy.port ?? info.lock.port ?? info.defaultFixedPort))
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (proxy.running && proxy.port !== null) setPortText(String(proxy.port))
  }, [proxy.running, proxy.port])

  async function post(path: string, body: unknown, kind: Busy): Promise<void> {
    setBusy(kind)
    setError(null)
    try {
      const response = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = await response.json().catch(() => null) as ActionPayload | null
      if (!response.ok || payload?.ok !== true) {
        throw new Error(payload?.error?.message ?? ('HTTP ' + String(response.status)))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(null)
      // Always re-read: a failed locked start still persisted the lock and
      // needs to be reflected in the checkbox and status text.
      try { await props.onRefresh() } catch { /* the section surfaces load errors */ }
    }
  }

  async function toggleLock(next: boolean): Promise<void> {
    if (next) await post(PROXY_LOCK_PATH, { locked: true, port: Number(portText) }, 'lock')
    else await post(PROXY_LOCK_PATH, { locked: false }, 'lock')
  }

  const fixedPort = running ? proxy.port : null
  const token = info.token ?? ''
  const lanUrls = fixedPort !== null
    ? info.lanAddresses.map((ip) => ({ field: 'proxy-lan-' + ip, url: 'http://' + ip + ':' + String(fixedPort) + '/?token=' + token }))
    : []
  const localUrl = fixedPort !== null
    ? 'http://127.0.0.1:' + String(fixedPort) + '/?token=' + token
    : null
  const shownError = error ?? proxy.error
  const busyNow = busy !== null

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 14, borderTop: '1px solid ' + BORDER }}>
      <h3 style={{ margin: 0, fontSize: '1em', fontWeight: 600 }}>{tr('proxyTitle')}</h3>
      <p style={{ margin: 0, fontSize: '0.88em', color: MUTED }}>{tr('proxyDescription')}</p>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86em', color: TEXT, cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={locked}
          disabled={busyNow}
          onChange={(event) => { void toggleLock(event.target.checked) }}
          aria-label={tr('proxyLock')}
        />
        <span style={{ fontWeight: 500 }}>{busy === 'lock' ? tr('proxySaving') : tr('proxyLock')}</span>
      </label>
      <p style={{ margin: '-4px 0 0', fontSize: '0.82em', color: MUTED }}>
        {locked ? tr('proxyLockedHint') : tr('proxyUnlockedHint')}
      </p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.86em', color: MUTED }}>
          {tr('proxyPort')}
          <input
            type="number"
            min={1}
            max={65535}
            step={1}
            value={portText}
            disabled={running || busyNow || locked}
            onChange={(event) => { setPortText(event.target.value) }}
            style={inputStyle}
            aria-label={tr('proxyPort')}
          />
        </label>
        {running ? (
          <button
            type="button"
            onClick={() => { void post(PROXY_STOP_PATH, {}, 'stop') }}
            disabled={busyNow || locked}
            title={locked ? tr('proxyLockedHint') : undefined}
            style={busyNow || locked ? { ...buttonStyle, ...disabledStyle } : buttonStyle}
          >
            {busy === 'stop' ? tr('proxyStopping') : tr('proxyStop')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => { void post(PROXY_START_PATH, { port: Number(portText) }, 'start') }}
            disabled={busyNow}
            style={busyNow ? { ...buttonStyle, ...disabledStyle } : buttonStyle}
          >
            {busy === 'start' ? tr('proxyStarting') : tr('proxyStart')}
          </button>
        )}
        <span style={{ fontSize: '0.86em', color: running ? SUCCESS : MUTED }}>
          {running
            ? tr('proxyRunning') + ' · ' + (proxy.host ?? '0.0.0.0') + ':' + String(proxy.port)
            : tr('proxyStopped')}
        </span>
      </div>

      {shownError !== null && (
        <div role="alert" style={{ ...noticeStyle, borderColor: DANGER }}>
          <strong>{tr('proxyError')}</strong>
          <span style={{ fontSize: '0.88em', color: MUTED }}>{shownError}</span>
        </div>
      )}

      {running && fixedPort !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ margin: 0, fontSize: '0.86em', color: MUTED }}>{tr('proxyWarning')}</p>
          {lanUrls.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: '0.82em', fontWeight: 500, color: MUTED }}>{tr('proxyLanUrls')}</div>
              {lanUrls.map((item) => (
                <UrlRow
                  key={item.field}
                  url={item.url}
                  copyText={props.copyLabel(item.field)}
                  onCopy={() => { props.copyField(item.field, item.url) }}
                />
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.86em', color: MUTED }}>{tr('proxyNoLan')}</p>
          )}
          {localUrl !== null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: '0.82em', fontWeight: 500, color: MUTED }}>{tr('proxyLocalUrl')}</div>
              <UrlRow
                url={localUrl}
                copyText={props.copyLabel('proxy-local')}
                onCopy={() => { props.copyField('proxy-local', localUrl) }}
              />
            </div>
          )}
          <p style={{ margin: 0, fontSize: '0.82em', color: MUTED }}>{tr('proxyFirewallHint')}</p>
        </div>
      )}

      <p style={{ margin: 0, fontSize: '0.8em', color: MUTED }}>{tr('proxyNote')}</p>
    </section>
  )
}