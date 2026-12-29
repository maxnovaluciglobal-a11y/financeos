// src/components/templates/TemplateSelector.jsx
// Selector de plantillas por perfil — FinanceOS Fase 7
// Aplica categorías y presupuestos sugeridos SIN borrar transacciones reales

import { useState, useRef } from 'react'
import { InlineIcon } from '../icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { useDialogA11y } from '../../hooks/useDialogA11y.js'
import TEMPLATES from '../../data/templates.js'
import { catName, prioLabel, fmtPctPoints } from '../../utils/index.js'
import { User, Users, Laptop, Store, CreditCard, PiggyBank, GraduationCap, Target, Check } from 'lucide-react'
import { logClientError } from '../../utils/errorLog.js'

// Ícono por plantilla (T17): antes un glifo unicode en data/templates.js
// (◈ ◑ ⟶ ▤ ⊖ ◎ ⊞). lucide con trazo 1.7; hereda el color del contenedor.
const TEMPLATE_ICONS = { personal: User, pareja: Users, freelancer: Laptop, pyme: Store, deudas: CreditCard, ahorro: PiggyBank, educador: GraduationCap }
function TemplateIcon({ id, size = 16 }) {
  const Ic = TEMPLATE_ICONS[id] || User
  return <Ic size={size} strokeWidth={1.7} aria-hidden="true" style={{ flexShrink: 0 }} />
}

// ── MODAL BASE ─────────────────────────────────────────────────────────────
function Modal({ isOpen, onClose, children, maxWidth = 540, label }) {
  const boxRef = useRef(null)
  useDialogA11y(isOpen, onClose, boxRef)
  if (!isOpen) return null
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- backdrop click-to-close is a mouse shortcut; Escape already closes the dialog via useDialogA11y
    <div
      role="dialog" aria-modal="true" aria-label={label}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,.45)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: 20,
        overflowY: 'auto',
      }} onClick={onClose}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- only stops clicks inside the dialog from reaching the backdrop; not a control */}
      <div ref={boxRef} tabIndex={-1} style={{
        background: 'var(--sur)', borderRadius: 12,
        maxWidth, width: '100%',
        boxShadow: '0 20px 60px rgba(0,0,0,.2)',
        border: 0,
        maxHeight: '90vh', overflowY: 'auto', outline: 'none',
      }} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}

