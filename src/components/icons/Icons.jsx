// src/components/icons/Icons.jsx
// Iconografía de marca — vocabulario arco + tick + pivote (brand book, geometría
// literal, no reinventada). viewBox 0 0 24 24.
//
// Regla: el ícono de IQ Score es el ÚNICO que reusa el arco completo de 270°;
// el resto usa arco de 90° (un tercio de esa escala). Los 14 documentados están
// acá tal cual; al final hay 3 construidos con la MISMA regla para conceptos de
// nav sin equivalente documentado (Ingresos, Propiedades, Modo Asesor).
//
// Rebranding moyiq (Entrega 1, nov-2026): set recoloreado a la paleta nueva
// (acento de marca en lugar de Latón, dato de ingreso/exceso en lugar de
// Verde/Error). Set nuevo con la regla de la lupa: pendiente (D8, Entrega 2).

import { Repeat, Receipt, PiggyBank, TrendingUp, Coins, CalendarClock, ChartPie, ChartLine, House, ArrowDownLeft, ArrowLeftRight, Upload, Wallet, CreditCard, Target, Building2, Scale, Activity, ChartColumn, CalendarCheck, Briefcase, Settings } from 'lucide-react'

const base = { width: 24, height: 24, viewBox: '0 0 24 24' }

export function IconInicio({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M6 12 A6 4 0 0 1 18 12" />
      <line x1="9" y1="16" x2="9" y2="20" />
      <line x1="15" y1="16" x2="15" y2="20" />
    </svg>
  )
}

