// src/pages/Investments/legal/LegalNotices.jsx — avisos legales apilados,
// plegados (decisión de Walter, 17-dic-2026; barrido-inversiones "Para
// Walter" 1).
//
// Solo cambia la presentación: cada aviso muestra su primera oración y el
// botón "Ver aviso completo" abre el resto. El texto es el mismo de siempre,
// sin recortes: primera oración + resto === aviso original (se comprueba en
// legalNotices.test.js). Nada se borra: lo plegado queda en la página con
// `hidden` y vuelve al abrir.
// Accesible: un <button> nativo (Enter y Espacio), aria-expanded y
// aria-controls con los ids de cada parte plegada. Cerrado al entrar.
// Si ningún aviso tiene más de una oración, no hay botón: se ve todo.
import { useId, useState } from 'react'
import { useT } from '../../../i18n/useT.js'
// Registra los textos de Inversiones (el botón usa invest.legalFold.*).
import '../i18n/investStrings.js'
import s from './legalNotices.module.css'

// Primera oración: hasta el primer . ! ? o … seguido de espacio. No corta en
// una abreviatura de una letra ("z. B.", "p. ej."). head + rest === text.
export function splitFirstSentence(text) {
  const str = String(text ?? '')
  const re = /[.!?…](?=\s+\S)/g
  let m
  while ((m = re.exec(str))) {
    const before = str.slice(0, m.index)
    if (/(^|\s)\p{L}$/u.test(before)) continue
    // Una primera oración de menos de 4 palabras ("Herramienta educativa.")
    // no dice nada: se suma la siguiente, para que "no es asesoría" quede a la vista.
    if (before.trim().split(/\s+/).length < 4) continue
    return { head: str.slice(0, m.index + 1), rest: str.slice(m.index + 1) }
  }
  return { head: str, rest: '' }
}

// items: textos de los avisos, en el orden en que se ven. className: la clase
// de cada párrafo (la de la pantalla, para que se vean igual que antes).
export default function LegalNotices({ items, className, role }) {
  const { t } = useT()
  const base = useId()
  const [open, setOpen] = useState(false)
  const parts = (items || []).filter(Boolean).map(splitFirstSentence)
  const restIds = parts.map((p, i) => (p.rest ? `${base}-rest-${i}` : null)).filter(Boolean)
  return (
    <div className={s.wrap}>
      {parts.map((p, i) => (
        <p key={i} className={className} role={role}>
          {p.head}
          {p.rest && <span id={`${base}-rest-${i}`} hidden={!open}>{p.rest}</span>}
        </p>
      ))}
      {restIds.length > 0 && (
        <button type="button" className={s.toggle} aria-expanded={open} aria-controls={restIds.join(' ')} onClick={() => setOpen(o => !o)}>
          {t(open ? 'invest.legalFold.less' : 'invest.legalFold.more')}
        </button>
      )}
    </div>
  )
}
