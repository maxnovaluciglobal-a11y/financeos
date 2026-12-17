// src/components/ui/ProGate.jsx
// Muestra un bloqueo orientativo si el plan activo no es Pro.
// Lee la licencia FNOS-XXXX desde settings (vía usePlan) con fallback a config.plan.
// Es solo cosmético: los límites reales viven del lado del servidor.
//
// Uso:
//   <ProGate featureKey="nav.advisorMode"><ComponentePro /></ProGate>
//   <ProGate feature={t('cf.proGateFeature')}>…</ProGate>   (texto ya traducido)
//
// T04 (07-oct-2026): todo el texto pasa por i18n (pro.gate.*). El título es
// neutro ("{feature} está en Pro"), así que la vieja prop `feminine` ya no hace
// nada (se acepta para no romper usos existentes). El precio sale de
// config.pricing con formato según idioma (utils/pricing.js, proPriceLabel: el
// formato único de C-21, que sigue al selector anual/mensual). El CTA abre la
// landing en una pestaña nueva: en la PWA instalada en iOS (standalone), una
// navegación en la misma pestaña deja a la persona fuera de la app sin forma
// de volver.
//
// Modelo A (26-nov-2026): la prueba de 14 días es SIN tarjeta y se empieza acá
// mismo (TrialStartButton → start_pro_trial) si la cuenta todavía puede. Comprar
// va siempre a los Payment Links sin prueba, con la elección anual/mensual.

