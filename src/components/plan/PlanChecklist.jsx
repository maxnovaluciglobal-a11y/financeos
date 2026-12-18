// src/components/plan/PlanChecklist.jsx — «Completa tu plan · n de 5» en el
// Inicio (1.3, 18-dic-2026). Reemplaza a «Primeros pasos»: el ingreso y el primer
// gasto ya se piden en el onboarding; acá queda lo demás (pago fijo, presupuesto,
// meta, período del mes y avisos, o la cuenta como respaldo si se usa sin cuenta).
// Cada paso abre su pantalla y se marca solo con los datos reales
// (planChecklist.js). Quién la ve: las mismas reglas de Primeros pasos
// (pages/Dashboard/firstSteps.js, mismas claves locales): cuenta nueva, 30 días,
// nunca en el demo, «Ocultar» por dispositivo y desaparece al completarla.
// Devuelve { visible, progress, ... } (como el useFirstSteps() retirado): el Inicio la usa
// también para callar avisos repetidos (respaldo, checklist de Pro).
import { Suspense, useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, X } from 'lucide-react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { isSyncEnabled, syncAvailable } from '../../core/sync.js'
import { pushSupported, isPushEnabled, pushServerReady } from '../../core/push.js'
import { pushOfferable } from '../../core/pushAsk.js'
import { hasProEntitlement } from '../../utils/licenseValidator.js'
import { requestPushPermission } from '../../core/pushPrimer.js'
import { localAlertsSupported, requestLocalAlerts } from '../../core/localAlerts/primer.js'
import { isNativeApp } from '../../native/platform.js'
import { isGuestActive, leaveGuestForSignup } from '../../core/guestMode.js'
import { focusAfter } from '../../utils/focusAfter.js'
import { requestSettingsSub } from '../../pages/Settings/settingsIndex.js'
import { firstStepsVisible, nextFirstStepsState, readFirstStepsState, FIRST_STEPS_HIDDEN_KEY, FIRST_STEPS_STATE_KEY } from '../../pages/Dashboard/firstSteps.js'
import { planProgress, readPeriodSeen, markPeriodSeen } from './planChecklist.js'
import { PlanStringsGate } from './strings.js'
import { trackEvent } from '../../core/productEvents.js'
import s from './planChecklist.module.css'

const readHidden = () => { try { return localStorage.getItem(FIRST_STEPS_HIDDEN_KEY) === '1' } catch { return false } }
const readState = () => { try { return readFirstStepsState(localStorage.getItem(FIRST_STEPS_STATE_KEY)) } catch { return readFirstStepsState(null) } }

