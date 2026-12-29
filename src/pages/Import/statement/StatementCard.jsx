// src/pages/Import/statement/StatementCard.jsx — "Resumen de la tarjeta (PDF o
// captura)" en Importar (benchmark 18-dic-2026, LatAm P10; Fase 3, 3.4).
//
// PDF con texto: web y apps (pdfjs en el dispositivo). Captura o foto: solo en
// la app, con MoyiqNative.recognizeText (native/ocr.js); en la web o en una app
// anterior se ofrece solo el PDF y se dice por qué. También recibe la imagen
// compartida a moyiq ("Leer movimientos de esta imagen", utils/statementIntake.js).
// Nada sale del dispositivo; lo leído va al paso "Revisar" de siempre.
//
// Pro para 2027: con config.features.statementImportProOnly encendido, Starter
// ve qué hace y la oferta de Pro (ProGate). Hoy está apagado (cobro en pausa).
import { useEffect, useRef, useState } from 'react'
import SignalIcon from '../../../components/icons/SignalIcon.jsx'
import ProGate from '../../../components/ui/ProGate.jsx'
import { useT } from '../../../i18n/useT.js'
import { usePlan } from '../../../hooks/usePlan.js'
import { isNativeApp } from '../../../native/platform.js'
import { recognizeAvailable } from '../../../native/ocr.js'
import { STATEMENT_IMAGE_EVENT, takeStatementImage } from '../../../utils/statementIntake.js'
import { logClientError } from '../../../utils/errorLog.js'
import { statementLocked } from './access.js'

const KNOWN = new Set(['pdfPassword', 'pdfPasswordWrong', 'stmtScanned', 'stmtNoText', 'stmtEmpty',
  'UNIMPLEMENTED', 'TIMEOUT', 'not_found', 'unreadable', 'no_text', 'INVALID_ARGUMENT', 'unavailable'])

