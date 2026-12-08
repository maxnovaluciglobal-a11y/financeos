// src/native/StorePaywall.jsx — compra de Pro con la App Store (iOS, RevenueCat).
// La usan ProGate y Ajustes › Suscripción y plan cuando canShowStorePurchase()
// (storePolicy.js). Planes anual y mensual con precio y periodo de la tienda,
// "Restaurar compras", la nota de renovación y los enlaces a Términos y
// Privacidad (App Store 3.1.2). Nada de Stripe ni de precios escritos a mano.
import { useEffect, useState } from 'react'
import { Btn } from '../components/ui/index.jsx'
import { useT } from '../i18n/useT.js'
import { useAccount } from '../hooks/useAccount.js'
import { LegalNotice } from '../components/AuthGate.jsx'
import { getServerEntitlement, validateLicense } from '../utils/licenseValidator.js'
import { loadPlans, purchasePlan, restorePurchases, waitForServerPro } from './storeBilling.js'

const PERIOD_KEY = { year: 'storeBilling.annual', month: 'storeBilling.monthly' }
const PRICE_KEY = { year: 'storeBilling.perYear', month: 'storeBilling.perMonth' }

// Mensaje después de comprar o restaurar, según lo que respondió la tienda y el servidor.
export function outcomeMessage({ kind, result, serverPro }) {
  if (result?.cancelled) return null
  if (result?.error) return 'storeBilling.error'
  if (serverPro) return 'storeBilling.done'
  if (kind === 'restore' && !result?.active) return 'storeBilling.nothingToRestore'
  return 'storeBilling.pending'
}

export default function StorePaywall({ compact = false }) {
  const { t, lang } = useT()
  const account = useAccount()
  const userId = account?.id || null
  const [plans, setPlans] = useState(null)   // null = cargando, [] = sin planes
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(null)     // null | 'buy' | 'restore' | 'activating'
  const [message, setMessage] = useState(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!userId) return undefined
    let alive = true
    setPlans(null)
    loadPlans(userId).then((list) => {
      if (!alive) return
      setPlans(list)
      setSelected((cur) => cur || list[0]?.id || null)
    }).catch(() => { if (alive) setPlans([]) })
    return () => { alive = false }
  }, [userId, reload])

  async function finish(kind, result) {
    let serverPro = false
    if (!result.cancelled && !result.error && (kind === 'buy' || result.active)) {
      setBusy('activating')
      serverPro = await waitForServerPro(userId, { getEntitlement: getServerEntitlement, validate: validateLicense })
    }
    setBusy(null)
    const key = outcomeMessage({ kind, result, serverPro })
    setMessage(key)
  }

  async function buy() {
    const plan = plans?.find(p => p.id === selected)
    if (!plan || !userId || busy) return
    setMessage(null)
    setBusy('buy')
    await finish('buy', await purchasePlan(userId, plan))
  }

  async function restore() {
    if (!userId || busy) return
    setMessage(null)
    setBusy('restore')
    await finish('restore', await restorePurchases(userId))
  }

  const box = { padding: compact ? '12px 14px' : '16px', margin: '11px 0', background: 'var(--color-brand-subtle)', borderRadius: 'var(--r)', textAlign: 'left' }
  const note = { fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5, margin: '10px 0 0' }

  return (
    <div data-testid="store-paywall" style={box}>
      <div style={{ fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)', marginBottom: 10 }}>{t('menu.upgrade.title')}</div>

      {plans === null && <p role="status" style={note}>{t('storeBilling.loading')}</p>}

      {plans !== null && plans.length === 0 && (
        <div>
          <p role="alert" style={note}>{t('storeBilling.unavailable')}</p>
          <Btn variant="ghost" size="sm" style={{ marginTop: 8 }} onClick={() => setReload(n => n + 1)}>{t('storeBilling.retry')}</Btn>
        </div>
      )}

      {plans?.length > 0 && (
        <>
          <div role="radiogroup" aria-label={t('storeBilling.plansLabel')} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {plans.map(p => {
              const on = p.id === selected
              return (
                <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => setSelected(p.id)}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 48,
                    padding: '10px 14px', borderRadius: 'var(--r)', cursor: 'pointer', font: 'inherit', textAlign: 'left',
                    background: 'var(--card, var(--bg))', color: 'var(--tx)',
                    border: on ? '2px solid var(--color-brand)' : '1px solid var(--brd)',
                  }}>
                  <span style={{ fontWeight: 600 }}>{t(PERIOD_KEY[p.period])}</span>
                  <span className="num">{t(PRICE_KEY[p.period], { price: p.price })}</span>
                </button>
              )
            })}
          </div>
          <Btn variant="primary" size="md" style={{ width: '100%', minHeight: 48, marginTop: 12 }} disabled={!!busy || !selected} onClick={buy}>
            {busy === 'buy' ? t('storeBilling.processing') : t('storeBilling.subscribe')}
          </Btn>
        </>
      )}

      <Btn variant="ghost" size="sm" style={{ width: '100%', minHeight: 44, marginTop: 8 }} disabled={!!busy || !userId} onClick={restore}>
        {t('storeBilling.restore')}
      </Btn>

      {busy === 'activating' && <p role="status" style={note}>{t('storeBilling.activating')}</p>}
      {message && <p role="status" style={{ ...note, color: 'var(--tx)' }}>{t(message)}</p>}

      <p style={note}>{t('storeBilling.renewal')}</p>
      <LegalNotice t={t} lang={lang} textKey="storeBilling.legal" />
    </div>
  )
}