// ── PREVIEW MODAL ──────────────────────────────────────────────────────────
function PreviewModal({ template, onClose, onApply, isAdvisor }) {
  const { t: tr, lang } = useT()
  if (!template) return null

  const sectionTitle = {
    fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)',
    marginBottom: 8, fontFamily: 'var(--sans)',
  }
  const pill = (text, color) => (
    <span key={text} style={{
      display: 'inline-block', padding: '2px 8px',
      borderRadius: 'var(--rs)', fontSize: 'var(--t-caption)', fontFamily: 'var(--sans)',
      background: `${color}18`, color: 'var(--tx)', marginRight: 4, marginBottom: 4,
      border: 0,
    }}>{text}</span>
  )

  return (
    <Modal isOpen={!!template} onClose={onClose} maxWidth={580}>
      {/* Header */}
      <div style={{
        padding: '20px 24px 16px',
        borderBottom: '0.5px solid var(--brd)',
        background: `${template.color}08`,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: `${template.color}18`, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            fontSize: 'var(--t-body)', color: template.color, flexShrink: 0,
          }}><TemplateIcon id={template.id} size={18} /></div>
          <div>
            <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)' }}>{tr(`tpl.${template.id}.name`)}</div>
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{tr(`tpl.${template.id}.tagline`)}</div>
          </div>
        </div>
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.6 }}>{tr(template.description)}</div>
      </div>

      {/* Contenido */}
      <div style={{ padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Para quién */}
        <div>
          <div style={sectionTitle}>{tr('tplsel.idealFor')}</div>
          {template.bestFor.map(b => (
            <div key={b} style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', padding: '3px 0', display: 'flex', gap: 6 }}>
              <span aria-hidden="true" style={{ color: template.color }}>·</span> {tr(b)}
            </div>
          ))}
        </div>

        {/* Categorías de ingresos */}
        <div>
          <div style={sectionTitle}>{tr('tplsel.incomeCats', { n: template.categoriesIncome.length })}</div>
          <div>{template.categoriesIncome.map(c => pill(catName(c, lang), template.color))}</div>
        </div>

        {/* Categorías de gastos */}
        <div>
          <div style={sectionTitle}>{tr('tplsel.expenseCats', { n: template.categoriesExpense.length })}</div>
          <div>{template.categoriesExpense.map(c => pill(catName(c, lang), 'var(--tm)'))}</div>
        </div>

        {/* Presupuestos sugeridos */}
        <div>
          <div style={sectionTitle}>{tr('tplsel.suggestedBudgets')}</div>
          {template.suggestedBudgets.map(b => (
            <div key={b.category} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
              padding: '6px 0', borderBottom: '0.5px solid var(--brd)', gap: 10,
            }}>
              <div>
                <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{catName(b.category, lang)}</div>
                <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.45 }}>{tr(b.note)}</div>
              </div>
              <div style={{
                fontSize: 'var(--t-footnote)', fontFamily: 'var(--num)', fontWeight: 600,
                color: 'var(--tx)', flexShrink: 0,
              }}>{tr('tplsel.pctOfIncome', { pct: fmtPctPoints(b.pct) })}</div>
            </div>
          ))}
        </div>

        {/* Metas sugeridas */}
        <div>
          <div style={sectionTitle}>{tr('tplsel.suggestedGoals')}</div>
          {template.suggestedGoals.map(g => (
            <div key={g.name} style={{ display: 'flex', gap: 8, padding: '4px 0', alignItems: 'flex-start' }}>
              <Target size={12} strokeWidth={1.7} color={template.color} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{tr(g.name)}</div>
                <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.45 }}>{tr(g.note)}</div>
              </div>
              <span style={{
                marginLeft: 'auto', fontSize: 'var(--t-caption)', fontFamily: 'var(--sans)',
                flexShrink: 0, padding: '1px 7px', borderRadius: 'var(--rs)',
                background: g.priority === 'Alta' ? 'var(--red-bg)' : 'var(--amb-bg)',
                color: g.priority === 'Alta' ? 'var(--red)' : 'var(--amb)',
              }}>{prioLabel(g.priority, lang)}</span>
            </div>
          ))}
        </div>

        {/* Consejo del asesor — solo tiene sentido si el usuario eligió "Con clientes"
            en el onboarding. Antes se mostraba a todos, incluido quien usa la app
            para sus propias finanzas personales (que no tiene ningún "cliente"). */}
        {isAdvisor && (
          <div style={{
            padding: '10px 12px', background: 'var(--grn-bg)',
            borderRadius: 8, border: 0,
          }}>
            <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--grn)', marginBottom: 4 }}>
              {tr('tplsel.advisorTip')}
            </div>
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--grn)', lineHeight: 1.6 }}>{tr(template.advisorTip)}</div>
          </div>
        )}

        {/* Aviso */}
        <div style={{
          padding: '10px 12px', background: 'var(--amb-bg)',
          borderRadius: 8, border: 0,
          fontSize: 'var(--t-footnote)', color: 'var(--amb)', fontFamily: 'var(--sans)', lineHeight: 1.5,
        }}>
          <InlineIcon kind="alert" size={13} />{(() => {
            const [a, b = ''] = tr('tplsel.applyNotice').split('{notDeleted}')
            return <>{a}<strong>{tr('tplsel.notDeleted')}</strong>{b}</>
          })()}
        </div>
      </div>

      {/* Footer */}
      <div style={{
        padding: '14px 24px', borderTop: '0.5px solid var(--brd)',
        display: 'flex', gap: 8, justifyContent: 'flex-end',
      }}>
        <button onClick={onClose} style={{
          background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)', border: 0,
          borderRadius: 6, padding: '8px 16px', fontSize: 'var(--t-footnote)', minHeight: 44,
          cursor: 'pointer', color: 'var(--tm)', fontFamily: 'var(--sans)',
        }}>{tr('common.cancel')}</button>
        <button onClick={() => onApply(template)} style={{
          background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', border: 'none',
          borderRadius: 6, padding: '8px 20px', fontSize: 'var(--t-footnote)', fontWeight: 600, minHeight: 44,
          cursor: 'pointer', fontFamily: 'var(--sans)',
        }}>{tr('tplsel.apply')}</button>
      </div>
    </Modal>
  )
}