export function usePlanChecklist() {
  const ctx = useApp() || {}
  const settings = ctx.settings || {}
  const [hidden, setHidden] = useState(readHidden)
  const [stored, setStored] = useState(readState)
  const [periodSeen, setPeriodSeen] = useState(() => readPeriodSeen())
  const [pushTick, setPushTick] = useState(0)
  // Al completar la lista con la app abierta se muestra el cierre hasta cerrarlo.
  const [justDone, setJustDone] = useState(false)
  const guest = isGuestActive()
  // App de tienda con el plugin de avisos locales (core/localAlerts/).
  const local = localAlertsSupported() && !settings.isDemo && !guest
  const [localPerm, setLocalPerm] = useState('loading')
  useEffect(() => {
    if (!local) return undefined
    let alive = true
    import('../../core/localAlerts/native.js').then(n => n.localPermission())
      .then(p => { if (alive) setLocalPerm(p) }, () => { if (alive) setLocalPerm('unsupported') })
    return () => { alive = false }
  }, [local, pushTick])
  const blocked = typeof Notification !== 'undefined' && Notification.permission === 'denied'
  const localOffered = local && localPerm !== 'denied' && localPerm !== 'unsupported'
  const webOffered = !guest && pushOfferable({ supported: pushSupported() && !blocked, canSave: pushServerReady(), isDemo: !!settings.isDemo, native: isNativeApp() })
  const pushOffered = webOffered || localOffered
  const alertsOn = webOffered ? isPushEnabled() : localOffered && localPerm === 'granted'
  const data = { incomes: ctx.incomes, expenses: ctx.expenses, budgets: ctx.budgets, recurring: ctx.recurring, lastBackupAt: settings.lastBackupAt }
  const progress = planProgress({
    budgets: ctx.budgets, goals: ctx.goals, recurring: ctx.recurring, settings, periodSeen,
    guest, pushOffered, pushOn: pushOffered && alertsOn,
    lastBackupAt: settings.lastBackupAt, syncOn: isSyncEnabled() && syncAvailable(),
  })
  // Mientras los datos cargan no se decide nada (una cuenta vieja parecería nueva).
  const state = ctx.loading ? stored : nextFirstStepsState(stored, data, progress)
  useEffect(() => {
    if (state.since === stored.since && state.done === stored.done) return
    try { localStorage.setItem(FIRST_STEPS_STATE_KEY, JSON.stringify(state)) } catch { /* sin almacenamiento: se recalcula de los datos */ }
    setStored(state)
    if (state.done && !stored.done && !settings.isDemo) { trackEvent('first_steps_done'); if (stored.since) setJustDone(true) }
  }, [state.since, state.done]) // eslint-disable-line react-hooks/exhaustive-deps
  const visible = !ctx.loading && firstStepsVisible(progress, { isDemo: !!settings.isDemo, hidden, state })
  const hide = () => { try { localStorage.setItem(FIRST_STEPS_HIDDEN_KEY, '1') } catch { /* se oculta en esta sesión */ } setHidden(true) }
  const seePeriod = () => { markPeriodSeen(); setPeriodSeen(true) }
  return {
    ctx, settings, progress, visible, hide, seePeriod, localAlerts: localOffered,
    refreshPush: () => setPushTick(n => n + 1),
    justDone: justDone && progress.complete && !settings.isDemo, closeDone: () => setJustDone(false),
  }
}

// `steps`: lo que devuelve usePlanChecklist() en el Inicio (un solo cálculo).
export default function PlanChecklist(props) {
  if (!props.setPage) return null
  if (props.steps?.justDone) return <Suspense fallback={null}><PlanStringsGate><PlanDone {...props} /></PlanStringsGate></Suspense>
  if (!props.steps?.visible) return null
  return <Suspense fallback={null}><PlanStringsGate><PlanCard {...props} /></PlanStringsGate></Suspense>
}

