// src/components/NpsPrompt.jsx — NPS automático (auditoría 360, PRD-5).
// Aparece una vez por cuenta, al día 14 desde el alta o a los 10 movimientos
// (utils/npsPrompt.js). La respuesta va a send-feedback (kind 'nps'): puntaje,
// comentario opcional y el motivo del disparo; nunca montos.
// Reseña de la tienda (C-11, 17-dic-2026): ya NO depende del puntaje. Se pide
// por uso (useStoreReviewByUsage, utils/storeReviewTrigger.js), por su cuenta y
// con su propio turno de hoja automática ('review', core/autoSheet.js).
import { useEffect, useRef, useState } from 'react'
import Sheet from './ui/Sheet.jsx'
import { useT } from '../i18n/useT.js'
import { useApp } from '../context/AppContext.jsx'
import { getSession } from '../core/auth.js'
import { sendFeedback } from '../core/feedback.js'
import Turnstile from './Turnstile.jsx'
import { getLicensePlan } from '../utils/licenseValidator.js'
import { npsTrigger, closeNps } from '../utils/npsPrompt.js'
import { logClientError, logRejection } from '../utils/errorLog.js'
import config from '../config.js'
import { useProTrial, dueTrialNotice } from '../core/proTrial.js'
import { claimAutoSheet, lowPriorityDelay } from '../core/autoSheet.js'
import { reviewTrigger, reviewAsked } from '../utils/storeReviewTrigger.js'
import { recordUseDay } from '../utils/useDays.js'
import { canShowWebCheckout, canShowProMarketing } from '../native/storePolicy.js'
import { isNativeApp } from '../native/platform.js'

const SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const SHOW_DELAY_MS = 4000

// Reseña de la tienda por uso: solo en la app de tienda, al día 20 o a los 30
// movimientos, una vez por cuenta y sin ninguna pregunta antes (C-11). Carga
// diferida de native/storeReview.js porque trae @capacitor/core.
function useStoreReviewByUsage({ createdAt, movements, loading, isDemo, useDays }) {
  useEffect(() => {
    if (loading || isDemo || !isNativeApp()) return
    let store = null
    try { store = localStorage } catch { /* sin almacenamiento: no se pide */ return }
    if (!reviewTrigger({ createdAt, movements, native: true, asked: reviewAsked(store), useDays })) return
    const id = setTimeout(() => {
      if (!claimAutoSheet('review')) return
      import('../native/storeReview.js').then(m => m.maybeAskStoreReview()).catch(logRejection('NpsPrompt:storeReview'))
    }, Math.max(SHOW_DELAY_MS, lowPriorityDelay('review')))
    return () => clearTimeout(id)
  }, [loading, isDemo, createdAt, movements, useDays])
}

