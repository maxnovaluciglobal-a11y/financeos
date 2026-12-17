// src/pages/Subscriptions/index.jsx
// Módulo de suscripciones y gastos recurrentes — FinanceOS v1.4
// Sin backend · Sin scraping · 100% local
// Desde el 1-dic-2026 es la pestaña "Suscripciones" de Pagos fijos
// (pages/Recurring/index.jsx la carga con `embedded`): sin encabezado propio.
// `editId` abre la edición de esa suscripción (al tocar su regla en la pestaña
// Pagos fijos) y `onEditOpened` avisa que ya se abrió.

import { useState, useMemo, useEffect } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { uid, subLabel, dateLocale, currentMonth, fmtPct, fmtPctPoints, localDateStr, fmtMoneyFor, currencySymbol } from '../../utils/index.js'
import { nextPaymentOn } from '../../utils/subscriptionNext.js'
import ChartCard from '../../components/charts/ChartCard.jsx'
import HorizontalBars from '../../components/charts/HorizontalBars.jsx'
import CategoryDonut from '../../components/charts/CategoryDonut.jsx'
import { PageHeader, Card, CardHeader, Btn, Alert, Empty, FormGroup, FormRow, ChoiceGroup } from '../../components/ui/index.jsx'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import Sheet from '../../components/ui/Sheet.jsx'
import NoteFold from '../../components/ui/NoteFold.jsx'
import { useMoney } from '../../components/Money.jsx'
import rs from '../../components/recurring/recurring.module.css'
import SubRow from './SubRow.jsx'
import { toggledSub, toggleKeys, shortDate, toMonthly, toAnnual, overdueSubDates } from './subsList.js'
import { monthPlan } from '../../utils/recurring.js'
import s from './subscriptions.module.css'

// ── CONSTANTES ──────────────────────────────────────────────────────────────────
export const SUB_CATEGORIES = [
  'Streaming', 'Música', 'Productividad', 'Almacenamiento',
  'Software', 'Educación', 'Salud / Gimnasio', 'Seguros',
  'Telefonía / Internet', 'Otros',
]

export const FREQ_LABELS = {
  weekly:    'Semanal',
  monthly:   'Mensual',
  quarterly: 'Trimestral',
  annual:    'Anual',
}

// I13 (QA): la fecha guardada puede quedar en el pasado; se muestra la próxima.
const nextOf = (sub) => nextPaymentOn(sub?.nextPaymentDate, sub?.frequency, localDateStr())

// ── CÁLCULOS ────────────────────────────────────────────────────────────────────
// Viven en subsList.js (puros); se reexportan para quien los importaba de acá.
export { toMonthly, toAnnual }

export function generateAlerts(subs, monthlyIncome, t = null, lang = null) {
  const tr = (key, vars, fallback) => (t ? t(key, vars) : fallback)
  const alerts = []
  const active = Array.isArray(subs) ? subs.filter(s => s.status === 'active') : []

  // Duplicados por categoría
  const byCat = {}
  active.forEach(s => {
    byCat[s.category] = (byCat[s.category] || [])
    byCat[s.category].push(s)
  })
  Object.entries(byCat).forEach(([cat, items]) => {
    if (items.length >= 2) {
      alerts.push({
        type: 'duplicate',
        msg: tr('subs.alert.duplicate', { n: items.length, cat: lang ? subLabel(cat, lang) : cat }, `${items.length} suscripciones en "${cat}". ¿Usas todas?`),
      })
    }
  })

  // % del ingreso
  if (monthlyIncome > 0) {
    const totalMonthly = active.reduce((s, sub) => s + toMonthly(sub.amount, sub.frequency), 0)
    const pct = (totalMonthly / monthlyIncome) * 100
    if (pct > 15) {
      alerts.push({
        type: 'income',
        msg: tr('subs.alert.income', { pct: fmtPct(pct / 100) }, `Tus suscripciones representan el ${fmtPct(pct / 100)} de tus ingresos mensuales.`),
      })
    }
  }

  // Sin fecha de próximo pago
  const noDate = active.filter(s => !s.nextPaymentDate)
  if (noDate.length > 0) {
    alerts.push({
      type: 'missing',
      msg: tr(noDate.length === 1 ? 'subs.alert.missing.one' : 'subs.alert.missing.many', { n: noDate.length }, `${noDate.length} suscripción${noDate.length > 1 ? 'es' : ''} sin fecha de próximo pago registrada.`),
    })
  }

  // Subió de precio desde el último cambio registrado (ver priceHistory en save())
  active.forEach(s => {
    const hist = Array.isArray(s.priceHistory) ? s.priceHistory : []
    if (hist.length === 0) return
    const last = hist[hist.length - 1]
    const prevAmt = Number(last.amount) || 0
    const curAmt = Number(s.amount) || 0
    if (prevAmt > 0 && curAmt > prevAmt) {
      const pct = ((curAmt - prevAmt) / prevAmt) * 100
      alerts.push({
        type: 'priceIncrease',
        msg: tr('subs.alert.priceIncrease', { name: s.name, pct: fmtPctPoints(pct, 0) }, `"${s.name}" subió ${pct.toFixed(0)}% desde el último registro.`),
      })
    }
  })

  // Barrido 16-dic (P6): sin aviso de "pago próximo": el KPI y cada fila ya muestran la fecha.

  return alerts
}