export function IconTransacciones({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M6 8h10l-3-3M18 16H8l3 3" />
      <circle cx="12" cy="12" r="1.4" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

export function IconAhorro({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M8 20 A6 8 0 0 1 8 5" />
      <line x1="8" y1="11" x2="12" y2="11" />
    </svg>
  )
}

// Único ícono que reusa el arco completo de 270°.
export function IconIQScore({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--color-brand-text)" strokeWidth="1.6" strokeLinecap="round">
      <path d="M6 16 A7 7 0 1 1 18 16" />
      <line x1="6" y1="16" x2="5" y2="18" />
      <line x1="12" y1="8" x2="12" y2="6.5" />
      <line x1="18" y1="16" x2="19" y2="18" />
      <path d="M12.4 12.6 L16 9 L11.4 11.2Z" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

export function IconAlertas({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M7 15 A5 5 0 0 1 11 9" />
      <line x1="10.6" y1="9.2" x2="12.5" y2="7.7" stroke="var(--color-over)" />
      <circle cx="12.5" cy="7.7" r="1" fill="var(--color-over)" stroke="none" />
    </svg>
  )
}

export function IconTarjetas({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5">
      <rect x="4" y="7" width="16" height="11" rx="2" />
      <line x1="4" y1="11" x2="20" y2="11" />
    </svg>
  )
}

export function IconTransferencias({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M5 9 A5 5 0 0 1 10 5M19 15 A5 5 0 0 1 14 19" />
      <circle cx="12" cy="12" r="1.3" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

export function IconMetas({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <line x1="9" y1="19" x2="9" y2="5" />
      <line x1="6" y1="15" x2="12" y2="15" />
      <line x1="6" y1="10" x2="12" y2="10" />
      <path d="M9 5 L11 8 L7 8 Z" fill="var(--color-income)" stroke="none" />
    </svg>
  )
}

export function IconPresupuesto({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5">
      <path d="M4 16 A8 6 0 0 1 20 16" />
      <line x1="9.3" y1="16" x2="9.3" y2="10.5" />
      <line x1="14.7" y1="16" x2="14.7" y2="12" />
      <path d="M4 16 h5.3 v0 H4Z" fill="var(--grn)" stroke="none" />
    </svg>
  )
}

export function IconInversion({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 17 L10 12 L14 14 L19 7" />
      <circle cx="14" cy="14" r="1.4" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

export function IconConfiguracion({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5">
      <circle cx="12" cy="12" r="7" />
      <line x1="12" y1="12" x2="12" y2="7" />
    </svg>
  )
}

export function IconNotificaciones({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M6 14 A5 5 0 0 1 11 9" />
      <circle cx="11" cy="9" r="1.2" fill="var(--grn)" stroke="none" />
    </svg>
  )
}

export function IconCuentas({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <line x1="5" y1="8" x2="17" y2="8" />
      <line x1="5" y1="12" x2="14" y2="12" />
      <line x1="5" y1="16" x2="11" y2="16" />
    </svg>
  )
}

export function IconEscanear({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.6" strokeLinecap="round">
      <path d="M5 8V5h3M19 8V5h-3M5 16v3h3M19 16v3h-3" />
      <circle cx="12" cy="12" r="1.4" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

// ── Construidos con la misma regla (arco 90° + tick + pivote) para conceptos
// de nav sin equivalente documentado en el set de 14. ──

export function IconIngresos({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 17 A9 9 0 0 1 14 7" />
      <path d="M14 7 h5 M19 7 v5" />
      <circle cx="14" cy="7" r="1.3" fill="var(--color-income)" stroke="none" />
    </svg>
  )
}

export function IconPropiedades({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 11 L12 5 L20 11" />
      <path d="M6 10 V19 H18 V10" />
      <line x1="12" y1="19" x2="12" y2="14" />
      <circle cx="12" cy="16.3" r="1" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

export function IconAsesor({ size = 24, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="none" stroke="var(--grn)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M6 15 A6 6 0 0 1 12 9" />
      <path d="M17 6 l1.2 2.4 L20.6 9.6 18.2 10.8 17 13.2 15.8 10.8 13.4 9.6 15.8 8.4Z" fill="var(--color-brand-text)" stroke="none" />
    </svg>
  )
}

// Mapa id de nav (Shell.jsx) → componente de ícono. Los tools país-específicos
// mantienen su bandera emoji (no son parte de este vocabulario) — ver Shell.jsx.
// Ítems del nav sin equivalente en el brand book (T17): lucide con trazo 1.7 (el
// mismo del TabBar) y el color de marca de los íconos de arriba, en vez de los
// glifos unicode sueltos que se usaban antes (↻ ⊟ ⊡ ↗ ⇄).
const navLucide = (icon) => {
  const Ic = icon
  return function NavLucideIcon({ size = 24, className }) {
    return <Ic size={size} strokeWidth={1.7} color="var(--grn)" className={className} aria-hidden="true" />
  }
}

export const NAV_ICONS = {
  subscriptions: navLucide(Repeat),
  recurring:     navLucide(CalendarClock),
  deducciones:   navLucide(Receipt),
  ahorrofiscal:  navLucide(PiggyBank),
  inflacion:     navLucide(TrendingUp),
  multimoneda:   navLucide(Coins),
  panorama:      navLucide(ChartPie),
  investments:   navLucide(ChartLine),
  dashboard:  IconInicio,
  income:     IconIngresos,
  movements:  IconTransacciones,
  import:     IconEscanear,
  budgets:    IconPresupuesto,
  debts:      IconTarjetas,
  goals:      IconMetas,
  projects:   IconPropiedades,
  networth:   IconAhorro,
  coach:      IconAlertas,
  reports:    IconCuentas,
  cashflow:   IconInversion,
  advisor:    IconAsesor,
  settings:   IconConfiguracion,
}

// Filas y tarjetas (Más, Panorama): una sola familia, lucide (ronda 3). La
// familia de marca de arriba, dibujada a 18 px junto a íconos lucide, parecía
// rota ("ǂ", "◠", un reloj por Ajustes); queda para la barra lateral.
export const ROW_ICONS = {
  ...NAV_ICONS,
  dashboard:  navLucide(House),
  income:     navLucide(ArrowDownLeft),
  movements:  navLucide(ArrowLeftRight),
  import:     navLucide(Upload),
  budgets:    navLucide(Wallet),
  debts:      navLucide(CreditCard),
  goals:      navLucide(Target),
  projects:   navLucide(Building2),
  networth:   navLucide(Scale),
  coach:      navLucide(Activity),
  reports:    navLucide(ChartColumn),
  cashflow:   navLucide(CalendarCheck),
  advisor:    navLucide(Briefcase),
  settings:   navLucide(Settings),
}
