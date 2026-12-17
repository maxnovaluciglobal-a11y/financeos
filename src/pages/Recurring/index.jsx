// src/pages/Recurring/index.jsx — "Pagos fijos": lo que se repite cada mes.
// Dos pestañas (1-dic-2026, decisión de Walter): "Pagos fijos" y
// "Suscripciones" (la pantalla que antes era aparte, pages/Subscriptions/, se
// carga acá tal cual). La pestaña vive en history.state (recTabs.js); el id de
// página 'subscriptions' es un alias que abre la segunda (navConfig.js).
// Pestaña Pagos fijos: arriba, el mes activo (previstos con ✓ / cambiar monto /
// omitir); abajo, las reglas: crear, editar, pausar, terminar, registro
// automático e historial de montos. Las reglas de Suscripciones y Deudas se
// editan en su fuente (la pestaña Suscripciones, la página Deudas); acá se
// pueden pausar y ver. Ver utils/recurring.js.
import { sourceKey } from '../../utils/recurringLabels.js'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Plus, ChevronDown, Repeat } from 'lucide-react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { PageHeader, Card, CardHeader, FormGroup, FormRow, Btn, Alert, SegmentedControl } from '../../components/ui/index.jsx'
import Money, { useMoney } from '../../components/Money.jsx'
import { PAGE_STATE_EVENT } from '../../components/layout/pageStack.js'
import { tabFromState, withTab, subIdToEdit, REC_TAB_DEFAULT } from './recTabs.js'
import { activeSubsSummary, shortDate } from '../Subscriptions/subsList.js'
import OccurrenceRow from '../../components/recurring/OccurrenceRow.jsx'
import { useOccurrenceActions } from '../../components/recurring/useOccurrenceActions.js'
import s from '../../components/recurring/recurring.module.css'
import { freqText } from '../../components/recurring/labels.js'
import {
  monthPlan, pendingTotals, amountAt, monthOf, nextDueOccurrence, withAmountFrom, FREQS, addDays,
} from '../../utils/recurring.js'
import {
  fmtMoney, currencySymbol, currentMonth, localDateStr, getCategoriesExpense, getCategoriesIncome, catLabel, METHODS, methodLabel, monthYearLabel,
} from '../../utils/index.js'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import Sheet from '../../components/ui/Sheet.jsx'

// Próximos 12 meses, cuotas y ✓ "pagado este mes" (24-nov-2026): con lazy(),
// sin imports estáticos nuevos (el mapa de precarga de la entrada no crece).
const ProjectionCard = lazy(() => import('../../components/ahead/ProjectionCard.jsx'))
// La pestaña Suscripciones (gráficos incluidos) solo se descarga al abrirla.
const Subscriptions = lazy(() => import('../Subscriptions/index.jsx'))
const RuleAheadMeta = lazy(() => import('../../components/ahead/pageBits.jsx').then(m => ({ default: m.RuleAheadMeta })))
const InstallmentFields = lazy(() => import('../../components/ahead/pageBits.jsx').then(m => ({ default: m.InstallmentFields })))
const instOf = (rule) => {
  const total = Math.floor(Number(rule?.installments?.total) || 0)
  return total > 0 ? { total, before: Math.min(total, Math.floor(Number(rule.installments.before) || 0)) } : null
}

const EMPTY = (today) => ({
  kind: 'expense', description: '', amount: '', category: 'Vivienda', method: METHODS[0] || '',
  freq: 'monthly', day: String(Number(today.slice(8, 10))), start: today, end: '', amountMode: 'fixed', autoConfirm: false,
})