export default function NpsPrompt({ createdAt }) {
  const { t, lang } = useT()
  // SEG-1: send-feedback verifica Turnstile (sin site key no hay widget ni token).
  const captcha = useRef(null)
  const { expenses = [], incomes = [], settings, loading } = useApp()
  const [trigger, setTrigger] = useState(null)
  const [score, setScore] = useState(null)
  const [comment, setComment] = useState('')
  const [state, setState] = useState('idle') // idle | sending | sent | error
  const firstRef = useRef(null)
  const movements = expenses.length + incomes.length
  // Días de uso en este dispositivo: se anotan al abrir y al volver a la app.
  const [useDays, setUseDays] = useState(() => recordUseDay())
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') setUseDays(recordUseDay()) }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])
  // I3: una hoja a la vez. Mientras haya un aviso de la prueba de Pro pendiente
  // (ProTrialNotices), la encuesta espera.
  const trialPending = !!dueTrialNotice(useProTrial(), { web: canShowWebCheckout() && canShowProMarketing() })
  useStoreReviewByUsage({ createdAt, movements, loading, isDemo: !!settings?.isDemo, useDays })

  useEffect(() => {
    if (loading || trigger || settings?.isDemo || trialPending) return
    const why = npsTrigger({ createdAt, movements, useDays })
    if (!why) return
    // Una hoja automática por sesión (core/autoSheet.js): si ya salió otra, la
    // encuesta espera a la próxima sesión.
    const id = setTimeout(() => { if (claimAutoSheet('nps')) setTrigger(why) }, SHOW_DELAY_MS)
    return () => clearTimeout(id)
  }, [loading, createdAt, movements, trigger, settings?.isDemo, trialPending, useDays])

  function dismiss() {
    closeNps(state === 'sent' ? 'answered' : 'dismissed', trigger)
    setTrigger('closed')
  }

  async function submit(e) {
    e.preventDefault()
    if (score == null || state === 'sending') return
    setState('sending')
    const session = await getSession()
    const turnstileToken = await captcha.current?.getToken()
    const r = await sendFeedback({
      kind: 'nps', accessToken: session?.access_token, nps: score, message: comment.trim(), turnstileToken,
      meta: { version: config.app?.version || '', lang, country: settings?.country || '', plan: getLicensePlan(), trigger },
    })
    captcha.current?.reset()
    if (r.ok || r.error === 'already_answered') {
      closeNps('answered', trigger)
      setState('sent')
      return
    }
    logClientError({ type: 'nps', message: `nps send failed: ${r.error}` })
    setState('error')
  }

  if (!trigger || trigger === 'closed') return null
  if (trialPending && state === 'idle') return null
  const label = { display: 'block', fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)', marginBottom: 6 }
  return (
    <Sheet open onClose={dismiss} ariaLabel={t('nps.title')} maxWidth={480} initialFocusRef={firstRef}>
      <h2 style={{ margin: '0 0 6px', fontFamily: 'var(--display)', fontSize: 'var(--t-title)', lineHeight: 'var(--t-title-lh)', fontWeight: 700, color: 'var(--tx)' }}>{t('nps.title')}</h2>
      {state === 'sent' ? (
        <>
          <p role="status" style={{ fontSize: 'var(--t-body)', color: 'var(--tm)', lineHeight: 1.55, margin: '0 0 16px' }}>{t('nps.thanks')}</p>
          <button type="button" className="fos-btn-primary" onClick={dismiss} style={{ width: '100%' }}>{t('nps.close')}</button>
        </>
      ) : (
        <form onSubmit={submit}>
          <fieldset style={{ border: 'none', padding: 0, margin: '0 0 14px' }}>
            <legend style={{ ...label, padding: 0, fontSize: 'var(--t-body)', lineHeight: 1.5 }}>{t('nps.question')}</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4 }}>
              {SCORES.map((n) => (
                <button
                  key={n} ref={n === 0 ? firstRef : undefined} type="button" className="fos-chip" aria-pressed={score === n}
                  onClick={() => setScore(score === n ? null : n)}
                  style={{ minWidth: 0, minHeight: 44, padding: 0, justifyContent: 'center' }}
                >{n}</button>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-footnote)', color: 'var(--th)', marginTop: 4 }}>
              <span>{t('feedback.npsLow')}</span><span>{t('feedback.npsHigh')}</span>
            </div>
          </fieldset>
          <label htmlFor="nps-comment" style={label}>{t('nps.commentLabel')}</label>
          <textarea
            id="nps-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={2000}
            style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', fontSize: 'var(--t-callout)', fontFamily: 'var(--sans)', border: 0, borderRadius: 8, background: 'var(--bg)', color: 'var(--tx)', resize: 'vertical', marginBottom: 14 }}
          />
          <Turnstile ref={captcha} action="nps" errorText={t('authGate.errorCaptcha')} />
          {state === 'error' && <p role="alert" style={{ fontSize: 'var(--t-subhead)', color: 'var(--red)', margin: '0 0 12px' }}>{t('nps.error')}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button type="button" className="fos-btn-secondary" onClick={dismiss}>{t('nps.later')}</button>
            <button type="submit" className="fos-btn-primary" disabled={score == null || state === 'sending'}>
              {state === 'sending' ? t('nps.sending') : t('nps.send')}
            </button>
          </div>
          <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', margin: '10px 0 0', lineHeight: 1.5 }}>{t('nps.privacy')}</p>
        </form>
      )}
    </Sheet>
  )
}
