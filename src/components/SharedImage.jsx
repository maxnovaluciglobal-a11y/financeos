// src/components/SharedImage.jsx — imagen compartida a moyiq (Fase 3, 3.3).
// La app nativa la pasa como moyiq://share?image=<content://… o ruta>
// (utils/shareIntake.js). Los movimientos no tienen adjuntos: el "+" la
// muestra para que la persona escriba el monto mirándola. La imagen no se
// copia, no se guarda con el movimiento y no sale del dispositivo.
// 3.4: si la app trae la lectura de texto (native/ocr.js), "Leer movimientos
// de esta imagen" la pasa a Importar, que la lee en el teléfono y abre la
// revisión (utils/statementIntake.js).
import { useState } from 'react'
import { useT } from '../i18n/useT.js'
import { LateStringsGate } from '../i18n/late/strings.js'
import css from './QuickAddForm.module.css'
import { recognizeAvailable } from '../native/ocr.js'
import { requestStatementImage } from '../utils/statementIntake.js'
import { navigateTo } from './quickAddBus.js'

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
  const canRead = !!image && recognizeAvailable()
  const read = () => { if (requestStatementImage(image)) navigateTo('import') }
  return (
    <div role="status" className={css.intake} data-testid="shared-image">
      <div className={css.intakeTitle}>{t('share.image.title')}</div>
      {src && !broken && (
        <img src={src} alt={t('share.image.alt')} onError={() => setBroken(true)}
          style={{ display: 'block', maxWidth: '100%', maxHeight: 220, margin: '6px auto', borderRadius: 'var(--r)', objectFit: 'contain' }} />
      )}
      <div className={css.intakeNote}>{t(src && !broken ? (canRead ? 'share.image.noteOcr' : 'share.image.note') : 'share.image.error')}</div>
      {canRead && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="fos-link" onClick={read} style={{ minHeight: 44, fontWeight: 600 }}>{t('share.image.read')}</button>
          <div className={css.intakeNote}>{t('share.image.readNote')}</div>
        </div>
      )}
    </div>
  )
}
