// src/components/LicenseGate.jsx
import { useState, useRef, useEffect, lazy, Suspense } from 'react'
import { InlineIcon } from './icons/SignalIcon.jsx'
import { validateLicense, normalizeLicenseInput, setLicenseEmail, acknowledgeStarter, registerStarterLead, setServerEntitlement, restoreAccountPro } from '../utils/licenseValidator.js'
import { useT } from '../i18n/useT.js'
import Turnstile from './Turnstile.jsx'
import Logo from './Logo.jsx'
import { pricingUrl } from '../utils/landingUrls.js'
import { proPriceVars, proPriceLabel, withCheckoutLang, checkoutFor, checkoutPlan, DEFAULT_BILLING_PERIOD } from '../utils/pricing.js'
import PeriodToggle from './ui/PeriodToggle.jsx'
import RenewalNote from './ui/RenewalNote.jsx'
import config from '../config.js'
import { activateUrl } from '../utils/landingLinks.js'
import { MARKETING_DOI_ENABLED } from '../utils/marketingConsent.js'
import { logRejection } from '../utils/errorLog.js'
import { nativePlatform } from '../native/platform.js'
import { webCheckoutAllowed } from '../native/storePolicy.js'
import { trackEvent } from '../utils/webAnalytics.js'
import { proFeatureKeys } from '../utils/proFeatures.js'
import { skipPlansScreen } from './plansScreen.js'
// "Probar 30 días gratis" (solo si la cuenta puede empezar la prueba): diferido, fuera del JS inicial.
const GateTrialAction = lazy(() => import('./proTrial/GateTrialAction.jsx'))
// Decisión 6 (18-dic-2026): «Lo que es gratis en Starter sigue gratis» + lista.
const StarterPromise = lazy(() => import('./proTrial/StarterPromise.jsx'))

// Cuántos ítems de la lista única de Pro (utils/proFeatures.js) caben acá.
const GATE_PRO_FEATURES = 4

// Pro se ofrece con la elección anual/mensual, igual que la landing (auditoría
// 360, C-03 / COM-3). Anual preseleccionado: el precio grande es el que se cobra
// (US$ 39,99/año) con el equivalente por mes debajo (C-21, 18-dic-2026). Modelo A
// (26-nov-2026): la compra va a los Payment Links sin prueba; la prueba de 14
// días es sin tarjeta y se ofrece dentro de la app después del onboarding
// (components/ProTrialNotices.jsx), así que quien elige Starter acá no pierde nada.
//
// C-01/C-02 (17-dic-2026, decisión de Walter): la pantalla abre con Starter y Pro
// lado a lado. El botón principal es "Probar 30 días gratis" si la cuenta todavía
// puede empezar la prueba (sin tarjeta: empieza acá mismo, start_pro_trial); si no,
// suscribirse a Pro. "Tengo una clave" es un enlace chico que despliega el campo
// (sin foco automático al abrir la pantalla). La lista de Pro sale de
// utils/proFeatures.js (C-04).
// C-21 (18-dic-2026): el precio de Pro sale del formateador único
// (utils/pricing.js, proPriceLabel): "US$ 39,99/año" con "(US$ 3,33/mes)" debajo,
// o "US$ 4,99/mes", según el selector.
function usePlans(t, lang, period) {
  const pro = proPriceLabel(t, period, lang)
  return [
    { name: 'Starter', price: t('licenseGate.free'), note: '', desc: t('licenseGate.planStarterDesc'), product: 'starter', highlight: false },
    { name: 'Pro',      price: pro.main, note: pro.note, desc: t('licenseGate.planProShort'), product: 'pro', highlight: true },
  ]
}

