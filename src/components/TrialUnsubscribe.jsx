// src/components/TrialUnsubscribe.jsx — página de baja de los correos de la
// prueba de Pro (C-35 / COM-10). Sin sesión ni datos locales: solo el id del
// enlace (se monta FUERA de AppProvider: nada de useT/useApp). Pide confirmar con un botón (un escáner de enlaces no da de baja a nadie).
import { useState } from 'react'
import { useTFor } from '../i18n/useT.js'
import { detectLanguage } from '../i18n/translate.js'
import Logo from './Logo.jsx'
import { unsubscribeTrial, unsubscribeKind } from '../utils/trialUnsubscribe.js'

export default function TrialUnsubscribe({ id }) {
  // Fuera de AppProvider (como DemoGate): idioma del navegador.
  const [lang] = useState(() => detectLanguage())
  const { t } = useTFor(lang)
  const [state, setState] = useState('idle') // idle | sending | done | error
  // trial: correos de la prueba de Pro; lifecycle: consejos de la cuenta (12-dic-2026).
  const [kind] = useState(() => unsubscribeKind(typeof window !== 'undefined' ? window.location.search : ''))
  const k = `unsub.${kind}`
  const onConfirm = async () => {
    setState('sending')
    setState((await unsubscribeTrial(id, { kind })) ? 'done' : 'error')
  }
  return (
    <main aria-labelledby="unsub-title" style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--bg)' }}>
      <div style={{ maxWidth: 440, width: '100%', background: 'var(--sur)', border: 0, borderRadius: 'var(--rxl)', boxShadow: 'var(--sh-2)', padding: '28px 24px' }}>
        <div style={{ marginBottom: 18 }}><Logo size={28} /></div>
        <h1 id="unsub-title" className="display" style={{ fontSize: 'var(--t-title-2)', fontWeight: 600, color: 'var(--tx)', margin: '0 0 10px' }}>{t(`${k}.title`)}</h1>
        <p role="status" aria-live="polite" style={{ fontSize: 'var(--t-body)', lineHeight: 1.55, color: 'var(--tm)', margin: '0 0 20px' }}>
          {state === 'done' ? t(`${k}.done`) : state === 'error' ? t('unsub.trial.error') : t(`${k}.body`)}
        </p>
        {state !== 'done' && (
          <button type="button" className="fos-btn-primary" disabled={state === 'sending'} onClick={onConfirm}>{t('unsub.trial.btn')}</button>
        )}
      </div>
    </main>
  )
}
