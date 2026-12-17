// src/components/proTrial/TrialCancelHelp.jsx — decisión 5 (18-dic-2026): «Cómo
// cancelar» a un toque desde los avisos de la prueba y Ajustes › Suscripción y
// plan. La prueba sin tarjeta no tiene cobro ni suscripción, y no hay una RPC
// para que la persona la termine antes (fnos_end_pro_trial es solo de
// service_role): cancelar = no hacer nada, termina sola y vuelve a Starter.
import { useState, useId } from 'react'
import { useT } from '../../i18n/useT.js'
import { useTrialUiT } from './uiDict.js'

export function trialEndDate(endsAt, lang) {
  if (!endsAt) return ''
  try {
    const d = new Date(endsAt)
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(lang, { day: 'numeric', month: 'long' })
  } catch { return '' }
}

export default function TrialCancelHelp({ endsAt, style }) {
  const { lang } = useT()
  const { t } = useTrialUiT()
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const date = trialEndDate(endsAt, lang)
  return (
    <div data-testid="trial-cancel-help" style={{ fontSize: 'var(--t-footnote)', lineHeight: 1.5, ...style }}>
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(v => !v)}
        style={{ background: 'none', border: 0, padding: 0, minHeight: 32, color: 'var(--tx)', textDecoration: 'underline', font: 'inherit', cursor: 'pointer' }}>
        {t('proTrial.cancel.label')}
      </button>
      <p id={bodyId} hidden={!open} style={{ margin: '4px 0 0', color: 'var(--tm)' }}>
        {date ? t('proTrial.cancel.body', { date }) : t('proTrial.cancel.bodyNoDate')}
      </p>
    </div>
  )
}
