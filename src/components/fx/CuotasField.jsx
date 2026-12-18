// src/components/fx/CuotasField.jsx — «En cuotas» en el alta rápida
// (benchmark Finanzas P14, Fase 2, 2.3). Solo con método Crédito. Cantidad
// de cuotas (3 · 6 · 12 u otra, 2 a 48), sin intereses (por defecto) o el
// total con intereses, y un resumen: "6 cuotas de $X, de dic a may".
import { CUOTAS_QUICK } from '../../utils/installments.js'
import s from './fx.module.css'

export default function CuotasField({ t, on, setOn, n, setN, other, setOther, free, setFree, total, setTotal, summary, totalPh }) {
  return (
    <div className={s.cuotas}>
      <label className={s.opt} style={{ minHeight: 44 }}>
        <input type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} style={{ width: 18, height: 18, margin: 0 }} />
        <span>{t('cuotas.toggle')}</span>
      </label>
      {on && (
        <>
          <div role="group" aria-label={t('cuotas.count')} className={s.cuotasRow}>
            {CUOTAS_QUICK.map(k => (
              <button key={k} type="button" className="fos-chip fos-chip--tall num" aria-pressed={!other && n === k}
                onClick={() => { setOther(''); setN(k) }}>{k}</button>
            ))}
            <input type="text" inputMode="numeric" className={s.cuotasOther} value={other} placeholder="…"
              aria-label={t('cuotas.other')} title={t('cuotas.other')}
              onChange={e => setOther(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </div>
          <label className={s.opt} style={{ minHeight: 44 }}>
            <input type="checkbox" checked={free} onChange={e => setFree(e.target.checked)} style={{ width: 18, height: 18, margin: 0 }} />
            <span>{t('cuotas.free')}</span>
          </label>
          {!free && (
            <input type="text" inputMode="decimal" autoComplete="off" className={s.cuotasTotal} value={total} placeholder={totalPh}
              aria-label={t('cuotas.total')} onChange={e => setTotal(e.target.value)} />
          )}
          {summary && <p className={s.summary} aria-live="polite">{summary}</p>}
          <p className={s.summary}>{t('cuotas.hint')}</p>
        </>
      )}
    </div>
  )
}
