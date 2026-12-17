// src/pages/Income/index.jsx — v1.5
// F-13 (decisión de Walter, 18-dic-2026): Ingresos es Movimientos filtrado a
// ingresos más el resumen Fijo / Variable (y lo esperado contra lo recibido).
// Se registra solo desde el "+" › Ingreso: salieron el formulario incrustado,
// "Limpiar" y "Pegar mensaje del banco" (vive en el "+"). Nota, "es de
// inversión" y la propiedad (de la lista, F-33) están en el "+". Ya no es fila
// de "Más": se llega desde el filtro de Movimientos y la tarjeta del Inicio.
import { useState, useMemo } from 'react'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { KPI, Card, CardHeader, TxRow, Btn, PageHeader, EmptyState } from '../../components/ui/index.jsx'
import { fmtMoney as fmtMoneyRaw, getCategoriesIncome, catLabel, recurrenceLabel, currentMonth, currencySymbol, fmtPct, fmtDayMonth, catName } from '../../utils/index.js'
import MonthSelector from '../shared/MonthSelector.jsx'
import Money, { useMoney } from '../../components/Money.jsx'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import { openQuickAdd } from '../../components/quickAddBus.js'


// Historial: cuántos se ven sin desplegar.
const HISTORY_PREVIEW = 8
// La categoría ya dice "Inversión": no se repite la marca al final de la línea.
const isInvestCategory = (c) => /^inversi[oó]n/i.test(String(c || ''))

