// src/components/layout/TabBar.jsx
// Navegación primaria en móvil (Inicio v2, 24-nov-2026, aprobado por Walter):
// 3 destinos — Inicio · Movimientos · Más — y el "+" aparte. Reemplaza los 5
// de L2 (21-oct), cuyas etiquetas se cortaban; Presupuestos y Metas están en
// los botones redondos del Inicio y al principio de Más.
// Cápsula flotante (19-nov-2026, aprobada por Walter; referencias Gocash y
// Rial): los 5 destinos van en una píldora translúcida separada de los bordes,
// y el "+" queda a su lado como botón redondo propio, en la misma zona del
// pulgar (no se mezcla con los destinos: es una acción, no un lugar). La
// pestaña activa es una píldora rellena con el ícono relleno. Si alguna
// etiqueta no entra, va más chica y en dos líneas; solo íconos bajo 340 px.
// AddFab queda para Ingresos, la pantalla empujada que no tiene barra.
// La pestaña activa sale de activeTabFor(page) (R04): las páginas internas
// encienden su pestaña madre, así la barra nunca queda sin activo.
import { useLayoutEffect, useRef, useState } from 'react'
import { Home, ArrowLeftRight, LayoutGrid, Plus, Wallet, ChartLine } from 'lucide-react'
import { activeTabFor, tabIdsFor, TAB_HOME, TAB_MOVEMENTS, TAB_BUDGETS, TAB_INVEST, TAB_MENU } from './navConfig.js'
import { tabPress } from './pageStack.js'
import s from './shell.module.css'

// Íconos rellenos de la pestaña activa, en la grilla de 24 de lucide.
const solid = (d) => function SolidIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" clipRule="evenodd"><path d={d} /></svg>
}
const HomeOn = solid('M12 2.6 3.3 9.8c-.2.2-.3.4-.3.7V20c0 .6.4 1 1 1h5.2v-6.4c0-.3.2-.6.6-.6h4.4c.4 0 .6.3.6.6V21H20c.6 0 1-.4 1-1v-9.5c0-.3-.1-.5-.3-.7L12 2.6Z')
const MovementsOn = solid('M8 3 2.6 8.2 8 13.4V10h13.4V6.5H8V3Zm8 7.6V14H2.6v3.5H16V21l5.4-5.2L16 10.6Z')
const WalletOn = solid('M5 4h12a2 2 0 0 1 2 2v1.2H6a1 1 0 0 0 0 2h13A2 2 0 0 1 21 11v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm11.5 9.2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z')
const GridOn = solid('M4.5 3h4A1.5 1.5 0 0 1 10 4.5v4A1.5 1.5 0 0 1 8.5 10h-4A1.5 1.5 0 0 1 3 8.5v-4A1.5 1.5 0 0 1 4.5 3Zm11 0h4A1.5 1.5 0 0 1 21 4.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 14 8.5v-4A1.5 1.5 0 0 1 15.5 3Zm-11 11h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 8.5 21h-4A1.5 1.5 0 0 1 3 19.5v-4A1.5 1.5 0 0 1 4.5 14Zm11 0h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5Z')

// Índice de la pestaña que va justo después del "+" (2 a cada lado).
const ADD_AT = 2

// Inversiones (decisión 10): lucide no trae versión rellena; la activa va con
// el trazo más grueso, como pide la píldora rellena.
function InvestOn() { return <ChartLine size={22} strokeWidth={2.6} /> }

const TAB_DEFS = {
  [TAB_HOME]:      { id: TAB_HOME,      Ic: Home,           On: HomeOn,      lb: 'nav.dashboard' },
  [TAB_MOVEMENTS]: { id: TAB_MOVEMENTS, Ic: ArrowLeftRight, On: MovementsOn, lb: 'nav.sec.movements' },
  [TAB_BUDGETS]:   { id: TAB_BUDGETS,   Ic: Wallet,         On: WalletOn,    lb: 'nav.budgets' },
  [TAB_INVEST]:    { id: TAB_INVEST,    Ic: ChartLine,      On: InvestOn,    lb: 'nav.investments' },
  [TAB_MENU]:      { id: TAB_MENU,      Ic: LayoutGrid,     On: GridOn,      lb: 'nav.menuLabel' },
}
// Pestañas de la barra para estos ajustes: con "Inversiones en la barra"
// (navConfig.investTabOn) Inversiones ocupa el lugar de Presupuestos.
export const tabsFor = (settings) => tabIdsFor(settings).map(id => TAB_DEFS[id])
// La barra por defecto (sin Inversiones en ella).
export const TABS = tabsFor({})

// Texto agrandado del sistema (AND-11, A-05 de la revisión integral 17-dic-2026):
// la WebView de Android escala la letra con su textZoom y la consulta de
// contenedor de shell.module.css (25em) no se entera, así que las etiquetas
// quedaban cortadas ("Ho…", "Transacti…"). Se mide de verdad. Antes, si alguna
// no entraba, quedaban solo los íconos, y justo quien agranda la letra perdía
// el texto. Ahora hay tres modos:
//   'full'  una línea, como siempre.
//   'wrap'  la etiqueta baja a 13 px como máximo y puede ir en dos líneas
//           (con guion de división del idioma); el ícono se achica un poco.
//   'off'   solo íconos, y solo en pantallas de menos de 340 px.
// La etiqueta sigue siendo el nombre accesible en los tres.
// Pura para poder probarla: anchos naturales de las etiquetas, ancho visible de
// cada una y ancho de la cápsula.
export function tabLabelsFit({ natural, visible, pill, compact, pad = 12 }) {
  if (!natural.length || !pill) return !compact
  if (compact) return natural.reduce((a, w) => a + w + pad, 0) <= pill - 8
  // Una etiqueta de 1 px ya la ocultó la consulta de contenedor: no cuenta.
  return natural.every((w, i) => (visible[i] ?? 0) <= 1 || w <= visible[i] + 1)
}

