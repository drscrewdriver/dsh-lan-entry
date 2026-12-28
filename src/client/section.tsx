/**
 * dsh-lan-entry — Settings section component.
 *
 * Reads GET /api/dsh-lan-entry/info from the same origin with the session
 * cookie, masks the token by default, and offers copy / reveal / refresh.
 * The component never logs the payload and never writes it to storage.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DEFAULT_FIXED_PORT, INFO_PATH, type InfoResponse, type LockState, type ProxyState } from '../shared'
import { translate } from './locales'
import { ProxyPanel } from './proxy-panel'
import { BORDER, buttonStyle, DANGER, disabledStyle, MUTED, noticeStyle, SURFACE, TEXT, valueStyle } from './styles'

export interface SectionProps {
  /** Framework-injected translator for the dsh-lan-entry namespace. */
  t?: (key: string) => string
  [key: string]: unknown
}

type CopyField = string
type CopyState = { field: CopyField; ok: boolean } | null

function asText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function asPort(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 65535 ? value : null
}

function normalizeProxy(raw: unknown): ProxyState {
  const value = (raw !== null && typeof raw === 'object' ? raw : {}) as Partial<ProxyState>
  const port = asPort(value.port)
  const running = value.running === true && port !== null
  return {
    running,
    port: running ? port : null,
    host: running && typeof value.host === 'string' && value.host !== '' ? value.host : null,
    error: typeof value.error === 'string' && value.error !== '' ? value.error : null,
  }
}

function normalizeInfo(raw: unknown): InfoResponse {
  const value = (raw !== null && typeof raw === 'object' ? raw : {}) as Partial<InfoResponse>
  const port = typeof value.port === 'number' && Number.isFinite(value.port) ? value.port : null
  const token = asText(value.token)
  const url = asText(value.url)
  const origin = asText(value.origin)
  const proxy = normalizeProxy(value.proxy)
  const lanAddresses = Array.isArray(value.lanAddresses)
    ? value.lanAddresses.filter((item): item is string => typeof item === 'string' && item !== '')
    : []
  const defaultFixedPort = asPort(value.defaultFixedPort) ?? DEFAULT_FIXED_PORT
  const lockValue = (value.lock !== null && typeof value.lock === 'object' ? value.lock : {}) as Partial<LockState>
  const lock: LockState = { locked: lockValue.locked === true, port: asPort(lockValue.port) ?? defaultFixedPort }
  if (value.available === true && port !== null && token !== null && url !== null) {
    return { available: true, port, token, url, origin, proxy, lanAddresses, defaultFixedPort, lock }
  }
  return { available: false, port: null, token: null, url: null, origin, proxy, lanAddresses, defaultFixedPort, lock }
}

async function writeClipboard(text: string): Promise<void> {
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
  if (clipboard !== undefined && typeof clipboard.writeText === 'function') {
    await clipboard.writeText(text)
    return
  }
  if (typeof document === 'undefined') throw new Error('clipboard is unavailable')
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '0'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.focus()
  area.select()
  try {
    if (typeof document.execCommand !== 'function' || !document.execCommand('copy')) {
      throw new Error('copy command was rejected')
    }
  } finally {
    area.remove()
  }
}

function Field(props: { label: string; children: ReactNode; actions?: ReactNode }): ReactNode {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: '0.82em', fontWeight: 500, color: MUTED }}>{props.label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {props.children}
        {props.actions}
      </div>
    </div>
  )
}

