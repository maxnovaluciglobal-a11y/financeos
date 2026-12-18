// src/pages/Budgets/buckets/BudgetBuckets.jsx — Presupuestos en tres partes
// (benchmark P4; Fase 2 · 2.4): arriba la cuenta "Ingreso − Fijos − No
// mensuales = Flexible disponible" y debajo las tres partes plegables.
//  · Fijos: solo lectura, sale de Pagos fijos (no se carga dos veces).
//  · No mensuales: gastos anuales o irregulares; "Apartar" usa el mismo
//    mecanismo de siempre (utils/setAside.js), así el Disponible ya lo cuenta.
//  · Flexible: los presupuestos por categoría de siempre (`children`).
// Las cifras salen de bucketsModel.js, que envuelve availableBreakdown (la
// cifra del Inicio). Viaja en el chunk de Presupuestos con sus textos.
import { useMemo, useState } from 'react'
import { ChevronDown, Pencil, Plus } from 'lucide-react'
import { useApp } from '../../../context/AppContext.jsx'
import { useT } from '../../../i18n/useT.js'
import { useMoney } from '../../../components/Money.jsx'
import { StateTag, Meter } from '../../../components/ledger/index.js'
import { navigateTo } from '../../../components/quickAddBus.js'
import { availableBreakdown } from '../../../utils/availableBreakdown.js'
import { periodPlan } from '../../../utils/periodPlan.js'
import { periodOf, currentPeriodKey } from '../../../utils/period.js'
import { fmtMoney, localDateStr, dateLocale } from '../../../utils/index.js'
import { logRejection } from '../../../utils/errorLog.js'
import { budgetBuckets, nonMonthlyItems, fixedRows } from './bucketsModel.js'
import NonMonthlySheet from './NonMonthlySheet.jsx'
import b from './buckets.module.css'

const MINUS = '−'

function monthName(key) {
  const [y, m] = key.split('-').map(Number)
  try { return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' }) } catch { return key }
}
function dayName(date) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  try { return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }).replace('.', '') } catch { return date }
}

function Part({ id, title, summary, amount, open, onToggle, children }) {
  return (
    <section className={b.part} aria-labelledby={`${id}-t`}>
      <button type="button" className={b.partHead} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className={b.partText}>
          <span id={`${id}-t`} className={b.partTitle}>{title}</span>
          {summary && <span className={b.partSub}>{summary}</span>}
        </span>
        {amount != null && <span className={`num ${b.partAmt}`}>{amount}</span>}
        <ChevronDown size={18} strokeWidth={1.7} aria-hidden="true" className={b.chev} />
      </button>
      <div id={id} className={b.partBody} hidden={!open}>{children}</div>
    </section>
  )
}

