// src/components/ResetPassword.jsx
// Se muestra cuando App.jsx detecta el evento PASSWORD_RECOVERY (usuario
// abrió el link del correo de "olvidé mi contraseña", ver auth.js). La
// sesión ya es válida en ese momento — solo falta pedir la contraseña
// nueva y llamar updatePassword().
import { useState } from 'react'
import { InlineIcon } from './icons/SignalIcon.jsx'
import { updatePassword, MIN_PASSWORD_LENGTH } from '../core/auth.js'
import { useT } from '../i18n/useT.js'
import Logo from './Logo.jsx'

export default function ResetPassword({ onDone }) {
  const { t } = useT()
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit() {
    if (!password || password.length < MIN_PASSWORD_LENGTH) { setError(t('authGate.errorWeakPassword')); return }
    setError('')
    setLoading(true)
    const result = await updatePassword(password)
    setLoading(false)
    if (result.error) { setError(t('authGate.errorGeneric')); return }
    onDone()
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'var(--sans)' }}>
      <div style={{ background: 'var(--sur)', border: 0, borderRadius: 18, padding: '40px 36px', maxWidth: 400, width: '100%', boxShadow: 'var(--sh-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
          <Logo size={22} />
        </div>
        <h1 style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', marginBottom: 6, fontFamily: 'var(--display)' }}>
          {t('resetPassword.title')}
        </h1>
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.6, marginBottom: 20 }}>
          {t('resetPassword.subtitle')}
        </div>

        <label htmlFor="reset-password" style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--tm)', display: 'block', marginBottom: 4 }}>
          {t('authGate.passwordLabel')}
        </label>
        <input
          id="reset-password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSubmit()}
          aria-describedby="reset-password-hint"
          autoComplete="new-password"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the user arrived from the reset link to set a new password; focus moves into that field
          autoFocus
          style={{ width: '100%', padding: '12px 14px', border: 0, borderRadius: 8, fontSize: 'var(--t-callout)', fontFamily: 'var(--sans)', background: 'var(--bg)', color: 'var(--tx)', marginBottom: 4, boxSizing: 'border-box' }}
        />
        {/* Barrido 30-nov: la etiqueta dice qué es el campo; el mínimo, una sola vez debajo. */}
        <p id="reset-password-hint" style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', margin: '0 0 10px' }}>{t('authGate.passwordPlaceholderSignup')}</p>

        {error && (
          <div role="alert" style={{ fontSize: 'var(--t-footnote)', color: 'var(--red)', marginBottom: 10, marginTop: -2, fontFamily: 'var(--sans)', padding: '8px 12px', background: 'var(--red-bg)', borderRadius: 7, lineHeight: 1.5 }}>
            <InlineIcon kind="alert" size={13} />{error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading}
          style={{ width: '100%', padding: 12, background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', border: 'none', borderRadius: 8, fontSize: 'var(--t-body)', fontWeight: 600, fontFamily: 'var(--sans)', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.55 : 1, marginTop: 4 }}
        >
          {loading ? t('authGate.loading') : t('resetPassword.submitBtn')}
        </button>
      </div>
    </div>
  )
}