export default function Income({ setPage }) {
  const { incomes, updateIncome, settings, deleteWithUndo } = useApp()
  const { t, lang } = useT()
  const [showAll, setShowAll] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm]   = useState({})
  const categoriesIncome = useMemo(() => getCategoriesIncome(settings), [settings])

  const activeMonth = settings.activeMonth || currentMonth()
  const filtered    = useMemo(() => incomes.filter(r => r.date?.startsWith(activeMonth)), [incomes, activeMonth])
  const sym         = currencySymbol(settings.currency, settings.language)
  // Ocultar montos (T13): fmtMoney enmascara cuando settings.hideAmounts está activo.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))
  const total       = useMemo(() => filtered.reduce((s, r) => s + r.amount, 0), [filtered])
  // Fijo = vinculado a un movimiento fijo, o con la etiqueta vieja de recurrencia.
  const fixed       = useMemo(() => filtered.filter(r => r.recurringId || (r.recurrence && r.recurrence !== 'Único')).reduce((s, r) => s + r.amount, 0), [filtered])
  const investment  = useMemo(() => filtered.filter(r => r.inv).reduce((s, r) => s + r.amount, 0), [filtered])

  async function saveEdit(r) {
    if (!editForm.source?.trim() || !editForm.amount || Number(editForm.amount) <= 0) return
    await updateIncome({ ...r, source:editForm.source.trim(), amount:Number(editForm.amount), date:editForm.date||r.date, category:editForm.category||r.category, recurrence:editForm.recurrence||r.recurrence, notes:editForm.notes||'' })
    setEditingId(null); setEditForm({})
  }

  const expected = Number(settings.estimatedMonthlyIncome) || 0

  return (
    <div className="stack">
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <PageHeader title={t('income.title')} sub={t('income.sub')} />
        <MonthSelector incomes={incomes} expenses={[]} />
        {/* B3a: los ingresos también están en Movimientos, junto a los gastos (D-B). */}
        {setPage && (
          <button type="button" className="fos-link" style={{ fontSize: 'var(--t-subhead)' }} onClick={() => {
            try { sessionStorage.setItem('fos_mov_filter', 'income') } catch { /* almacenamiento no disponible */ }
            setPage('movements')
          }}>{t('movl.seeInMovements')} →</button>
        )}
      </div>
      <div className="kpi-row" data-tour="inc-kpis" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
        <KPI label={t('income.kpi.totalMonth')} value={fmtMoney(total, sym)} color="green" sub={investment > 0 ? t('income.kpi.invOfWhich', { v: fmtMoney(investment, sym) }) : undefined} />
        <KPI label={t('income.kpi.fixed')}      value={fmtMoney(fixed, sym)} sub={total > 0 ? t('income.kpi.pctOfTotal', { pct: fmtPct(fixed/total) }) : '—'} />
        <KPI label={t('income.kpi.variable')}  value={fmtMoney(total - fixed, sym)} sub={total > 0 ? t('income.kpi.pctOfTotal', { pct: fmtPct((total-fixed)/total) }) : '—'} />
      </div>
      {/* Ingreso esperado vs recibido (antes en Panorama, F-11): es parte del resumen de Ingresos. */}
      {expected > 0 && total - investment > 0 && (() => {
        // Lo personal, sin lo de inversión (como el "Ingresos" del Inicio).
        const received = total - investment
        const diff = received - expected
        const over = diff >= 0
        return (
          <div data-testid="inc-expected" style={{ background: over ? 'color-mix(in srgb, var(--pos) 8%, transparent)' : 'color-mix(in srgb, var(--neg) 8%, transparent)', border: 0, borderRadius: 'var(--r)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontFamily: 'var(--sans)', fontWeight: 600, fontSize: 'var(--t-footnote)', color: 'var(--th)', marginBottom: 4 }}>{t('dash.expected.title')}</div>
              <div style={{ fontSize: 'var(--t-subhead)', color: 'var(--tx)' }}>
                {t('dash.expected.expected')} <strong><Money>{fmtMoneyRaw(expected, sym)}</Money></strong> · {t('dash.expected.received')} <strong style={{ color: over ? 'var(--pos)' : 'var(--neg)' }}><Money>{fmtMoneyRaw(received, sym)}</Money></strong>
              </div>
            </div>
            <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-headline)', fontWeight: 700, color: over ? 'var(--pos)' : 'var(--neg)' }}>
              {fmtPct(diff / expected, { signed: true })}
            </div>
          </div>
        )
      })()}
      {/* F-13 (18-dic-2026): se registra solo desde el "+" › Ingreso. */}
      <div>
        <button type="button" className="fos-btn-primary" data-testid="inc-add" data-tour="inc-form" style={{ width: 'auto' }} onClick={() => openQuickAdd('income')}>
          {t('income.new')}
        </button>
      </div>
      <div>
        <Card data-tour="inc-list">
          <CardHeader title={t('income.history', { n: filtered.length })} />
          {filtered.length === 0
            ? /* A9/V2: vacío con el patrón común y la acción como enlace (abre
                 el "+" › Ingreso). */
              <EmptyState compact title={t('income.emptyText')}
                secondary={{ label: t('income.emptyBtn'), onClick: () => openQuickAdd('income') }} />
            : <div>
                {/* Sin caja con scroll propio dentro de la tarjeta (26-nov-2026): se ven
                    los últimos 8 y "Ver todos" despliega el resto. */}
                {(showAll ? filtered : filtered.slice(0, HISTORY_PREVIEW)).map(r => editingId === r.id ? (
                  <div key={r.id} style={{padding:'10px 12px',borderRadius:8,border: 0,background:'rgba(10,92,62,.04)',marginBottom:6}}>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8}}>
                      <div style={{gridColumn:'1/-1'}}>
                        <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:3}}>{t('income.edit.source')}</div>
                        <input type="text" value={editForm.source||''} onChange={e=>setEditForm(f=>({...f,source:e.target.value}))}
                          style={{width:'100%',padding:'5px 8px',fontSize:'var(--t-footnote)',borderRadius:5,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}/>
                      </div>
                      <div>
                        <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:3}}>{t('income.edit.amount')}</div>
                        <input type="number" inputMode="decimal" min="0" step="any" value={editForm.amount||''} onChange={e=>setEditForm(f=>({...f,amount:e.target.value}))}
                          style={{width:'100%',padding:'5px 8px',fontSize:'var(--t-footnote)',borderRadius:5,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}/>
                      </div>
                      <div>
                        <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:3}}>{t('income.edit.date')}</div>
                        <input type="date" value={editForm.date||''} onChange={e=>setEditForm(f=>({...f,date:e.target.value}))}
                          style={{width:'100%',padding:'5px 8px',fontSize:'var(--t-footnote)',borderRadius:5,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}/>
                      </div>
                      <div>
                        <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:3}}>{t('income.edit.category')}</div>
                        <SheetSelect value={editForm.category||''} onChange={e=>setEditForm(f=>({...f,category:e.target.value}))}
                          style={{width:'100%',padding:'5px 8px',fontSize:'var(--t-footnote)',borderRadius:5,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}>
                          {categoriesIncome.map(c=><option key={c} value={c}>{catLabel(c, lang)}</option>)}
                        </SheetSelect>
                      </div>
                    </div>
                    <div style={{display:'flex',gap:6}}>
                      <Btn variant="primary" size="xs" onClick={()=>saveEdit(r)}>{t('income.edit.save')}</Btn>
                      <Btn variant="ghost"   size="xs" onClick={()=>{setEditingId(null);setEditForm({})}}>{t('income.edit.cancel')}</Btn>
                    </div>
                  </div>
                ) : (
                    <TxRow key={r.id} category={r.category}
                      name={<>{r.inv && <InlineIcon kind="investment" size={11} />}{r.source}</>} label={r.source}
                      meta={`${catName(r.category, lang)} · ${fmtDayMonth(r.date)}${r.recurrence!=='Único'?' · '+recurrenceLabel(r.recurrence, lang):''}${r.inv && !isInvestCategory(r.category) ? ' · '+t('income.row.investment') : ''}`}
                      value={r.amount} sym={sym} isIncome
                      onDelete={()=>deleteWithUndo('incomes', r, t('common.deleted'), t('common.undo'))}
                      onEdit={()=>{setEditingId(r.id);setEditForm({source:r.source,amount:r.amount,date:r.date,category:r.category,recurrence:r.recurrence,notes:r.notes||''})}} />
                ))}
                {filtered.length > HISTORY_PREVIEW && (
                  <Btn variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll(v => !v)} style={{ marginTop: 8 }}>
                    {showAll ? t('income.history.less') : t('income.history.all', { n: filtered.length })}
                  </Btn>
                )}
              </div>
          }
        </Card>
      </div>
    </div>
  )
}