export default function BudgetBuckets({ activeMonth, prefs, sym, children }) {
  const app = useApp()
  const { incomes = [], expenses = [], setAsides = [], recurring = [], settings, updateSettings, addSetAside, delSetAside, showToast } = app
  const { t } = useT()
  const { m } = useMoney()
  const money = (v) => m(fmtMoney(Math.abs(v), sym))
  const signed = (v) => `${v < 0 ? MINUS : ''}${money(v)}`
  const today = localDateStr()

  const items = useMemo(() => nonMonthlyItems(settings), [settings])
  const live = useMemo(() => periodOf(activeMonth, { prefs, now: today }), [activeMonth, prefs, today])
  const plan = useMemo(() => periodPlan(recurring || [], activeMonth, { incomes, expenses, today, period: live }),
    [recurring, activeMonth, incomes, expenses, today, live])
  const breakdown = useMemo(() => availableBreakdown({ incomes, expenses, setAsides, plan, month: activeMonth, today }, live),
    [incomes, expenses, setAsides, plan, activeMonth, today, live])
  const bk = useMemo(() => budgetBuckets({ breakdown, items, setAsides, key: activeMonth, prefs }), [breakdown, items, setAsides, activeMonth, prefs])
  const fixed = useMemo(() => fixedRows(plan, live, today), [plan, live, today])
  const isCurrent = activeMonth === currentPeriodKey(today, prefs)

  const [open, setOpen] = useState(() => ({ fixed: false, nm: items.length === 0 || bk.toSetAside > 0, flex: true }))
  const toggle = (k) => setOpen(o => ({ ...o, [k]: !o[k] }))
  const [editing, setEditing] = useState(null) // null | 'new' | item
  const [busy, setBusy] = useState(false)

  async function saveItems(list) { await updateSettings({ ...settings, nonMonthly: list }) }
  async function setAsideFor(r, amount) {
    if (busy || !addSetAside) return
    setBusy(true)
    try {
      const rec = await addSetAside({ amount, date: today, dest: 'reserve', reserveId: r.item.id, description: r.item.name })
      if (!rec) return
      const key = amount < 0 ? 'bk.nm.toast.used' : 'bk.nm.toast.setAside'
      showToast?.(t(key, { v: money(amount), name: r.item.name }), 'ok', delSetAside ? {
        label: t('common.undo'),
        onAction: () => { Promise.resolve(delSetAside(rec.id)).catch(logRejection('BudgetBuckets:undo')) },
      } : undefined)
    } catch (e) {
      logRejection('BudgetBuckets:setAside')(e)
    } finally { setBusy(false) }
  }

  const nmSummary = items.length === 0 ? t('bk.nm.subEmpty')
    : bk.toSetAside > 0 ? t('bk.nm.sub', { v: money(bk.toSetAside) }) : t('bk.nm.subDone')
  const pendingNote = bk.toSetAside > 0 && isCurrent

  return (
    <>
      {/* La cuenta del mes, arriba de todo. */}
      <div className={b.eq} role="group" aria-label={t('bk.eq.aria')}>
        <p className="sr-only">
          {`${t('bk.eq.income')} ${signed(bk.income)} ${t('bk.eq.minus')} ${t('bk.eq.fixed')} ${money(bk.fixed)} ${t('bk.eq.minus')} ${t('bk.eq.nonMonthly')} ${signed(bk.nonMonthly)} ${t('bk.eq.equals')} ${t('bk.eq.flexible')} ${signed(bk.flexibleAvailable)}`}
        </p>
        <div className={b.eqRow} aria-hidden="true">
          <span className={b.term}><span className={b.lbl}>{t('bk.eq.income')}</span><span className={`num ${b.val}`}>{signed(bk.income)}</span></span>
          <span className={b.op}>{MINUS}</span>
          <span className={b.term}><span className={b.lbl}>{t('bk.eq.fixed')}</span><span className={`num ${b.val}`}>{money(bk.fixed)}</span></span>
          <span className={b.op}>{MINUS}</span>
          <span className={b.term}><span className={b.lbl}>{t('bk.eq.nonMonthly')}</span><span className={`num ${b.val}`}>{signed(bk.nonMonthly)}</span></span>
          <span className={b.op}>=</span>
          <span className={`${b.term} ${b.result}`}><span className={b.lbl}>{t('bk.eq.flexible')}</span>
            <span className={`num ${b.val}`} data-neg={bk.flexibleAvailable < 0 ? '1' : undefined}>{signed(bk.flexibleAvailable)}</span></span>
        </div>
        {pendingNote && <p className={b.eqNote}>{t('bk.eq.pending', { avail: signed(bk.available), v: money(bk.toSetAside) })}</p>}
      </div>

      <Part id="bk-fixed" title={t('bk.fixed.title')} summary={t('bk.fixed.sub')} amount={money(bk.fixed)}
        open={open.fixed} onToggle={() => toggle('fixed')}>
        {fixed.length === 0 ? (
          <div className={b.empty}>
            <p>{t('bk.fixed.empty')}</p>
            <button type="button" className="fos-btn-secondary" onClick={() => navigateTo('recurring')}>{t('bk.fixed.emptyCta')}</button>
          </div>
        ) : (
          <>
            <ul className={b.list}>
              {fixed.map(r => (
                <li key={r.key} className={b.fxRow}>
                  <span className={b.fxMain}>
                    <span className={b.name}>{r.name}</span>
                    <span className={b.meta}>{dayName(r.date)} · {t(r.paid ? 'bk.fixed.paid' : 'bk.fixed.pending')}</span>
                  </span>
                  <span className={`num ${b.amt}`}>{money(r.amount)}</span>
                </li>
              ))}
            </ul>
            <p className={b.note}>{t('bk.fixed.readOnly')}</p>
            <button type="button" className={`fos-link ${b.link}`} onClick={() => navigateTo('recurring')}>{t('bk.fixed.open')}</button>
          </>
        )}
      </Part>

      <Part id="bk-nm" title={t('bk.nm.title')} summary={nmSummary} amount={items.length ? signed(bk.nonMonthly) : null}
        open={open.nm} onToggle={() => toggle('nm')}>
        {items.length === 0 ? (
          <div className={b.empty}>
            <p>{t('bk.nm.empty')}</p>
            <button type="button" className="fos-btn-primary" onClick={() => setEditing('new')}>{t('bk.nm.add')}</button>
          </div>
        ) : (
          <>
            <ul className={b.list}>
              {bk.reserves.map(r => (
                <li key={r.item.id} className={b.nmRow}>
                  <div className={b.nmTop}>
                    <span className={b.name}>{r.item.name}</span>
                    <StateTag tone={r.tone} label={t(`bk.nm.state.${r.state}`)} />
                    <button type="button" className={b.iconBtn} aria-label={t('bk.nm.edit', { name: r.item.name })} onClick={() => setEditing(r.item)}>
                      <Pencil size={16} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  </div>
                  <span className={b.meta}>
                    {t('bk.nm.due', { month: monthName(r.dueKey) })} · {r.monthsLeft === 1 ? t('bk.nm.monthsLeft.one') : t('bk.nm.monthsLeft.many', { n: r.monthsLeft })} · {t('bk.nm.perYear', { v: money(r.item.amount) })}
                  </span>
                  <Meter className={b.meter} value={r.saved} max={r.perDue} tone={r.tone}
                    label={r.item.name}
                    valueText={t('bk.nm.meter', { saved: money(r.saved), total: money(r.perDue), name: r.item.name })} />
                  <span className={b.meta}>{t('bk.nm.progress', { saved: money(r.saved), total: money(r.perDue) })}</span>
                  {isCurrent && (r.toSetAside > 0 || (r.dueNow && r.net > 0 && !r.paid)) && (
                    <div className={b.nmActions}>
                      {r.toSetAside > 0 && (
                        <button type="button" className="fos-btn-secondary" disabled={busy} onClick={() => setAsideFor(r, r.toSetAside)}>
                          {t('bk.nm.setAside', { v: money(r.toSetAside) })}
                        </button>
                      )}
                      {r.dueNow && r.net > 0 && !r.paid && (
                        <button type="button" className="fos-btn-secondary" disabled={busy} onClick={() => setAsideFor(r, -r.net)}>{t('bk.nm.use')}</button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {!isCurrent && bk.toSetAside > 0 && <p className={b.note}>{t('bk.nm.otherMonth')}</p>}
            <button type="button" className={`fos-link ${b.link}`} onClick={() => setEditing('new')}>
              <Plus size={16} strokeWidth={1.8} aria-hidden="true" />{t('bk.nm.add')}
            </button>
          </>
        )}
      </Part>

      <Part id="bk-flex" title={t('bk.flex.title')}
        summary={bk.flexLeft < 0 ? t('bk.flex.subOver', { v: money(bk.flexLeft) }) : t('bk.flex.sub', { v: money(bk.flexLeft) })}
        open={open.flex} onToggle={() => toggle('flex')}>
        <div className="stack">{children}</div>
      </Part>

      {editing && (
        <NonMonthlySheet item={editing === 'new' ? null : editing} currency={settings?.currency || ''}
          onClose={() => setEditing(null)}
          onSave={async (it) => {
            const list = Array.isArray(settings?.nonMonthly) ? settings.nonMonthly : []
            const i = list.findIndex(x => String(x?.id) === it.id)
            await saveItems(i < 0 ? [...list, it] : list.map((x, j) => (j === i ? it : x)))
            setOpen(o => ({ ...o, nm: true }))
            setEditing(null)
          }}
          onDelete={async (it) => {
            const prev = Array.isArray(settings?.nonMonthly) ? settings.nonMonthly : []
            await saveItems(prev.filter(x => String(x?.id) !== it.id))
            setEditing(null)
            showToast?.(t('bk.nm.toast.deleted', { name: it.name }), 'ok', {
              label: t('common.undo'),
              onAction: () => { Promise.resolve(saveItems(prev)).catch(logRejection('BudgetBuckets:undoDelete')) },
            })
          }} />
      )}
    </>
  )
}
