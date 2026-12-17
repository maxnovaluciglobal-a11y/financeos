// src/components/GuestBackup.jsx — sin cuenta («Probar sin cuenta», decisión 7 del
// 18-dic-2026): la cuenta se ofrece como respaldo de lo anotado, nunca como muro.
//  - GuestBackupSheet: hoja suave, una vez, al guardar el 3.er movimiento (Shell,
//    regla de una hoja automática por sesión, core/autoSheet.js).
//  - GuestBackupCard: tarjeta fija en Ajustes y en Ajustes › Suscripción y plan.
// «Crear cuenta» lleva al registro; los datos se quedan en este dispositivo y los
// adopta la cuenta nueva (core/guestMode.js, core/deviceOwner.js).
import Sheet from './ui/Sheet.jsx'
import { useT } from '../i18n/useT.js'
import { leaveGuestForSignup } from '../core/guestMode.js'
import { LateStringsGate } from '../i18n/late/strings.js'

const h2 = { margin: '0 0 8px', fontFamily: 'var(--display)', fontSize: 'var(--t-title)', lineHeight: 'var(--t-title-lh)', fontWeight: 700, color: 'var(--tx)' }
const p = { fontSize: 'var(--t-body)', color: 'var(--tm)', lineHeight: 1.55, margin: '0 0 12px' }

export function GuestBackupSheet(props) {
  return <LateStringsGate><GuestBackupSheetInner {...props} /></LateStringsGate>
}

function GuestBackupSheetInner({ onClose }) {
  const { t } = useT()
  return (
    <Sheet open onClose={onClose} ariaLabelledby="guest-backup-title" maxWidth={460}>
      <h2 id="guest-backup-title" style={h2}>{t('guest.backup.title')}</h2>
      <p style={p}>{t('guest.backup.body')}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
        <button type="button" className="fos-btn-secondary" onClick={onClose}>{t('guest.backup.later')}</button>
        <button type="button" className="fos-btn-primary" onClick={() => leaveGuestForSignup()}>{t('guest.backup.cta')}</button>
      </div>
    </Sheet>
  )
}

export function GuestBackupCard(props) {
  return <LateStringsGate><GuestBackupCardInner {...props} /></LateStringsGate>
}

function GuestBackupCardInner() {
  const { t } = useT()
  return (
    <section aria-labelledby="guest-backup-card" data-testid="guest-backup-card"
      style={{ padding: '14px 16px', borderRadius: 'var(--r)', background: 'var(--sur2)', display: 'grid', gap: 8 }}>
      <h2 id="guest-backup-card" style={{ margin: 0, fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', fontFamily: 'var(--sans)' }}>{t('guest.backup.title')}</h2>
      <p style={{ margin: 0, fontSize: 'var(--t-subhead)', color: 'var(--tm)', lineHeight: 1.5 }}>{t('guest.backup.body')}</p>
      <button type="button" className="fos-btn-primary" style={{ justifySelf: 'start', minHeight: 44 }} onClick={() => leaveGuestForSignup()}>{t('guest.backup.cta')}</button>
    </section>
  )
}