const st = {
  card: { background: 'var(--sur)', border: 0, borderRadius: 'var(--rl)', padding: 20, marginBottom: 16, boxShadow: 'var(--sh-1)' },
  title: { fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)', marginBottom: 6 },
  text: { fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.5 },
  btn: { padding: '9px 18px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 'var(--t-subhead)', fontWeight: 600, minHeight: 44 },
  primary: { background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)' },
  secondary: { background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)', color: 'var(--tx)' },
  field: { width: '100%', background: 'var(--sur2)', border: '.5px solid var(--brd2)', borderRadius: 6, padding: '9px 10px', color: 'var(--tx)', fontSize: 'var(--t-subhead)', fontFamily: 'var(--sans)', minHeight: 44 },
  privacy: { display: 'flex', alignItems: 'flex-start', gap: 8, background: 'var(--accent-bg)', borderRadius: 8, padding: '10px 12px', marginTop: 12, fontSize: 'var(--t-footnote)', color: 'var(--accent)', fontFamily: 'var(--sans)', lineHeight: 1.5 },
  error: { background: 'rgba(245,166,35,.1)', borderRadius: 8, padding: '10px 14px', fontSize: 'var(--t-footnote)', color: 'var(--amb)', fontFamily: 'var(--sans)', marginTop: 12 },
}

const baseName = (ref) => String(ref || '').split(/[/\\]/).pop().split('?')[0] || 'image'

export default function StatementCard({ onParsed, isDemo = false, locale = '' }) {
  const { t } = useT()
  const { isPro } = usePlan()
  const locked = statementLocked({ isPro, isDemo })
  const native = isNativeApp()
  const canImage = native && recognizeAvailable()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [showGate, setShowGate] = useState(false)
  const [pdf, setPdf] = useState(null)          // PDF con contraseña, a la espera
  const [password, setPassword] = useState('')
  const pdfInput = useRef(null)
  const imageInput = useRef(null)
  const onParsedRef = useRef(onParsed)
  onParsedRef.current = onParsed

  async function run(read, name) {
    setBusy(true); setError(null)
    try {
      const result = await read()
      setPdf(null); setPassword('')
      await onParsedRef.current?.(result, name)
    } catch (err) {
      const code = String(err?.code || '')
      if (!KNOWN.has(code)) logClientError({ type: 'swallowed', message: String(err?.message || err), source: 'import.statement' })
      setError(KNOWN.has(code) ? code : 'generic')
      if (code !== 'pdfPassword' && code !== 'pdfPasswordWrong') { setPdf(null); setPassword('') }
    } finally {
      setBusy(false)
    }
  }

  const readPdf = (file, pwd) => run(async () => {
    const { readStatementPdf } = await import('./statementImport.js')
    try {
      return await readStatementPdf(file, { password: pwd, locale })
    } catch (err) {
      if (String(err?.code || '').startsWith('pdfPassword')) setPdf(file)
      throw err
    }
  }, file.name)

  const readImage = (opts, name) => run(async () => {
    const { readStatementImage } = await import('./statementImport.js')
    return readStatementImage({ ...opts, locale })
  }, name)

  // Imagen compartida a moyiq → "Leer movimientos de esta imagen".
  const lockedRef = useRef(locked)
  lockedRef.current = locked
  const readImageRef = useRef(readImage)
  readImageRef.current = readImage
  useEffect(() => {
    const take = () => {
      const ref = takeStatementImage()
      if (!ref) return
      if (lockedRef.current) { setShowGate(true); return }
      readImageRef.current({ path: ref }, baseName(ref))
    }
    take()
    window.addEventListener(STATEMENT_IMAGE_EVENT, take)
    return () => window.removeEventListener(STATEMENT_IMAGE_EVENT, take)
  }, [])

  const pick = (input) => {
    if (locked) { setShowGate(true); return }
    input.current?.click()
  }

  return (
    <div style={st.card} data-tour="imp-statement">
      <div style={st.title}>{t('stmt.title')}</div>
      <p style={st.text}>{t('stmt.sub')}</p>

      {busy ? (
        <div role="status" style={{ ...st.text, marginTop: 12 }}>{t('stmt.reading')}</div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
          <button type="button" style={{ ...st.btn, ...st.primary }} onClick={() => pick(pdfInput)}>{t('stmt.pickPdf')}</button>
          {canImage && <button type="button" style={{ ...st.btn, ...st.secondary }} onClick={() => pick(imageInput)}>{t('stmt.pickImage')}</button>}
        </div>
      )}
      {!canImage && <p style={{ ...st.text, marginTop: 8 }}>{t(native ? 'stmt.imageUpdate' : 'stmt.imageWeb')}</p>}

      <input ref={pdfInput} type="file" accept=".pdf,application/pdf" aria-hidden="true" tabIndex={-1} style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) readPdf(f) }} />
      {canImage && (
        <input ref={imageInput} type="file" accept="image/*" aria-hidden="true" tabIndex={-1} style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) readImage({ file: f }, f.name) }} />
      )}

      {error && <div role="alert" style={st.error}>{t(`stmt.err.${error}`)}</div>}

      {pdf && !busy && (
        <form style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); if (password) readPdf(pdf, password) }}>
          <label style={{ display: 'block', fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 4 }}>
            {t('stmt.password.label')}
            <input type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} style={{ ...st.field, marginTop: 4 }} />
          </label>
          <p style={{ ...st.text, marginTop: 6 }}>{t('stmt.password.hint')}</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="submit" disabled={!password} style={{ ...st.btn, ...st.primary }}>{t('stmt.password.open')}</button>
            <button type="button" style={{ ...st.btn, ...st.secondary }} onClick={() => { setPdf(null); setPassword(''); setError(null) }}>{t('stmt.password.cancel')}</button>
          </div>
        </form>
      )}

      <div style={st.privacy}>
        <SignalIcon kind="lock" size={13} />
        <span>{t('stmt.privacy')}</span>
      </div>

      {locked && showGate && <ProGate featureKey="stmt.pro.feature" preview={false}>{null}</ProGate>}
    </div>
  )
}
