// src/components/proTrial/GateTrialAction.jsx — "Probar 30 días gratis" en la
// pantalla de planes (LicenseGate, C-01/C-02, 17-dic-2026). Solo aparece si el
// servidor dice que la cuenta puede empezar la prueba (quien ya la usó o pagó no
// la ve, y LicenseGate deja la suscripción como botón principal). Se carga
// diferida desde LicenseGate (fuera del JS inicial), como antes TrialGateHint.
import { useEffect, useState } from 'react'
import config from '../../config.js'
import { fetchTrialEligibility } from '../../core/proTrial.js'
import { logRejection } from '../../utils/errorLog.js'
import TrialStartButton from '../ui/TrialStartButton.jsx'
import { useTrialUiT } from './uiDict.js'

export default function GateTrialAction({ onEligible, onStarted, noteStyle }) {
  const { t } = useTrialUiT()
  const [eligible, setEligible] = useState(false)
  useEffect(() => {
    let alive = true
    fetchTrialEligibility()
      .then(ok => { if (alive) { setEligible(ok); onEligible?.(ok) } })
      .catch(logRejection('GateTrialAction'))
    return () => { alive = false }
    // Una consulta por montaje: onEligible es un setState de LicenseGate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!eligible) return null
  return (
    <div>
      <TrialStartButton
        className="fos-btn-primary"
        labelKey="proTrial.tryFree"
        source="licensegate"
        onStarted={onStarted}
        style={{ minHeight: 48, fontSize: 'var(--t-body)', fontWeight: 600 }}
      />
      <p style={noteStyle}>{t('proTrial.note', { days: config.pricing.trialDays })}</p>
    </div>
  )
}