// Starter elegido (o la prueba empezada): se recuerda en el dispositivo y en la
// cuenta, y se registra el lead de Starter. `marketing` es la casilla de la
// pantalla (sin marcar por defecto); sin pantalla (app de tienda, C-03) va false.
//
// `keepAccountPlan`: con la prueba recién empezada la cuenta ya tiene su Pro
// (start_pro_trial lo guardó); escribir Starter encima borraba la licencia y la
// prueba terminaba a los segundos (29-dic-2026).
function recordStarterChoice({ userEmail, userId, lang, marketing = false, token, keepAccountPlan = false }) {
  acknowledgeStarter()
  // Best-effort, mismo criterio que handleActivate: Starter no tiene
  // clave, así que sin esto nadie que arranca gratis quedaba registrado
  // en ningún lado (ver registerStarterLead). userEmail viene de AuthGate
  // (login ya obligatorio) — no hace falta pedirlo de nuevo acá.
  if (userEmail) {
    const email = userEmail
    ;(token ?? Promise.resolve(''))
      .then(tk => registerStarterLead(email, lang, marketing === true, tk))
      .catch(logRejection('LicenseGate:90'))
  }
  // Recuerda la elección contra la cuenta — sin esto, loguearse desde otro
  // dispositivo volvía a mostrar esta misma pantalla de elegir plan.
  if (userId && !keepAccountPlan) setServerEntitlement(userId, 'starter').catch(logRejection('LicenseGate:93'))
}

// Cuánto se espera el token de Turnstile antes de entrar sin pantalla de planes.
const STORE_TOKEN_WAIT_MS = 4000

