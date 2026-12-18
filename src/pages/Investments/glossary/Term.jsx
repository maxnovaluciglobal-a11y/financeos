// src/pages/Investments/glossary/Term.jsx — glosario en contexto (benchmark
// 18-dic-2026, P3 / Fase 1.4). La duda aparece en la pantalla, no en la Ayuda:
// un término clave se subraya con puntos y, al tocarlo, abre una hoja chica
// con UNA oración llana y un ejemplo cotidiano (glossary/terms.js, 4 idiomas).
//  · <Term id="dividend">Dividendos</Term>: el texto visible es el de la
//    pantalla (no cambia); `label` da el nombre accesible si el visible es una
//    abreviatura ("20 d" → "Media de 20 días").
//  · <TermText text={…} ids={['cash']} />: subraya dentro de una oración ya
//    traducida la primera aparición de cada término (terms.js › match).
// Un <button> nativo (Enter y Espacio), con aria-haspopup="dialog"; la hoja
// devuelve el foco al cerrar (Sheet). Solo explica: nunca dice qué hacer.
import { useRef, useState } from 'react'
import Sheet from '../../../components/ui/Sheet.jsx'
import { useT } from '../../../i18n/useT.js'
// Registra los textos de Inversiones (invest.term.*).
import '../i18n/investStrings.js'
import { splitTerms, termEntry } from './terms.js'
import s from './term.module.css'

export function TermSheet({ id, open, onClose }) {
  const { t, lang } = useT()
  const ref = useRef(null)
  const e = termEntry(id, lang)
  if (!e) return null
  return (
    <Sheet open={open} onClose={onClose} ariaLabel={e.name} initialFocusRef={ref} maxWidth={440}>
      <div className={s.sheet} data-term-sheet={id}>
        <h2 ref={ref} tabIndex={-1} className={s.name}>{e.name}</h2>
        <p className={s.def}>{e.def}</p>
        <p className={s.ex}>{e.ex}</p>
        <p className={s.note}>{t('invest.term.note')}</p>
        <button type="button" className={s.ok} onClick={onClose}>{t('invest.term.close')}</button>
      </div>
    </Sheet>
  )
}

export default function Term({ id, children, label = null, className = '' }) {
  const { t, lang } = useT()
  const [open, setOpen] = useState(false)
  // La hoja se monta al primer toque y queda montada: así sale con su animación.
  const [used, setUsed] = useState(false)
  const btn = useRef(null)
  const e = termEntry(id, lang)
  if (!e) return <>{children}</>
  const name = label || (typeof children === 'string' ? children : e.name)
  return (
    <>
      <button ref={btn} type="button" className={`${s.term} ${className}`.trim()} data-term={id}
        aria-haspopup="dialog" aria-label={t('invest.term.aria', { term: name })}
        onClick={(ev) => { ev.stopPropagation(); setUsed(true); setOpen(true) }}>
        {children}
      </button>
      {used && <TermSheet id={id} open={open} onClose={() => { setOpen(false); btn.current?.focus?.() }} />}
    </>
  )
}

// Una oración traducida con sus términos tocables (la primera aparición de cada uno).
export function TermText({ text, ids }) {
  const { lang } = useT()
  const parts = splitTerms(text, ids, lang)
  if (parts.length === 1 && !parts[0].id) return <>{parts[0].text}</>
  return <>{parts.map((p, i) => (p.id ? <Term key={i} id={p.id}>{p.text}</Term> : <span key={i}>{p.text}</span>))}</>
}
