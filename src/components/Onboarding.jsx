// src/components/Onboarding.jsx
// Primer valor en menos de un minuto (1.3 del benchmark de mercado, Finanzas
// P10, 18-dic-2026): a lo sumo 3 preguntas antes de ver el número propio.
//   0 · ¿Dónde llevas tus finanzas?  país (+ moneda e idioma plegados)
//   1 · ¿Cuánto entra al mes?  un número, opcional («No sé o es variable»).
//       Se anota como un ingreso de este mes (editable en Movimientos) y queda
//       en settings.estimatedMonthlyIncome (Ingresos, asistente de Presupuestos)
//   2 · Anota tu primer gasto  (QuickAddForm embebido: monto + categoría en una
//       pantalla; o importar un archivo, o saltar)
// Después, el Inicio con el disponible propio. Lo que el onboarding preguntaba
// antes sigue a mano: la plantilla «¿Trabajas por tu cuenta?» está en Ajustes ›
// Plantillas (la cuenta queda con la de siempre: personal, o la de independiente
// si ya la tenía); el IQ Score del viejo paso 3 está en Más › Panorama, con la
// misma regla de 1 ingreso y 3 gastos (utils/iqReady.js); pagos fijos,
// presupuesto, meta, período y avisos pasan a «Completa tu plan» en el Inicio
// (components/plan/).
// Historia: 9 pasos → 3 (T07, oct-2026) → país + «¿Trabajas por tu cuenta?»
// (C-22/C-06/C-23/C-24, 17-dic-2026) → este flujo.
// C-09 (18-dic-2026): la oferta de la prueba de Pro es el cierre del onboarding:
// «Ir al inicio» e «Ir al inicio con 30 días de Pro» (solo web, con la prueba sin
// tarjeta y la cuenta elegible; mismo start_pro_trial). Esa pantalla de cierre
// muestra el disponible del mes; donde la prueba no aplica, guardar el primer
// gasto lleva directo al Inicio. Terminar el onboarding da por vista la hoja
// aparte de ProTrialNotices (una hoja automática por sesión, core/autoSheet.js).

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
import { buildSeed, currentMonth, fmtMoneyFor, currencyDecimals, currencySymbol, localDateStr } from '../utils/index.js'
import { monthLeft } from '../utils/monthLeft.js'
import { dbAdd } from '../core/db/index.js'
import { Wordmark } from './Logo.jsx'
import Money from './Money.jsx'
import { markNotesSeen } from '../data/releaseNotes.js'
import { logRejection } from '../utils/errorLog.js'
import QuickAddForm from './QuickAddForm.jsx'
import { newAccountModules } from '../utils/modules.js'
import SheetSelect from './ui/SheetSelect.jsx'
import { tagSample } from '../utils/sampleData.js'
import { fetchTrialEligibility, markTrialNoticeSeen } from '../core/proTrial.js'
import { canShowWebCheckout, canShowProMarketing } from '../native/storePolicy.js'
import TrialStartButton from './ui/TrialStartButton.jsx'
import { useTrialUiT } from './proTrial/uiDict.js'
import { OnboardingStringsGate } from './onboarding/strings.js'
import { parseIncomeAmount } from './onboarding/incomeAmount.js'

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
// esta clave tiene que incluir ese id. `v: 3` marca este flujo (país → ingreso
// → primer gasto): un progreso de un flujo anterior vuelve al paso 0,
// conservando país y moneda. `incomeId` evita anotar el ingreso dos veces si se
// vuelve atrás o se retoma; `firstTxSaved` evita un primer gasto duplicado.
const ONBOARDING_LS_KEY = 'fos_onboarding_progress'
const PROGRESS_VERSION = 3

function loadOnboardingProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(ONBOARDING_LS_KEY) || 'null')
    if (!raw || typeof raw !== 'object' || typeof raw.step !== 'number') return null
    const answers = {}
    if (raw.answers?.country) answers.country = raw.answers.country
    if (raw.answers?.currency) answers.currency = raw.answers.currency
    if (typeof raw.answers?.selfEmployed === 'boolean') answers.selfEmployed = raw.answers.selfEmployed
    if (raw.v !== PROGRESS_VERSION || raw.step > TOTAL - 1 || raw.step < 0) return { step: 0, answers, firstTxSaved: false, incomeId: null }
    return { step: raw.step, answers, firstTxSaved: !!raw.firstTxSaved, incomeId: typeof raw.incomeId === 'string' ? raw.incomeId : null }
  } catch { /* progreso guardado ilegible o sin almacenamiento: se empieza de cero */ }
  return null
}
function saveOnboardingProgress(step, answers, firstTxSaved, incomeId) {
  try { localStorage.setItem(ONBOARDING_LS_KEY, JSON.stringify({ v: PROGRESS_VERSION, step, answers, firstTxSaved, incomeId })) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
}
// C-09 (17-dic-2026): el día del onboarding el Inicio no pregunta «¿Primera vez
// en Inicio?»: el onboarding ya orientó. El recorrido sigue en Más › «Ver el
// recorrido del Inicio» y en el Centro de ayuda.
function markHomeTourSeen() {
  import('./help/helpCore.js').then(({ markSeen }) => markSeen('dashboard')).catch(logRejection('Onboarding:homeTour'))
  // C-09 (18-dic-2026): la oferta de la prueba ya fue el cierre del onboarding; la
  // hoja aparte de después del onboarding no sale ese día.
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
const signedMoney = (n, currency, lang) => (n < 0 ? '−' : '') + fmtMoneyFor(Math.abs(n), currency, lang)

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

// Los textos nuevos del flujo viven en una sección diferida (onboarding/strings.js).
export default function Onboarding(props) {
  return <OnboardingStringsGate><OnboardingFlow {...props} /></OnboardingStringsGate>
}

function OnboardingFlow({ onComplete }) {
  const { settings, updateSettings, incomes, expenses, debts, goals, rehydrate, addIncome, updateIncome } = useApp()
  const { t, lang } = useT()
  const { t: tt } = useTrialUiT()
  const saved = useMemo(() => loadOnboardingProgress(), [])
  const [step, setStep] = useState(() => saved?.step ?? 0)
  const [firstTxSaved, setFirstTxSaved] = useState(() => !!saved?.firstTxSaved)
  const [incomeId, setIncomeId] = useState(() => saved?.incomeId || null)
  // Cierre con la oferta de la prueba (solo donde aplica): después de guardar o saltar el gasto.
  const [closing, setClosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [answers, setAnswers] = useState(() => {
    const hasData = [incomes, expenses, debts, goals].some(a => Array.isArray(a) && a.length > 0)
    const country = initialOnboardingCountry({ saved: saved?.answers?.country, settings, hasData, hint: readSignupHint()?.country })
    return {
      country,
      currency: saved?.answers?.currency || (country ? (country === settings.country && settings.currency) || suggestedCurrency(country) : settings.currency),
      // Ya no se pregunta (Ajustes › Plantillas): se conserva la plantilla que tenía la cuenta.
      selfEmployed: saved?.answers?.selfEmployed ?? (settings.activeTemplateId === 'freelancer'),
    }
  })
  const savedIncome = incomeId ? (incomes || []).find(r => r?.id === incomeId) : null
  const [incomeText, setIncomeText] = useState(() => (Number(settings.estimatedMonthlyIncome) > 0 ? String(settings.estimatedMonthlyIncome) : ''))
  const [incomeNeed, setIncomeNeed] = useState(false)
  const [allCountries, setAllCountries] = useState(() => !!answers.country && !PRIMARY_COUNTRIES.includes(answers.country))
  // Moneda e idioma plegados: ya vienen sugeridos por el país y el sistema.
  const [showFormat, setShowFormat] = useState(false)
  // C-09: «Ir al inicio con 30 días de Pro» solo en la web (la app de tienda no
  // ofrece Pro) y si el servidor dice que la cuenta puede empezar la prueba.
  const trialAllowed = config.pricing.noCardTrial === true && canShowWebCheckout() && canShowProMarketing()
  const [trialEligible, setTrialEligible] = useState(false)
  useEffect(() => {
    if (step < 1 || !trialAllowed) return undefined
    let alive = true
    fetchTrialEligibility().then(ok => { if (alive) setTrialEligible(ok) }).catch(logRejection('Onboarding:trial'))
    return () => { alive = false }
  }, [step, trialAllowed])
  const showTrial = trialAllowed && trialEligible

  // Persiste paso + respuestas para retomar si se cierra la app a mitad del flujo
  useEffect(() => { saveOnboardingProgress(step, answers, firstTxSaved, incomeId) }, [step, answers, firstTxSaved, incomeId])
  // R4-1: el botón atrás de Android hace lo mismo que «Volver» (un paso atrás)
  // en vez de mandar la app al fondo. En el paso 0 y en el cierre no hay a dónde volver.
  useBackDismiss(step > 0 && !closing, () => setStep(s => Math.max(0, s - 1)))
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
  }, [step, closing])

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

  // Escribe la configuración base. Va ANTES del ingreso y del primer gasto: el
  // monto y QuickAddForm necesitan la moneda (decimales, formato) y las
  // categorías de la plantilla, y el disponible el activeMonth.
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

  // ── Paso 1: el ingreso del mes ────────────────────────────────────────────
  const currency = settings.currency || answers.currency
  const decimals = currencyDecimals(currency)
  const incomeValue = parseIncomeAmount(incomeText, decimals)

  async function saveIncome() {
    if (!(incomeValue > 0)) { setIncomeNeed(true); return }
    setBusy(true)
    try {
      const record = {
        description: t('onb3.income.record'), source: t('onb3.income.record'),
        amount: incomeValue, date: localDateStr(), category: 'Otro',
      }
      // Volver atrás y cambiar el número corrige el mismo ingreso, no suma otro.
      if (savedIncome && updateIncome) await updateIncome({ ...savedIncome, amount: incomeValue })
      else {
        const item = await addIncome?.(record)
        if (item?.id) setIncomeId(item.id)
      }
      await updateSettings({ ...settings, estimatedMonthlyIncome: incomeValue })
      setStep(2)
    } catch (e) { logRejection('Onboarding:income')(e) } finally { setBusy(false) }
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

  // Después del primer gasto (o de saltarlo): con la prueba ofrecible, el cierre;
  // si no, directo al Inicio con el disponible propio.
  function afterExpense() {
    if (showTrial) setClosing(true)
    else finish('dashboard')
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

  const currentLang = settings.language || 'es'
  const langName = (LANGUAGES.find(l => l.code === currentLang) || LANGUAGES[0]).name
  const visibleCountries = allCountries
    ? COUNTRIES
    : COUNTRIES.filter(c => PRIMARY_COUNTRIES.includes(c.code))

  // ── Encabezado común: marca + progreso + (en el paso 0) saltar ─────────────
  const header = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, minHeight: 44 }}>
      <Wordmark size={14} />
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}><ProgressBar step={closing ? TOTAL - 1 : step} t={t} /></div>
      {step === 0
        ? <button type="button" className="fos-link" style={{ fontSize: 'var(--t-subhead)' }} onClick={() => finish('dashboard', { setup: true })} disabled={busy}>{t('onboarding.v2.skip')}</button>
        : <span style={{ width: 44 }} aria-hidden="true" />}
    </div>
  )

  // ── Paso 0 · ¿Dónde llevas tus finanzas? ───────────────────────────────────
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

  // ── Paso 1 · ¿Cuánto entra al mes? ─────────────────────────────────────────
  if (step === 1) {
    const sym = currencySymbol(currency, currentLang)
    return (
      <div style={wrap} ref={wrapRef}><div style={box}>
        {header}
        <h1 ref={headingRef} tabIndex={-1} style={h1s}>{t('onb3.income.title')}</h1>
        <p style={subs}>{t('onb3.income.sub')}</p>
        <form onSubmit={(e) => { e.preventDefault(); saveIncome() }}>
          <label style={fieldLabel} htmlFor="onb-income">{t('onb3.income.label')}</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px', minHeight: 56, borderRadius: 'var(--rl)', background: 'var(--box-bg)', border: '1px solid var(--brd2)', marginBottom: 6 }}>
            <span aria-hidden="true" className="num" style={{ fontSize: 'var(--t-title-2)', color: 'var(--th)' }}>{sym}</span>
            <input id="onb-income" className="num" inputMode={decimals > 0 ? 'decimal' : 'numeric'} autoComplete="off" enterKeyHint="next"
              value={incomeText} onChange={e => { setIncomeText(e.target.value); setIncomeNeed(false) }}
              aria-describedby="onb-income-preview onb-income-need"
              style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', color: 'var(--tx)', fontSize: 'var(--t-title-2)', outline: 'none', padding: '10px 0' }} />
          </div>
          <p id="onb-income-preview" aria-live="polite" style={{ minHeight: 22, fontSize: 'var(--t-subhead)', color: 'var(--th)', fontFamily: 'var(--sans)', margin: '0 0 14px' }}>
            {incomeValue > 0 ? <Money>{t('onb3.income.preview', { amount: fmtMoneyFor(incomeValue, currency, currentLang) })}</Money> : null}
          </p>
          <p id="onb-income-need" role="status" style={{ fontSize: 'var(--t-subhead)', color: 'var(--tm)', fontFamily: 'var(--sans)', margin: incomeNeed ? '0 0 8px' : 0 }}>
            {incomeNeed ? t('onb3.income.need') : null}
          </p>
          <button type="submit" className="fos-btn-primary" disabled={busy}>{t('onb3.income.cta')}</button>
        </form>
        <button type="button" className="fos-btn-secondary" style={{ marginTop: 8, width: '100%' }} onClick={() => setStep(2)} disabled={busy}>
          {t('onb3.income.variable')}
        </button>
        <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: 8 }}>
          <button type="button" className="fos-link" onClick={() => setStep(0)}>{t('nav.back')}</button>
        </div>
      </div></div>
    )
  }

  // ── Cierre con la oferta de la prueba (C-09) y el disponible del mes ───────
  if (closing) {
    const activeMonth = settings.activeMonth || currentMonth()
    const m = monthLeft({ incomes: incomes || [], expenses: expenses || [], month: activeMonth })
    const hasMoves = m.incCount > 0 || m.expCount > 0
    return (
      <div style={wrap} ref={wrapRef}><div style={box}>
        {header}
        {firstTxSaved && (
          <div role="status" style={{ padding: '10px 14px', borderRadius: 'var(--rl)', background: 'var(--pos-bg)', color: 'var(--pos)', fontSize: 'var(--t-subhead)', fontWeight: 600, fontFamily: 'var(--sans)', marginBottom: 14 }}>
            ✓ {t('onb3.close.saved')}
          </div>
        )}
        <h1 ref={headingRef} tabIndex={-1} style={h1s}>{hasMoves ? t('onb3.close.title') : t('onb3.close.ready')}</h1>
        {hasMoves && (
          <>
            <div className="num-hero" style={{ fontSize: 'var(--fs-hero)', lineHeight: 1.05, color: m.left < 0 ? 'var(--neg)' : 'var(--tx)', margin: '4px 0 8px' }}>
              <Money>{signedMoney(m.left, currency, currentLang)}</Money>
            </div>
            <p style={{ ...subs, marginBottom: 10 }}>{m.incCount > 0 ? t('onb3.close.sub') : t('onb3.close.noIncome')}</p>
          </>
        )}
        <p style={{ ...subs, fontSize: 'var(--t-subhead)', marginBottom: 18 }}>{t('onb3.close.next')}</p>
        {/* Las dos salidas al mismo peso (como la hoja que reemplaza, decisión del 26-nov). */}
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
      </div></div>
    )
  }

  // ── Paso 2 · Anota tu primer gasto ─────────────────────────────────────────
  return (
    <div style={wrap} ref={wrapRef}><div style={box}>
      {header}
      <h1 ref={headingRef} tabIndex={-1} style={h1s}>{t('onb3.expense.title')}</h1>
      <p style={subs}>{t('onb3.expense.sub')}</p>

      {firstTxSaved ? (
        <div role="status" style={{ padding: '14px', borderRadius: 'var(--rl)', background: 'var(--pos-bg)', color: 'var(--pos)', fontSize: 'var(--t-headline)', fontWeight: 600, fontFamily: 'var(--sans)', marginBottom: 16 }}>
          ✓ {t('onb3.close.saved')}
        </div>
      ) : (
        <div style={{ marginBottom: 16 }}>
          <Suspense fallback={<div style={{ minHeight: 420 }} aria-busy="true" />}>
            <QuickAddForm defaultType="expense" onSaved={() => { setFirstTxSaved(true); afterExpense() }} />
          </Suspense>
        </div>
      )}

      {firstTxSaved ? (
        <button type="button" className="fos-btn-primary" onClick={afterExpense} disabled={busy}>{t('onboarding.v2.step3.cta')}</button>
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
        <button type="button" className="fos-link" onClick={() => setStep(1)}>{t('nav.back')}</button>
        {!firstTxSaved && (
          <button type="button" className="fos-link" onClick={afterExpense} disabled={busy}>{t('onboarding.v2.step2.skip')}</button>
        )}
      </div>
    </div></div>
  )
}