// C-03 (18-dic-2026): app de tienda sin compra dentro de la tienda → sin pantalla
// de planes (components/plansScreen.js). Se monta solo el captcha (aparece si
// Cloudflare pide un clic) para el alta del lead, y se entra en Starter.
function StoreStarterEntry({ onActivate, userEmail, userId }) {
  const { t, lang } = useT()
  const captcha = useRef(null)
  const started = useRef(false)
  useEffect(() => {
    // Una sola vez aunque React repita el efecto (StrictMode en desarrollo).
    if (started.current) return
    started.current = true
    const wait = new Promise(resolve => setTimeout(() => resolve(''), STORE_TOKEN_WAIT_MS))
    const token = Promise.race([captcha.current?.getToken() ?? Promise.resolve(''), wait])
    ;(async () => {
      // Con conexión lenta se llega acá sin saber qué plan tiene la cuenta (App.jsx,
      // bootTimedOut): se pregunta otra vez antes de elegir Starter por ella.
      if (await restoreAccountPro(userId)) { onActivate(); return }
      // Sin casilla de marketing: el consentimiento nunca se da por aceptado.
      recordStarterChoice({ userEmail, userId, lang, marketing: false, token })
      token.finally(() => onActivate())
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div aria-busy="true" style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '24px 16px' }}>
      <Logo size={28} />
      <Turnstile ref={captcha} action="starter" errorText={t('authGate.errorCaptcha')} />
    </div>
  )
}

async function startCheckout(product, lang, period, account) {
  const url = product === 'pro' ? checkoutFor(period).href : pricingUrl(lang)
  if (product === 'pro') trackEvent('checkout_start', { plan: checkoutPlan(period) })
  window.location.href = withCheckoutLang(url, lang, account)
}

export default function LicenseGate(props) {
  return skipPlansScreen() ? <StoreStarterEntry {...props} /> : <PlansScreen {...props} />
}

function PlansScreen({ onActivate, userEmail, userId }) {
  const { t, lang } = useT()
  const [period, setPeriod]     = useState(DEFAULT_BILLING_PERIOD)
  // App de tienda (App Store 3.1.1, Play §2): sin clave de licencia, sin precio y
  // sin checkout de Stripe. Se entra con Starter; Pro llegará con la compra de
  // la tienda (native/storePolicy.js).
  const webPay = webCheckoutAllowed(nativePlatform())
  const PLANS = usePlans(t, lang, period).filter(p => webPay || p.product === 'starter')
  const [key, setKey]           = useState('')
  const [loading, setLoading]   = useState(false)
  const [buying, setBuying]     = useState(null)
  const [error, setError]       = useState('')
  const [showHelp, setShowHelp] = useState(false)
  // "Tengo una clave": el campo se despliega a pedido y recién ahí toma el foco.
  const [showKey, setShowKey]   = useState(false)
  const keyInput = useRef(null)
  useEffect(() => { if (showKey) keyInput.current?.focus() }, [showKey])
  // El servidor dice que la cuenta puede empezar la prueba (GateTrialAction).
  const [trialEligible, setTrialEligible] = useState(false)
  // Casilla de marketing de Starter: sin marcar por defecto (doble opt-in,
  // ver marketingConsent.js). Solo se muestra con MARKETING_DOI_ENABLED: antes
  // de aplicar la migración el valor no se podría guardar y el texto promete
  // un correo de confirmación que todavía no sale.
  const [marketing, setMarketing] = useState(false)
  // SEG-1: el alta de Starter pasa por lead-submit con el token de Turnstile (sin site key: sin token).
  const captcha = useRef(null)

  async function handleActivate() {
    // Con o sin el prefijo FNOS- (la pantalla ya no lo muestra): a la cuenta
    // se guarda siempre la clave completa, la misma que valida y cifra.
    const clean = normalizeLicenseInput(key) ?? key.trim()
    if (!clean) return
    setLoading(true)
    setError('')
    try {
      const valid = await validateLicense(clean)
      if (valid) {
        // Best-effort: asocia el email de la cuenta ya autenticada (AuthGate)
        // para avisos/soporte. No bloquea la activación si falla.
        if (userEmail) setLicenseEmail(userEmail).catch(logRejection('LicenseGate:58'))
        // Guarda la key ya validada contra la cuenta para que un login en
        // otro dispositivo la revalide solo (ver App.jsx) en vez de volver
        // a pedirla.
        if (userId) setServerEntitlement(userId, 'pro', clean).catch(logRejection('LicenseGate:62'))
        onActivate()
      } else {
        setError(t('licenseGate.errorInvalid'))
        setShowHelp(true)
      }
    } catch {
      setError(t('licenseGate.errorOffline'))
    }
    setLoading(false)
  }

  async function handleBuy(product) {
    setBuying(product)
    try {
      await startCheckout(product, lang, period, { id: userId, email: userEmail })
    } catch {
      setError(t('licenseGate.errorPayment'))
      setBuying(null)
    }
  }

  function handleStarter() {
    recordStarter()
    onActivate()
  }

  // La prueba ya quedó activa en este dispositivo y en la cuenta (startProTrial).
  // Solo falta el ack local y el lead: al vencer, el servidor pasa la cuenta a Starter.
  function handleTrialStarted() {
    recordStarter({ keepAccountPlan: true })
    onActivate()
  }

  function recordStarter({ keepAccountPlan = false } = {}) {
    recordStarterChoice({ userEmail, userId, lang, marketing, token: captcha.current?.getToken(), keepAccountPlan })
  }

  const s = {
    wrap: {
      minHeight: '100dvh',
      background: 'var(--bg)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px',
      fontFamily: 'var(--sans)',
    },
    box: {
      background: 'var(--sur)',
      border: '1px solid var(--brd2)',
      borderRadius: 18,
      padding: 'clamp(20px, 6vw, 36px) clamp(16px, 5vw, 32px)',
      maxWidth: 440,
      width: '100%',
      boxShadow: 'var(--sh-2)',
    },
  }

  const note = { fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5, margin: '8px 0 0' }
  const linkBtn = { background: 'none', border: 0, padding: '0 6px', minHeight: 44, color: 'var(--grn)', fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', cursor: 'pointer', textDecoration: 'none' }
  // Con la prueba disponible, suscribirse queda como opción secundaria.
  const buyPrimary = !trialEligible

  const buyBlock = webPay && (
    <div style={{ marginTop: 12 }}>
      <PeriodToggle value={period} onChange={setPeriod} />
      <div style={note}>{t(period === 'monthly' ? 'billing.then.monthly' : 'billing.then.annual', proPriceVars(lang))}</div>
      <button
        type="button"
        className={buyPrimary ? 'fos-btn-primary' : 'fos-btn-secondary'}
        style={{ width: '100%', minHeight: 48, marginTop: 10, fontSize: 'var(--t-body)', fontWeight: 600, cursor: buying !== null ? 'not-allowed' : 'pointer' }}
        onClick={() => handleBuy('pro')}
        disabled={buying !== null}
        aria-busy={buying === 'pro' || undefined}
      >
        {buying === 'pro' ? t('licenseGate.redirecting') : t('menu.upgrade.title')}
      </button>
      <div style={note}><RenewalNote period={period} /></div>
    </div>
  )

  return (
    <div style={s.wrap}>
      <div style={s.box}>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
          <Logo size={22} />
          <div style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', color: 'var(--th)' }}>{t('licenseGate.version')}</div>
        </div>

        {webPay && (
          <div style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: 'var(--t-title-3)', fontWeight: 700, color: 'var(--tx)', margin: '0 0 4px', fontFamily: 'var(--display)' }}>{t('licenseGate.chooseTitle')}</h1>
            <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5, margin: 0, fontFamily: 'var(--sans)' }}>{t('licenseGate.chooseSub')}</p>
          </div>
        )}

        {/* Starter y Pro lado a lado (C-01). Informativas: las acciones van abajo. */}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${PLANS.length}, minmax(0, 1fr))`, gap: 8, marginBottom: 12 }}>
          {PLANS.map(p => (
            <div
              key={p.name}
              style={{
                padding: '12px 10px',
                borderRadius: 10,
                textAlign: 'center',
                border: p.highlight ? '2px solid var(--grn)' : '1px solid var(--brd)',
                background: p.highlight ? 'var(--grn-tint)' : 'var(--bg)',
                minWidth: 0,
              }}
            >
              <div style={{ fontFamily: 'var(--display)', fontSize: 'var(--t-subhead)', fontWeight: 600, color: p.highlight ? 'var(--grn)' : 'var(--tx)', marginBottom: 2 }}>{p.name}</div>
              <div className="num" style={{ fontSize: 'var(--t-title-3)', color: 'var(--tx)', marginBottom: p.note ? 0 : 4, overflowWrap: 'anywhere' }}>
                {p.price}
              </div>
              {p.note && <div className="num" style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', marginBottom: 4 }}>{p.note}</div>}
              <div style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.4 }}>{p.desc}</div>
            </div>
          ))}
        </div>

        {/* Lo que trae Pro: los primeros ítems de la lista única (C-04). App de
            tienda: sin texto sobre Pro (NAT-1, B2). */}
        {webPay && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }}>{t('pro.gate.includes')}</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.55 }}>
              {proFeatureKeys(GATE_PRO_FEATURES).map(key => <li key={key}>{t(key)}</li>)}
            </ul>
          </div>
        )}

        {error && !showKey && (
          <div role="alert" style={{ fontSize: 'var(--t-footnote)', color: 'var(--red)', marginBottom: 10, fontFamily: 'var(--sans)', padding: '8px 12px', background: 'var(--red-bg)', borderRadius: 7, lineHeight: 1.5 }}>
            <InlineIcon kind="alert" size={13} />{error}
          </div>
        )}

        {/* Acción principal: la prueba sin tarjeta si la cuenta puede (C-02);
            si no, suscribirse. */}
        {webPay && userId && config.pricing.noCardTrial === true && (
          <Suspense fallback={null}>
            <GateTrialAction onEligible={setTrialEligible} onStarted={handleTrialStarted} noteStyle={note} />
          </Suspense>
        )}
        {buyPrimary && buyBlock}

        <button
          type="button"
          className={webPay ? 'fos-btn-secondary' : 'fos-btn-primary'}
          style={{ width: '100%', minHeight: 48, marginTop: 12, fontSize: 'var(--t-body)', fontWeight: 600 }}
          onClick={handleStarter}
          disabled={buying !== null}
        >
          {t('licenseGate.starterBtn')}
        </button>
        <Suspense fallback={null}><StarterPromise style={{ marginTop: 8, textAlign: 'center' }} /></Suspense>

        {!buyPrimary && buyBlock}

        <Turnstile ref={captcha} action="starter" errorText={t('authGate.errorCaptcha')} />

        {MARKETING_DOI_ENABLED && (
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '14px 0 0', cursor: 'pointer', minHeight: 44 }}>
            <input
              type="checkbox"
              checked={marketing}
              onChange={e => setMarketing(e.target.checked)}
              style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2 }}
            />
            <span style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.45 }}>
              {t('licenseGate.marketingConsent')}
            </span>
          </label>
        )}

        {/* Enlaces chicos: la clave de la época de pago único (solo web) y el demo. */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 12, fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
          {webPay && (
            <button type="button" style={linkBtn} aria-expanded={showKey} aria-controls="lg-key" onClick={() => { setShowKey(v => !v); setError('') }}>
              {t('licenseGate.haveKey')}
            </button>
          )}
          {webPay && <span aria-hidden="true">·</span>}
          {/* En la app de tienda, el demo de adentro: el de la web tiene "Ver planes". */}
          <a href={webPay ? 'https://demo.moyiq.app/app/?demo=true' : '/app/?demo=true'} target={webPay ? '_blank' : undefined} rel="noopener noreferrer" onClick={() => trackEvent('demo_click', { from: 'licensegate' })} style={{ ...linkBtn, display: 'inline-flex', alignItems: 'center' }}>
            {t('licenseGate.demoLink')}
          </a>
        </div>

        {/* "Tengo una clave": el campo de la licencia, plegado (C-01). */}
        {webPay && showKey && (
          <div id="lg-key" style={{ marginTop: 12, paddingTop: 16, borderTop: '1px solid var(--brd)' }}>
            <label htmlFor="lg-key-input" style={{ display: 'block', fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4, fontFamily: 'var(--sans)' }}>{t('licenseGate.title')}</label>
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.6, marginBottom: 10, fontFamily: 'var(--sans)' }}>
              {t('licenseGate.subtitle')}{' '}
              <span style={{ fontFamily: 'var(--sans)', background: 'var(--sur3)', padding: '1px 6px', borderRadius: 4 }}>{t('licenseGate.keyFormat')}</span>
            </div>
            <input
              id="lg-key-input"
              ref={keyInput}
              style={{ width: '100%', padding: '12px 14px', border: 0, borderRadius: 8, fontSize: 'var(--t-callout)', fontFamily: 'var(--mono)', background: 'var(--bg)', color: 'var(--tx)', letterSpacing: 1, marginBottom: 10, boxSizing: 'border-box' }}
              type="text"
              placeholder={t('licenseGate.keyFormat')}
              value={key}
              onChange={e => { setKey(e.target.value.toUpperCase()); setError('') }}
              onKeyDown={e => e.key === 'Enter' && handleActivate()}
              spellCheck={false}
            />

            {error && (
              <div role="alert" style={{ fontSize: 'var(--t-footnote)', color: 'var(--red)', marginBottom: 10, fontFamily: 'var(--sans)', padding: '8px 12px', background: 'var(--red-bg)', borderRadius: 7, lineHeight: 1.5 }}>
                <InlineIcon kind="alert" size={13} />{error}
              </div>
            )}

            <button
              type="button"
              style={{ width: '100%', minHeight: 44, padding: 12, background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', border: 'none', borderRadius: 8, fontSize: 'var(--t-body)', fontWeight: 600, cursor: loading || !key.trim() ? 'not-allowed' : 'pointer', opacity: loading || !key.trim() ? 0.55 : 1, fontFamily: 'var(--sans)', transition: 'opacity .15s' }}
              onClick={handleActivate}
              disabled={loading || !key.trim()}
            >
              {loading ? t('licenseGate.verifying') : t('licenseGate.activateBtn')}
            </button>

            {showHelp && (
              <div style={{ marginTop: 12, padding: '12px 14px', background: 'var(--sur2)', borderRadius: 8, fontSize: 'var(--t-footnote)', color: 'var(--tm)', fontFamily: 'var(--sans)', lineHeight: 1.65 }}>
                <strong style={{ color: 'var(--tx)' }}>{t('licenseGate.helpTitle')}</strong><br />
                1. {t('licenseGate.helpStep1')}<br />
                2. {t('licenseGate.helpStep2')}<br />
                3. {t('licenseGate.helpStep3')}<br /><br />
                {t('licenseGate.helpNoEmail')}{' '}
                <a href={activateUrl(lang)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--grn)' }}>
                  {t('licenseGate.helpLink')}
                </a>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  )
}
