// src/components/Onboarding.jsx
// Onboarding de 3 pasos (T07, oct-2026; antes eran 9):
//   0 · ¿Dónde llevas tus finanzas?  país (+ moneda e idioma plegados) y una pregunta
//   1 · Registra tu primer movimiento (QuickAddForm embebido, o importar / saltar)
//   2 · Tu IQ Score con lo que haya, y el factor más bajo como siguiente paso
// Lo que se dejó de preguntar usa defaults: uso 'personal', meta de ahorro de
// config/DB (25 %). La plantilla sale de UNA pregunta del paso 0, "¿Trabajas
// por tu cuenta?" (09-oct-2026; antes dependía del país): No/sin responder →
// 'personal', Sí → 'freelancer' sumada a la personal (data/templates.js). Goals y Budgets
// deberían pedir lo suyo la primera vez que se entra (pendiente aparte).
// Primer uso más corto (C-22/C-06/C-23/C-24, 17-dic-2026): el paso 0 pide solo
// el país y «¿Trabajas por tu cuenta?». Moneda e idioma ya vienen sugeridos y se
// cambian en «Cambiar moneda o idioma» (plegado; idiomas con su nombre propio).
// Propiedades salió del onboarding (es de Pro): se enciende en Ajustes › Funciones.
// Sin región en el navegador no se preselecciona ningún país (antes, Chile).
// Paso 3 (18-dic-2026, decisiones de Walter):
//  - C-26: hasta tener 1 ingreso y 3 gastos, el IQ Score no muestra número ni
//    estado: «Tu IQ Score aparece con más datos» y qué falta (utils/iqReady.js).
//  - C-09: la oferta de la prueba de Pro es el cierre del paso: «Ir al inicio» e
//    «Ir al inicio con 30 días de Pro» (solo web, con la prueba sin tarjeta y la
//    cuenta todavía elegible; mismo start_pro_trial de siempre). El día del
//    onboarding ya no sale la hoja aparte de ProTrialNotices: terminar el
//    onboarding la da por vista (la prueba sigue en Ajustes y en cada ProGate).
// Las claves i18n del flujo viejo de 9 pasos se borraron el 08-oct-2026 (chore
// de fase 3) tras comprobar con grep que nada las leía.

import { useState, useMemo, useRef, useEffect, Suspense } from 'react'
import { Smartphone, FileUp } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useT } from '../i18n/useT.js'
import { useBackDismiss } from '../hooks/useBackDismiss.js'
import { profileTemplateSettings } from '../data/templates.js'
import CountryBadge from './CountryBadge.jsx'
import { COUNTRIES, PRIMARY_COUNTRIES, countryKey, suggestedCurrency } from '../data/countries.js'
import { readSignupHint } from '../utils/signupHint.js'
import { languageForCountry, initialOnboardingCountry } from '../i18n/region.js'
import config from '../config.js'
import { buildSeed, currentMonth, fmtMoneyFor, currencyDecimals, fmtDecimal } from '../utils/index.js'
import { calcFinancialScore, weakestFactor, nextStepMessage } from '../utils/financialScore.js'
import { ScoreState } from './ScoreState.jsx'
import { isSyncEnabled, syncAvailable, syncMeta, lastSyncTime } from '../core/sync.js'
import { dbAdd } from '../core/db/index.js'
import { Wordmark } from './Logo.jsx'
import CountUp from './CountUp.jsx'
import { markNotesSeen } from '../data/releaseNotes.js'
import { logRejection } from '../utils/errorLog.js'
import QuickAddForm from './QuickAddForm.jsx'
import { newAccountModules } from '../utils/modules.js'
import SheetSelect from './ui/SheetSelect.jsx'
import { NEXT_PAGE, PAGE_LABEL } from './onboardingNext.js'
import { tagSample } from '../utils/sampleData.js'
import { iqReady, iqNextStep } from '../utils/iqReady.js'
import { fetchTrialEligibility, markTrialNoticeSeen } from '../core/proTrial.js'
import { canShowWebCheckout, canShowProMarketing } from '../native/storePolicy.js'
import TrialStartButton from './ui/TrialStartButton.jsx'
import { useTrialUiT } from './proTrial/uiDict.js'

