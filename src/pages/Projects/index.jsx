// src/pages/Projects/index.jsx
// Propiedades / proyectos — flujo NETO por unidad (renta − hipoteca − gastos).
// Agrupa ingresos y egresos que tengan un `project` asignado. NO depende del flag
// de inversión: muestra el panorama económico de cada propiedad/proyecto por separado.

import NoteFold from '../../components/ui/NoteFold.jsx'
import { useMemo, useState } from 'react'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { Card, PageHeader, EmptyState } from '../../components/ui/index.jsx'
import { Building2 } from 'lucide-react'
import ProGate from '../../components/ui/ProGate.jsx'
import { fmtMoney, currencySymbol } from '../../utils/index.js'
import { propertyNames, addPropertyPatch } from '../../utils/properties.js'

export default function Projects() {
  const { incomes, expenses, debts, settings, updateSettings } = useApp()
  const { t } = useT()
  const sym = currencySymbol(settings.currency, settings.language)

  // F-33: la lista de propiedades (creadas + nombres ya usados). Una recién
  // agregada sale aunque todavía no tenga movimientos.
  const names = useMemo(() => propertyNames({ settings, incomes, expenses, debts }), [settings, incomes, expenses, debts])
  const groups = useMemo(() => {
    const map = {}
    const canon = new Map(names.map(n => [n.toLowerCase(), n]))
    for (const n of names) map[n] = { name: n, ingresos: 0, egresos: 0, count: 0 }
    const push = (r, kind) => {
      const raw = (r?.project || '').trim().replace(/\s+/g, ' ')
      if (!raw) return
      const key = canon.get(raw.toLowerCase()) || raw
      if (!map[key]) map[key] = { name: key, ingresos: 0, egresos: 0, count: 0 }
      const amt = Number(r.amount) || 0
      if (kind === 'inc') map[key].ingresos += amt
      else map[key].egresos += amt
      map[key].count += 1
    }
    ;(incomes || []).forEach(r => push(r, 'inc'))
    ;(expenses || []).forEach(r => push(r, 'exp'))
    return Object.values(map)
      .map(g => ({ ...g, neto: g.ingresos - g.egresos }))
      .sort((a, b) => b.neto - a.neto)
  }, [incomes, expenses, names])

  const totalNeto = groups.reduce((s, g) => s + g.neto, 0)

  // Valor estimado por propiedad (mapa nombre → valor, guardado en settings) y
  // deudas vinculadas por nombre (campo `project` en Deudas) → equity por unidad.
  const propertyValues = settings.propertyValues || {}
  const mortgageOf = (name) => (debts || [])
    .filter(d => (d?.project || '').trim().toLowerCase() === name.trim().toLowerCase())
    .reduce((s, d) => s + (Number(d.balance) || 0), 0)

  const [editing, setEditing] = useState(null)   // nombre de la propiedad en edición
  const [draft, setDraft]     = useState('')
  // "Agregar propiedad" (F-33)
  const [adding, setAdding]   = useState(false)
  const [newName, setNewName] = useState('')
  const [addErr, setAddErr]   = useState('')
  async function addProperty() {
    const patch = addPropertyPatch(settings, newName, names)
    if (!patch) { if (newName.trim()) setAddErr(t('projects.add.exists')); return }
    await updateSettings({ ...settings, ...patch })
    setAdding(false); setNewName(''); setAddErr('')
  }
  const addForm = adding && (
    <Card data-testid="projects-add">
      <label htmlFor="proj-add-name" style={{ display: 'block', fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600, marginBottom: 6 }}>{t('projects.add.name')}</label>
      <div style={{ display: 'flex', gap: 6 }}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the user just tapped "Agregar propiedad"; focus moves into the field that appeared */}
        <input id="proj-add-name" type="text" value={newName} autoFocus placeholder={t('projects.add.ph')} aria-describedby="proj-add-hint"
          onChange={e => { setNewName(e.target.value); setAddErr('') }} onKeyDown={e => e.key === 'Enter' && addProperty()}
          style={{ flex: 1, minWidth: 0, minHeight: 44, padding: '6px 9px', borderRadius: 6, border: '.5px solid var(--brd2)', background: 'var(--sur2)', color: 'var(--tx)', fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)' }} />
        <button type="button" className="fos-btn-primary" style={{ width: 'auto' }} onClick={addProperty}>{t('projects.add.save')}</button>
        <button type="button" className="fos-btn-secondary" style={{ width: 'auto' }} onClick={() => { setAdding(false); setNewName(''); setAddErr('') }}>{t('projects.cancelBtn')}</button>
      </div>
      <div id="proj-add-hint" role={addErr ? 'alert' : undefined} style={{ fontSize: 'var(--t-footnote)', color: addErr ? 'var(--neg)' : 'var(--th)', fontFamily: 'var(--sans)', marginTop: 6 }}>{addErr || t('projects.add.hint')}</div>
    </Card>
  )

  function startEdit(name) {
    setEditing(name)
    setDraft(propertyValues[name] ? String(propertyValues[name]) : '')
  }
  async function saveValue(name) {
    const num = Number(draft)
    const next = { ...propertyValues }
    if (num > 0) next[name] = num
    else delete next[name]
    await updateSettings({ ...settings, propertyValues: next })
    setEditing(null)
  }

  return (
    <ProGate feature={t('projects.proGateFeature')}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PageHeader title={t('projects.title')} sub={t('projects.sub')} />

      {addForm}
      {groups.length === 0 ? (adding ? null :
        // Estado vacío con salida (ronda 3): ícono, título, la explicación y el
        // botón que lleva a registrar un ingreso con su propiedad.
        <EmptyState icon={Building2} title={t('projects.empty')} text={t('projects.emptyHint')}
          cta={t('projects.emptyCta')} onCta={() => setAdding(true)} />
      ) : (
        <>
          {!adding && (
            <button type="button" className="fos-btn-secondary" data-testid="projects-add-btn" style={{ width: 'auto', alignSelf: 'flex-start' }} onClick={() => setAdding(true)}>
              {t('projects.add')}
            </button>
          )}
          <Card data-tour="proj-total">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600}}>
                {groups.length === 1 ? t('projects.totalNet.one', { n: groups.length }) : t('projects.totalNet.many', { n: groups.length })}
              </div>
              <div style={{ fontSize: 'var(--t-title-2)', fontWeight: 700, fontFamily: 'var(--num)', color: totalNeto >= 0 ? 'var(--grn)' : 'var(--neg)' }}>
                {totalNeto >= 0 ? '+' : ''}{fmtMoney(totalNeto, sym)}
              </div>
            </div>
          </Card>

          <div data-tour="proj-groups" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
            {groups.map(g => (
              <Card key={g.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                  <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)' }}>{g.name}</div>
                  <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('projects.movCount', { n: g.count })}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                  <Row label={t('projects.incomeRow')} value={`+${fmtMoney(g.ingresos, sym)}`} color="var(--grn)" />
                  <Row label={t('projects.expenseRow')} value={`−${fmtMoney(g.egresos, sym)}`} color="var(--neg)" />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 10, borderTop: '.5px solid var(--brd)' }}>
                  <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600}}>{t('projects.netFlow')}</div>
                  <div style={{ fontSize: 'var(--t-headline)', fontWeight: 700, fontFamily: 'var(--num)', color: g.neto >= 0 ? 'var(--grn)' : 'var(--neg)' }}>
                    {g.neto >= 0 ? '+' : ''}{fmtMoney(g.neto, sym)}
                  </div>
                </div>

                {/* Valor estimado + equity (valor − hipoteca vinculada en Deudas) */}
                {(() => {
                  const val = Number(propertyValues[g.name]) || 0
                  const mort = mortgageOf(g.name)
                  if (editing === g.name) return (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '.5px solid var(--brd)' }}>
                      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 5 }}>{t('projects.valueHint')}</div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the user just opened the value editor; focus moves into the input that appeared */}
                        <input type="number" inputMode="decimal" min="0" step="any" value={draft} autoFocus placeholder="0"
                          onChange={e => setDraft(e.target.value)}
                          style={{ flex: 1, minWidth: 0, padding: '6px 9px', borderRadius: 6, border: '.5px solid var(--brd2)', background: 'var(--sur2)', color: 'var(--tx)', fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)' }} />
                        <button onClick={() => saveValue(g.name)} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', fontSize: 'var(--t-footnote)', fontWeight: 600, cursor: 'pointer' }}>{t('projects.saveBtn')}</button>
                        <button onClick={() => setEditing(null)} style={{ padding: '6px 10px', borderRadius: 6, border: 0, background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)', color: 'var(--tx)', fontSize: 'var(--t-footnote)', cursor: 'pointer' }}>{t('projects.cancelBtn')}</button>
                      </div>
                    </div>
                  )
                  return (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '.5px solid var(--brd)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('projects.estValue')}</span>
                        <span>
                          {val > 0 && <span style={{ fontSize: 'var(--t-subhead)', fontWeight: 600, fontFamily: 'var(--num)', color: 'var(--tx)', marginRight: 8 }}>{fmtMoney(val, sym)}</span>}
                          <button onClick={() => startEdit(g.name)} style={{ background: 'none', border: 'none', color: 'var(--grn)', fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', cursor: 'pointer', padding: 0 }}>
                            {val > 0 ? t('projects.editValue') : t('projects.setValue')}
                          </button>
                        </span>
                      </div>
                      {mort > 0 && <Row label={t('projects.linkedMortgage')} value={`−${fmtMoney(mort, sym)}`} color="var(--neg)" />}
                      {val > 0 && mort === 0 && (
                        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--amb)', fontFamily: 'var(--sans)', lineHeight: 1.5, padding: '6px 8px', background: 'rgba(245,166,35,.08)', border: 0, borderRadius: 6 }}>
                          <InlineIcon kind="alert" size={13} />{t('projects.noMortgageHint')}
                        </div>
                      )}
                      {val > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                          <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600}}>{t('projects.equity')}</span>
                          <span style={{ fontSize: 'var(--t-headline)', fontWeight: 700, fontFamily: 'var(--num)', color: (val - mort) >= 0 ? 'var(--grn)' : 'var(--neg)' }}>{fmtMoney(val - mort, sym)}</span>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </Card>
            ))}
          </div>

          <NoteFold label={t('tools.howCalc')}>
            <p>{t('projects.disclaimer')}</p>
          </NoteFold>
        </>
      )}
    </div>
    </ProGate>
  )
}

function Row({ label, value, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{label}</span>
      <span style={{ fontSize: 'var(--t-subhead)', fontWeight: 600, fontFamily: 'var(--num)', color }}>{value}</span>
    </div>
  )
}
