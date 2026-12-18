// src/components/SharedImage.jsx — imagen compartida a moyiq (Fase 3, 3.3).
// La app nativa la pasa como moyiq://share?image=<content://… o ruta>
// (utils/shareIntake.js). Los movimientos no tienen adjuntos y no hay OCR:
// el "+" la muestra para que la persona escriba el monto mirándola. La imagen
// no se copia, no se guarda con el movimiento y no sale del dispositivo.
import { useState } from 'react'
import { useT } from '../i18n/useT.js'
import { LateStringsGate } from '../i18n/late/strings.js'
import css from './QuickAddForm.module.css'

// Ruta nativa → URL que la vista web puede cargar (Capacitor.convertFileSrc).
// Sin Capacitor (la web) no hay imagen que mostrar.
export function imageSrc(ref, win = typeof window !== 'undefined' ? window : null) {
  const convert = win?.Capacitor?.convertFileSrc
  if (!ref || typeof convert !== 'function') return null
  try { return convert(ref) || null } catch { return null }
}

export default function SharedImage(props) {
  return <LateStringsGate><SharedImageInner {...props} /></LateStringsGate>
}

function SharedImageInner({ image }) {
  const { t } = useT()
  const src = imageSrc(image)
  const [broken, setBroken] = useState(false)
  return (
    <div role="status" className={css.intake} data-testid="shared-image">
      <div className={css.intakeTitle}>{t('share.image.title')}</div>
      {src && !broken && (
        <img src={src} alt={t('share.image.alt')} onError={() => setBroken(true)}
          style={{ display: 'block', maxWidth: '100%', maxHeight: 220, margin: '6px auto', borderRadius: 'var(--r)', objectFit: 'contain' }} />
      )}
      <div className={css.intakeNote}>{t(src && !broken ? 'share.image.note' : 'share.image.error')}</div>
    </div>
  )
}