// Ancho mínimo de pantalla con etiquetas (A-05): por debajo, solo íconos.
export const TAB_LABELS_MIN_VIEWPORT = 340

// Modo de las etiquetas. En 'wrap' y 'off' el ancho visible ya no sirve como
// referencia (la etiqueta es más chica o no está): se compara la suma de los
// anchos naturales con la cápsula, como antes en el modo compacto.
export function tabLabelMode({ natural, visible, pill, mode = 'full', viewport = Infinity, pad = 12 }) {
  if (!natural.length || !pill) return mode
  if (tabLabelsFit({ natural, visible, pill, compact: mode !== 'full', pad })) return 'full'
  return viewport < TAB_LABELS_MIN_VIEWPORT ? 'off' : 'wrap'
}

function useTabLabelMode(pillRef, deps) {
  const [mode, setMode] = useState('full')
  const modeRef = useRef(mode)
  modeRef.current = mode
  useLayoutEffect(() => {
    const pill = pillRef.current
    if (!pill) return undefined
    // Cada pestaña lleva una copia invisible de su etiqueta sin límite de ancho
    // ([data-tab-measure]): su ancho es el natural del texto con la fuente y el
    // zoom de texto que haya en ese momento. Observarla con ResizeObserver avisa
    // cuando llega la fuente Inter o cambia la letra del sistema, sin carreras:
    // antes se medía al montar y al cargar las fuentes, y en un arranque en frío
    // la WebView aplicaba la fuente después y quedaban "Ini…", "Presupues…".
    const check = () => {
      const labels = [...pill.querySelectorAll('[data-tab-label]')]
      const measures = [...pill.querySelectorAll('[data-tab-measure]')]
      const next = tabLabelMode({
        natural: labels.map((l, i) => Math.ceil(measures[i]?.getBoundingClientRect().width || l.scrollWidth)),
        // Espacio disponible: el ancho de la pestaña sin su relleno lateral.
        visible: labels.map(l => { const tab = l.parentElement; const cs = getComputedStyle(tab); return tab.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) }),
        // Sin el hueco del "+", que no deja lugar a etiquetas.
        pill: pill.clientWidth - (pill.querySelector('[data-tab-add-slot]')?.getBoundingClientRect().width || 0),
        mode: modeRef.current,
        viewport: window.innerWidth || Infinity,
      })
      if (next !== modeRef.current) { modeRef.current = next; setMode(next) }
    }
    check()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check)
    ro?.observe(pill)
    pill.querySelectorAll('[data-tab-measure]').forEach(m => ro?.observe(m))
    // En el emulador, en un arranque en frío el agrandamiento de la letra llega
    // varios segundos después sin que el ResizeObserver avise: se vuelve a medir
    // dos veces por segundo durante los primeros 10 s y al volver a la app.
    let ticks = 0
    const poll = setInterval(() => { check(); if (++ticks >= 20) clearInterval(poll) }, 500)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { ro?.disconnect(); clearInterval(poll); document.removeEventListener('visibilitychange', onVisible) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps = textos de las pestañas
  }, deps)
  return mode
}

export default function TabBar({ page, onNavigate, onReselect, onAdd, t, settings }) {
  const active = activeTabFor(page)
  const pillRef = useRef(null)
  const tabs = tabsFor(settings)
  const mode = useTabLabelMode(pillRef, tabs.map(tab => t(tab.lb)))
  return (
    <nav className={s.tabbar} aria-label={t('nav.tabsLabel')} data-tabbar data-labels={mode === 'full' ? undefined : mode}>
      <div className={s.tabPill} ref={pillRef}>
      {tabs.map((tab, i) => {
        const { id, Ic, On, lb } = tab
        const on = active === id
        const btn = (
          <button
            key={id}
            type="button"
            className={s.tab + (on ? ' ' + s.tabActive : '')}
            // aria-current solo cuando la página visible ES la raíz; en una página
            // interna (Ingresos, Ajustes) la pestaña se ve activa pero no es "la página".
            aria-current={on ? (page === id ? 'page' : 'true') : undefined}
            onClick={() => (tabPress(page, id) === 'top' ? onReselect?.() : onNavigate(id))}
          >
            <span className={s.tabIc} aria-hidden="true">
              {on ? <On /> : <Ic size={22} strokeWidth={1.7} />}
            </span>
            <span className={s.tabLb} data-tab-label>{t(lb)}</span>
            <span className={s.tabMeasure} data-tab-measure aria-hidden="true">{t(lb)}</span>
          </button>
        )
        // Opción D: el "+" va en el centro de la cápsula, entre las dos mitades.
        if (i !== ADD_AT || !onAdd) return btn
        return [
          <span key="add" className={s.tabAddSlot} data-tab-add-slot>
            <button type="button" className={s.tabAdd} aria-label={t('qa.title')} data-tour="tab-add" onClick={onAdd}>
              <Plus size={30} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </span>,
          btn,
        ]
      })}
      </div>
    </nav>
  )
}

// "+" flotante (R02): solo donde no hay barra (Ingresos). Mismo botón redondo
// violeta que el de la cápsula.
export function AddFab({ onAdd, t }) {
  return (
    <button
      type="button"
      className={s.fab}
      aria-label={t('qa.title')}
      data-tour="tab-add"
      onClick={onAdd}
    >
      <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
    </button>
  )
}