const TOTAL = 3
// Autónimos: el nombre de cada idioma en su propio idioma, igual en las 4 interfaces.
const LANGUAGES = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'pt', name: 'Português' },
  { code: 'de', name: 'Deutsch' },
]

// ── Progreso en localStorage ────────────────────────────────────────────────
// Mismo prefijo `fos_` y misma clave que antes. La app es single-user por
// dispositivo (una licencia, una IndexedDB): si algún día hay multi-perfil,
// esta clave tiene que incluir ese id. `v: 2` marca el flujo de 3 pasos: un
// progreso del flujo viejo (sin v) o con un paso > 2 vuelve al paso 0,
// conservando país y moneda. `firstTxSaved` evita que al retomar en el paso
// del primer movimiento se pueda guardar uno duplicado.
const ONBOARDING_LS_KEY = 'fos_onboarding_progress'
const PROGRESS_VERSION = 2

function loadOnboardingProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(ONBOARDING_LS_KEY) || 'null')
    if (!raw || typeof raw !== 'object' || typeof raw.step !== 'number') return null
    const answers = {}
    if (raw.answers?.country) answers.country = raw.answers.country
    if (raw.answers?.currency) answers.currency = raw.answers.currency
    if (typeof raw.answers?.selfEmployed === 'boolean') answers.selfEmployed = raw.answers.selfEmployed
    if (raw.v !== PROGRESS_VERSION || raw.step > TOTAL - 1 || raw.step < 0) return { step: 0, answers, firstTxSaved: false }
    return { step: raw.step, answers, firstTxSaved: !!raw.firstTxSaved }
  } catch { /* progreso guardado ilegible o sin almacenamiento: se empieza de cero */ }
  return null
}
function saveOnboardingProgress(step, answers, firstTxSaved) {
  try { localStorage.setItem(ONBOARDING_LS_KEY, JSON.stringify({ v: PROGRESS_VERSION, step, answers, firstTxSaved })) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
}
// C-09 (17-dic-2026): el día del onboarding el Inicio no pregunta «¿Primera vez
// en Inicio?»: el onboarding ya orientó. El recorrido sigue en Más › «Ver el
// recorrido del Inicio» y en el Centro de ayuda.
function markHomeTourSeen() {
  import('./help/helpCore.js').then(({ markSeen }) => markSeen('dashboard')).catch(logRejection('Onboarding:homeTour'))
  // C-09 (18-dic-2026): la oferta de la prueba ya fue el cierre del paso 3; la hoja
  // aparte de después del onboarding no sale ese día.
  markTrialNoticeSeen('offer')
}
function clearOnboardingProgress() {
  try { localStorage.removeItem(ONBOARDING_LS_KEY) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
}

// Cómo se verá un monto con esa moneda: mismo formato que fmtMoney (símbolo,
// separadores y decimales de la moneda; "$2,450.50", "2.450,50 €", "$1.686.200").
function previewAmount(currency, lang) {
  const sample = currencyDecimals(currency) > 0 ? 2450.5 : 1686200
  return fmtMoneyFor(sample, currency, lang)
}
function currencyName(code, lang) {
  try { return new Intl.DisplayNames([lang], { type: 'currency' }).of(code) } catch { return '' }
}

function ProgressBar({ step, t }) {
  return (
    <div
      role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={TOTAL}
      aria-label={t('onboarding.v2.progress', { n: step + 1, total: TOTAL })}
      style={{ display: 'flex', gap: 4, flex: 1, maxWidth: 120 }}>
      {Array.from({ length: TOTAL }).map((_, i) => (
        <div key={i} aria-hidden="true" style={{
          height: 4, flex: 1, borderRadius: 2,
          background: i <= step ? 'var(--color-brand)' : 'var(--brd2)',
          transition: 'background var(--dur) var(--ease)',
        }} />
      ))}
    </div>
  )
}

// Opción grande con ícono, etiqueta y descripción (usada para "importar un archivo")
function OptionCard({ icon, label, desc, onClick, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} style={{
      width: '100%', textAlign: 'left', minHeight: 56, padding: '10px 12px',
      borderRadius: 'var(--rl)', cursor: 'pointer',
      border: '1px solid var(--brd2)', background: 'var(--sur2)',
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <span aria-hidden="true" style={{
        width: 36, height: 36, borderRadius: 'var(--r)', flexShrink: 0,
        background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0, color: 'var(--tm)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>{icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', fontFamily: 'var(--sans)' }}>{label}</span>
        {desc && <span style={{ display: 'block', fontSize: 'var(--t-subhead)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 1 }}>{desc}</span>}
      </span>
    </button>
  )
}

const wrap = {
  position: 'fixed', inset: 0, background: 'var(--bg)',
  display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
  zIndex: 999, padding: 'max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))',
  overflowY: 'auto',
}
const box = {
  background: 'var(--box-bg)', border: 0,
  borderRadius: 'var(--rxl)', padding: '20px 20px 22px', maxWidth: 460, width: '100%',
  boxShadow: 'var(--sh-3)', margin: 'auto',
}
const h1s = { fontSize: 'var(--t-title-2)', fontWeight: 700, color: 'var(--tx)', margin: '0 0 6px', fontFamily: 'var(--display)', letterSpacing: '-0.02em', lineHeight: 1.15, outline: 'none' }
const subs = { fontSize: 'var(--t-body)', color: 'var(--tm)', fontFamily: 'var(--sans)', lineHeight: 1.5, margin: '0 0 20px' }
const fieldLabel = { display: 'block', fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 8, letterSpacing: '.02em' }

export default function Onboarding({ onComplete }) {
  const { settings, updateSettings, incomes, expenses, debts, goals, rehydrate } = useApp()
  const { t, lang } = useT()
  const { t: tt } = useTrialUiT()
  const saved = useMemo(() => loadOnboardingProgress(), [])
  const [step, setStep] = useState(() => saved?.step ?? 0)
  const [firstTxSaved, setFirstTxSaved] = useState(() => !!saved?.firstTxSaved)
  const [busy, setBusy] = useState(false)
  const [answers, setAnswers] = useState(() => {
    const hasData = [incomes, expenses, debts, goals].some(a => Array.isArray(a) && a.length > 0)
    const country = initialOnboardingCountry({ saved: saved?.answers?.country, settings, hasData, hint: readSignupHint()?.country })
    return {
      country,
      currency: saved?.answers?.currency || (country ? (country === settings.country && settings.currency) || suggestedCurrency(country) : settings.currency),
      selfEmployed: saved?.answers?.selfEmployed ?? (settings.activeTemplateId === 'freelancer'),
    }
  })
  const [allCountries, setAllCountries] = useState(() => !!answers.country && !PRIMARY_COUNTRIES.includes(answers.country))
  // Moneda e idioma plegados: ya vienen sugeridos por el país y el sistema.
  const [showFormat, setShowFormat] = useState(false)
  // C-09: «Ir al inicio con 30 días de Pro» solo en la web (la app de tienda no
  // ofrece Pro) y si el servidor dice que la cuenta puede empezar la prueba.
  const trialAllowed = config.pricing.noCardTrial === true && canShowWebCheckout() && canShowProMarketing()
  const [trialEligible, setTrialEligible] = useState(false)
  useEffect(() => {
    if (step !== 2 || !trialAllowed) return undefined
    let alive = true
    fetchTrialEligibility().then(ok => { if (alive) setTrialEligible(ok) }).catch(logRejection('Onboarding:trial'))
    return () => { alive = false }
  }, [step, trialAllowed])

  // Persiste paso + respuestas para retomar si se cierra la app a mitad del flujo
  useEffect(() => { saveOnboardingProgress(step, answers, firstTxSaved) }, [step, answers, firstTxSaved])
  // R4-1: en el paso 1 el botón atrás de Android hace lo mismo que «Volver»
  // (paso 0) en vez de mandar la app al fondo. En los pasos 0 y 2 no hay a dónde volver.
  useBackDismiss(step === 1, () => setStep(0))
  // Cuenta nueva: las "Novedades" de versiones anteriores no le corresponden.
  useEffect(() => {
    markNotesSeen()
    // Y las novedades del "?" publicadas hasta hoy tampoco: el contador empieza en 0.
    import('./help/news.js').then(({ seedNewsOnFirstUse }) => import('./help/helpCore.js').then(({ markNewsRead }) => {
      let storage = null
      try { storage = globalThis.localStorage || null } catch { /* sin almacenamiento */ }
      seedNewsOnFirstUse({ storage, markRead: (ids) => markNewsRead(ids, storage), newAccount: true })
    })).catch(logRejection('Onboarding:seedNews'))
  }, [])

  // Mueve el foco al título del paso nuevo — sin esto un lector de pantalla
  // no se entera de que la pantalla cambió.
  const headingRef = useRef(null)
  const wrapRef = useRef(null)
  useEffect(() => {
    if (wrapRef.current) wrapRef.current.scrollTop = 0
    const id = setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 50)
    return () => clearTimeout(id)
  }, [step])

  // Elegir país sugiere su idioma (US → en, DE → de, PT → pt, el resto → es)
  // mientras el usuario no haya tocado el selector de idioma: una elección
  // explícita (settings.languageExplicit) nunca se pisa.
  function chooseCountry(code) {
    setAnswers(a => ({ ...a, country: code, currency: suggestedCurrency(code) }))
    const suggested = languageForCountry(code)
    if (suggested && !settings.languageExplicit && suggested !== settings.language) {
      updateSettings({ ...settings, language: suggested })
    }
  }

  // Escribe la configuración que antes salía de los 9 pasos. Va ANTES del paso
  // del primer movimiento: QuickAddForm necesita la moneda (decimales, formato)
  // y las categorías de la plantilla, y el IQ Score el activeMonth.
  // Módulos (poda P3, utils/modules.js): una cuenta NUEVA (sin datos y sin
  // `modules`) arranca con todo apagado (Propiedades, Modo Profesional e
  // Inversiones se encienden en Ajustes › Funciones). Quien rehace el
  // onboarding con datos no pierde nada: sus módulos no se tocan.
  function modulesPatch() {
    const isNew = ![incomes, expenses, debts, goals].some(a => Array.isArray(a) && a.length > 0)
    if (settings.modules) return {}
    return isNew ? { modules: newAccountModules() } : {}
  }

  async function applySetup(extra = {}) {
    // «Saltar» sin país elegido: quedan el país y la moneda que ya tenía la cuenta.
    const place = answers.country ? { currency: answers.currency, country: answers.country } : {}
    await updateSettings({
      ...settings,
      ...place,
      onboardingUseType: 'personal',
      onboardingExperience: settings.onboardingExperience || '',
      onboardingMainGoal: settings.onboardingMainGoal || '',
      estimatedMonthlyIncome: Number(settings.estimatedMonthlyIncome) || 0,
      activeMonth: currentMonth(),
      ...profileTemplateSettings({ selfEmployed: !!answers.selfEmployed }),
      ...modulesPatch(),
      ...extra,
    })
  }

  async function continueFromSetup() {
    setBusy(true)
    try { await applySetup(); setStep(1) } finally { setBusy(false) }
  }

  // Termina el onboarding. goTo: página a abrir al entrar (ej. 'import').
  async function finish(goTo = null, { setup = false } = {}) {
    setBusy(true)
    markHomeTourSeen()
    try {
      if (setup) await applySetup({ onboardingDone: true })
      else await updateSettings({ ...settings, onboardingDone: true })
      clearOnboardingProgress()
      onComplete(goTo)
    } finally { setBusy(false) }
  }

  async function loadDemoData() {
    setBusy(true)
    try {
      // Marcados como ejemplo (C-13): Ajustes › Datos y respaldo › "Quitar datos
      // de ejemplo" los borra después sin tocar lo que cargue la persona.
      const s = tagSample(buildSeed())
      await Promise.all([
        ...s.incomes.map(r  => dbAdd('incomes',  r)),
        ...s.expenses.map(r => dbAdd('expenses', r)),
        ...s.budgets.map(r  => dbAdd('budgets',  r)),
        ...s.debts.map(r    => dbAdd('debts',    r)),
        ...s.goals.map(r    => dbAdd('goals',    r)),
      ])
      await applySetup({ onboardingDone: true })
      clearOnboardingProgress()
      markHomeTourSeen()
      // dbAdd solo escribe en IndexedDB: sin rehydrate los datos no aparecen hasta recargar
      await rehydrate?.()
      onComplete('dashboard')
    } catch (e) { console.error(e) }
    finally { setBusy(false) }
  }

  // ── IQ Score del paso 3 (mismo cálculo que el Dashboard) ──────────────────
  const activeMonth = settings.activeMonth || currentMonth()
  const score = useMemo(() => {
    if (step !== 2) return null
    const inc = (incomes || []).filter(r => !r?.inv)
    const exp = (expenses || []).filter(r => !r?.inv)
    const monthInc = inc.filter(r => r?.date?.startsWith(activeMonth))
    const monthExp = exp.filter(r => r?.date?.startsWith(activeMonth))
    if (monthInc.length === 0 && monthExp.length === 0) return null
    const totalInc = monthInc.reduce((s, r) => s + (Number(r.amount) || 0), 0)
    const totalExp = monthExp.reduce((s, r) => s + (Number(r.amount) || 0), 0)
    const meta = syncMeta()
    return calcFinancialScore({
      savingRate: totalInc > 0 ? (totalInc - totalExp) / totalInc : 0,
      expenses: exp, incomes: inc, debts: debts || [], goals: goals || [], activeMonth,
      syncEnabled: isSyncEnabled() && syncAvailable(),
      lastSyncAt: lastSyncTime(meta),
      settings,
    }, t)
    // t cambia en cada render; el idioma es lo que importa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, incomes, expenses, debts, goals, activeMonth, lang, settings])
  // C-26: sin 1 ingreso y 3 gastos, sin número ni estado.
  const ready = iqReady({ incomes, expenses })
  const shownScore = ready ? score : null
  const weakest = shownScore ? weakestFactor(shownScore.breakdown) : null

  const currentLang = settings.language || 'es'
  const langName = (LANGUAGES.find(l => l.code === currentLang) || LANGUAGES[0]).name
  const visibleCountries = allCountries
    ? COUNTRIES
    : COUNTRIES.filter(c => PRIMARY_COUNTRIES.includes(c.code))

  // ── Encabezado común: marca + progreso + (en el paso 1) saltar ─────────────
  const header = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, minHeight: 44 }}>
      <Wordmark size={14} />
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}><ProgressBar step={step} t={t} /></div>
      {step === 0
        ? <button type="button" className="fos-link" style={{ fontSize: 'var(--t-subhead)' }} onClick={() => finish('dashboard', { setup: true })} disabled={busy}>{t('onboarding.v2.skip')}</button>
        : <span style={{ width: 44 }} aria-hidden="true" />}
    </div>
  )

  // ── Paso 1 · ¿Dónde llevas tus finanzas? ───────────────────────────────────
  if (step === 0) return (
    <div style={wrap} ref={wrapRef}><div style={box}>
      {header}
      <h1 ref={headingRef} tabIndex={-1} style={h1s}>{t('onboarding.v2.step1.title')}</h1>
      <p style={subs}>{t('onboarding.v2.step1.sub')}</p>

      <span style={fieldLabel} id="onb-country">{t('onboarding.v2.country')}</span>
      <div role="group" aria-labelledby="onb-country" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, marginBottom: allCountries ? 16 : 2 }}>
        {visibleCountries.map(c => (
          <button key={c.code} type="button" className="fos-chip fos-chip--tall"
            aria-pressed={answers.country === c.code} onClick={() => chooseCountry(c.code)}
            style={{ justifyContent: 'flex-start', textAlign: 'left', gap: 10 }}>
            {/* D5 (08-oct-2026): CountryBadge en vez del código ISO suelto. "Otro" no
                tiene país → texto. aria-hidden: el nombre del botón es el país. */}
            <span aria-hidden="true" style={{ display: 'inline-flex', justifyContent: 'center', minWidth: 22, color: 'var(--tm)', fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)' }}>
              {c.code === 'OTHER' ? '··' : <CountryBadge code={c.code} size={22} />}
            </span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t(countryKey(c.code))}</span>
          </button>
        ))}
      </div>
      {!allCountries && (
        <button type="button" className="fos-link" style={{ fontSize: 'var(--t-subhead)', marginBottom: 10 }} onClick={() => setAllCountries(true)}>
          {t('onboarding.v2.moreCountries', { n: COUNTRIES.length })}
        </button>
      )}

      {/* Moneda e idioma (C-22): ya sugeridos; se ven en una línea y se cambian plegados. */}
      {answers.country && (
        <div style={{ padding: '12px 14px', borderRadius: 'var(--rl)', background: 'var(--fill)', border: 0, marginBottom: 16 }}>
          <div aria-live="polite" className="num" style={{ fontSize: 'var(--t-title-2)', color: 'var(--tx)', lineHeight: 1.2 }}>
            {previewAmount(answers.currency, lang)} <span style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--th)', letterSpacing: '.04em' }}>{answers.currency}</span>
          </div>
          <div style={{ fontSize: 'var(--t-subhead)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 2 }}>
            {t('onboarding.v2.step1.preview')} {t('onboarding.v2.languageNow', { language: langName })}
          </div>
          <button type="button" className="fos-link" style={{ fontSize: 'var(--t-subhead)', marginLeft: -4 }}
            aria-expanded={showFormat} aria-controls="onb-format" onClick={() => setShowFormat(v => !v)}>
            {t('onboarding.v2.changeFormat')}
          </button>
          <div id="onb-format" hidden={!showFormat}>
            <label style={{ ...fieldLabel, marginTop: 8 }} htmlFor="onb-currency">{t('onboarding.v2.currency')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <SheetSelect id="onb-currency" value={answers.currency}
                onChange={e => setAnswers(a => ({ ...a, currency: e.target.value }))}
                style={{ width: 'auto', minWidth: 0, flex: '1 1 200px', minHeight: 44, fontFamily: 'var(--sans)' }}>
                {config.currencies.map(c => {
                  const name = currencyName(c.code, currentLang)
                  return <option key={c.code} value={c.code}>{name ? `${c.code} · ${name}` : c.code}</option>
                })}
              </SheetSelect>
              {answers.currency === suggestedCurrency(answers.country) && answers.country !== 'OTHER' && (
                <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
                  {t('onboarding.v2.currencySuggested', { country: t(countryKey(answers.country)) })}
                </span>
              )}
            </div>
            {/* C-24: el nombre de cada idioma en su idioma, visible (antes «ES · EN · PT · DE»). */}
            <span style={fieldLabel} id="onb-lang">{t('onboarding.v2.language')}</span>
            <div role="group" aria-labelledby="onb-lang" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
              {LANGUAGES.map(l => (
                <button key={l.code} type="button" className="fos-chip fos-chip--tall"
                  aria-pressed={currentLang === l.code} lang={l.code}
                  onClick={() => updateSettings({ ...settings, language: l.code, languageExplicit: true })}>
                  {l.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Plantilla por persona (09-oct-2026): una sola pregunta, "No" por defecto */}
      <span style={fieldLabel} id="onb-self">{t('onboarding.v2.selfEmployed')}</span>
      <div role="group" aria-labelledby="onb-self" aria-describedby="onb-self-hint" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, marginBottom: 6 }}>
        {[false, true].map(v => (
          <button key={String(v)} type="button" className="fos-chip fos-chip--tall"
            aria-pressed={!!answers.selfEmployed === v}
            onClick={() => setAnswers(a => ({ ...a, selfEmployed: v }))}>
            {t(v ? 'onboarding.v2.selfEmployed.yes' : 'onboarding.v2.selfEmployed.no')}
          </button>
        ))}
      </div>
      <p id="onb-self-hint" style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.5, margin: '0 0 16px' }}>
        {t('onboarding.v2.selfEmployed.hint')}
      </p>

      <p style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 'var(--t-subhead)', color: 'var(--tm)', fontFamily: 'var(--sans)', lineHeight: 1.5, margin: '0 0 18px' }}>
        <Smartphone size={16} strokeWidth={1.7} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: 'var(--th)' }} />
        {t('onboarding.v2.step1.privacy')}
      </p>

      {!answers.country && (
        <p id="onb-need-country" role="status" style={{ fontSize: 'var(--t-subhead)', color: 'var(--tm)', fontFamily: 'var(--sans)', margin: '0 0 8px' }}>
          {t('onboarding.v2.chooseCountry')}
        </p>
      )}
      <button type="button" className="fos-btn-primary" onClick={continueFromSetup} disabled={busy || !answers.country}
        aria-describedby={answers.country ? undefined : 'onb-need-country'}>
        {t('onboarding.v2.step1.cta')}
      </button>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
        <button type="button" className="fos-link" onClick={loadDemoData} disabled={busy}>
          {busy ? t('onboarding.loading') : t('onboarding.v2.step1.demo')}
        </button>
      </div>
    </div></div>
  )

  // ── Paso 2 · Registra tu primer movimiento ─────────────────────────────────
  if (step === 1) return (
    <div style={wrap} ref={wrapRef}><div style={box}>
      {header}
      <h1 ref={headingRef} tabIndex={-1} style={h1s}>{t('onboarding.v2.step2.title')}</h1>
      <p style={subs}>{t('onboarding.v2.step2.sub')}</p>

      {firstTxSaved ? (
        <div role="status" style={{ padding: '14px', borderRadius: 'var(--rl)', background: 'var(--pos-bg)', color: 'var(--pos)', fontSize: 'var(--t-headline)', fontWeight: 600, fontFamily: 'var(--sans)', marginBottom: 16 }}>
          ✓ {t('onboarding.v2.step2.done')}
        </div>
      ) : (
        <div style={{ marginBottom: 16 }}>
          <Suspense fallback={<div style={{ minHeight: 420 }} aria-busy="true" />}><QuickAddForm onSaved={() => { setFirstTxSaved(true); setStep(2) }} /></Suspense>
        </div>
      )}

      {firstTxSaved ? (
        <button type="button" className="fos-btn-primary" onClick={() => setStep(2)}>{t('onboarding.v2.step2.continue')}</button>
      ) : (
        <OptionCard
          icon={<FileUp size={18} strokeWidth={1.7} />}
          label={t('onboarding.v2.step2.import')}
          desc={t('onboarding.v2.step2.importDesc')}
          onClick={() => finish('import')}
          disabled={busy}
        />
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <button type="button" className="fos-link" onClick={() => setStep(0)}>{t('nav.back')}</button>
        {!firstTxSaved && (
          <button type="button" className="fos-link" onClick={() => setStep(2)}>{t('onboarding.v2.step2.skip')}</button>
        )}
      </div>
    </div></div>
  )

  // ── Paso 3 · Tu IQ Score ───────────────────────────────────────────────────
  const nextPage = weakest ? NEXT_PAGE[weakest.key] : null
  const nextMsg = weakest ? nextStepMessage(weakest, (n) => fmtDecimal(n, 1)) : null
  const pendingStep = shownScore ? null : iqNextStep({ incomes, expenses })
  const showTrial = trialAllowed && trialEligible
  return (
    <div style={wrap} ref={wrapRef}><div style={box}>
      {header}
      <h1 ref={headingRef} tabIndex={-1} style={h1s}>{t('onboarding.v2.step3.title')}</h1>
      {shownScore ? (
        <>
          <p style={subs}>{t('onboarding.v2.step3.sub')}</p>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 16 }}>
            <span className="num-hero" style={{ fontSize: 'var(--fs-hero)', color: score.color, lineHeight: 1 }}>
              <CountUp value={score.score} format={(v) => Math.round(v)} duration={900} overshoot />
            </span>
            <span style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)', color: 'var(--th)' }}>/ 100</span>
            <ScoreState level={score.level} label={score.label} size={16} style={{ fontSize: 'var(--t-body)', fontFamily: 'var(--sans)', marginLeft: 'auto', alignSelf: 'center' }} />
          </div>

          <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 18px', display: 'grid', gap: 10 }}>
            {score.breakdown.map(b => {
              const isWeak = weakest && b.key === weakest.key
              return (
                <li key={b.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 'var(--t-subhead)', fontFamily: 'var(--sans)', color: isWeak ? 'var(--tx)' : 'var(--tm)', fontWeight: isWeak ? 600 : 400 }}>{b.label}</span>
                    <span className="num" style={{ fontSize: 'var(--t-subhead)', color: 'var(--th)' }}>{b.pts}/{b.max}</span>
                  </div>
                  <div aria-hidden="true" style={{ height: 4, borderRadius: 2, background: 'var(--sur3)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${(b.pts / b.max) * 100}%`, background: isWeak ? 'var(--color-warn)' : 'var(--tm)', borderRadius: 2 }} />
                  </div>
                </li>
              )
            })}
          </ul>

          {weakest && (
            <div style={{ padding: '12px 14px', borderRadius: 'var(--rl)', border: 0, background: 'var(--fill)', marginBottom: 18 }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 4 }}>{t('onboarding.v2.step3.next')}</div>
              <p style={{ fontSize: 'var(--t-body)', color: 'var(--tx)', fontFamily: 'var(--sans)', lineHeight: 1.5, margin: 0 }}>{t(nextMsg.key, nextMsg.vars)}</p>
              {nextPage && (
                <button type="button" className="fos-link" style={{ marginLeft: -4 }} onClick={() => finish(nextPage)} disabled={busy}>
                  {t('onboarding.v2.step3.goTo', { page: t(PAGE_LABEL[nextPage]) })} <span aria-hidden="true">→</span>
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          {/* C-26: sin cifra ni estado hasta tener 1 ingreso y 3 gastos. */}
          <p style={{ ...subs, margin: '0 0 6px', color: 'var(--tx)', fontWeight: 600 }}>{t('iq.pending.title')}</p>
          <p style={{ ...subs, marginBottom: 16 }}>{t('iq.pending.rule')}</p>
          {pendingStep && (
            <div style={{ padding: '12px 14px', borderRadius: 'var(--rl)', border: 0, background: 'var(--fill)', marginBottom: 18 }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 4 }}>{t('onboarding.v2.step3.next')}</div>
              <p style={{ fontSize: 'var(--t-body)', color: 'var(--tx)', fontFamily: 'var(--sans)', lineHeight: 1.5, margin: 0 }}>{t(pendingStep.key, pendingStep.vars)}</p>
              <button type="button" className="fos-link" style={{ marginLeft: -4 }} onClick={() => { setFirstTxSaved(false); setStep(1) }} disabled={busy}>
                {t('onboarding.v2.step3.addMore')} <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* C-09: la oferta de la prueba es el cierre del onboarding, con las dos
          salidas al mismo peso (como la hoja que reemplaza, decisión del 26-nov). */}
      {showTrial ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" className="fos-btn-secondary" onClick={() => finish('dashboard')} disabled={busy}>
            {t('onboarding.v2.step3.cta')}
          </button>
          <TrialStartButton className="fos-btn-secondary" source="onboarding" labelKey="proTrial.goHomeWithPro"
            onStarted={() => finish('dashboard')} />
          <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.5, margin: '2px 0 0' }}>
            {tt('proTrial.note')}
          </p>
        </div>
      ) : (
        <button type="button" className="fos-btn-primary" onClick={() => finish('dashboard')} disabled={busy}>
          {t('onboarding.v2.step3.cta')}
        </button>
      )}
    </div></div>
  )
}
