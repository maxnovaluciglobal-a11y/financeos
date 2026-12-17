// src/pages/Dashboard/LocalAlertsCard.jsx — "Avisos de tus finanzas" en el
// Inicio (24-nov-2026). Es la forma web de los avisos locales: lo que vale HOY
// según core/localAlerts/plan.js (`current`): fijo que vence mañana,
// presupuesto al 90 %, poco margen para el resto del mes y día de cobro. Cada
// aviso se descarta con la X (por clave: el mes o la fecha, así vuelve cuando
// corresponde). Respeta los tipos apagados en Ajustes › Notificaciones y
// "Ocultar montos".
import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import { CalendarClock, ChartPie, Wallet, BadgeDollarSign, X } from 'lucide-react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { fmtMoney, currencySymbol, catName } from '../../utils/index.js'
import { ExtrasStringsGate } from '../../extras/strings.js'
import { planLocalAlerts, alertPrefs, alertText } from '../../core/localAlerts/plan.js'
import { focusAfter } from '../../utils/focusAfter.js'
import { useSnoozes } from '../../components/useSnoozes.js'
const SnoozeButton = lazy(() => import('../../components/SnoozeButton.jsx'))
import s from './localAlertsCard.module.css'

export const SEEN_KEY = 'fos_local_alerts_seen'
const MAX = 3
const ICONS = { fixedDue: CalendarClock, budget: ChartPie, left: Wallet, payday: BadgeDollarSign }
const TARGET = { fixedDue: 'recurring', budget: 'budgets', payday: 'recurring' }

// Dos o más presupuestos pasados: una sola fila, en el lugar del primero
// (barrido de texto del 16-dic, P5). La X los descarta a todos.
export function groupBudgets(list, { t, cat, amounts }) {
  const budgets = list.filter(a => a.type === 'budget')
  if (budgets.length < 2) return list
  const row = {
    type: 'budget', key: `budgetGroup:${budgets.map(a => a.key).join('|')}`, keys: budgets.map(a => a.key),
    title: t('la.budget.group', { n: budgets.length }),
    body: amounts ? budgets.map(a => t('la.budget.groupItem', { cat: cat(a.vars?.cat), pct: a.vars?.pct })).join(' · ') : t('la.budget.groupBodyHidden'),
  }
  const at = list.indexOf(budgets[0])
  return [...list.slice(0, at), row, ...list.slice(at).filter(a => a.type !== 'budget')]
}

// B8 (barrido 2 de texto, 16-dic): si el widget "Presupuesto por categoría"
// del Inicio ya muestra todas las categorías del aviso, el aviso sobra.
// `coveredCats`: categorías que el widget tiene a la vista (o null).
export function dropCoveredBudgets(list, coveredCats) {
  const budgets = list.filter(a => a.type === 'budget')
  if (!budgets.length || !coveredCats || !coveredCats.size) return { list, covered: false }
  if (!budgets.every(a => coveredCats.has(a.vars?.cat))) return { list, covered: false }
  return { list: list.filter(a => a.type !== 'budget'), covered: true }
}

function readSeen() {
  try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
}

export default function LocalAlertsCard(props) {
  return <ExtrasStringsGate><Card {...props} /></ExtrasStringsGate>
}

// `skip`: tipos que otro bloque ya muestra (en "Para hacer" del Inicio, el
// fijo que vence mañana ya está en la lista de pagos; revisión 17-dic-2026).
function Card({ setPage, onBudgetShown, budgetCats = null, skip = null }) {
  const { incomes, expenses, setAsides, budgets, recurring, settings } = useApp()
  const { t, lang } = useT()
  const [seen, setSeen] = useState(readSeen)
  // Posponer (P11): hasta mañana o por una semana, en este dispositivo.
  const { snoozed, snooze } = useSnoozes()
  const cardRef = useRef(null)
  const refocus = useRef(null) // posición de la fila descartada
  const { items, covered } = useMemo(() => {
    const prefs = alertPrefs(settings)
    const sym = currencySymbol(settings?.currency, settings?.language)
    const { current } = planLocalAlerts({ incomes, expenses, setAsides, budgets, recurring, settings })
    const fmt = { t, money: (n) => fmtMoney(n, sym), cat: (c) => catName(c, lang), amounts: prefs.amounts }
    const { list: live, covered } = dropCoveredBudgets(current.filter(a => prefs[a.type] && !seen[a.key] && !snoozed(a.key) && !(skip && skip.includes(a.type))), budgetCats)
    const items = groupBudgets(live, fmt)
      .slice(0, MAX)
      .map(a => (a.keys ? a : { ...a, keys: [a.key], ...alertText(a, fmt) }))
    return { items, covered }
  }, [incomes, expenses, setAsides, budgets, recurring, settings, seen, snoozed, t, lang, budgetCats, skip])

  // Inicio (texto-ux, 30-nov-2026): si aquí se ve un aviso de presupuesto, la
  // lectura del mes no vuelve a decir que se pasaron. Al descartarlo, vuelve.
  // Con el aviso quitado porque el widget ya lo muestra, cuenta igual (B8).
  const budgetShown = covered || items.some(a => a.type === 'budget')
  useEffect(() => {
    onBudgetShown?.(budgetShown)
    return () => onBudgetShown?.(false)
  }, [budgetShown, onBudgetShown])

  // Tras descartar, el foco pasa a la X de la fila que ocupó su lugar (o a la
  // anterior); si no quedan avisos, al título de la sección siguiente.
  useEffect(() => {
    const at = refocus.current
    if (at == null) return
    refocus.current = null
    const btns = cardRef.current?.querySelectorAll('button[data-dismiss]')
    if (btns?.length) btns[Math.min(at, btns.length - 1)].focus()
  }, [items])

  if (!items.length) return null

  function dismiss(keys, index) {
    refocus.current = index
    if (items.length === 1) focusAfter(cardRef.current)
    const next = { ...seen }
    for (const k of keys) next[k] = Date.now()
    // Lo descartado hace más de 45 días ya no hace falta recordarlo.
    const cutoff = Date.now() - 45 * 864e5
    for (const k of Object.keys(next)) if (next[k] < cutoff) delete next[k]
    setSeen(next)
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)) } catch { /* sin almacenamiento: vuelve a mostrarse al recargar */ }
  }

  return (
    <section className={s.card} ref={cardRef} aria-label={t('la.banner.aria')}>
      <ul className={s.list}>
        {items.map((a, i) => {
          const Icon = ICONS[a.type] || CalendarClock
          const to = TARGET[a.type]
          const Main = to && setPage ? 'button' : 'div'
          return (
            <li key={a.key} className={s.row}>
              <Main type={Main === 'button' ? 'button' : undefined} className={s.main} onClick={Main === 'button' ? () => setPage(to) : undefined}>
                <span className={s.icon} aria-hidden="true"><Icon size={18} strokeWidth={1.8} /></span>
                <span className={s.text}>
                  <span className={s.title}>{a.title}</span>
                  <span className={s.body}>{a.body}</span>
                </span>
              </Main>
              <Suspense fallback={null}><SnoozeButton title={a.title} className={s.snooze} onSnooze={(option) => snooze(a.keys, option)} /></Suspense>
              <button type="button" className={s.close} data-dismiss="" onClick={() => dismiss(a.keys, i)} aria-label={t('la.banner.dismiss', { title: a.title })}>
                <X size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