// ── FORM vacío ──────────────────────────────────────────────────────────────────
const EMPTY_FORM = {
  name: '', category: 'Streaming', amount: '', currency: '',
  frequency: 'monthly', nextPaymentDate: '', paymentMethod: '',
  status: 'active', notes: '',
}

// ── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────────
export default function Subscriptions({ embedded = false, editId = null, onEditOpened } = {}) {
  const { t, lang } = useT()
  const { settings, incomes, expenses, recurring, subscriptions: ctxSubs, addSubscription, updateSubscription, deleteWithUndo, showToast } = useApp()
  const { m } = useMoney()
  const todayStr = localDateStr()
  const currency = settings.currency || 'CLP'
  // Con los decimales de la moneda de cada suscripción (una de US$ en una cuenta en COP lleva centavos).
  // Una sola fuente: el contexto (app real o demo). Antes la app real leía
  // además su propia copia de IndexedDB y escribía directo en la store, por
  // fuera del contexto — con la unificación en fijos, cada cambio tiene que
  // pasar por addSubscription/updateSubscription/deleteSubscription para que
  // su regla se mantenga alineada (crear crea la regla; cancelar la pausa).
  const [showForm, setShowForm] = useState(false)
  const [editing,  setEditing]  = useState(null)
  const [form,     setForm]     = useState(EMPTY_FORM)
  const [filter,   setFilter]   = useState('all')

  const subs = useMemo(() => ctxSubs || [], [ctxSubs])

  const monthlyIncome = useMemo(() => {
    if (!Array.isArray(incomes)) return 0
    const month = settings.activeMonth || currentMonth()
    return incomes
      .filter(r => r.date?.startsWith(month))
      .reduce((s, r) => s + (r.amount || 0), 0)
  }, [incomes, settings.activeMonth])


  const activeSubs    = subs.filter(s => s.status === 'active')
  const totalMonthly  = activeSubs.reduce((s, sub) => s + toMonthly(sub.amount, sub.frequency), 0)
  const totalAnnual   = activeSubs.reduce((s, sub) => s + toAnnual(sub.amount, sub.frequency), 0)
  const mostExpensive = activeSubs.length
    ? activeSubs.reduce((a, b) => toMonthly(a.amount, a.frequency) > toMonthly(b.amount, b.frequency) ? a : b)
    : null
  // A5 (16-dic): lo vencido del mes se dice "Vencido", como en Pagos fijos.
  const overdue = useMemo(() => overdueSubDates(
    monthPlan(recurring || [], todayStr.slice(0, 7), { incomes: incomes || [], expenses: expenses || [], today: todayStr }), todayStr),
  [recurring, incomes, expenses, todayStr])
  const activeOverdue = activeSubs.filter(s => overdue.has(String(s.id)))
    .sort((a, b) => overdue.get(String(a.id)).localeCompare(overdue.get(String(b.id))))
  const nextSub = activeSubs
    .filter(s => s.nextPaymentDate)
    .sort((a, b) => nextOf(a).localeCompare(nextOf(b)))[0]
  const alerts = useMemo(() => generateAlerts(subs, monthlyIncome, t, lang), [subs, monthlyIncome, t, lang])

  // Datos para gráficos
  // El "top" muestra el NOMBRE del servicio (sin emoji de categoría: F-20).
  const topRecords = useMemo(() =>
    activeSubs.map(s => ({
      category: s.name,
      amount: toMonthly(s.amount, s.frequency),
    })),
    [activeSubs]
  )

  const catRecords = useMemo(() =>
    activeSubs.map(s => ({
      category: subLabel(s.category, lang) || t('chart.uncategorized'),
      amount: toMonthly(s.amount, s.frequency),
    })),
    [activeSubs, lang, t]
  )

  // CRUD
  async function save() {
    if (!form.name.trim() || !form.amount) return
    const now  = new Date().toISOString()
    const newAmount = parseFloat(form.amount) || 0
    // Guardamos el monto viejo antes de pisarlo — sin esto no hay forma de
    // detectar que una suscripción subió de precio (ver generateAlerts).
    const prev = editing ? subs.find(s => s.id === editing) : null
    const priceHistory = prev && Number(prev.amount) !== newAmount
      ? [...(prev.priceHistory || []), { amount: Number(prev.amount) || 0, at: prev.updatedAt || prev.createdAt || now }].slice(-12)
      : (prev?.priceHistory || [])
    const item = {
      ...form,
      id:        editing || uid(),
      amount:    newAmount,
      currency:  form.currency || currency,
      createdAt: editing ? (prev?.createdAt || now) : now,
      updatedAt: now,
      status:    form.status || 'active',
      priceHistory,
    }
    if (editing) await updateSubscription(item)
    else await addSubscription(item)
    closeForm()
  }

  // Borrar termina su regla de fijos; "Deshacer" la reabre (reconcileRules).
  function remove(id) {
    const sub = subs.find(s => s.id === id)
    if (!sub) return
    deleteWithUndo('subscriptions', sub, t('common.deleted'), t('common.undo'))
  }

  // Pausar (inactiva) pausa su regla: deja de contarse como previsto y cambia
  // "Te queda". Por eso siempre avisa y ofrece "Deshacer" (vuelve al objeto previo).
  async function toggleStatus(sub) {
    const keys = toggleKeys(sub)
    await updateSubscription(toggledSub(sub))
    showToast?.(t(keys.toast, { name: sub.name }), 'ok', {
      label: t('common.undo'),
      onAction: () => updateSubscription(sub),
    })
  }

  function openNew() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
  }

  function openEdit(sub) {
    setEditing(sub.id)
    setForm({ ...sub, amount: String(sub.amount) })
    setShowForm(true)
  }

  // Edición pedida desde la pestaña Pagos fijos (regla de una suscripción).
  useEffect(() => {
    if (!editId) return
    const sub = subs.find(x => x.id === editId)
    if (sub) openEdit(sub)
    onEditOpened?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId])

  function closeForm() {
    setShowForm(false)
    setEditing(null)
    setForm(EMPTY_FORM)
  }

  // Sin reordenar al pausar: la fila se queda bajo el dedo (y el "Deshacer" a mano).
  const displayed = filter === 'all' ? subs
    : filter === 'active' ? activeSubs
    : subs.filter(x => x.status === 'inactive')

  return (
    <div>
      {!embedded && <PageHeader title={t('subs.title')} sub={t('subs.sub')} />}

      {/* F-20 (revisión 17-dic-2026): el total arriba, en una línea, con
          "Agregar"; la lista primero y el análisis plegado (antes, 5 KPI, un
          top 3, un anillo y dos avisos antes de la lista). */}
      <div data-tour="subs-kpis" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 12px', marginBottom: 12 }}>
        <div style={{ minWidth: 0, flex: '1 1 220px' }}>
          <div className="num" style={{ fontSize: 'var(--t-title-2)', fontWeight: 600, color: 'var(--tx)' }}>
            {t('subs.summary.monthly', { v: m(fmtMoneyFor(totalMonthly, currency, settings.language)) })}
          </div>
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.45 }}>
            {t('subs.summary.sub', { annual: m(fmtMoneyFor(totalAnnual, currency, settings.language)), n: activeSubs.length })}
            {activeOverdue.length > 0
              ? <> · <span style={{ color: 'var(--amb)', fontWeight: 600 }}>{t('subs.summary.overdue', { d: shortDate(overdue.get(String(activeOverdue[0].id)), dateLocale(), todayStr) })}</span></>
              : nextSub ? <> · {t('subs.summary.next', { d: shortDate(nextOf(nextSub), dateLocale(), todayStr) })}</> : null}
          </div>
        </div>
        <div data-tour="subs-actions">
          <Btn variant="primary" onClick={() => openNew()}>{t('subs.addBtn')}</Btn>
        </div>
      </div>

      {/* ALERTAS: accionables, quedan a la vista. */}
      {alerts.length > 0 && (
        <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {alerts.map((a, i) => (
            <Alert key={i} type={a.type === 'duplicate' || a.type === 'priceIncrease' ? 'warn' : 'info'}>
              {a.msg}
            </Alert>
          ))}
        </div>
      )}

      {subs.length > 0 && (
        <ChoiceGroup className={s.filters} value={filter} onChange={setFilter} label={t('subs.list.filter')}
          options={[
            { value: 'all', label: t('subs.filter.all') },
            { value: 'active', label: t('subs.filter.active') },
            { value: 'inactive', label: t('subs.filter.inactive') },
          ]} />
      )}

      {/* FORM: en una hoja (antes, incrustado en la página). */}
      <Sheet open={showForm} onClose={closeForm} ariaLabel={editing ? t('subs.form.edit') : t('subs.form.new')} maxWidth={520}>
          <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--display)', fontSize: 'var(--t-title-2)', fontWeight: 600, color: 'var(--tx)' }}>{editing ? t('subs.form.edit') : t('subs.form.new')}</h2>
          <FormRow>
            <FormGroup label={t('subs.form.name')}>
              <input type="text" value={form.name} placeholder={t('subs.form.namePh')}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
            </FormGroup>
            <FormGroup label={t('subs.form.amount')}>
              <input type="number" inputMode="decimal" min="0" step="any" value={form.amount} placeholder="0"
                onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} />
            </FormGroup>
          </FormRow>
          <FormRow>
            <FormGroup label={t('subs.form.category')}>
              <SheetSelect value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                {SUB_CATEGORIES.map(c => <option key={c} value={c}>{subLabel(c, lang)}</option>)}
              </SheetSelect>
            </FormGroup>
            <FormGroup label={t('subs.form.freq')}>
              <SheetSelect value={form.frequency} onChange={e => setForm(p => ({ ...p, frequency: e.target.value }))}>
                {Object.keys(FREQ_LABELS).map(v => <option key={v} value={v}>{t('mov.freq.' + v)}</option>)}
              </SheetSelect>
            </FormGroup>
            <FormGroup label={t('subs.form.nextPay')}>
              <input type="date" value={form.nextPaymentDate}
                onChange={e => setForm(p => ({ ...p, nextPaymentDate: e.target.value }))} />
            </FormGroup>
          </FormRow>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn variant="primary" onClick={save}>{editing ? t('subs.form.saveChanges') : t('subs.form.submit')}</Btn>
            <Btn variant="secondary" onClick={closeForm}>{t('common.cancel')}</Btn>
          </div>
      </Sheet>

      {/* LISTA / TABLA */}
      <Card data-tour="subs-list">
        <CardHeader title={t('subs.title')} />
        {displayed.length === 0 ? (
          <Empty
            text={subs.length === 0 ? t('subs.empty.none') : t('subs.empty.filtered')}
            cta={subs.length === 0 ? t('subs.addBtn') : undefined}
            onCta={subs.length === 0 ? () => openNew() : undefined}
          />
        ) : (
          <ul className={rs.rows}>
            {displayed.map(sub => (
              <SubRow key={sub.id} sub={sub} showStatus={filter !== 'active'}
                monthly={toMonthly(sub.amount, sub.frequency)} annual={toAnnual(sub.amount, sub.frequency)}
                nextDate={sub.nextPaymentDate ? nextOf(sub) : ''} overdue={overdue.has(String(sub.id))}
                currency={currency} language={settings.language} today={todayStr}
                recurring={recurring} incomes={incomes} expenses={expenses}
                freqLabel={FREQ_LABELS[sub.frequency] ? t('mov.freq.' + sub.frequency) : sub.frequency}
                onToggle={toggleStatus} onEdit={openEdit} onDelete={remove} />
            ))}
          </ul>
        )}
      </Card>

      {/* Análisis plegado (F-20): lo más caro y el reparto por categoría. */}
      {activeSubs.length > 0 && (
        <NoteFold label={t('subs.analysis')} testId="subs-analysis">
          <p style={{ margin: '0 0 10px', fontSize: 'var(--t-subhead)', color: 'var(--tm)' }}>
            {t('subs.analysis.mostExpensive', { name: mostExpensive ? mostExpensive.name : '—' })}
          </p>
          <div className="grid2" style={{ gap: 16 }}>
            <ChartCard title={t('subs.chart.top')} minHeight={160}>
              {/* Tope de 3 (B9, 16-dic): la lista completa está arriba. */}
              <HorizontalBars records={topRecords} sym={currencySymbol(currency, settings.language)} maxItems={3} />
            </ChartCard>
            <ChartCard title={t('subs.chart.byCat')} minHeight={160}>
              <CategoryDonut records={catRecords} sym={currencySymbol(currency, settings.language)} maxCategories={6} />
            </ChartCard>
          </div>
        </NoteFold>
      )}

      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.6, marginTop: 16 }}>
        {t('subs.disclaimer')}
      </div>
    </div>
  )
}
