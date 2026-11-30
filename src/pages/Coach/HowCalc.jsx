// src/pages/Coach/HowCalc.jsx — nota plegada "¿Cómo se calcula?" (30-nov-2026,
// texto-ux P3): las notas de cálculo de más de 12 palabras no ocupan la
// pantalla siempre; quedan a un toque. Cerrada por defecto, botón de 44 px con
// aria-expanded y foco visible. La usan Señales del mes y la proyección de fin
// de mes (Panorama e Inicio). No es para avisos legales: esos quedan a la vista.
import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import s from './howCalc.module.css'

export default function HowCalc({ label, children, className = '' }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={`${s.fold} ${className}`}>
      <button type="button" className={s.toggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <span>{label}</span>
        <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <div id={id} className={s.body} hidden={!open}>{children}</div>
    </div>
  )
}
