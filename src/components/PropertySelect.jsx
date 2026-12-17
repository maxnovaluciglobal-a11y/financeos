// src/components/PropertySelect.jsx — elegir la propiedad de un movimiento de
// una lista (F-33, 18-dic-2026). Antes era un texto libre y un error de tipeo
// creaba otra propiedad. Las propiedades se crean en Propiedades › "Agregar
// propiedad"; un nombre viejo que no está en la lista igual se muestra (nada
// se pierde al editar).
import { useId } from 'react'
import SheetSelect from './ui/SheetSelect.jsx'
import { useT } from '../i18n/useT.js'

export default function PropertySelect({ value, onChange, names = [], style, labelStyle }) {
  const { t } = useT()
  const id = useId()
  const cur = String(value || '').trim()
  const list = cur && !names.some(n => n.toLowerCase() === cur.toLowerCase()) ? [...names, cur] : names
  const selected = list.find(n => n.toLowerCase() === cur.toLowerCase()) || ''
  return (
    <div style={{ marginBottom: 8 }}>
      <label htmlFor={id} style={labelStyle || { display: 'block', fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600, marginBottom: 3 }}>{t('projects.pick.label')}</label>
      <SheetSelect id={id} value={selected} onChange={e => onChange(e.target.value)} style={{ width: '100%', minHeight: 44, ...style }}>
        <option value="">{t('projects.pick.none')}</option>
        {list.map(n => <option key={n} value={n}>{n}</option>)}
      </SheetSelect>
    </div>
  )
}
