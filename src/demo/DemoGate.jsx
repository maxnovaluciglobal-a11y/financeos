// src/demo/DemoGate.jsx
// Gate previo al demo: pide email + nombre antes de mostrar demo.moyiq.app.
// Decisión de producto (18-sep-2026, pedido explícito): el demo pasó de
// "sin registro" a pedir estos 2 datos — revierte la decisión anterior
// documentada en memoria (demo sin fricción = ventaja competitiva). No
// bloquea si falla el registro server-side (best-effort, ver registerDemoLead)
// — el gate es para capturar el lead, no para trabar a nadie por un problema
// de red. Persistido en localStorage: una vez pasado, no se vuelve a pedir
// en el mismo dispositivo/navegador.
//
// i18n (T02, 07-oct-2026): este gate se monta ANTES de DemoProvider, así que
// useT() (que lee el idioma de useApp()) no sirve acá. Usa useTFor() con el
// idioma del demo (currentDemoLanguage: ?lang=, ?persona=, el último elegido o
// el del navegador), el mismo que después recibe el demo
// como idioma inicial (demoData.js). Lo que dice el texto tiene que ser cierto:
// registerDemoLead guarda nombre + email + consentimiento en demo_leads. Con
// MARKETING_DOI_ENABLED, la casilla marcada además dispara el correo de doble
// opt-in (send-optin-confirmation) y el texto lo dice (demoGate.consentDoi);
// sin el flag no sale ningún correo y se usa el texto viejo (demoGate.consent).
import { useRef, useState } from 'react'
import { registerDemoLead } from '../utils/licenseValidator.js'
import { MARKETING_DOI_ENABLED } from '../utils/marketingConsent.js'
import { useTFor, useLangReady } from '../i18n/useT.js'
import { currentDemoLanguage } from './demoLanguage.js'
import { Btn } from '../components/ui/index.jsx'
import Logo from '../components/Logo.jsx'
import BootSplash from '../components/ui/BootSplash.jsx'
import Turnstile from '../components/Turnstile.jsx'
import { isNativeApp } from '../native/platform.js'
import { trackEvent } from '../utils/webAnalytics.js'
import { saveDemoEmail } from './demoEmail.js'

const LS_KEY = 'fnos_demo_gate_passed'

// App de tienda: el demo abre sin pedir nombre ni correo. App Store 5.1.1 no
// deja exigir datos personales para algo que no los necesita, y el demo es lo
// que usa la revisión de Apple/Google para ver la app sin cuenta.
export function hasPassedDemoGate() {
  if (isNativeApp()) return true
  try { return localStorage.getItem(LS_KEY) === '1' } catch { return false }
}

function markPassed() {
  try { localStorage.setItem(LS_KEY, '1') } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export default function DemoGate({ onPass }) {
  const [lang] = useState(() => currentDemoLanguage())
  const { t } = useTFor(lang)
  const langReady = useLangReady(lang)
  const [email, setEmail]     = useState('')
  const [nombre, setNombre]   = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError]     = useState('')
  const [loading, setLoading] = useState(false)
  // SEG-1: token de Turnstile para lead-submit (sin site key: '' y todo igual que antes).
  const captcha = useRef(null)

  function handleSubmit(e) {
    e.preventDefault()
    const cleanEmail = email.trim()
    const cleanNombre = nombre.trim()
    if (!cleanNombre) { setError(t('demoGate.errName')); return }
    if (!EMAIL_RE.test(cleanEmail)) { setError(t('demoGate.errEmail')); return }
    setError('')
    setLoading(true)
    // No bloquea la entrada al demo por el resultado del registro — best-effort.
    ;(captcha.current?.getToken() ?? Promise.resolve(''))
      .then(token => registerDemoLead(cleanEmail, cleanNombre, consent, lang, token))
      .finally(() => {
        markPassed()
        // C-27: solo en este navegador, para rellenar «Crear cuenta» (demo/demoEmail.js).
        saveDemoEmail(cleanEmail)
        trackEvent('demo_gate_pass')
        setLoading(false)
        onPass()
      })
  }

  if (!langReady) return <BootSplash />

  const labelStyle = { display: 'block', fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }
  const inputStyle = {
    width: '100%', minHeight: 44, padding: '10px 12px', borderRadius: 'var(--r)',
    border: '1px solid var(--brd2)', fontSize: 'var(--t-callout)', fontFamily: 'var(--sans)',
  }

  return (
    <div lang={lang} style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg)',
      padding: '24px 16px',
    }}>
      <form
        onSubmit={handleSubmit}
        noValidate
        style={{
          width: '100%',
          maxWidth: 380,
          background: 'var(--sur)',
          borderRadius: 'var(--rxl)',
          padding: '32px 24px',
          boxShadow: 'var(--sh-3)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <Logo size={36} />
        </div>

        <h1 style={{
          fontFamily: 'var(--display)',
          fontSize: 'var(--t-title-2)',
          fontWeight: 700,
          color: 'var(--tx)',
          textAlign: 'center',
          margin: '0 0 8px',
        }}>
          {t('demoGate.title')}
        </h1>
        <p style={{
          fontFamily: 'var(--sans)',
          fontSize: 'var(--t-subhead)',
          color: 'var(--tm)',
          textAlign: 'center',
          margin: '0 0 24px',
          lineHeight: 1.5,
        }}>
          {t('demoGate.sub')}
        </p>

        <label style={{ display: 'block', marginBottom: 14 }}>
          <span style={labelStyle}>{t('demoGate.name')}</span>
          <input
            type="text"
            value={nombre}
            onChange={e => setNombre(e.target.value)}
            placeholder={t('demoGate.namePh')}
            autoComplete="name"
            style={inputStyle}
          />
        </label>

        <label style={{ display: 'block', marginBottom: 14 }}>
          <span style={labelStyle}>{t('demoGate.email')}</span>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder={t('authGate.emailPlaceholder')}
            autoComplete="email"
            style={inputStyle}
          />
        </label>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 18, cursor: 'pointer', minHeight: 44 }}>
          <input
            type="checkbox"
            checked={consent}
            onChange={e => setConsent(e.target.checked)}
            style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2 }}
          />
          <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.45 }}>
            {t(MARKETING_DOI_ENABLED ? 'demoGate.consentDoi' : 'demoGate.consent')}
          </span>
        </label>

        <Turnstile ref={captcha} action="demo" errorText={t('authGate.errorCaptcha')} />

        {error && (
          <div role="alert" style={{ color: 'var(--red)', fontSize: 'var(--t-subhead)', marginBottom: 12 }}>
            {error}
          </div>
        )}

        <Btn
          type="submit"
          variant="primary"
          disabled={loading}
          style={{
            width: '100%',
            minHeight: 48,
            fontSize: 'var(--t-headline)',
            fontWeight: 700,
            cursor: loading ? 'default' : 'pointer',
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? t('demoGate.loading') : t('demoGate.submit')}
        </Btn>

        <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', textAlign: 'center', marginTop: 14, lineHeight: 1.45 }}>
          {t('demoGate.foot')}
        </p>
      </form>
    </div>
  )
}
