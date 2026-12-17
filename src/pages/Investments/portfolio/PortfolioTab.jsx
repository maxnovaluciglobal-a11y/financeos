// src/pages/Investments/portfolio/PortfolioTab.jsx — pestaña Portafolio (F1).
// Cuatro sub-pestañas como en Invest: Posiciones, Movimientos, Dividendos y
// Objetivos (con la fase 3, uiFlags.investV3, tres: Objetivos pasa a
// Planificar y "Ver objetivos" lleva allí), con las hojas de nueva/editar/eliminar posición, registrar y
// eliminar operación, importar CSV, restaurar la copia JSON y exportar.
// La sub-pestaña vive en la entrada del historial y en fos_invest_port_tab
// (investNav). Los datos, solo en memoria (usePortfolioBook).
// Rediseño del 17-dic-2026 (etapa 1): cada sub-pestaña abre con la tarjeta
// morada común (hub/InvestHero.jsx) y su acción principal; las píldoras
// Posiciones / Movimientos / Dividendos van debajo de esas acciones. Cada
// sub-pestaña arma su tarjeta y sus botones y los entrega a `frame`, que pone
// las píldoras y el panel en su lugar. "Moneda de las cifras" pasó a Ajustes ›
// Inversiones (la misma clave del dispositivo, DISPLAY_CCY_KEY).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../../context/AppContext.jsx'
import { PORT_TABS, bootPortTab, rememberPortTab, tabKeyTarget, openAsset, queuePlanSection } from '../../../utils/investNav.js'
import { investV3Here } from '../../../utils/uiFlags.js'
import { displayRate } from '../../../utils/investValuation.js'
import { usePortfolioBook } from './usePortfolioBook.js'
import { accountFigures } from '../../../utils/investAccount.js'
import { makeFmt } from './format.js'
import { backupFile, download, operationsFile, positionsFile } from './exports.js'
import { DISPLAY_CCY_KEY, initialDisplayCcy } from './view.js'
import { usePT } from './text.js'
import { ConfirmSheet, ImportSheet, PositionSheet, TradeSheet } from './sheets.jsx'
import { restoreTargets, useTargets } from './targetsStore.js'
import { MAX_TARGETS } from '../../../core/investData.js'
import { takePortIntent } from './intentQueue.js'
import Positions from './Positions.jsx'
import Movements from './Movements.jsx'
import Dividends from './Dividends.jsx'
import Targets from './Targets.jsx'
import s from './portfolio.module.css'
import { canImportFile, announceInvestLimit } from '../../../utils/investLimits.js'

const safeStorage = {
  getItem: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  setItem: (k, v) => { try { localStorage.setItem(k, v) } catch { /* modo privado: vale para esta visita */ } },
}

// Qué aviso dar si restaurar los objetivos de la copia no se pudo guardar.
export const restoreTargetsErrKey = (error) => (error === 'not_loaded' ? 'pf.tg.loadErr' : error === 'targets_too_many' ? 'pf.tg.saveErrMany' : 'pf.tg.saveErr')

// Las sub-pestañas que se ven: con la fase 3, sin Objetivos.
export const portTabsFor = (v3) => (v3 ? PORT_TABS.filter(k => k !== 'objetivos') : PORT_TABS)
export function bootPortSub(boot, v3) { return portTabsFor(v3).includes(boot) ? boot : 'posiciones' }

