// src/pages/Investments/hub/InvestHub.jsx — Inversiones completo (F0).
// Solo se monta con UI_FLAGS.investFull y con acceso (perfil de inversionista,
// ver ../index.jsx). Cinco pestañas arriba (control segmentado del patrón APG)
// y el buscador de tickers. Resumen (F2, antes "Hoy"), Portafolio (F1:
// portfolio/PortfolioTab.jsx) y Mercado (F6) ya son las completas;
// Siguiendo (F4: follow/Follow.jsx, antes "Lista") y Planificar (F5:
// planificar/Planificar.jsx: calculadora, aportes y planes guardados) también,
// cada una en su chunk.
// La pestaña vive en la entrada del historial y en fos_invest_tab (investNav).
// Encabezado de una fila (26-nov-2026, propuesta 3 del flujo de Inversiones):
// el interruptor "Vista completa" (esencial por defecto, utils/investView.js;
// su explicación queda para el lector de pantalla y en la ayuda) y la lupa,
// que despliega el buscador debajo con el foco en el campo y, al cerrarlo,
// devuelve el foco a la lupa. El "?" de la barra de arriba es la ayuda de la
// pantalla; la ayuda propia de Inversiones (help/InvestHelp.jsx) queda en el
// pie de cada pestaña, junto al aviso educativo (Resumen ya trae el suyo).
// Con la escena (uiFlags.investScene, 14-dic-2026): 4 pestañas (Mercado se
// abre desde su línea en Resumen y sigue llegando por ?open=invest-mercado),
// la lupa al final de la fila de pestañas, "Vista completa" en Ajustes ›
// Inversiones, y en Resumen las pestañas van DEBAJO de la escena (Hoy las
// recibe en `tabs`), como Ingresos/Gastos debajo de la escena del Inicio.
// Rediseño del 17-dic-2026 (etapa 1, aprobado por Walter): la fila de
// pestañas va SIEMPRE arriba, también en Resumen (antes quedaba debajo de la
// escena), y cada pestaña abre con la misma tarjeta morada (InvestHero.jsx).
// Mercado (sin pestaña propia con la escena) entra con una entrada nueva en el
// historial: Atrás (botón de la app, de Android o gesto de iOS) vuelve a la
// pestaña de donde se vino. Al volver de la ficha de un activo, la pantalla
// recupera el scroll cuando sus datos terminan de cargar (restoreScroll.js).
// Etapa 3 (17-dic-2026, aprobada por Walter): Mercado entra en la pestaña que
// se llamaba Siguiendo, ahora "Mercado" (id 'siguiendo'), con las píldoras Mi
// lista · Descubrir · Noticias e índices. Lo que pedía la pestaña Mercado
// (go('mercado')) abre esa tercera píldora: desde otra pestaña, con una
// entrada nueva en el historial (Atrás vuelve de donde se vino); ya dentro de
// Mercado, solo cambia la píldora. Sale el "‹ Volver" propio: la pestaña está
// a la vista en la fila de arriba.
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { CircleHelp, Search, X } from 'lucide-react'
import { useT } from '../../../i18n/useT.js'
import { INVEST_TABS, MARKET_ALIAS, MARKET_SUB, OPEN_EVENT, bootTab, isTab, normTab, openAsset, queueFollowSub, rememberTab, tabKeyTarget } from '../../../utils/investNav.js'
import { demoInvestRows } from '../../../demo/demoInvest.js'
import PortfolioTab from '../portfolio/PortfolioTab.jsx'
import TickerSearch from './TickerSearch.jsx'
import { ViewToggle } from '../esencial/ViewToggle.jsx'
import { useInvestView } from '../esencial/useInvestView.js'
import { investSceneHere, investV3Here } from '../../../utils/uiFlags.js'
import { restoreWhenReady, savedScroll } from './restoreScroll.js'
import s from './hub.module.css'

// Pestañas que no entran (letra grande, 360 px): fundido en el borde que tiene
// más, para que "Planificar M" no parezca cortado sin aviso (ronda 3).
function useTabsFade() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const upd = () => {
      const more = el.scrollWidth - el.clientWidth > 1
      const atStart = el.scrollLeft <= 1
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
      el.dataset.fade = !more ? 'none' : atStart ? 'end' : atEnd ? 'start' : 'both'
    }
    upd()
    el.addEventListener('scroll', upd, { passive: true })
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(upd) : null
    ro?.observe(el)
    return () => { el.removeEventListener('scroll', upd); ro?.disconnect() }
  }, [])
  return ref
}

