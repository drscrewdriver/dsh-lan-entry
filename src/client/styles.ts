/** Shared inline styles for the dsh-lan-entry settings section. */
import type { CSSProperties } from 'react'

export const TEXT = 'var(--dsw-color-text, inherit)'
export const MUTED = 'var(--dsw-color-muted, #6b7280)'
export const BORDER = 'var(--dsw-color-border, rgba(127, 127, 127, 0.3))'
export const SURFACE = 'var(--dsw-color-surface, rgba(127, 127, 127, 0.06))'
export const DANGER = 'var(--dsw-color-danger, #dc2626)'
export const SUCCESS = 'var(--dsw-color-success, #15803d)'
export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace'

export const buttonStyle: CSSProperties = {
  padding: '3px 10px',
  borderRadius: 6,
  border: '1px solid ' + BORDER,
  background: 'transparent',
  color: TEXT,
  cursor: 'pointer',
  fontSize: '0.84em',
  fontFamily: 'inherit',
  lineHeight: 1.6,
  whiteSpace: 'nowrap',
}
export const disabledStyle: CSSProperties = { opacity: 0.55, cursor: 'default' }
export const noticeStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid ' + BORDER,
  background: SURFACE,
}
export const valueStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: '0.95em',
  padding: '5px 10px',
  borderRadius: 8,
  border: '1px solid ' + BORDER,
  background: SURFACE,
  wordBreak: 'break-all',
  flex: '1 1 220px',
  minWidth: 0,
  boxSizing: 'border-box',
}
export const inputStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: '0.95em',
  padding: '3px 8px',
  borderRadius: 6,
  border: '1px solid ' + BORDER,
  background: SURFACE,
  color: TEXT,
  width: 96,
  boxSizing: 'border-box',
}