import { useId, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { ProStripSlot } from './proStripSlot.js'
import { usePlan } from '../../hooks/usePlan.js'
import { useAccount } from '../../hooks/useAccount.js'
import PeriodToggle from './PeriodToggle.jsx'
import RenewalNote from './RenewalNote.jsx'
import { useT } from '../../i18n/useT.js'
import config from '../../config.js'
import { proPriceLabel, withCheckoutLang, checkoutFor, checkoutPlanForHref, DEFAULT_BILLING_PERIOD } from '../../utils/pricing.js'
import TrialStartButton from './TrialStartButton.jsx'
import { useProTrial } from '../../core/proTrial.js'
import { useTrialUiT } from '../proTrial/uiDict.js'
import { canShowWebCheckout } from '../../native/storePolicy.js'
import { trackEvent } from '../../utils/webAnalytics.js'
import { IconIQScore } from '../icons/Icons.jsx'
import { initialSearch, planParam } from '../../utils/deepLink.js'
import { navigateTo } from '../quickAddBus.js'
import { gateBackAction } from './gateBack.js'
import { proFeatureKeys } from '../../utils/proFeatures.js'
import styles from './ui.module.css'

// C-04 (17-dic-2026): lo que trae Pro sale de la lista única (utils/proFeatures.js);
// la tarjeta muestra los primeros 4. Ya no se acepta una lista propia por pantalla.
export const PRO_GATE_FEATURES = 4
export const DEFAULT_PRO_BENEFITS = proFeatureKeys(PRO_GATE_FEATURES)

// PRD-4 (20-oct-2026): el valor de Pro se ve antes de pagar.
//  - Demo (todo abierto): una insignia "PRO" junto al título de la página
//    (Texto-UX, 30-nov-2026: antes era una franja de 3 líneas en 4 pantallas).
//    Al tocarla se despliega el texto completo (pro.demo.strip; en la app de
//    tienda su variante @native, sin precio ni prueba: storePolicy.js).
//  - Sin Pro: debajo de la tarjeta, una vista previa de la herramienta con
//    los datos de la persona, desenfocada e inerte (no se lee ni se usa: el
//    resultado queda bloqueado). preview={false} la apaga.
export function DemoProChip({ t, days }) {
  const [open, setOpen] = useState(false)
  const noteId = useId()
  return (
    <>
      <button type="button" className={styles.proChipBtn} aria-expanded={open} aria-controls={noteId}
        onClick={() => setOpen(v => !v)}>
        <span className={styles.proChip}>PRO<ChevronDown size={12} strokeWidth={2.2} aria-hidden="true" data-open={open || undefined} /></span>
        <span className="sr-only">, {t('pro.demo.chipHint')}</span>
      </button>
      <p id={noteId} role="note" hidden={!open} className={styles.proChipNote}>{t('pro.demo.strip', { days })}</p>
    </>
  )
}

// eslint-disable-next-line no-unused-vars
export default function ProGate({ children, feature, featureKey, feminine, preview = true }) {
  const { isPro } = usePlan()
  const trialState = useProTrial()
  const { t: tt } = useTrialUiT()
  const { t, lang } = useT()
  const account = useAccount()
  // APP-N3 (C-39): la misma elección anual/mensual que LicenseGate y Ajustes.
  // APP-N12: ?plan=annual|monthly de la landing (también tras confirmar el correo).
  const [period, setPeriod] = useState(() => (typeof window !== 'undefined' && planParam(initialSearch(window.location.search))) || DEFAULT_BILLING_PERIOD)

  // I10: la insignia del demo va junto al título de la página si lo hay
  // (PageHead la reclama, components/ui/proStripSlot.js); si no, arriba de la herramienta.
  const [stripClaimed, setStripClaimed] = useState(false)
  const stripSlot = useMemo(() => ({
    chip: <DemoProChip t={t} days={config.pricing.trialDays} />,
    claim: () => setStripClaimed(true),
  }), [t])

  const isDemo = typeof window !== 'undefined' && window.location.search.includes('demo=true')
  if (isPro && isDemo) return (
    <ProStripSlot.Provider value={stripSlot}>
      {!stripClaimed && <div className={styles.proChipRow}>{stripSlot.chip}</div>}
      {children}
    </ProStripSlot.Provider>
  )
  if (isPro) return children

  const featureName = featureKey ? t(featureKey) : (feature || t('pro.gate.featureDefault'))
  const list = DEFAULT_PRO_BENEFITS
  const cta = checkoutFor(period)
  const trialDays = config.pricing.trialDays
  // C-21: mismo formato de precio que la pantalla de planes y la landing, según el selector.
  const price = proPriceLabel(t, period, lang)
  const ctaLabel = t('menu.upgrade.title')
  // La cuenta todavía puede empezar los 14 días sin tarjeta (lo dice el servidor).
  const canTrial = config.pricing.noCardTrial === true && trialState.status?.eligible === true
  // App de tienda: sin precio ni enlace al checkout web (native/storePolicy.js).
  const webPay = canShowWebCheckout()

  const goBack = () => {
    const a = gateBackAction(typeof history !== 'undefined' ? history.state : null)
    if (a.type === 'history') history.back()
    else navigateTo(a.page)
  }

  const gate = (
    <div style={{
      maxWidth: 520, margin: '48px auto', padding: '32px 24px',
      background: 'var(--box-bg)', border: 0,
      borderRadius: 'var(--rl)', textAlign: 'center', boxShadow: 'var(--sh-1)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }} aria-hidden="true">
        <IconIQScore size={40} />
      </div>
      <div style={{ fontFamily: 'var(--sans)', fontWeight: 600, fontSize: 'var(--t-footnote)', color: 'var(--tm)', marginBottom: 8 }}>
        {t('pro.gate.kicker')}
      </div>
      <h2 style={{ fontFamily: 'var(--display)', fontSize: 'var(--t-title-2)', fontWeight: 700, color: 'var(--tx)', marginBottom: 16, lineHeight: 1.3 }}>
        {t('pro.gate.title', { feature: featureName })}
      </h2>

      {/* App de tienda: sin lista de beneficios ni vista previa (NAT-1). Son
          publicidad de un plan que la app no vende. */}
      {webPay && <ul
        aria-label={t('pro.gate.includes')}
        style={{ listStyle: 'none', display: 'inline-flex', flexDirection: 'column', gap: 8, textAlign: 'left', margin: '0 0 20px', padding: 0 }}
      >
        {list.map(key => (
          <li key={key} style={{ display: 'flex', alignItems: 'baseline', gap: 10, fontSize: 'var(--t-body)', color: 'var(--tm)', lineHeight: 1.5 }}>
            <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 'var(--rs)', background: 'var(--color-brand)', flexShrink: 0, transform: 'translateY(-2px)' }} />
            {t(key)}
          </li>
        ))}
      </ul>}

      {!webPay && (
        <p style={{ fontSize: 'var(--t-subhead)', color: 'var(--tm)', lineHeight: 1.5 }}>
          {t('billing.native.unavailable')}
        </p>
      )}
      {/* App de tienda (C-07): sin compra ni prueba, la única acción es volver. */}
      {!webPay && (
        <button type="button" className={`${styles.btn} ${styles.btn_ghost}`} onClick={goBack} data-gate-back=""
          style={{ marginTop: 16, minHeight: 44, padding: '10px 24px' }}>
          {t('nav.goBack')}
        </button>
      )}

      {webPay && <>
      {canTrial && (
        <div style={{ maxWidth: 360, margin: '0 auto 18px' }}>
          <TrialStartButton style={{ fontSize: 'var(--t-headline)', fontWeight: 700, padding: '10px 24px', minHeight: 48, width: '100%' }} source="gate" />
          <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', marginTop: 10, lineHeight: 1.5 }}>{tt('proTrial.note')}</p>
          <p style={{ fontSize: 'var(--t-subhead)', color: 'var(--tm)', margin: '16px 0 0' }}>{tt('proTrial.orBuy')}</p>
        </div>
      )}

      <div style={{ maxWidth: 320, margin: '0 auto 16px' }}>
        <PeriodToggle value={period} onChange={setPeriod} />
        <p className="num" aria-live="polite" style={{ fontSize: 'var(--t-subhead)', color: 'var(--tm)', margin: '10px 0 0' }}>
          {price.text}
        </p>
      </div>

      <a
        href={withCheckoutLang(cta.href, lang, account)}
        onClick={() => trackEvent('checkout_start', { plan: checkoutPlanForHref(cta.href) || period })}
        target="_blank"
        rel="noopener noreferrer"
        className={`${styles.btn} ${canTrial ? styles.btn_ghost : styles.btn_primary}`}
        aria-label={`${ctaLabel} (${t('pro.gate.ctaHint')})`}
        title={t('pro.gate.ctaHint')}
        style={{ fontSize: 'var(--t-headline)', fontWeight: 700, padding: '10px 24px', minHeight: 48, textDecoration: 'none' }}
      >
        {ctaLabel}
      </a>

      <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', marginTop: 12, lineHeight: 1.5 }}>
        <RenewalNote period={period} />
      </p>
      </>}
      {preview && webPay && (
        <p style={{ fontSize: 'var(--t-subhead)', color: 'var(--tm)', marginTop: 16, lineHeight: 1.5 }}>
          {t('pro.gate.previewNote', { days: trialDays })}
        </p>
      )}
    </div>
  )

  if (!preview || !webPay) return gate
  return (
    <>
      {gate}
      <section aria-label={t('pro.gate.previewLabel')} style={{ maxWidth: 960, margin: '0 auto 32px' }}>
        <div style={{ fontFamily: 'var(--sans)', fontWeight: 600, fontSize: 'var(--t-footnote)', color: 'var(--th)', marginBottom: 8 }}>
          {t('pro.gate.previewLabel')}
        </div>
        <div inert data-pro-preview="" style={{
          position: 'relative', maxHeight: 380, overflow: 'hidden', pointerEvents: 'none', userSelect: 'none',
          filter: 'blur(4px)', borderRadius: 'var(--rl)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 55%, transparent)', maskImage: 'linear-gradient(to bottom, black 55%, transparent)',
        }}>
          {children}
        </div>
      </section>
    </>
  )
}