// Resumen (F2) en su propio chunk: solo se baja al abrir la pestaña.
const Hoy = lazy(() => import('../hoy/Hoy.jsx'))
// Mercado (ex Siguiendo, F4), igual: Mi lista, Descubrir y Noticias e índices
// (que carga la pantalla de Mercado, F6, en su propio chunk).
const Follow = lazy(() => import('../follow/Follow.jsx'))
// Planificar (F5): calculadora, aportes y planes guardados.
const Planificar = lazy(() => import('../planificar/Planificar.jsx'))
// Ayuda (F7): la hoja y sus textos, solo al tocar "Ayuda".
const InvestHelp = lazy(() => import('../help/InvestHelp.jsx'))

const safeStorage = {
  getItem: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  setItem: (k, v) => { try { localStorage.setItem(k, v) } catch { /* modo privado: la pestaña queda en el historial */ } },
}

export default function InvestHub({ setPage, demo = false }) {
  const { t } = useT()
  const [tab, setTab] = useState(() => bootTab({ storage: safeStorage }))
  const [scene] = useState(investSceneHere)
  // Fase 3: sin "Vista completa" (tampoco en la vista clásica, ?ui=invest-clasico).
  const [v3] = useState(investV3Here)
  const tabs = INVEST_TABS
  // Pedido de píldora con Mercado ya abierta ({ sub, n }: n cambia en cada pedido).
  const [followReq, setFollowReq] = useState(null)
  const fadeRef = useTabsFade()
  const [view, setView] = useInvestView()
  const [help, setHelp] = useState(false)
  const helpBtn = useRef(null)
  const [search, setSearch] = useState(false)
  const searchBtn = useRef(null)
  const closeSearch = useCallback(() => { setSearch(false); searchBtn.current?.focus() }, [])
  const refs = useRef({})
  const hubRef = useRef(null)

  // Volver de la ficha (Atrás): el scroll guardado, cuando la lista ya cargó.
  useEffect(() => {
    let st = null
    try { st = history.state } catch { st = null }
    const top = savedScroll(st)
    if (!top || typeof document === 'undefined') return undefined
    return restoreWhenReady({ root: document.querySelector('[data-scroll-root]'), watch: hubRef.current, top })
  }, [])

  useEffect(() => { rememberTab(tab, safeStorage) }, [tab])
  // Atrás/Adelante entre dos entradas de Inversiones: la pestaña de esa entrada.
  useEffect(() => {
    const onPop = (e) => { const tb = normTab(e.state?.invTab); if (tb) setTab(tb) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  // Aviso push tocado con Inversiones ya abierta (utils/swOpen.js): la pestaña
  // pedida, sin recargar.
  useEffect(() => {
    const onOpen = () => setTab(bootTab({ storage: safeStorage }))
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])

  // Desde la pestaña enfocada (con Mercado abierta no hay ninguna elegida).
  function onKey(e, from = tab) {
    const next = tabKeyTarget(e.key, from, tabs)
    if (!next) return
    e.preventDefault()
    setTab(next)
    refs.current[next]?.focus()
  }
  const open = useCallback((ticker) => openAsset(setPage, ticker), [setPage])
  // De una pestaña a otra (Resumen › "Ver en Portafolio", Mercado › "Ver
  // lecturas de Siguiendo"): el foco va a la pestaña nueva, que se lee desde arriba y el
  // lector de pantalla anuncia el cambio.
  const go = useCallback((to) => {
    const next = normTab(to)
    if (!isTab(next)) return
    // "Ver mercado", la cinta, "Índices en Mercado"…: Mercado › Noticias e índices.
    if (to === MARKET_ALIAS) {
      if (tab === next) { setFollowReq(r => ({ sub: MARKET_SUB, n: (r?.n || 0) + 1 })); return }
      queueFollowSub(MARKET_SUB)
      // Una entrada propia en el historial: Atrás vuelve a la pestaña de antes
      // en vez de salir de Inversiones.
      try { history.pushState({ ...(history.state || {}), invTab: next, invFollow: MARKET_SUB, invMarketFrom: tab }, '') } catch { /* sin historial: solo cambia la pestaña */ }
    }
    setTab(next)
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => refs.current[next]?.focus())
    else setTimeout(() => refs.current[next]?.focus(), 0)
  }, [tab])

  // Tocar la pestaña de donde se vino a Noticias e índices es Atrás: la
  // entrada que se empujó no queda repetida en el historial.
  const pick = (k) => {
    let st = null
    try { st = history.state } catch { st = null }
    if (k !== tab && st?.invMarketFrom === k && normTab(st?.invTab) === tab) { try { history.back(); return } catch { /* sigue abajo */ } }
    setTab(k)
  }
  const stop = tabs.includes(tab) ? tab : tabs[0]
  const tabBar = (
    <div role="tablist" aria-label={t('invest.hub.tabsLabel')} className={s.tabs} data-tour="inv-tabs" data-count={tabs.length} ref={fadeRef}>
      {tabs.map(k => (
        <button key={k} ref={el => { refs.current[k] = el }} type="button" role="tab" id={`invest-tab-${k}`}
          aria-selected={tab === k} aria-controls={`invest-panel-${k}`} tabIndex={stop === k ? 0 : -1}
          className={s.tab} onClick={() => pick(k)} onKeyDown={e => onKey(e, k)}>
          {t(`invest.hub.tab.${k}`)}
        </button>
      ))}
    </div>
  )
  const searchToggle = (
    <button ref={searchBtn} type="button" className={s.searchBtn} onClick={() => (search ? closeSearch() : setSearch(true))}
      aria-label={t('invest.search.label')} title={t('invest.search.label')} aria-expanded={search} aria-controls="invest-search">
      {search ? <X size={20} strokeWidth={2} aria-hidden="true" /> : <Search size={20} strokeWidth={2} aria-hidden="true" />}
    </button>
  )
  const searchPanel = (
    <div id="invest-search" hidden={!search}>
      {search && <TickerSearch onOpen={open} demo={demo} demoTickers={demo ? demoInvestRows().map(r => r.t) : []} focusOnMount onClose={closeSearch} hideLabel />}
    </div>
  )
  const head = scene
    ? <><div className={s.tabRow}>{tabBar}{searchToggle}</div>{searchPanel}</>
    : (
      <>
        {tabBar}
        <div className={s.toolRow} data-tour="inv-tools">
          {!v3 && <ViewToggle view={view} onChange={setView} compact />}
          {searchToggle}
        </div>
        {searchPanel}
      </>
    )
  const loadingHoy = <p className={s.wipBody} role="status">{t('invest.card.loading')}</p>

  return (
    <div className={s.hub} ref={hubRef}>
      {head}

      <div role="tabpanel" id={`invest-panel-${tab}`} aria-labelledby={tabs.includes(tab) ? `invest-tab-${tab}` : undefined} aria-label={tabs.includes(tab) ? undefined : t(`invest.hub.tab.${tab}`)} tabIndex={0}>
        {tab === 'resumen'
          ? <Suspense fallback={loadingHoy}><Hoy demo={demo} onOpen={open} onTab={go} view={view} scene={scene} /></Suspense>
          : tab === 'portafolio'
            ? <PortfolioTab setPage={setPage} demo={demo} view={view} onTab={go} />
            : tab === 'siguiendo'
              ? <Suspense fallback={<p className={s.wipBody} role="status">{t('invest.card.loading')}</p>}><Follow demo={demo} onOpen={open} view={view} onTab={go} request={followReq} /></Suspense>
              : <Suspense fallback={<p className={s.wipBody} role="status">{t('invest.card.loading')}</p>}><Planificar demo={demo} view={view} onTab={go} onOpen={open} /></Suspense>}
      </div>

      {/* Pie común: la ayuda de Inversiones. El aviso legal va UNA vez por
          pestaña (benchmark 18-dic-2026, P13 / Fase 0.4): cada panel trae el
          suyo (Resumen, Portafolio, Noticias e índices, Repartir, Objetivos y
          Riesgo) y los que no tienen uno muestran el educativo (EduNotice). */}
      <div className={s.foot}>
        <button ref={helpBtn} type="button" className={s.helpLink} onClick={() => setHelp(true)} aria-haspopup="dialog">
          <CircleHelp size={16} strokeWidth={1.8} aria-hidden="true" />{t('invest.hub.helpLabel')}
        </button>
      </div>
      {help && (
        <Suspense fallback={null}>
          <InvestHelp open={help} onClose={() => { setHelp(false); helpBtn.current?.focus() }} />
        </Suspense>
      )}
    </div>
  )
}