function RuleForm({ initial, onSave, onCancel, settings }) {
  const { t, lang } = useT()
  const today = localDateStr()
  const [f, setF] = useState(() => initial ? {
    kind: initial.kind, description: initial.description, amount: String(amountAt(initial, currentMonth())),
    category: initial.category, method: initial.method || '', freq: initial.schedule?.freq || 'monthly',
    day: String(initial.schedule?.day ?? ''), start: initial.startDate, end: initial.endDate || '',
    amountMode: initial.amountMode || 'fixed', autoConfirm: !!initial.autoConfirm,
    instTotal: String(instOf(initial)?.total || ''), instBefore: String(instOf(initial)?.before || ''),
  } : { ...EMPTY(today), instTotal: '', instBefore: '' })
  const [err, setErr] = useState('')
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const cats = f.kind === 'income' ? getCategoriesIncome(settings) : getCategoriesExpense(settings)
  const needsDay = f.freq === 'monthly' || f.freq === 'yearly'

  async function submit(e) {
    e.preventDefault()
    const amt = Number(String(f.amount).replace(',', '.'))
    if (!f.description.trim()) { setErr(t('rec.form.errDesc')); return }
    if (!(amt > 0)) { setErr(t('rec.form.errAmount')); return }
    // Cuotas (opcional, solo gastos manuales): "4 de 12" y fin automático.
    const instTotal = Math.floor(Number(f.instTotal) || 0)
    const instBefore = Math.floor(Number(f.instBefore) || 0)
    if (instTotal > 0 && instBefore > instTotal) { setErr(t('ahead.form.errInst')); return }
    const day = f.day === 'last' ? 'last' : Math.min(31, Math.max(1, Number(f.day) || Number(f.start.slice(8, 10)) || 1))
    const schedule = { freq: f.freq, anchorDate: f.start, ...(needsDay ? { day } : {}) }
    let rule = {
      ...(initial || {}),
      kind: f.kind, source: initial?.source || 'manual', description: f.description.trim(), category: f.category || cats[0],
      method: f.kind === 'expense' ? f.method : undefined, amountMode: f.amountMode,
      schedule, startDate: f.start, autoConfirm: f.autoConfirm, paused: initial?.paused || false, skipped: initial?.skipped || [],
    }
    const canInst = f.kind === 'expense' && (initial?.source || 'manual') === 'manual'
    if (canInst && instTotal > 0) rule.installments = { total: instTotal, before: Math.max(0, instBefore) }
    else delete rule.installments
    if (rule.installments || initial?.installments) {
      // Fin automático = fecha de la última cuota: se recalcula si cambian las
      // cuotas, el inicio o el calendario, y se borra si se quitan las cuotas.
      const { resolveInstallmentEnd } = await import('../../utils/ahead.js')
      const { endDate, autoEnd } = resolveInstallmentEnd(initial, rule, f.end)
      if (endDate) rule.endDate = endDate; else delete rule.endDate
      if (rule.installments && autoEnd) rule.installments.autoEnd = true
    } else if (f.end) rule.endDate = f.end
    else delete rule.endDate
    if (!initial) rule.amounts = [{ from: monthOf(f.start), amount: amt }]
    else if (amountAt(initial, currentMonth()) !== amt) rule = withAmountFrom(rule, currentMonth(), amt)
    onSave(rule)
  }

  // Revisión 17-dic-2026: el formulario va en una hoja, no incrustado en la
  // página (se veía a formulario web al pie de una lista larga).
  return (
    <>
      <h2 className={s.sheetTitle}>{initial ? t('rec.form.title.edit') : t('rec.form.title.new')}</h2>
      <form onSubmit={submit} noValidate>
        {err && <Alert type="danger">{err}</Alert>}
        {!initial && (
          <div role="group" aria-label={t('rec.form.kind')} style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {['expense', 'income'].map(k => (
              <button key={k} type="button" className="fos-chip fos-chip--tall" aria-pressed={f.kind === k}
                onClick={() => setF(p => ({ ...p, kind: k, category: (k === 'income' ? getCategoriesIncome(settings) : getCategoriesExpense(settings))[0] }))}>
                {t(`rec.kind.${k}`)}
              </button>
            ))}
          </div>
        )}
        <FormRow>
          <FormGroup label={t('rec.form.desc')}>
            <input type="text" value={f.description} placeholder={t('rec.form.descPh')} onChange={e => set('description', e.target.value)} />
          </FormGroup>
          <FormGroup label={t('rec.form.amount')}>
            <input type="number" inputMode="decimal" min="0" step="any" value={f.amount} placeholder="0" onChange={e => set('amount', e.target.value)} />
          </FormGroup>
        </FormRow>
        {initial && <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', margin: '-4px 0 10px' }}>{t('rec.form.amountNote', { month: monthYearLabel(currentMonth()) })}</p>}
        <FormRow>
          <FormGroup label={t('rec.form.category')}>
            <SheetSelect value={f.category} onChange={e => set('category', e.target.value)}>
              {[...new Set([...(f.category && !cats.includes(f.category) ? [f.category] : []), ...cats])].map(c => <option key={c} value={c}>{catLabel(c, lang)}</option>)}
            </SheetSelect>
          </FormGroup>
          {f.kind === 'expense' && (
            <FormGroup label={t('rec.form.method')}>
              <SheetSelect value={f.method} onChange={e => set('method', e.target.value)}>
                {METHODS.map(m => <option key={m} value={m}>{methodLabel(m, lang)}</option>)}
              </SheetSelect>
            </FormGroup>
          )}
        </FormRow>
        <FormRow>
          <FormGroup label={t('rec.form.freq')}>
            <SheetSelect value={f.freq} onChange={e => set('freq', e.target.value)}>
              {FREQS.map(fr => <option key={fr} value={fr}>{t(`rec.freq.${fr}`)}</option>)}
            </SheetSelect>
          </FormGroup>
          {needsDay && (
            <FormGroup label={t('rec.form.day')}>
              <SheetSelect value={f.day} onChange={e => set('day', e.target.value)}>
                {Array.from({ length: 31 }, (_, i) => String(i + 1)).map(d => <option key={d} value={d}>{d}</option>)}
                <option value="last">{t('rec.day.last')}</option>
              </SheetSelect>
            </FormGroup>
          )}
        </FormRow>
        <FormRow>
          <FormGroup label={t('rec.form.start')}>
            <input type="date" value={f.start} onChange={e => e.target.value && set('start', e.target.value)} />
          </FormGroup>
          <FormGroup label={t('rec.form.end')}>
            <input type="date" value={f.end} min={f.start} onChange={e => set('end', e.target.value)} />
          </FormGroup>
        </FormRow>
        {f.kind === 'expense' && (initial?.source || 'manual') === 'manual' && (
          <Suspense fallback={null}>
            <InstallmentFields total={f.instTotal} before={f.instBefore} onChange={set} />
          </Suspense>
        )}
        <FormGroup label={t('rec.form.amountMode')}>
          <SheetSelect value={f.amountMode} onChange={e => set('amountMode', e.target.value)}>
            {['fixed', 'last', 'average'].map(m => <option key={m} value={m}>{t(`rec.form.mode.${m}`)}</option>)}
          </SheetSelect>
        </FormGroup>
        <label className={s.check} style={{ margin: '4px 0 2px' }}>
          <input type="checkbox" checked={f.autoConfirm} onChange={e => set('autoConfirm', e.target.checked)} />
          {t('rec.form.auto')}
        </label>
        <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', margin: '2px 0 12px 24px', lineHeight: 1.45 }}>{t('rec.form.autoHint')}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="primary" type="submit">{t('rec.form.save')}</Btn>
          <Btn variant="ghost" type="button" onClick={onCancel}>{t('common.cancel')}</Btn>
        </div>
      </form>
    </>
  )
}

// Etiqueta del origen; la de una suscripción lleva su ícono (se distingue de
// un pago fijo propio a simple vista, no solo por la palabra).
function SourceTag({ source, isIncome, t, className }) {
  return (
    <span className={className}>
      {source === 'subscription' && <Repeat size={13} strokeWidth={1.7} aria-hidden="true" />}
      {t(sourceKey(source, isIncome))}
    </span>
  )
}

function RuleRow({ rule, sym, today, plan, onEdit, onEditSub, onTogglePause, onEnd, onDelete, onToggleAuto, setPage }) {
  const { t, lang } = useT()
  const [open, setOpen] = useState(false)
  const ended = rule.endDate && rule.endDate < today
  // F-04: una cuota vencida sin confirmar sigue siendo la próxima ("Pendiente
  // desde el 5 dic"); la fecha siguiente aparece recién al confirmarla u omitirla.
  const due = !rule.paused && !ended ? nextDueOccurrence(rule, today, plan) : null
  const next = due?.date || null
  const amt = amountAt(rule, currentMonth())
  const isIncome = rule.kind === 'income'
  const history = [...(rule.amounts || [])].sort((a, b) => String(b.from).localeCompare(String(a.from)))
  // Fuente de la regla: una suscripción se edita en la pestaña Suscripciones
  // (misma pantalla); una deuda, en Deudas.
  const subId = subIdToEdit(rule)
  const sourcePage = rule.source === 'debt' ? 'debts' : null
  const fromSource = !!(subId || sourcePage)
  const detailsId = `rule-${rule.id}`
  return (
    <li className={s.row} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
      <div className={s.body}>
        <div className={s.name}>{rule.description}</div>
        <div className={s.meta}>
          {/* "Pago fijo"/"Ingreso fijo" no se repite en la pantalla Pagos fijos (Texto-UX P7). */}
          {(rule.source || 'manual') !== 'manual' && <SourceTag source={rule.source} isIncome={isIncome} t={t} className={s.tag} />}
          <span>{freqText(rule, t)}</span>
          {rule.paused && <span style={{ color: 'var(--warn)', fontWeight: 600 }}>{t('rec.rule.paused')}</span>}
          {ended && <span>{t('rec.rule.ended')}</span>}
          {rule.autoConfirm && !rule.paused && !ended && <span>{t('rec.rule.auto')}</span>}
          {/* Fecha corta, como Suscripciones (M3, 16-dic). */}
          {due && (due.overdue
            ? <span style={{ color: 'var(--neg)', fontWeight: 600 }}>{t('rec.rule.pendingSince', { date: shortDate(next, lang, today) })}</span>
            : <span>{t('rec.rule.next', { date: shortDate(next, lang, today) })}</span>)}
          <Suspense fallback={null}><RuleAheadMeta rule={rule} next={next} plan={plan} today={today} /></Suspense>
        </div>
      </div>
      <div className={s.right}>
        <span className={`${s.amt} ${isIncome ? s.amtIncome : ''}`}><Money>{`${isIncome ? '+' : '−'}${fmtMoney(amt, sym)}`}</Money></span>
        <button type="button" className={s.iconBtn} aria-expanded={open} aria-controls={detailsId}
          aria-label={t('rec.rule.detailsAria', { name: rule.description })} onClick={() => setOpen(v => !v)}>
          <ChevronDown size={18} strokeWidth={1.7} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform var(--dur) var(--ease)' }} />
        </button>
      </div>
      {open && (
        <div id={detailsId} className={s.edit} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div>
            <div className={s.groupTitle}>{t('rec.rule.history')}</div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 'var(--t-subhead)' }}>
              {history.map(h => (
                <li key={h.from} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '3px 0' }}>
                  <span style={{ color: 'var(--tm)' }}>{t('rec.rule.historyFrom', { month: monthYearLabel(h.from) })}</span>
                  <span className="num"><Money>{fmtMoney(h.amount, sym)}</Money></span>
                </li>
              ))}
            </ul>
          </div>
          {!ended && (
            <label className={s.check}>
              <input type="checkbox" checked={!!rule.autoConfirm} onChange={e => onToggleAuto(rule, e.target.checked)} />
              {t('rec.form.auto')}
            </label>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {subId
              ? <Btn size="sm" variant="ghost" onClick={() => onEditSub(subId)}>{t('rec.rule.editIn.subscription')}</Btn>
              : sourcePage
                ? <Btn size="sm" variant="ghost" onClick={() => setPage?.(sourcePage)}>{t(`rec.rule.editIn.${rule.source}`)}</Btn>
                : !ended && <Btn size="sm" variant="ghost" onClick={() => onEdit(rule)}>{t('rec.rule.edit')}</Btn>}
            {!ended && <Btn size="sm" variant="ghost" onClick={() => onTogglePause(rule)}>{rule.paused ? t('rec.rule.resume') : t('rec.rule.pause')}</Btn>}
            {!fromSource && !ended && <Btn size="sm" variant="ghost" onClick={() => onEnd(rule)}>{t('rec.rule.end')}</Btn>}
            {!fromSource && <Btn size="sm" variant="ghost" onClick={() => onDelete(rule)}>{t('rec.rule.delete')}</Btn>}
          </div>
        </div>
      )}
    </li>
  )
}

