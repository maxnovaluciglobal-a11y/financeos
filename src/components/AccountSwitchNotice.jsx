// src/components/AccountSwitchNotice.jsx
// Aviso de una sola vez después de cambiar de cuenta en el mismo dispositivo
// (31-oct-2026: al entrar con otra cuenta parecía que se había perdido todo).
// Dice qué cuenta está activa y que los datos de la anterior siguen guardados.
// core/deviceOwner.js deja el aviso al cambiar; acá se muestra y se borra.
import { claimAutoSheet } from '../core/autoSheet.js'
import { useState } from 'react'
import Sheet from './ui/Sheet.jsx'
import { useT } from '../i18n/useT.js'
import { readSwitchNotice, clearSwitchNotice, readDeviceOwner } from '../core/deviceOwner.js'

const h2 = { margin: '0 0 8px', fontFamily: 'var(--display)', fontSize: 'var(--t-title)', lineHeight: 'var(--t-title-lh)', fontWeight: 700, color: 'var(--tx)', overflowWrap: 'anywhere' }
const p = { fontSize: 'var(--t-body)', color: 'var(--tm)', lineHeight: 1.55, margin: '0 0 12px' }

export default function AccountSwitchNotice() {
  const { t } = useT()
  // Primera en la cola de hojas automáticas (core/autoSheet.js).
  const [notice, setNotice] = useState(() => { const n = readSwitchNotice(); if (n) claimAutoSheet('switch'); return n })
  if (!notice) return null
  const email = readDeviceOwner()?.email || ''
  const prev = notice.prev || t('accountSwitch.prevUnknown')
  function close() { clearSwitchNotice(); setNotice(null) }
  return (
    <Sheet open onClose={close} ariaLabelledby="acct-switch-title" maxWidth={460}>
      <h2 id="acct-switch-title" style={h2}>{email ? t('accountSwitch.title', { email }) : t('accountSwitch.titleNoEmail')}</h2>
      <p style={p}>{t(notice.restored ? 'accountSwitch.bodyRestored' : 'accountSwitch.bodyNew')}</p>
      <p style={p}>{t('accountSwitch.prevKept', { prev })}</p>
      <button type="button" className="fos-btn-primary" style={{ width: '100%' }} onClick={close}>{t('accountSwitch.ok')}</button>
    </Sheet>
  )
}
