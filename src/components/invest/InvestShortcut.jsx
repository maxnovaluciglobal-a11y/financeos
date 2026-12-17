// src/components/invest/InvestShortcut.jsx — acceso a Inversiones fuera del
// módulo (15-dic-2026, pedido de Walter: "más visibilidad a Invest").
//
// - InvestShortcut: con el módulo encendido, una fila con el valor de la cuenta
//   (el mismo número que la escena de Resumen) y el cambio de hoy que abre Inversiones › Resumen. Va en el
//   Inicio (tarjeta) y arriba de todo en Más (fila destacada). Usa la misma foto
//   que Patrimonio (useInvestPortfolio): no pide precios aparte.
// - InvestInvite: con el módulo apagado, una invitación que se cierra para
//   siempre. Dice dónde se guardan los datos antes del toque, porque encender
//   Inversiones es lo único de moyiq que guarda en el servidor.
// Las dos respetan moduleOn/canShowInvestments: en la app de tienda sin
// Inversiones no aparece ninguna.
import { useState } from 'react'
import { ChevronRight, TrendingUp, X } from 'lucide-react'
import Money, { useMoney } from '../Money.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { useInvestPortfolio } from '../../hooks/useInvestPortfolio.js'
import { canShowInvestments } from '../../native/storePolicy.js'
import { moduleOn } from '../../utils/modules.js'
import { fmtInvestAt, fmtUsd, snapshotTotal } from '../../utils/investNetWorth.js'
import { queueInvestTab } from '../../utils/investNav.js'
import { fmtPct } from '../../utils/index.js'
import s from './investShortcut.module.css'

const INVITE_KEY = 'fos_invest_invite_closed'
const EPS = 0.005

// Lo que muestra la fila, puro para probarlo sin DOM.
export function shortcutView(p) {
  if (!p || p.phase === 'off') return null
  // Encendido pero sin perfil o sin cuenta: Más igual lleva a Inversiones (ahí
  // está el alta del perfil); el Inicio no muestra nada.
  if (p.phase === 'locked') return { kind: 'open' }
  const snap = p.snapshot
  if (snap && snap.status === 'empty') return { kind: 'empty' }
  // Sin tipo de cambio para ninguna posición no hay cifra que esperar.
  if (snap && snap.status === 'nofx') return { kind: 'open' }
  // La misma cifra que la escena de Resumen (posiciones + efectivo) cuando la
  // foto la trae; si no, las posiciones, y la fila lo dice ("Tus posiciones").
  // snapshotTotal: la misma función que Patrimonio y Panorama (investValueForUser).
  const tot = snapshotTotal(snap)
  if (tot == null) return { kind: p.phase === 'error' ? 'error' : 'loading' }
  const account = tot.scope === 'account'
  const value = tot.usd
  const day = Number.isFinite(snap.dayUsd) ? snap.dayUsd : null
  const tone = day == null || Math.abs(day) < EPS ? 'flat' : day > 0 ? 'up' : 'down'
  // Un cambio menor a medio centavo se lee como sin cambio, no como "+US$0,00".
  // D-08 (17-dic-2026): con la foto vieja (no se pudo actualizar) la fila dice
  // de cuándo es la cifra y no muestra un "hoy" que no es de hoy.
  if (p.phase === 'stale') {
    return { kind: 'value', scope: account ? 'account' : 'positions', value, day: null, dayPct: null, tone: 'flat', stale: true, at: snap.pricesAt || snap.at || null }
  }
  return { kind: 'value', scope: account ? 'account' : 'positions', value, day: tone === 'flat' && day != null ? 0 : day, dayPct: Number.isFinite(snap.dayPct) ? snap.dayPct : null, tone }
}

export function InvestShortcut({ setPage, variant = 'card' }) {
  const { t } = useT()
  const { settings } = useApp() || {}
  const p = useInvestPortfolio()
  const { m } = useMoney()
  const v = shortcutView(p)
  if (!v || !setPage || (v.kind === 'open' && variant !== 'more')) return null
  const ccy = settings?.currency
  const open = () => { queueInvestTab('resumen'); setPage('investments') }
  const dayText = v.kind === 'value' && v.day != null
    ? t('invShort.today', { v: m(`${v.day < 0 ? '−' : '+'}${fmtUsd(v.day, ccy)}`), pct: fmtPct(v.dayPct ?? 0, { signed: true }) })
    : ''
  // Sin valor de la cuenta (libro incompleto o foto vieja) la cifra es la de las
  // posiciones, como Patrimonio: se dice para que no parezca el total de la escena.
  const staleText = v.stale ? (v.at ? t('invShort.staleAt', { date: fmtInvestAt(v.at) }) : t('invShort.stale')) : ''
  const sub = v.kind === 'value' ? [v.scope === 'positions' ? t('invShort.positions') : '', staleText].filter(Boolean).join(' · ')
    : v.kind === 'empty' ? t('invShort.empty')
      : v.kind === 'loading' ? t('invShort.loading')
        : v.kind === 'open' ? '' : t('invShort.open')
  // Con "Ocultar montos" el lector de pantalla tampoco recibe las cifras (m enmascara).
  const aria = v.kind === 'value' ? [t(v.scope === 'positions' ? 'invShort.aria' : 'invShort.ariaAccount', { v: m(fmtUsd(v.value, ccy)), day: dayText }), staleText].filter(Boolean).join(' ') : [t('invShort.label'), sub].filter(Boolean).join('. ')
  return (
    <button type="button" className={s.row} data-variant={variant} onClick={open} aria-label={aria}>
      <span className={s.ic} aria-hidden="true"><TrendingUp size={18} strokeWidth={2} /></span>
      <span className={s.main}>
        <span className={s.label}>{t('invShort.label')}</span>
        {sub && <span className={s.sub}>{sub}</span>}
      </span>
      {v.kind === 'value' && (
        <span className={s.right}>
          <span className={`num ${s.value}`}><Money>{fmtUsd(v.value, ccy)}</Money></span>
          {v.day != null && <span className={s.day} data-tone={v.tone}>{t('invShort.dayPct', { pct: fmtPct(v.dayPct ?? 0, { signed: true }) })}</span>}
        </span>
      )}
      <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className={s.chev} />
    </button>
  )
}

const readClosed = () => { try { return localStorage.getItem(INVITE_KEY) === '1' } catch { return false } }

export function InvestInvite({ onEnable }) {
  const { t } = useT()
  const { settings } = useApp() || {}
  const [closed, setClosed] = useState(readClosed)
  if (closed || !onEnable || settings?.isDemo || !canShowInvestments() || moduleOn(settings, 'investments')) return null
  const close = () => {
    try { localStorage.setItem(INVITE_KEY, '1') } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
    setClosed(true)
  }
  return (
    <section className={s.invite} aria-labelledby="inv-invite-title">
      <div className={s.inviteHead}>
        <span className={s.ic} aria-hidden="true"><TrendingUp size={18} strokeWidth={2} /></span>
        <h2 id="inv-invite-title" className={s.inviteTitle}>{t('invInvite.title')}</h2>
        <button type="button" className={s.close} onClick={close} aria-label={t('invInvite.close')}>
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <p className={s.inviteBody}>{t('invInvite.body')}</p>
      <button type="button" className={s.cta} onClick={onEnable}>{t('invInvite.cta')}</button>
    </section>
  )
}