export default function PortfolioTab({ setPage, demo = false, view = 'esencial', onTab = null }) {
  const { t } = usePT()
  const app = useApp() || {}
  const settings = app.settings || {}
  const showToast = app.showToast
  const toast = useCallback((msg, type = 'ok', action = null) => showToast?.(msg, type, action), [showToast])
  const pb = usePortfolioBook({ demo })
  const [v3] = useState(investV3Here)
  const tabs = portTabsFor(v3)
  const [sub, setSub] = useState(() => bootPortSub(bootPortTab({ storage: safeStorage }), v3))
  const refs = useRef({})
  useEffect(() => { rememberPortTab(sub, safeStorage) }, [sub])

  // Moneda de las cifras (USD, CLP, MXN, COP, ARS, PEN). Es una preferencia,
  // no un dato del portafolio.
  const [dispCcy, setDispCcyState] = useState(() => initialDisplayCcy(safeStorage.getItem(DISPLAY_CCY_KEY)))
  const setDispCcy = (c) => { safeStorage.setItem(DISPLAY_CCY_KEY, c); setDispCcyState(c) }
  const disp = useMemo(() => displayRate(dispCcy, pb.market.latam, pb.rates.ars) || { ccy: 'USD', rate: 1, fallback: false, missing: dispCcy !== 'USD' }, [dispCcy, pb.market.latam, pb.rates.ars])
  const fmt = useMemo(() => makeFmt({ disp, currency: settings.currency, language: settings.language }), [disp, settings.currency, settings.language])

  // Objetivos: solo en memoria mientras la app está abierta (no hay tabla
  // para guardarlos y llevan tickers: no se guardan en el dispositivo).
  // Compartidos con Planificar › Aportes (targetsStore.js).
  const [targets, setTargets] = useTargets()

  // Hojas abiertas.
  const [pos, setPos] = useState(null) // { prev, prefill } | null
  const [del, setDel] = useState(null) // fila
  const [trade, setTrade] = useState(null) // prefill | null
  const [delOp, setDelOp] = useState(null) // operación
  const [imp, setImp] = useState(null) // 'csv' | 'json' | null

  function onSubKey(e) {
    const next = tabKeyTarget(e.key, sub, tabs)
    if (!next) return
    e.preventDefault()
    setSub(next)
    refs.current[next]?.focus()
  }

  // Restaurar objetivos de la copia: se guardan ya. Si falla y Objetivos no
  // está a la vista (con la fase 3 vive en Planificar), se avisa con un toast;
  // a la vista, ya lo dice su aviso.
  async function onRestoreTargets(tg) {
    const r = await restoreTargets(tg)
    if (r?.ok || demo || (!v3 && sub === 'objetivos')) return
    toast(t(restoreTargetsErrKey(r.error), { n: MAX_TARGETS }), 'error')
  }

  const errMsg = (r) => t(r.error === 'demo' ? 'pf.err.demo' : r.error === 'timeout' || r.error === 'network' ? 'pf.err.network' : r.error === 'table_missing' ? 'pf.mov.missing' : r.error === 'session_required' ? 'pf.err.session_required' : 'pf.err.save_failed')

  // ── Posiciones ──
  async function savePosition(prev, input) {
    const r = await pb.saveHolding(prev, input)
    if (r.ok) { setPos(null); toast(t(prev ? 'pf.toast.posUpdated' : 'pf.toast.posAdded')) }
    return r
  }
  async function deletePosition() {
    const row = del
    const r = await pb.deleteHolding(row)
    if (!r.ok) { toast(errMsg(r), 'error'); return }
    setDel(null)
    const back = { t: row.t, type: row.type, sh: row.sh, cost: row.avgCost, stop: row.stop, fxCost: row.fxCost, note: row.note }
    toast(t('pf.toast.posDeleted', { t: row.t }), 'ok', {
      label: t('pf.undo'),
      onAction: async () => {
        const u = await pb.saveHolding(null, back, { allowZeroCost: back.cost === 0 })
        if (!u.ok) toast(errMsg(u), 'error')
      },
    })
  }

  // ── Operaciones ──
  async function recordTrade(form) {
    const r = await pb.recordTrade(form)
    if (!r.ok) return r
    setTrade(null)
    const e = r.effect
    const tk = r.op.ticker
    const closeRow = e.kind === 'close' ? pb.positions.rows.find(x => x.t === tk) : null
    if (r.effectFailed) toast(t('pf.toast.effectFailed', { t: tk }), 'error')
    else if (closeRow) toast(t('pf.toast.soldAll', { t: tk }))
    else if (e.kind === 'create') toast(t('pf.toast.created', { t: tk }))
    else if (e.kind === 'lots') toast(t('pf.toast.lots', { t: tk, n: e.count }), 'error')
    // Se queda en la sub-pestaña donde estaba (antes saltaba a Movimientos):
    // el aviso ofrece ir a verla.
    else if (sub === 'movimientos') toast(t('pf.toast.opSaved'))
    else toast(t('pf.toast.opSaved'), 'ok', { label: t('pf.toast.seeMov'), onAction: () => setSub('movimientos') })
    // Vendió todo: se pregunta si quita la posición (Invest abría "Eliminar").
    if (closeRow) setDel(closeRow)
    return r
  }
  async function deleteOperation() {
    const op = delOp
    const r = await pb.deleteOperation(op)
    if (!r.ok) { toast(errMsg(r), 'error'); return }
    setDelOp(null)
    toast(t('pf.toast.opDeleted'), 'ok', {
      label: t('pf.undo'),
      onAction: async () => { const u = await pb.importOperations([op]); if (!u.ok) toast(errMsg(u), 'error') },
    })
  }

  // ── Exportar (se genera en el momento y se descarga; la app no guarda copia).
  // Misma lógica que Ajustes › Inversiones (exports.js).
  function exportPositions() {
    download(positionsFile(pb, t))
    toast(t('pf.toast.exported'))
  }
  function exportOperations() {
    download(operationsFile(pb, t))
    toast(t('pf.toast.exported'))
  }
  async function exportBackup() {
    const f = await backupFile({ pb, targets, demo })
    if (f.error) { toast(t('pf.toast.backupErr'), 'error'); return }
    download(f)
    toast(t('pf.toast.backup'))
  }

  // Las cifras comunes de Inversiones (total con el efectivo en el bróker,
  // Ganancia total, Hoy, Para invertir): la misma función que Resumen, el
  // Inicio y Patrimonio (utils/investAccount.js, 17-dic-2026).
  const opsOk = pb.opsState === 'ready'
  const figures = useMemo(() => (pb.phase === 'ready' || pb.phase === 'refreshing'
    ? accountFigures({ holdings: pb.holdings, quotes: pb.market.quotes, rates: pb.rates.rates, ops: opsOk ? pb.ops : null, opsMissing: !opsOk })
    : null), [pb.phase, pb.holdings, pb.market.quotes, pb.rates.rates, pb.ops, opsOk])
  const common = { pb, fmt, disp, demo, t, settings, view, figures }
  const openTrade = (prefill = {}) => setTrade({ ...prefill })
  const actions = {
    addPosition: (prefill = null) => setPos({ prev: null, prefill }),
    openTrade,
    deleteOp: (op) => setDelOp(op),
    // Importar CSV/Excel: Pro cuando los límites de Starter estén encendidos (hoy apagados).
    importCsv: () => (canImportFile() ? setImp('csv') : announceInvestLimit('import')),
    restore: () => setImp('json'),
    exportPositions, exportOperations, exportBackup,
    // Una posición abre su ficha en "Mi posición" (detalle, stop, Editar,
    // Eliminar); un ticker de Movimientos, en la pestaña útil.
    openAsset: (tk, opts) => openAsset(setPage, tk, opts),
    goTargets: () => {
      if (v3 && onTab) { queuePlanSection('objetivos'); onTab('planificar') } else setSub('objetivos')
    },
    goPositions: () => setSub('posiciones'),
    goDividends: () => setSub('dividendos'),
    setDispCcy,
    dispCcy,
  }

  // Pedido desde Resumen (Depositado frente a ganancia, estado vacío): se abre
  // una vez, al montar.
  useEffect(() => {
    const it = takePortIntent()
    if (it === 'deposit') { setSub('movimientos'); setTrade({ type: 'deposit' }) }
    else if (it === 'import') { if (canImportFile()) setImp('csv'); else announceInvestLimit('import') }
    else if (it === 'add') setPos({ prev: null, prefill: null })
    else if (it === 'trade') setTrade({ type: 'buy' })
    else if (it === 'posiciones' || it === 'movimientos' || it === 'dividendos') setSub(it)
  }, [])

  const knownTickers = useMemo(() => [...new Set(pb.holdings.map(h => h.t))], [pb.holdings])

  const tablist = (
    <div role="tablist" aria-label={t('pf.tabsLabel')} className={s.subtabs}>
      {tabs.map(k => (
        <button key={k} ref={el => { refs.current[k] = el }} type="button" role="tab" id={`pf-tab-${k}`}
          aria-selected={sub === k} aria-controls={`pf-panel-${k}`} tabIndex={sub === k ? 0 : -1}
          className={s.subtab} onClick={() => setSub(k)} onKeyDown={onSubKey}>
          {t(`pf.tab.${k}`)}
        </button>
      ))}
    </div>
  )
  // Plantilla común: tarjeta → acciones → píldoras → (aviso de ejemplo) → panel.
  const frame = ({ hero = null, buttons = null, children = null }) => (
    <>
      {hero}
      {buttons}
      {tablist}
      {/* Un solo aviso corto de datos de ejemplo (antes dos párrafos). */}
      {demo && <p className={s.sampleShort} role="note">{t((pb.market.sample || pb.market.fxSample) ? 'pf.sampleShortPrices' : 'pf.sampleShort')}</p>}
      <div role="tabpanel" id={`pf-panel-${sub}`} aria-labelledby={`pf-tab-${sub}`} className={s.wrap}>{children}</div>
    </>
  )
  const withFrame = { ...common, frame }

  return (
    <div className={s.wrap}>
      {sub === 'posiciones' && <Positions {...withFrame} actions={actions} targets={targets} />}
      {sub === 'movimientos' && <Movements {...withFrame} v3={v3} actions={actions} expenses={app.expenses} setAsides={app.setAsides} />}
      {sub === 'dividendos' && <Dividends {...withFrame} v3={v3} actions={actions} />}
      {sub === 'objetivos' && !v3 && frame({ children: <Targets {...common} actions={actions} targets={targets} setTargets={setTargets} /> })}

      <PositionSheet open={!!pos} onClose={() => setPos(null)} prev={pos?.prev || null} prefill={pos?.prefill || null}
        onSave={savePosition} rates={pb.rates.rates} demo={demo} stopColumn={pb.columns.stop} />
      <ConfirmSheet open={!!del} onClose={() => setDel(null)} onConfirm={deletePosition}
        title={del ? t('pf.del.title', { t: del.t }) : ''}
        body={del ? t('pf.del.body', { units: fmt.units(del.sh), entry: fmt.native(del.avgCost, del.ccy), price: fmt.native(del.price ?? del.avgCost, del.ccy) }) : ''}
        confirmLabel={t('pf.del.confirm')} cancelLabel={t('pf.cancel')} />
      <TradeSheet open={!!trade} onClose={() => setTrade(null)} prefill={trade} onSave={recordTrade}
        tickers={knownTickers} knownTickers={knownTickers} hasDeposits={pb.ops.some(o => o.type === 'deposit')} />
      <ConfirmSheet open={!!delOp} onClose={() => setDelOp(null)} onConfirm={deleteOperation}
        title={t('pf.delOp.title')} body={t('pf.delOp.body')} confirmLabel={t('pf.del.confirm')} cancelLabel={t('pf.cancel')} />
      <ImportSheet open={!!imp} mode={imp || 'csv'} existingTickers={knownTickers}
        onClose={(msg) => { setImp(null); if (msg) toast(msg) }}
        onImportHoldings={pb.importHoldings} onImportOps={pb.importOperations}
        onImportTargets={onRestoreTargets} />
    </div>
  )
}