export function Section(props: SectionProps) {
  const tr = typeof props.t === 'function' ? props.t : translate
  const [info, setInfo] = useState<InfoResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [copy, setCopy] = useState<CopyState>(null)
  const alive = useRef(true)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(INFO_PATH, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      })
      if (!response.ok) throw new Error('HTTP ' + String(response.status))
      const payload: unknown = await response.json()
      if (alive.current) setInfo(normalizeInfo(payload))
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    alive.current = true
    void load()
    return () => {
      alive.current = false
      if (copyTimer.current !== null) clearTimeout(copyTimer.current)
    }
  }, [load])

  const copyField = useCallback(async (field: CopyField, value: string): Promise<void> => {
    try {
      await writeClipboard(value)
      if (copyTimer.current !== null) clearTimeout(copyTimer.current)
      setCopy({ field, ok: true })
      copyTimer.current = setTimeout(() => {
        setCopy(null)
        copyTimer.current = null
      }, 1500)
    } catch {
      setCopy({ field, ok: false })
    }
  }, [])

  const copyLabel = (field: CopyField): string => {
    if (copy === null || copy.field !== field) return tr('copy')
    return copy.ok ? tr('copied') : tr('copyFailed')
  }

  const available = info !== null && info.available
  const port = available ? info.port : null
  const token = available ? info.token : null
  const url = available ? info.url : null
  const ready = port !== null && token !== null && url !== null

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16, color: TEXT, lineHeight: 1.5, maxWidth: 720 }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: '1.15em', fontWeight: 600 }}>{tr('title')}</h2>
        <button
          type="button"
          onClick={() => { void load() }}
          disabled={loading}
          style={loading ? { ...buttonStyle, ...disabledStyle } : buttonStyle}
        >
          {loading ? tr('refreshing') : tr('refresh')}
        </button>
      </header>

      <p style={{ margin: 0, fontSize: '0.9em', color: MUTED }}>{tr('description')}</p>

      {error !== null && (
        <div role="alert" style={{ ...noticeStyle, borderColor: DANGER }}>
          <strong>{tr('loadError')}</strong>
          <span style={{ color: MUTED, fontSize: '0.88em' }}>{error}</span>
        </div>
      )}

      {info === null && loading && error === null && (
        <div style={{ color: MUTED, fontSize: '0.9em' }}>{tr('refreshing')}</div>
      )}

      {info !== null && !info.available && (
        <div style={noticeStyle}>
          <strong>{tr('unavailable')}</strong>
          <span style={{ color: MUTED, fontSize: '0.9em' }}>{tr('unavailableHint')}</span>
        </div>
      )}

      {info !== null && ready && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field
            label={tr('port')}
            actions={
              <button
                type="button"
                onClick={() => { void copyField('port', String(port)) }}
                style={buttonStyle}
                aria-label={tr('copy') + ' ' + tr('port')}
              >
                {copyLabel('port')}
              </button>
            }
          >
            <span style={{ ...valueStyle, fontSize: '1.4em', fontWeight: 600, flex: '0 1 auto' }}>{String(port)}</span>
          </Field>

          <Field
            label={tr('token')}
            actions={
              <>
                <button
                  type="button"
                  onClick={() => { setRevealed((value) => !value) }}
                  style={buttonStyle}
                  aria-pressed={revealed}
                >
                  {revealed ? tr('hide') : tr('show')}
                </button>
                <button
                  type="button"
                  onClick={() => { void copyField('token', token) }}
                  style={buttonStyle}
                  aria-label={tr('copy') + ' ' + tr('token')}
                >
                  {copyLabel('token')}
                </button>
              </>
            }
          >
            <span style={{ ...valueStyle, letterSpacing: revealed ? '0.02em' : '0.1em' }}>
              {revealed ? token : tr('masked')}
            </span>
          </Field>
          <p style={{ margin: '-8px 0 0', fontSize: '0.82em', color: MUTED }}>{tr('secretWarning')}</p>

          <Field
            label={tr('url')}
            actions={
              <button
                type="button"
                onClick={() => { void copyField('url', url) }}
                style={buttonStyle}
                aria-label={tr('copy') + ' ' + tr('url')}
              >
                {copyLabel('url')}
              </button>
            }
          >
            <span style={valueStyle}>{url}</span>
          </Field>

          <ProxyPanel
            info={info}
            tr={tr}
            copyField={(field, value) => { void copyField(field, value) }}
            copyLabel={copyLabel}
            onRefresh={load}
          />
        </div>
      )}

      <p style={{ margin: 0, fontSize: '0.82em', color: MUTED }}>{tr('onlyDisplayNote')}</p>
    </section>
  )
}