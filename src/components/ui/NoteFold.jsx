// src/components/ui/NoteFold.jsx
// Nota de cálculo plegada (texto-ux P3, 30-nov-2026): una explicación de cómo
// se calcula una cifra ocupa pantalla siempre y sirve una vez. Queda detrás de
// un botón de 2–4 palabras ("¿Qué incluye?", "¿Cómo se calcula?"), cerrado por
// defecto, con aria-expanded/aria-controls y 44 px de alto. El texto es el mismo
// que antes: no se recorta, solo se pliega. NO usar para avisos legales,
// de privacidad ni los exigidos por las tiendas: esos quedan siempre visibles.
import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import s from './noteFold.module.css'

export default function NoteFold({ label, children, className, testId }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={[s.fold, className].filter(Boolean).join(' ')} data-testid={testId}>
      <button type="button" className={s.toggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <span>{label}</span>
        <ChevronDown size={16} aria-hidden="true" className={s.chev} data-open={open || undefined} />
      </button>
      <div id={id} className={s.body} hidden={!open}>{children}</div>
    </div>
  )
}