function PlanCard({ setPage, steps }) {
  const { t } = useT()
  const [busy, setBusy] = useState(null)
  const { ctx, settings, progress, hide, refreshPush, localAlerts, seePeriod } = steps

  async function backupNow() {
    setBusy('backup')
    try {
      if (await ctx.exportData?.() === 'cancelled') return
      await ctx.updateSettings?.({ ...settings, lastBackupAt: new Date().toISOString() })
    } catch {
      // Si la descarga falla, el respaldo completo (con restaurar) vive en Ajustes.
      requestSettingsSub('data')
      setPage('settings')
    } finally { setBusy(null) }
  }
  async function alertsNow() {
    setBusy('alerts')
    try {
      const r = localAlerts ? await requestLocalAlerts({ source: 'steps' }) : await requestPushPermission({ source: 'steps' })
      if (r?.ok) ctx.showToast?.(t('pushAsk.enabled'))
      else if (r?.error === 'permission_denied') ctx.showToast?.(t(localAlerts ? 'setup.alerts.localDenied' : 'settings.push.permissionDenied'), 'error')
      else if (r?.error && r.error !== 'dismissed') ctx.showToast?.(t('settings.push.genericError'), 'error')
    } finally { setBusy(null); refreshPush?.() }
  }

  const RUN = {
    fixed: () => setPage('recurring'),
    budget: () => setPage('budgets'),
    goal: () => setPage('goals'),
    // Ajustes › Moneda e idioma, donde vive «Período de tus cifras».
    period: () => { seePeriod(); requestSettingsSub('currency'); setPage('settings') },
    alerts: alertsNow,
    backup: backupNow,
    account: () => leaveGuestForSignup(),
  }
  const pct = Math.round((progress.done / progress.total) * 100)
  const cardRef = useRef(null)
  function hideCard() {
    focusAfter(cardRef.current)
    hide()
  }
  const descKey = (id) => {
    if (id !== 'alerts') return `setup.${id}.desc`
    if (localAlerts) return 'setup.alerts.localDesc'
    return hasProEntitlement() ? 'setup.alerts.desc' : 'setup.alerts.descStarter'
  }

  return (
    <section className={s.card} ref={cardRef} aria-labelledby="plan-checklist-title" data-tour="first-steps-card">
      <div className={s.head}>
        <h2 id="plan-checklist-title" className={s.title}>
          {t('setup.title')}<span className={s.dot} aria-hidden="true"> · </span>
          <span className={`num ${s.count}`}>{t('setup.count', { n: progress.done, total: progress.total })}</span>
        </h2>
        <button type="button" className={s.hide} onClick={hideCard} aria-label={t('setup.hide')}>
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}
        aria-valuetext={t('setup.count', { n: progress.done, total: progress.total })} aria-label={t('setup.title')}>
        <span className={s.fill} style={{ width: `${pct}%` }} />
      </div>

      <ol className={s.list}>
        {progress.steps.map((st, i) => {
          const label = t(`setup.${st.id}.title`)
          if (st.done) {
            return (
              <li key={st.id} className={`${s.row} ${s.rowDone}`}>
                <span className={s.markDone} aria-hidden="true"><Check size={14} strokeWidth={2.4} /></span>
                <span className={s.rowText}><span className="sr-only">{t('setup.done')}: </span>{label}</span>
              </li>
            )
          }
          if (st.id === progress.nextId) {
            return (
              <li key={st.id} className={`${s.row} ${s.rowNext}`}>
                <span className={s.markNext} aria-hidden="true">{i + 1}</span>
                <div className={s.nextBody}>
                  <span className={s.rowText}>{label}</span>
                  <span className={s.desc}>{t(descKey(st.id))}</span>
                  <button type="button" className={`fos-btn-primary ${s.cta}`} onClick={busy ? undefined : RUN[st.id]}
                    aria-disabled={busy === st.id || undefined} aria-busy={busy === st.id || undefined}>
                    {t(`setup.${st.id}.cta`)}
                  </button>
                </div>
              </li>
            )
          }
          return (
            <li key={st.id} className={s.row}>
              <button type="button" className={s.rowBtn} onClick={RUN[st.id]} disabled={busy === st.id}>
                <span className={s.mark} aria-hidden="true">{i + 1}</span>
                <span className={s.rowText}>{label}</span>
                <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" className={s.chev} />
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// Cierre: lo hecho y el siguiente paso (Señales del mes). Sin confeti.
function PlanDone({ setPage, steps }) {
  const { t } = useT()
  const { progress, closeDone } = steps
  return (
    <section className={s.card} aria-labelledby="plan-done-title" role="status">
      <div className={s.head}>
        <h2 id="plan-done-title" className={s.title}>
          {t('setup.complete.title')}<span className={s.dot} aria-hidden="true"> · </span>
          <span className={`num ${s.count}`}>{t('setup.count', { n: progress.total, total: progress.total })}</span>
        </h2>
        <button type="button" className={s.hide} onClick={closeDone} aria-label={t('setup.complete.close')}>
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div className={s.bar} aria-hidden="true"><span className={s.fill} style={{ width: '100%' }} /></div>
      <p className={s.desc} style={{ margin: '12px 0' }}>{t('setup.complete.body')}</p>
      <button type="button" className={`fos-btn-primary ${s.cta}`} onClick={() => { closeDone(); setPage('coach') }}>
        {t('setup.complete.cta')}
      </button>
    </section>
  )
}
