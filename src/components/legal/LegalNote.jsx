// src/components/legal/LegalNote.jsx — aviso legal plegado (decisión de Walter,
// 17-dic-2026, barrido de texto "Para Walter" #1): en las pantallas de
// Finanzas que apilan avisos (Modo Profesional, Reportes, Señales del mes) se
// ve la PRIMERA oración del aviso y un botón "Ver aviso completo" que abre el
// resto. Solo cambia la presentación: el texto es exactamente el de siempre
// (primera oración + resto = el mismo string), nada se recorta ni se reescribe.
// Los PDF no pasan por acá y llevan el aviso entero.
// Cerrado por defecto; botón con aria-expanded/aria-controls (teclado nativo).
// Un aviso de una sola oración se muestra entero, sin botón.
import { useId, useState } from 'react'
import { useT } from '../../i18n/useT.js'
import s from './legalNote.module.css'

// Fin de oración: . ! ? seguidos de espacio y de una mayúscula (o un signo de
// apertura). Así "art. 21.º", "US$4.99" o "{pct}" no cortan.
const SENTENCE_END = /[.!?](?=\s+["'«“(¿¡*]?[A-ZÁÉÍÓÚÜÑÄÖ])/u

/**
 * Parte un aviso en su primera oración y el resto, sin tocar ni un carácter:
 * `first + rest === text`. Sin una segunda oración, `rest` es ''.
 * @param {unknown} text @returns {[string, string]}
 */
export function splitFirstSentence(text) {
  const str = String(text ?? '')
  const m = SENTENCE_END.exec(str)
  if (!m) return [str, '']
  const cut = m.index + 1
  return [str.slice(0, cut), str.slice(cut)]
}

/**
 * @param {{ text: string, className?: string, style?: import('react').CSSProperties, testId?: string }} props
 */
export default function LegalNote({ text, className, style, testId }) {
  const { t } = useT()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [first, rest] = splitFirstSentence(text)
  const cls = [s.note, className].filter(Boolean).join(' ')
  if (!rest) return <div className={cls} style={style} data-testid={testId}>{first}</div>
  return (
    <div className={cls} style={style} data-testid={testId}>
      <p className={s.text}>{first}<span id={id} hidden={!open}>{rest}</span></p>
      <button type="button" className={s.toggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        {t(open ? 'legal.note.hide' : 'legal.note.show')}
      </button>
    </div>
  )
}
