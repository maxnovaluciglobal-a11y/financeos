// src/pages/Movements/MovementsList.jsx — la lista primero (UI-M3, B3a)
// Búsqueda y filtros (origen fijo/único y categoría, que llegan de la página), grupos por día con
// lo que entró y lo que salió, y filas que abren el detalle en una hoja.
// Ingresos y gastos en la misma lista (D-B): el tipo lo elige el control
// "Todos · Gastos · Ingresos" de la página. Modelo: Copilot (agrupado por día),
// Revolut (fila), Flowbite/shadcn (detalle en hoja).

import { useMemo, useState } from 'react'
import { Repeat, ArrowDownLeft, Pencil, Trash2 } from 'lucide-react'
import SwipeRow from '../../components/ui/SwipeRow.jsx'
import Amount from '../../components/Amount.jsx'
import CategoryIcon from '../../components/CategoryIcon.jsx'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useT } from '../../i18n/useT.js'
import { catName, expSubcatLabel, dateLocale, localDateStr, fmtDayMonth } from '../../utils/index.js'
import { filterMovements, groupByDay, dayLabel, isFixed, inLens } from './movementsList.js'
import { isUncategorized } from '../../utils/review.js'
import { useApp } from '../../context/AppContext.jsx'
import { prefsOf, nameFor } from '../../utils/categoryPrefs.js'
import { withCategoryStrings } from '../../i18n/categories/index.js'
import s from './movements.module.css'
// Fase 2: "Cuota 3 de 6" (2.3) y el monto original en otra moneda (2.2).
import { useMoney } from '../../components/Money.jsx'
import { fmtMoneyFor } from '../../utils/index.js'
import { isForeign } from '../../utils/fx.js'
import { isInstallment } from '../../utils/installments.js'
import { withFxStrings } from '../../i18n/fxcuotas/index.js'

const PAGE = 40

// Una fila de la lista (también la usa la hoja del día del calendario, B3b).
function MovementRowBody({ e, type = 'all', sym, lens, onOpen, onEdit, onDelete }) {
  const { t, lang } = useT()
  const { settings } = useApp() || {}
  const { m } = useMoney()
  const prefs = prefsOf(settings)
  // Nombre propio de la categoría (categoryPrefs), si la persona le puso uno.
  const catNameOf = (c) => nameFor(c, prefs, lang)
  const amt = (n) => inLens(n, lens)
  const income = e.kind === 'income'
  // Punto en lo que todavía no tiene categoría (sin categoría o "Importado").
  const uncat = isUncategorized(e)
  const name = e.name || catNameOf(e.category)
  // Deslizar es un atajo: tocar la fila abre el detalle con las mismas dos
  // acciones a la vista (causa 18).
  const swipe = [
    onEdit && { key: 'edit', label: t('movl.sheet.edit'), icon: Pencil, onClick: () => onEdit(e) },
    onDelete && { key: 'delete', label: t('movl.sheet.delete'), icon: Trash2, onClick: () => onDelete(e), danger: true },
  ].filter(Boolean)
  return (
    <SwipeRow actions={swipe}>
    <button type="button" className={s.row} aria-haspopup="dialog" onClick={() => onOpen(e)}>
      <CategoryIcon category={e.category} />
      <span className={s.rowText}>
        <span className={s.rowName}>{e.inv && <InlineIcon kind="investment" size={12} />}{name}</span>
        <span className={s.rowMeta}>
          {/* Bloque con íconos en línea (no flex): así la elipsis corta al final
              y los íconos no se encogen a 0 (M1, ronda 3). Un ingreso fijo dice
              "Ingreso fijo" una sola vez, delante, para que lo que se corte sea
              la categoría y no la etiqueta. */}
          {income && type === 'all' && <><ArrowDownLeft size={12} strokeWidth={1.8} aria-hidden="true" />{isFixed(e) ? t('movl.tag.fixedIncome') : t('movl.kind.income')}<span className={s.metaSep} aria-hidden="true">·</span></>}
          {income && type !== 'all' && isFixed(e) && <><Repeat size={12} strokeWidth={1.7} aria-hidden="true" />{t('movl.tag.fixedIncome')}<span className={s.metaSep} aria-hidden="true">·</span></>}
          {uncat && <span className={s.uncatDot} aria-hidden="true" />}
          {uncat ? <>{t('movl.uncat')}</> : catNameOf(e.category)}{e.subcategory ? ` › ${expSubcatLabel(e.subcategory, lang)}` : ''}
          {!income && isFixed(e) && <><span className={s.metaSep} aria-hidden="true">·</span><Repeat size={12} strokeWidth={1.7} aria-hidden="true" />{t('movl.tag.fixed')}</>}
          {!income && isInstallment(e.rec) && <><span className={s.metaSep} aria-hidden="true">·</span>{t('cuotas.label', { n: e.rec.inst.n, of: e.rec.inst.of })}</>}
          {isForeign(e.rec) && <><span className={s.metaSep} aria-hidden="true">·</span><span className="num">{m(fmtMoneyFor(e.rec.origAmount, e.rec.origCurrency, lang))}</span></>}
          <span className="sr-only">{`, ${fmtDayMonth(e.date)}`}</span>
        </span>
      </span>
      <Amount className={income ? `${s.rowAmt} ${s.rowAmtIn}` : s.rowAmt}
        value={income ? amt(e.amount) : -amt(e.amount)} sym={sym} plus={income} />
    </button>
    </SwipeRow>
  )
}