// Línea de resumen arriba de la pestaña Pagos fijos: cuántas suscripciones
// incluye y cuánto suman al mes, con "Ver" que lleva a su pestaña.
function SubsSummary({ subscriptions, sym, onView }) {
  const { t } = useT()
  const { m } = useMoney()
  const { n, monthly } = activeSubsSummary(subscriptions)
  if (n === 0) return null
  return (
    <p className={s.subsLine}>
      <Repeat size={15} strokeWidth={1.7} aria-hidden="true" className={s.subsIcon} />
      {t(n === 1 ? 'rec.subsLine.one' : 'rec.subsLine.many', { n, v: m(fmtMoney(monthly, sym)) })}
      {/* Espacios que no cortan a los dos lados del punto: "Ver" nunca queda solo
          en su renglón (ronda 3); si no entra, baja con la cifra. */}
      <span aria-hidden="true">{'\u00a0·\u00a0'}</span>
      <button type="button" className={s.subsLink} onClick={onView} aria-label={t('rec.page.viewSubs')}>{t('rec.subsLine.view')}</button>
    </p>
  )
}

export default function Recurring({ setPage, initialTab = REC_TAB_DEFAULT }) {
  const ctx = useApp()
  const { t } = useT()
  const { settings, incomes, expenses, subscriptions, debts } = ctx
  // Pestaña: la de esta entrada del historial (recarga, atrás) o la pedida
  // por el alias 'subscriptions'. Cambiarla reescribe la entrada, no apila.
  const [tab, setTabState] = useState(() => tabFromState(typeof history !== 'undefined' ? history.state : null, initialTab))
  const [editSubId, setEditSubId] = useState(null)
  function setTab(next) {
    setTabState(next)
    try { history.replaceState(withTab(history.state, next), '') } catch { /* sin historial: queda en memoria */ }
  }
  // setPage('subscriptions') con esta pantalla ya abierta (usePageStack).
  useEffect(() => {
    const on = () => setTabState(tabFromState(history.state, REC_TAB_DEFAULT))
    window.addEventListener(PAGE_STATE_EVENT, on)
    return () => window.removeEventListener(PAGE_STATE_EVENT, on)
  }, [])
  const openSubEdit = (id) => { setEditSubId(id); setTab('subs') }
  const nActiveSubs = activeSubsSummary(subscriptions).n
  const rules = useMemo(() => (Array.isArray(ctx.recurring) ? ctx.recurring : []), [ctx.recurring])
  const sym = currencySymbol(settings.currency, settings.language)
  const activeMonth = settings.activeMonth || currentMonth()
  const today = localDateStr()
  const [form, setForm] = useState(null) // null | 'new' | rule
  const { confirm, confirmMany, skip, unskip, live } = useOccurrenceActions()

  const plan = useMemo(() => monthPlan(rules, activeMonth, { incomes, expenses, today }), [rules, activeMonth, incomes, expenses, today])
  // ✓ "Pagado este mes" de cada regla: siempre el mes calendario, no el activo.
  const thisMonthPlan = useMemo(() => (activeMonth === today.slice(0, 7) ? plan : monthPlan(rules, today.slice(0, 7), { incomes, expenses, today })),
    [plan, activeMonth, rules, incomes, expenses, today])
  const totals = pendingTotals(plan, { personalOnly: false })
  const due = plan.filter(o => o.status === 'pending' && o.date <= today)

  const sorted = useMemo(() => {
    const rank = (r) => (r.endDate && r.endDate < today) ? 2 : r.paused ? 1 : 0
    return [...rules].sort((a, b) => rank(a) - rank(b) || (a.kind === b.kind ? 0 : a.kind === 'income' ? -1 : 1) ||
      String(a.description).localeCompare(String(b.description)))
  }, [rules, today])

  async function save(rule) {
    await ctx.saveRule(rule)
    ctx.showToast?.(t(form === 'new' ? 'rec.toast.created' : 'rec.toast.saved'), 'ok')
    setForm(null)
  }
  async function togglePause(rule) {
    if (rule.source === 'subscription') {
      const sub = (subscriptions || []).find(x => x.id === rule.sourceId)
      if (sub) { await ctx.updateSubscription({ ...sub, status: rule.paused ? 'active' : 'inactive', updatedAt: new Date().toISOString() }); return }
    }
    await ctx.saveRule({ ...rule, paused: !rule.paused })
    ctx.showToast?.(t(rule.paused ? 'rec.toast.resumed' : 'rec.toast.paused'), 'ok')
  }
  async function end(rule) {
    await ctx.saveRule({ ...rule, endDate: addDays(today, -1) < rule.startDate ? rule.startDate : addDays(today, -1) })
    ctx.showToast?.(t('rec.toast.ended'), 'ok')
  }
  const del = (rule) => ctx.deleteWithUndo?.('recurring', rule, t('common.deleted'), t('common.undo'))
  const toggleAuto = (rule, on) => ctx.saveRule({ ...rule, autoConfirm: on })

  return (
    <div className="stack">
      <PageHeader title={t('rec.title')} sub={t('rec.sub')} />
      <div data-tour="rec-tabs">
        <SegmentedControl idBase="rec" label={t('rec.tabs.label')} value={tab} onChange={setTab}
          options={[
            { value: 'fixed', label: t('rec.tab.fixed') },
            { value: 'subs', label: nActiveSubs > 0 ? t('rec.tab.subs', { n: nActiveSubs }) : t('subs.title') },
          ]} />
      </div>

      {tab === 'subs' ? (
        <div role="tabpanel" id="rec-panel-subs" aria-labelledby="rec-tab-subs">
          <Suspense fallback={null}>
            <Subscriptions embedded editId={editSubId} onEditOpened={() => setEditSubId(null)} />
          </Suspense>
        </div>
      ) : (
      <div role="tabpanel" id="rec-panel-fixed" aria-labelledby="rec-tab-fixed" className="stack">
      {/* F-08: "Nuevo" arriba (antes, más de 40 filas abajo). */}
      <div data-tour="rec-new" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <SubsSummary subscriptions={subscriptions} sym={sym} onView={() => setTab('subs')} />
        <Btn variant="primary" onClick={() => setForm('new')}><Plus size={16} strokeWidth={2} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-3px' }} />{t('rec.page.new')}</Btn>
      </div>

      <Card data-tour="rec-month">
        <CardHeader title={t('rec.page.thisMonth', { month: monthYearLabel(activeMonth) })} />
        {plan.length === 0 ? (
          <p className={s.empty} style={{ marginTop: 0 }}>{rules.length ? t('rec.page.noneThisMonth') : t('rec.page.empty')}</p>
        ) : (
          <>
            {totals.count > 0 && (
              <div className={s.totals} style={{ marginTop: 0, marginBottom: 6 }}>
                <span>{t('rec.pending.line')}</span>
                {totals.income > 0 && <span className={s.inc}><Money>+{fmtMoney(totals.income, sym)}</Money></span>}
                {totals.expense > 0 && <span className={s.exp}><Money>−{fmtMoney(totals.expense, sym)}</Money></span>}
              </div>
            )}
            <ul className={s.rows}>
              {plan.map(o => <OccurrenceRow key={o.key} occ={o} sym={sym} onConfirm={confirm} onSkip={skip} onUnskip={unskip} hideFixedTag />)}
            </ul>
            {due.length > 1 && (
              <div style={{ marginTop: 12 }}>
                <button type="button" className="fos-btn-primary" onClick={() => confirmMany(due)} style={{ width: 'auto', padding: '0 18px' }}>
                  {t('rec.sheet.confirmDue.many', { n: due.length })}
                </button>
              </div>
            )}
          </>
        )}
        <div role="status" aria-live="polite" className="sr-only">{live}</div>
      </Card>

      <Card>
        <CardHeader title={t('rec.page.rules', { n: rules.length })} />
        {sorted.length === 0 ? (
          <p className={s.empty} style={{ marginTop: 0 }}>{t('rec.page.empty')}</p>
        ) : (
          <ul className={s.rows}>
            {sorted.map(r => (
              <RuleRow key={r.id} rule={r} sym={sym} today={today} setPage={setPage} plan={thisMonthPlan}
                onEdit={(rule) => setForm(rule)} onEditSub={openSubEdit} onTogglePause={togglePause} onEnd={end} onDelete={del} onToggleAuto={toggleAuto} />
            ))}
          </ul>
        )}
      </Card>

      {/* F-08: los próximos 12 meses van al final (antes, entre lo del mes y la lista). */}
      {rules.length > 0 && (
        <Suspense fallback={null}>
          <ProjectionCard rules={rules} debts={debts} incomes={incomes} expenses={expenses} sym={sym} />
        </Suspense>
      )}
      </div>
      )}

      <Sheet open={!!form} onClose={() => setForm(null)} ariaLabel={form && form !== 'new' ? t('rec.form.title.edit') : t('rec.form.title.new')} maxWidth={520}>
        {form && <RuleForm key={form === 'new' ? 'new' : form.id} initial={form === 'new' ? null : form} settings={settings} onSave={save} onCancel={() => setForm(null)} />}
      </Sheet>
    </div>
  )
}
