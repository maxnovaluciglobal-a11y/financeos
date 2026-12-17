// src/components/charts/Donut.jsx — torta de anillo en SVG puro (Inversiones,
// rediseño del 17-dic-2026). Sin librerías: un <circle> por porción con
// stroke-dasharray. Accesible: el SVG es role="img" con un aria-label que
// resume las porciones ("VOO 49 %, QQQ 20 %…") y la leyenda es texto real
// debajo (nombre, porcentaje y, si se pasa, el monto): el color nunca es la
// única pista. `variant="hero"` pinta sobre la escena morada (lima, blanco y
// lilas); por defecto, sobre una tarjeta con la paleta categórica del tema.
import s from './Donut.module.css'

// Arcos del anillo: largo y desfase de cada porción sobre la circunferencia,
// con un hueco fijo entre porciones (si hay más de una y la porción lo admite).
export function donutArcs(values, r, gap = 2) {
  const vals = (values || []).map(v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0))
  const total = vals.reduce((a, v) => a + v, 0)
  const C = 2 * Math.PI * r
  if (!(total > 0)) return []
  const many = vals.filter(v => v > 0).length > 1
  let at = 0
  return vals.map(v => {
    const full = (v / total) * C
    const len = many ? Math.max(0, full - gap) : full
    const arc = { len, offset: at, share: v / total }
    at += full
    return arc
  })
}

// "VOO 49 %, QQQ 20 %, Efectivo 8 %": lo que lee el lector de pantalla.
export function donutSummary(slices, pct) {
  const total = (slices || []).reduce((a, x) => a + (x.value > 0 ? x.value : 0), 0)
  if (!(total > 0)) return ''
  return slices.filter(x => x.value > 0).map(x => `${x.label} ${pct(x.value / total)}`).join(', ')
}

/**
 * slices: [{ key, label, value, tone, amount? }] — tone: '0'…'4', 'others', 'cash'.
 * pct(share) formatea el porcentaje; label es el título accesible del gráfico.
 */
export default function Donut({ slices, pct, label, size = 112, thickness = 16, variant = 'card', legend = true, className = '' }) {
  const r = (size - thickness) / 2
  const arcs = donutArcs((slices || []).map(x => x.value), r)
  if (!arcs.length) return null
  const C = 2 * Math.PI * r
  const summary = donutSummary(slices, pct)
  const total = slices.reduce((a, x) => a + (x.value > 0 ? x.value : 0), 0)
  return (
    <div className={`${s.donut} ${className}`} data-variant={variant}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ? `${label}: ${summary}` : summary} className={s.svg}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle className={s.track} cx={size / 2} cy={size / 2} r={r} strokeWidth={thickness} fill="none" />
          {slices.map((x, i) => (arcs[i].len > 0 ? (
            <circle key={x.key} className={s.arc} data-tone={x.tone} cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={thickness}
              strokeDasharray={`${arcs[i].len.toFixed(2)} ${(C - arcs[i].len).toFixed(2)}`} strokeDashoffset={(-arcs[i].offset).toFixed(2)} />
          ) : null))}
        </g>
      </svg>
      {legend && (
        <ul className={s.legend}>
          {slices.filter(x => x.value > 0).map(x => (
            <li key={x.key} className={s.item}>
              <span className={s.dot} data-tone={x.tone} aria-hidden="true" />
              <span className={s.name}>{x.label}</span>
              <span className={s.pct}>{pct(x.value / total)}</span>
              {x.amount != null && <span className={s.amount}>{x.amount}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