// ── CONFIRM MODAL ──────────────────────────────────────────────────────────
function ConfirmModal({ template, hasExistingConfig, onConfirm, onCancel }) {
  const { t: tr } = useT()
  if (!template) return null
  return (
    <Modal isOpen={!!template} onClose={onCancel} maxWidth={420}>
      <div style={{ padding: '24px 24px 20px' }}>
        <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', marginBottom: 10 }}>
          {tr('tplsel.confirmTitle', { name: tr(`tpl.${template.id}.name`) })}
        </div>
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.7, marginBottom: 16 }}>
          {hasExistingConfig ? tr('tplsel.confirmReplace') : tr('tplsel.confirmNew')}
        </div>
        <div style={{
          padding: '8px 12px', background: 'var(--grn-bg)',
          borderRadius: 6, fontSize: 'var(--t-footnote)', color: 'var(--grn)',
          fontFamily: 'var(--sans)', marginBottom: 20, lineHeight: 1.5,
        }}>
          <Check size={13} strokeWidth={2} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />{tr('tplsel.safe')}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={{
            background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)', border: 0,
            borderRadius: 6, padding: '8px 16px', fontSize: 'var(--t-footnote)', minHeight: 44,
            cursor: 'pointer', color: 'var(--tm)', fontFamily: 'var(--sans)',
          }}>{tr('common.cancel')}</button>
          <button onClick={onConfirm} style={{
            background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', border: 'none',
            borderRadius: 6, padding: '8px 20px', fontSize: 'var(--t-footnote)', fontWeight: 600, minHeight: 44,
            cursor: 'pointer', fontFamily: 'var(--sans)',
          }}>{tr('common.confirm')}</button>
        </div>
      </div>
    </Modal>
  )
}

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────
export default function TemplateSelector({ compact = false, onApplied }) {
  const { t: tr } = useT()
  const { settings, updateSettings, addBudget, budgets } = useApp()
  const [preview,  setPreview]  = useState(null)
  const [confirm,  setConfirm]  = useState(null)
  const [applied,  setApplied]  = useState(null)

  const activeTemplateId = settings.activeTemplateId

  async function applyTemplate(template) {
    setPreview(null)
    setConfirm(null)

    // 1. Actualizar settings con nuevas categorías y template activo. Los
    // presupuestos sugeridos se guardan como referencia (sin montos fijos) — el
    // asesor los configura manualmente con los montos reales del cliente.
    await updateSettings({
      ...settings,
      activeTemplateId:      template.id,
      activeTemplateName:    template.name,
      categoriesIncome:      template.categoriesIncome,
      categoriesExpense:     template.categoriesExpense,
      templateSuggestedBudgets: template.suggestedBudgets,
      templateAdvisorTip:    template.advisorTip,
      templateAlerts:        template.alerts,
    })

    // 2. #13 — Encender la diferenciación: convertir los presupuestos sugeridos
    // en presupuestos REALES (limit = ingreso declarado × pct). No-destructivo:
    // solo crea categorías que aún no tienen presupuesto, y solo si hay ingreso
    // declarado. Antes esto quedaba solo como referencia y la promesa del modal
    // ("se configurarán los presupuestos sugeridos") no se cumplía.
    const income = Number(settings.estimatedMonthlyIncome) || 0
    if (income > 0 && Array.isArray(template.suggestedBudgets)) {
      const existing = new Set((budgets || []).map(b => (b.category || '').toLowerCase()))
      for (const b of template.suggestedBudgets) {
        if (existing.has((b.category || '').toLowerCase())) continue
        const limit = Math.round(income * (Number(b.pct) || 0) / 100)
        if (limit > 0) { try { await addBudget({ category: b.category, limit }) } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'templates.addBudget' }) } }
      }
    }

    setApplied(template.id)
    setTimeout(() => setApplied(null), 3000)
    onApplied?.(template)
  }

  function handleApplyClick(template) {
    const hasConfig = settings.categoriesIncome?.length > 0 || budgets.length > 0
    if (hasConfig && settings.activeTemplateId !== template.id) {
      setConfirm(template)
    } else {
      applyTemplate(template)
    }
  }

  if (compact) {
    // Versión compacta para el Modo Asesor
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }}>
          {tr('tplsel.activeLabel')}
          {activeTemplateId
            ? <span style={{ color: 'var(--grn)', marginLeft: 6 }}>
                {TEMPLATES.some(t => t.id === activeTemplateId) ? tr(`tpl.${activeTemplateId}.name`) : activeTemplateId}
              </span>
            : <span style={{ color: 'var(--th)', marginLeft: 6 }}>{tr('tplsel.none')}</span>
          }
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {TEMPLATES.map(t => (
            <button
              key={t.id}
              onClick={() => handleApplyClick(t)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44,
                padding: '4px 10px', borderRadius: 'var(--rs)', fontSize: 'var(--t-footnote)',
                cursor: 'pointer', fontFamily: 'var(--sans)',
                background: activeTemplateId === t.id ? `${t.color}18` : 'var(--sur2)',
                color: activeTemplateId === t.id ? t.color : 'var(--th)',
                border: `0.5px solid ${activeTemplateId === t.id ? t.color + '40' : 'var(--brd)'}`,
                fontWeight: activeTemplateId === t.id ? 600 : 400,
              }}
            >
              <TemplateIcon id={t.id} size={13} />{tr(`tpl.${t.id}.name`)}
            </button>
          ))}
        </div>
        <ConfirmModal
          template={confirm}
          hasExistingConfig
          onConfirm={() => applyTemplate(confirm)}
          onCancel={() => setConfirm(null)}
        />
      </div>
    )
  }

  // Versión completa — grid de tarjetas
  return (
    <div>
      {/* Plantilla activa */}
      {activeTemplateId && (
        <div style={{
          padding: '8px 12px', background: 'var(--grn-bg)',
          border: 0, borderRadius: 8,
          fontSize: 'var(--t-footnote)', color: 'var(--grn)', fontFamily: 'var(--sans)',
          marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6,
        }}>
          {/* Nombre y consejo salen de la plantilla por id (traducidos), no de
              settings.activeTemplateName/templateAdvisorTip: esos quedaron
              guardados en español en dispositivos que aplicaron una plantilla antes. */}
          <Check size={13} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />{tr('tplsel.activeLabel')} <strong>{TEMPLATES.some(t => t.id === activeTemplateId) ? tr(`tpl.${activeTemplateId}.name`) : (settings.activeTemplateName || activeTemplateId)}</strong>
          {TEMPLATES.some(t => t.id === activeTemplateId) && (compact || settings.onboardingUseType === 'advisor') && (
            <span style={{ marginLeft: 8, color: 'var(--grn)', opacity: 0.7 }}>
              · {tr(`tpl.${activeTemplateId}.advisorTip`).slice(0, 60)}…
            </span>
          )}
        </div>
      )}

      {/* Grid de tarjetas */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
        gap: 10,
      }}>
        {TEMPLATES.map(t => {
          const isActive = activeTemplateId === t.id
          const isJustApplied = applied === t.id
          return (
            <div
              key={t.id}
              style={{
                background: isActive ? `${t.color}08` : 'var(--sur)',
                border: `0.5px solid ${isActive ? t.color + '40' : 'var(--brd)'}`,
                borderRadius: 10, padding: '14px',
                display: 'flex', flexDirection: 'column', gap: 8,
                transition: 'border-color .15s',
              }}
            >
              {/* Icon + nombre */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 8, flexShrink: 0,
                  background: `${t.color}18`, display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  fontSize: 'var(--t-body)', color: t.color,
                }}><TemplateIcon id={t.id} size={15} /></div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', lineHeight: 1.2 }}>{tr(`tpl.${t.id}.name`)}</div>
                  {isActive && (
                    <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--tm)', marginTop: 1 }}>{tr('tplsel.active')}</div>
                  )}
                </div>
              </div>

              {/* Tagline */}
              <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', lineHeight: 1.4, fontFamily: 'var(--sans)' }}>
                {tr(`tpl.${t.id}.tagline`)}
              </div>

              {/* Stats */}
              <div style={{ display: 'flex', gap: 6 }}>
                <span style={{
                  fontSize: 'var(--t-caption)', fontFamily: 'var(--sans)', padding: '2px 6px',
                  borderRadius: 'var(--rs)', background: 'var(--sur2)', color: 'var(--th)',
                }}>{tr('tplsel.categoriesN', { n: t.categoriesExpense.length })}</span>
                <span style={{
                  fontSize: 'var(--t-caption)', fontFamily: 'var(--sans)', padding: '2px 6px',
                  borderRadius: 'var(--rs)', background: 'var(--sur2)', color: 'var(--th)',
                }}>{tr('tplsel.budgetsN', { n: t.suggestedBudgets.length })}</span>
              </div>

              {/* Botones */}
              <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                <button
                  onClick={() => setPreview(t)}
                  style={{
                    flex: 1, padding: '6px 8px', borderRadius: 6, fontSize: 'var(--t-footnote)', minHeight: 44,
                    cursor: 'pointer', border: 0,
                    background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)', color: 'var(--tm)',
                    fontFamily: 'var(--sans)',
                  }}
                >{tr('tplsel.more')}</button>
                <button
                  onClick={() => handleApplyClick(t)}
                  disabled={isActive}
                  style={{
                    flex: 1, padding: '6px 8px', borderRadius: 6, fontSize: 'var(--t-footnote)', minHeight: 44,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                    fontWeight: 600, cursor: isActive ? 'default' : 'pointer',
                    fontFamily: 'var(--sans)',
                    // V2: "Aplicar" es secundario en cada tarjeta (un solo primario
                    // Latón por pantalla); el primario queda en el modal de confirmar.
                    border: isActive ? '1px solid transparent' : '1px solid var(--brd2)',
                    background: isActive ? 'var(--sur2)' : 'transparent',
                    color: isActive ? 'var(--th)' : 'var(--tx)',
                  }}
                >
                  {isJustApplied ? <><Check size={14} strokeWidth={2} aria-hidden="true" />{tr('tplsel.applied')}</> : isActive ? tr('tplsel.active') : tr('tplsel.applyShort')}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Nota educativa */}
      <div style={{
        marginTop: 12, padding: '10px 12px', background: 'var(--fill)',
        borderRadius: 8, border: 0,
        fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.5,
      }}>
        {tr('tplsel.note')}
      </div>

      {/* Modals */}
      <PreviewModal
        template={preview}
        onClose={() => setPreview(null)}
        onApply={handleApplyClick}
        isAdvisor={compact || settings.onboardingUseType === 'advisor'}
      />
      <ConfirmModal
        template={confirm}
        hasExistingConfig
        onConfirm={() => applyTemplate(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