// Poda P2 (30-oct-2026): la búsqueda, el origen y la categoría los maneja la
// página (lupa en la fila de controles, hoja "Filtrar" y chips quitables); la
// lista solo filtra y agrupa con lo que recibe.
function MovementsList({ items, type = 'all', sym, lens, query = '', kind = 'all', category, onClearFilters, onOpen, onEdit, onDelete, empty }) {
  const { t, lang } = useT()
  const ofType = useMemo(() => filterMovements(items, { type }), [items, type])
  const filtered = useMemo(
    () => filterMovements(ofType, { query, category, kind, catNameOf: (c) => catName(c, lang) }),
    [ofType, query, category, kind, lang],
  )
  // "Ver más" vuelve a 40 cuando cambia un filtro (sin efecto: se guarda con la clave del filtro).
  const filterKey = `${type}|${query}|${kind}|${category || ''}`
  const [page, setPage] = useState({ key: filterKey, limit: PAGE })
  const limit = page.key === filterKey ? page.limit : PAGE
  const shown = filtered.slice(0, limit)
  const groups = useMemo(() => groupByDay(shown), [shown])
  const today = localDateStr()
  const filteredOn = !!(query.trim() || category || kind !== 'all')
  const amt = (n) => inLens(n, lens)

  return (
    <section aria-labelledby="movl-title" data-tour="mov-list" className={s.listSection}>
      <h2 id="movl-title" className="sr-only">{t('movl.title')}</h2>

      <p className="sr-only" role="status" aria-live="polite">{filteredOn ? t('movl.count', { n: filtered.length }) : ''}</p>

      {ofType.length === 0 ? empty : filtered.length === 0 ? (
        <div className={s.empty}>
          <p style={{ margin: '0 0 8px' }}>{t('movl.empty.filtered')}</p>
          <button type="button" className="fos-link" onClick={onClearFilters}>{t('movl.clear')}</button>
        </div>
      ) : (
        <>
          {groups.map((g) => (
            <div key={g.date} className={s.day}>
              <div className={s.dayHd}>
                <h3>{dayLabel(g.date, { today, locale: dateLocale(), t })}</h3>
                {/* Con un solo movimiento, el total repetiría el monto de la fila. */}
                {g.items.length > 1 && <span className={s.dayTotal}>
                  {g.income > 0 && (
                    <span className={s.dayIn}>
                      <span className="sr-only">{t('movl.type.income')}: </span>
                      <Amount value={amt(g.income)} sym={sym} plus />
                    </span>
                  )}
                  {(g.expense > 0 || g.income === 0) && (
                    <span>
                      <span className="sr-only">{t('movl.type.expense')}: </span>
                      <Amount value={-amt(g.expense)} sym={sym} />
                    </span>
                  )}
                </span>}
              </div>
              <ul className={s.rows}>
                {g.items.map((e) => (
                  <li key={e.key || e.id}><MovementRow e={e} type={type} sym={sym} lens={lens} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} /></li>
                ))}
              </ul>
            </div>
          ))}
          {filtered.length > limit && (
            <div className={s.more}>
              <button type="button" className="fos-link" onClick={() => setPage({ key: filterKey, limit: limit + PAGE })}>
                {t('mov.list.showMore', { n: Math.min(PAGE, filtered.length - limit) })}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// "Sin categoría" vive en la sección diferida src/i18n/categories (también
// la usa la hoja del día del calendario, B3b).
export const MovementRow = withFxStrings(withCategoryStrings(MovementRowBody))
export default withFxStrings(withCategoryStrings(MovementsList))
