// src/pages/Investments/hub/InvestHero.jsx — plantilla común de las pantallas
// de Inversiones (rediseño aprobado por Walter el 17-dic-2026, etapa 1).
// Mismo orden en las 4 pestañas y en las 3 sub-pestañas de Portafolio:
//   1. la fila de pestañas del hub (InvestHub, siempre arriba);
//   2. UNA tarjeta morada compacta, siempre en el mismo lugar (InvestHero):
//      un rótulo, una cifra grande, una oración en palabras simples y un
//      gráfico (y, si hace falta, una línea chica de aviso);
//   3. una acción principal (botón lima) justo debajo, y las secundarias más
//      calladas (HeroActions);
//   4. el contenido; 5. los avisos legales al final.
// Sin cálculos propios: quien la usa pasa las cifras ya formateadas.
// sentenceSub (P-02, 18-dic-2026): una línea más chica bajo la oración (en
// Resumen, la ganancia total desde que empezaste bajo la frase del período).
// Excepción documentada (I-38, 18-dic-2026, Walter): Mercado › Mi lista y
// Mercado › Noticias e índices NO llevan esta tarjeta morada. Son listas de
// lo que sigues y del contexto del mercado, sin una cifra propia que poner
// arriba. En Mi lista la acción principal ("Seguir", botón lima) va arriba de
// la lista, como primera cosa de la pantalla (follow/ListPane.jsx); en
// Noticias, el VIX y los índices (market/Market.jsx, ed7b9d0c).
import s from './investHero.module.css'

export default function InvestHero({ id, label, value, sub = null, sentence = null, sentenceSub = null, chart = null, note = null, corner = null, tour }) {
  const labelId = `${id}-label`
  return (
    <section className={s.hero} aria-labelledby={labelId} data-hero={id} data-tour={tour}>
      <div className={s.head}>
        <h2 id={labelId} className={s.label}>{label}</h2>
        {corner && <span className={s.corner}>{corner}</span>}
      </div>
      <div className={s.value}>{value}</div>
      {sub && <div className={s.sub}>{sub}</div>}
      {sentence && <p className={s.sentence}>{sentence}</p>}
      {sentenceSub && <p className={s.sentenceSub}>{sentenceSub}</p>}
      {chart && <div className={s.chart}>{chart}</div>}
      {note && <p className={s.note}>{note}</p>}
    </section>
  )
}

/**
 * primary: { label, icon?, onClick, haspopup? } — el botón lima.
 * secondary: [{ key, label, icon?, onClick, haspopup?, disabled? }] — botones callados.
 * extra: un nodo al final de la fila (p. ej. actualizar precios).
 * stack: la principal en su propia fila aunque haya una sola secundaria (sus
 * rótulos son largos: Planificar, "Repartir un monto" / "Calcular una compra").
 */
export function HeroActions({ primary, secondary = [], extra = null, label, stack = false }) {
  if (!primary && !secondary.length) return null
  const P = primary?.icon
  return (
    <div className={s.actions} role="group" aria-label={label} data-hero-actions="" data-many={secondary.length > 1 || stack || undefined}>
      {primary && (
        <button type="button" className={s.primary} onClick={primary.onClick} aria-haspopup={primary.haspopup || undefined} data-primary="">
          {P && <P size={18} strokeWidth={2.2} aria-hidden="true" />}{primary.label}
        </button>
      )}
      {secondary.map(b => {
        const I = b.icon
        return (
          <button key={b.key} type="button" className={s.secondary} onClick={b.onClick} disabled={b.disabled} aria-haspopup={b.haspopup || undefined}>
            {I && <I size={18} strokeWidth={2} aria-hidden="true" />}{b.label}
          </button>
        )
      })}
      {extra}
    </div>
  )
}
