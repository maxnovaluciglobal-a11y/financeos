// src/pages/Import/index.jsx
// Importar movimientos — CSV/XLSX/XLS · FinanceOS
// 100% local · sin dependencias externas · sin envío de datos

import { isNativeApp } from '../../native/platform.js'
import { useState, useMemo, useRef, useEffect } from 'react'
import { STATEMENT_IMAGE_EVENT } from '../../utils/statementIntake.js'
import { ChevronDown } from 'lucide-react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { markLocalChange } from '../../core/sync.js'
import { useT } from '../../i18n/useT.js'
import { dbGetAll, dbAdd } from '../../core/db/index.js'
import { uid, fmtMoney, currencySymbol, getCategoriesExpense, getCategoriesIncome, catLabel } from '../../utils/index.js'
import CountryBadge from '../../components/CountryBadge.jsx'
import { detectBankTemplate, applyTemplate, BANK_TEMPLATES } from './bankTemplates.js'
import { canonicalCategory } from '../../utils/categoryAliases.js'
import { withReview, importNeedsReview } from '../../utils/review.js'
import { logClientError } from '../../utils/errorLog.js'
import { PageHeader } from '../../components/ui/index.jsx'
import Money from '../../components/Money.jsx'
import {
  parseFile, detectColumns, validateRows, detectDuplicates, suggestCategory,
  createImportBatch, buildTransactions, MAX_ROWS, normalizeAmount,
} from './fileParser.js'
import { StatementStringsGate } from '../../i18n/statement/index.js'
import StatementCard from './statement/StatementCard.jsx'
import { STATEMENT_MAPPING, STATEMENT_CONFIG, withStatementMeta, editStatementRow } from './statement/statementReview.js'
import { linkStatementCuotas, cuotaMissing, setAddMissing, cuotaPlanRecords } from './statement/statementCuotas.js'
import { applyRulesToImportRows } from '../../utils/categoryRules.js'
import { findLayout, saveLayout, isMappingComplete, setCategoryForMerchant, withTemplateDateFormat } from './importSpeed.js'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import { splitSetAsides } from '../../utils/setAside.js'
import { trackEvent } from '../../core/productEvents.js'

const s = {
  page: {},
  card: { background: 'var(--sur)', border: 0, borderRadius: 'var(--rl)', padding: 20, marginBottom: 16, boxShadow: 'var(--sh-1)' },
  cardTitle: { fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)', marginBottom: 12 },
  steps: { display: 'flex', gap: 6, marginBottom: 28 },
  step: (active, done) => ({
    flex: '1 1 0', minWidth: 0, overflowWrap: 'break-word', textAlign: 'center', padding: '8px 4px', borderRadius: 8,
    fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)',
    background: done ? 'var(--grn-bg)' : active ? 'var(--accent-bg)' : 'var(--sur)',
    color: done ? 'var(--grn)' : active ? 'var(--accent)' : 'var(--th)',
    border: `.5px solid ${done ? 'var(--grn)' : active ? 'var(--accent)' : 'var(--brd)'}`,
  }),
  dropzone: (drag) => ({
    border: `1.5px dashed ${drag ? 'var(--accent)' : 'var(--brd2)'}`,
    borderRadius: 12, padding: '40px 24px', textAlign: 'center',
    cursor: 'pointer', transition: '.2s',
    background: drag ? 'var(--accent-bg)' : 'var(--sur2)',
  }),
  privacy: {
    display: 'flex', alignItems: 'flex-start', gap: 8,
    background: 'var(--accent-bg)', border: 0,
    borderRadius: 8, padding: '10px 12px', marginTop: 12,
    fontSize: 'var(--t-footnote)', color: 'var(--accent)', fontFamily: 'var(--sans)', lineHeight: 1.5,
  },
  select: { width: '100%', background: 'var(--sur2)', border: '.5px solid var(--brd2)', borderRadius: 6, padding: '7px 10px', color: 'var(--tx)', fontSize: 'var(--t-subhead)', fontFamily: 'var(--sans)' },
  label: { fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600, marginBottom: 4},
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 'var(--t-footnote)' },
  th: { textAlign: 'left', padding: '7px 10px', fontSize: 'var(--t-footnote)', color: 'var(--th)', borderBottom: '1px solid var(--brd)', background: 'var(--sur2)', fontFamily: 'var(--sans)', fontWeight: 600 },
  td: { padding: '7px 10px', borderBottom: '.5px solid var(--brd)', fontFamily: 'var(--sans)', verticalAlign: 'top' },
  badge: (status) => ({
    display: 'inline-block', padding: '2px 7px', borderRadius: 'var(--rs)', fontSize: 'var(--t-caption)', fontWeight: 600,
    background: status === 'valid' ? 'var(--accent-bg)' : status === 'duplicate' ? 'rgba(245,166,35,.12)' : 'rgba(255,77,106,.12)',
    color: status === 'valid' ? 'var(--accent)' : status === 'duplicate' ? 'var(--amb)' : 'var(--red)',
  }),
  summaryGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 10, marginBottom: 16 },
  summaryItem: { background: 'var(--fill)', borderRadius: 8, padding: '10px 12px', border: 0 },
  summaryLabel: { fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 3 },
  summaryVal: { fontSize: 'var(--t-headline)', fontWeight: 700, fontFamily: 'var(--num)', color: 'var(--tx)' },
  btn: { padding: '9px 18px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 'var(--t-subhead)', fontWeight: 600, transition: '.15s' },
  btnPrimary: { background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)' },
  btnSecondary: { background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)', color: 'var(--tx)', border: 0 },
  btnRow: { display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 },
  disclaimer: { fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.6, marginTop: 16, padding: '10px 12px', background: 'var(--fill)', borderRadius: 8, border: 0 },
  warn: { background: 'rgba(245,166,35,.1)', border: 0, borderRadius: 8, padding: '10px 14px', fontSize: 'var(--t-footnote)', color: 'var(--amb)', fontFamily: 'var(--sans)', marginBottom: 16 },
}

// keys de traducción
const STEPS = ['imp.step.upload', 'imp.step.map', 'imp.step.review', 'imp.step.import']

function BankGroup({ group }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 8 }}>
        <CountryBadge code={group.code} size={14} title={group.label} />{group.label}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {group.banks.map(b => (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 'var(--rs)', background: 'var(--fill)', border: 0, fontSize: 'var(--t-footnote)', color: 'var(--tx)', fontFamily: 'var(--sans)' }}>
            <span>{b.name}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Textos del resumen de la tarjeta (sección diferida, src/i18n/statement/):
// la pantalla espera el idioma activo, nunca se ve una clave cruda.
export default function ImportMovements(props) {
  return <StatementStringsGate><ImportMovementsInner {...props} /></StatementStringsGate>
}

function ImportMovementsInner({ setPage } = {}) {
  const { settings, rehydrate } = useApp()
  const { t, lang } = useT()
  // Barrido 16-dic (P15): en un teléfono (web) no se arrastra ni se hace clic.
  // La app de tienda ya usa imp.upload.drop@native.
  const dropKey = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches ? 'imp.upload.dropTouch' : 'imp.upload.drop'
  const [showOtherBanks, setShowOtherBanks] = useState(false)
  const bankGroups = useMemo(() => [...new Set(BANK_TEMPLATES.map(b => b.country))].map(code => ({
    code,
    label: t(`country.${code}`),
    banks: BANK_TEMPLATES.filter(b => b.country === code),
  })), [t])
  const myCountry = (settings?.country || '').toUpperCase()
  const ownBanks = bankGroups.filter(g => g.code === myCountry)
  const otherBanks = bankGroups.filter(g => g.code !== myCountry)
  const sym = currencySymbol(settings?.currency, settings?.language)
  const isDemo = !!settings?.isDemo
  const categoriesExpense = useMemo(() => getCategoriesExpense(settings), [settings])
  const categoriesIncome  = useMemo(() => getCategoriesIncome(settings), [settings])

  const [step, setStep] = useState(0)
  const [drag, setDrag] = useState(false)
  const [file, setFile] = useState(null)
  const [parsed, setParsed] = useState(null)
  const [mapping, setMapping] = useState({})
  const [modeConfig, setModeConfig] = useState({ mode: 'single', negativeIsExpense: true })
  const [rows, setRows] = useState([])
  const [history, setHistory] = useState([])
  const [importing, setImporting] = useState(false)
  const [detectedBank, setDetectedBank] = useState(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [warning, setWarning] = useState(null)
  // Cómo se armaron las columnas sin pasar por el paso 2: 'layout' (formato
  // recordado), 'bank' (plantilla del banco) o null (las eligió la persona).
  const [autoMapped, setAutoMapped] = useState(null)
  // Aviso de la última categoría aplicada a otras filas del mismo comercio.
  const [propagatedNote, setPropagatedNote] = useState(null)
  // Resumen de la tarjeta: fila en edición y lo ya guardado (para duplicados).
  const [editIdx, setEditIdx] = useState(-1)
  const existingRef = useRef([])
  // Gastos guardados, para unir las cuotas del resumen a sus compras en cuotas.
  const expensesRef = useRef([])
  const isStatement = parsed?.sourceType === 'statement'
  // Imagen compartida a moyiq con Importar ya abierto en otro paso: se vuelve
  // al primero, donde StatementCard la toma (utils/statementIntake.js).
  useEffect(() => {
    const back = () => setStep(s => (s === 0 ? s : 0))
    window.addEventListener(STATEMENT_IMAGE_EVENT, back)
    return () => window.removeEventListener(STATEMENT_IMAGE_EVENT, back)
  }, [])

  useState(() => {
    if (isDemo) return
    dbGetAll('importBatches').then(d => setHistory(d || []))
  })

  async function handleFile(f) {
    const ext = f.name.split('.').pop().toLowerCase()
    if (!(isNativeApp() ? ['csv', 'xlsx', 'xls'] : ['csv', 'xlsx', 'xls', 'pdf']).includes(ext)) {
      setWarning(t('imp.err.format'))
      return
    }
    setWarning(null)
    setLoading(true)
    try {
      const result = await parseFile(f)
      if (result.rows.length === 0) { setWarning(t('imp.err.empty')); return }
      const suggested = detectColumns(result.headers)
      const bankTemplate = detectBankTemplate(result.headers)
      setFile(f)
      setParsed(result)
      setDetectedBank(bankTemplate)
      let nextMapping, nextConfig
      if (bankTemplate) {
        const templateMapping = applyTemplate(bankTemplate, result.headers)
        nextMapping = ({
          date:        templateMapping.date        || suggested.date        || result.headers[0] || '',
          description: templateMapping.description || suggested.description || result.headers[1] || '',
          amount:      templateMapping.amount      || suggested.amount      || result.headers[2] || '',
          debit:       templateMapping.debit       || suggested.debit       || '',
          credit:      templateMapping.credit      || suggested.credit      || '',
          category:    suggested.category || '',
          account:     suggested.account  || '',
        })
        // dateFormat de la plantilla: desempata DD/MM vs MM/DD si el archivo es ambiguo
        nextConfig = { ...bankTemplate.config, dateFormat: bankTemplate.dateFormat }
      } else {
        nextMapping = ({
          date: suggested.date || result.headers[0] || '',
          description: suggested.description || result.headers[1] || '',
          amount: suggested.amount || result.headers[2] || '',
          debit: suggested.debit || '',
          credit: suggested.credit || '',
          category: suggested.category || '',
          account: suggested.account || '',
        })
        // Sin plantilla: se parte del modo por defecto (y sin el dateFormat de una
        // plantilla de un archivo anterior).
        nextConfig = suggested.debit && suggested.credit ? { mode: 'debit_credit', negativeIsExpense: true } : { mode: 'single', negativeIsExpense: true }
      }
      // Formato recordado de una importación anterior con los mismos
      // encabezados: manda sobre la plantilla, porque lo confirmó la persona.
      const remembered = isDemo ? null : findLayout(result.headers)
      if (remembered) { nextMapping = { ...nextMapping, ...remembered.mapping }; nextConfig = withTemplateDateFormat(remembered.modeConfig, bankTemplate?.dateFormat) }
      setMapping(nextMapping)
      setModeConfig(nextConfig)
      if (result.totalLines > MAX_ROWS) setWarning(t('imp.warn.maxRows', { n: result.totalLines, max: MAX_ROWS }))
      // Si las columnas ya se conocen, se salta el paso de columnas y se va
      // directo a revisar (siempre se puede volver con "Cambiar columnas").
      const auto = remembered ? 'layout' : bankTemplate ? 'bank' : null
      if (auto && isMappingComplete(nextMapping, nextConfig)) {
        const previewRows = await handlePreview(result, nextMapping, nextConfig)
        // Red de seguridad: si con esas columnas la mayoría de las filas sale
        // con error, el formato no era el que creíamos y se pide el mapeo.
        const errors = previewRows.filter(r => r.status === 'error').length
        if (errors * 2 > previewRows.length) { setAutoMapped(null); setStep(1) } else setAutoMapped(auto)
      } else {
        setAutoMapped(null)
        setStep(1)
      }
    } catch (err) {
      setWarning(err.code ? t(String(err.code).startsWith('pdfPassword') ? `stmt.err.${err.code}` : `imp.fileErr.${err.code}`, { msg: err.detail || '' }) : t('imp.err.read', { msg: err.message }))
    } finally {
      setLoading(false)
    }
  }

  function onDrop(e) {
    e.preventDefault(); setDrag(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }

  async function handlePreview(parsedArg = parsed, mappingArg = mapping, configArg = modeConfig) {
    setPropagatedNote(null)
    // Región del usuario para desempatar fechas ambiguas (US → MM/DD).
    const validated = validateRows(parsedArg.rows, mappingArg, { ...configArg, locale: `${settings.language || 'es'}-${settings.country || ''}` })
    let existing = []
    let expenses = []
    if (!isDemo) {
      const [inc, exp] = await Promise.all([dbGetAll('incomes'), dbGetAll('expenses')])
      // Los apartados (utils/setAside.js) viven en la store `expenses` pero no
      // son movimientos del banco: no marcan duplicados ni sugieren categoría.
      expenses = splitSetAsides(exp).expenses
      existing = [...(inc || []), ...expenses]
    }
    existingRef.current = existing
    expensesRef.current = expenses
    const withDupes = detectDuplicates(validated, existing)
    // Auto-sugerencia de categoría (heurística local, ver fileParser.js): solo
    // cuando la fila no trae categoría propia (no había columna mapeada). El
    // usuario ve la sugerencia en la tabla de revisión y puede cambiarla antes
    // de confirmar — nunca se aplica en silencio.
    // Reglas de la persona primero (utils/categoryRules.js): la categoría que
    // ponen no es una sugerencia y no manda la fila a Por revisar.
    const byRule = applyRulesToImportRows(withDupes, settings?.categoryRules)
    const withCategory = byRule.map(r => {
      if (r.category) return r
      const suggested = suggestCategory(r.description, existing)
      return suggested ? { ...r, category: suggested, categorySuggested: true } : r
    })
    // Por defecto solo se incluyen los NUEVOS (status 'valid'). Duplicados y
    // posibles duplicados quedan desmarcados para no re-duplicar el mes; el
    // usuario puede incluirlos con un clic si quiere.
    const included = withCategory.map(r => ({ ...r, _include: r.status === 'valid' }))
    // Resumen de la tarjeta: cuotas, moneda y pagos de la tarjeta para la revisión.
    // y cuotas unidas a sus compras en cuotas (statementCuotas.js).
    const nextRows = parsedArg.meta ? linkStatementCuotas(withStatementMeta(included, parsedArg.meta, settings?.currency), expenses) : included
    setEditIdx(-1)
    setRows(nextRows)
    setStep(2)
    return nextRows
  }

  async function handleImport() {
    if (isDemo) { setResult({ demo: true }); setStep(3); return }
    setImporting(true)
    try {
      const batchId = uid()
      const now = new Date().toISOString()
      // Resumen de la tarjeta: las cuotas van a su compra en cuotas (con las
      // que faltan, si la persona no lo desmarcó); el resto, como siempre.
      const split = isStatement ? cuotaPlanRecords(rows, { newPlanId: () => `cuotas-${uid()}${uid()}` }) : { plain: rows, records: [] }
      const { incomes, expenses } = buildTransactions(split.plain, batchId, now)
      for (const rec of split.records) expenses.push({ ...rec, concept: rec.description, notes: '', source: 'csv', importBatchId: batchId, importedAt: now })
      // Guardado resiliente: si UNA fila falla, las demás SÍ se guardan (antes un
      // solo error abortaba TODA la importación y no cargaba nada). Sanitiza cada
      // registro a tipos serializables por IndexedDB.
      // "Por revisar": la fila con categoría sugerida o sin categoría la
      // confirma la persona después, desde el Inicio (utils/review.js).
      const clean = (r) => withReview({
        id: uid(),
        date: String(r.date || ''),
        description: String(r.description || ''),
        concept: String(r.concept || r.description || ''),
        amount: Number(r.amount) || 0,
        category: canonicalCategory(String(r.category || 'Importado')),
        account: String(r.account || ''),
        notes: '', source: 'csv', importBatchId: batchId, importedAt: now, createdAt: now,
        originalDescription: String(r.originalDescription || r.description || ''),
        ...(r.inst ? { inst: { ...r.inst }, method: String(r.method || '') } : {}),
      }, 'import', { needs: r.fromStatement === false ? false : importNeedsReview(r) })
      let ok = 0, fail = 0
      for (const r of [...incomes.map(x => ['incomes', x]), ...expenses.map(x => ['expenses', x])]) {
        try { await dbAdd(r[0], clean(r[1])); ok++ } catch { fail++ }
      }
      const total = incomes.length + expenses.length
      const batch = createImportBatch(file.name, rows)
      batch.id = batchId; batch.importedAt = now; batch.importedRows = ok
      try { await dbAdd('importBatches', batch) } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'import.saveBatch' }) }
      try { localStorage.setItem('fos_recent_import', JSON.stringify(batch)) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
      setHistory(prev => [batch, ...prev])
      // P0 — reflejar lo importado en TODA la app al instante (antes solo quedaba
      // en IndexedDB y no se veía hasta recargar) y marcar el cambio para que el
      // sync lo suba a la nube.
      if (ok > 0) {
        // Recordar las columnas de este formato: la próxima cartola igual va
        // directo a revisar.
        if (!isStatement) saveLayout(parsed?.headers, mapping, modeConfig)
        try { await rehydrate() } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'import.rehydrate' }) }
        try { markLocalChange() } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'import.markChange' }) }
      }
      if (fail > 0 && ok === 0) { setWarning(t('imp.err.partial', { ok, total, fail })); return }
      if (fail > 0) setWarning(t('imp.err.partial', { ok, total, fail }))
      setResult(batch)
      if (ok > 0) trackEvent('import_done')
      setStep(3)
    } catch (err) {
      setWarning(t('imp.err.import', { msg: err.message }))
    } finally {
      setImporting(false)
    }
  }

  function reset() {
    setStep(0); setFile(null); setParsed(null); setRows([]); setResult(null); setWarning(null); setAutoMapped(null); setPropagatedNote(null); setEditIdx(-1)
  }

  // Resumen leído (PDF o captura): columnas fijas, directo a revisar.
  async function onStatement(result, name) {
    setWarning(null)
    setFile({ name })
    setParsed(result)
    setDetectedBank(null)
    setMapping(STATEMENT_MAPPING)
    setModeConfig(STATEMENT_CONFIG)
    setAutoMapped('statement')
    if (result.totalLines > MAX_ROWS) setWarning(t('imp.warn.maxRows', { n: result.totalLines, max: MAX_ROWS }))
    await handlePreview(result, STATEMENT_MAPPING, STATEMENT_CONFIG)
  }

  const stats = useMemo(() => {
    const included = rows.filter(r => r._include)
    return {
      total: rows.length,
      valid: rows.filter(r => r.status === 'valid').length,
      duplicate: rows.filter(r => r.status === 'duplicate').length,
      error: rows.filter(r => r.status === 'error').length,
      toImport: included.filter(r => r.status === 'valid').length,
      incomeAmt: included.filter(r => r.status === 'valid' && r.type === 'income').reduce((s,r) => s+r.amount, 0),
      expenseAmt: included.filter(r => r.status === 'valid' && r.type === 'expense').reduce((s,r) => s+r.amount, 0),
    }
  }, [rows])

  return (
    <div style={s.page}>
      {/* Encabezado único (UI-M8): sin antetítulo. */}
      <PageHeader title={t('imp.title')} sub={t('imp.sub')} />

      <div style={s.steps} data-tour="imp-steps">
        {STEPS.map((name, i) => (
          <div key={i} style={s.step(step === i, step > i)}>{step > i ? '✓ ' : `${i+1}. `}{t(name)}</div>
        ))}
      </div>

      {warning && <div style={s.warn}><InlineIcon kind="alert" size={13} />{warning}</div>}

      {/* STEP 0 — Importar archivo */}
      {step === 0 && (
        <>
          <div style={s.card} data-tour="imp-drop">
            <div style={s.cardTitle}>{t('imp.upload.title')}</div>
            <div
              role="button"
              tabIndex={0}
              aria-label={t(dropKey)}
              style={s.dropzone(drag)}
              onDragOver={e => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
              onClick={() => document.getElementById('csv-input').click()}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById('csv-input').click() } }}
            >
              {loading
                ? <div style={{ color: 'var(--th)', fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)' }}>{t('imp.upload.reading')}</div>
                : <>
                    <div style={{ fontSize: 'var(--t-title)', marginBottom: 10, color: 'var(--th)' }}>↑</div>
                    <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }}>{t(dropKey)}</div>
                    <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('imp.upload.formats', { max: MAX_ROWS })}</div>
                  </>
              }
            </div>
            <input id="csv-input" type="file" accept={isNativeApp() ? ".csv,.xlsx,.xls" : ".csv,.xlsx,.xls,.pdf"} aria-hidden="true" style={{ display: 'none' }}
              onChange={e => e.target.files[0] && handleFile(e.target.files[0])} />
            <div style={s.privacy}>
              <SignalIcon kind="lock" size={13} />
              <span>{t('imp.upload.privacy')}</span>
            </div>
          </div>

          <StatementCard onParsed={onStatement} isDemo={isDemo} locale={`${settings?.language || 'es'}-${settings?.country || ''}`} />

          {/* Panel bancos soportados */}
          <div style={s.card} data-tour="imp-banks">
            <div style={s.cardTitle}>{t('imp.banks.title')}</div>
            {/* Un grupo por país con plantilla. El país se marca con CountryBadge
                (D5: nada de emoji de bandera, en Windows se ven como "CL").
                Texto-UX (30-nov-2026): primero el país de la cuenta; el resto,
                plegado en "Otros países". */}
            {ownBanks.map(group => <BankGroup key={group.code} group={group} />)}
            {otherBanks.length > 0 && (
              <>
                <button type="button" className="fos-link" aria-expanded={showOtherBanks} aria-controls="fos-imp-other-banks"
                  onClick={() => setShowOtherBanks(v => !v)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 44, marginBottom: 4 }}>
                  {t(ownBanks.length ? 'imp.banks.others' : 'imp.banks.byCountry')}
                  <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" style={{ transform: showOtherBanks ? 'rotate(180deg)' : 'none' }} />
                </button>
                <div id="fos-imp-other-banks" hidden={!showOtherBanks}>
                  {otherBanks.map(group => <BankGroup key={group.code} group={group} />)}
                </div>
              </>
            )}
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 4 }}>
              {t('imp.banks.notListed')}
            </div>
          </div>

          {history.length > 0 && (
            <div style={s.card}>
              <div style={s.cardTitle}>{t('imp.history.title')}</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={s.table}>
                  <thead><tr>
                    <th style={s.th}>{t('imp.history.file')}</th><th style={s.th}>{t('imp.history.date')}</th>
                    <th style={s.th}>{t('imp.history.imported')}</th><th style={s.th}>{t('imp.history.income')}</th>
                    <th style={s.th}>{t('imp.history.expenses')}</th><th style={s.th}>{t('imp.history.skipped')}</th>
                  </tr></thead>
                  <tbody>{history.map((b, i) => (
                    <tr key={i}>
                      <td style={{ ...s.td, color: 'var(--tx)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.fileName}</td>
                      <td style={{ ...s.td, color: 'var(--th)' }}>{b.importedAt?.slice(0,10)}</td>
                      <td style={{ ...s.td, fontWeight: 600 }}>{b.importedRows}</td>
                      <td style={{ ...s.td, color: 'var(--accent)' }}><Money>{fmtMoney(b.totalIncome, sym)}</Money></td>
                      <td style={{ ...s.td, color: 'var(--red)' }}><Money>{fmtMoney(b.totalExpense, sym)}</Money></td>
                      <td style={{ ...s.td, color: 'var(--th)' }}>{(b.skippedRows||0)+(b.duplicateRows||0)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sin historial no hay nada que decir: la caja de subida ya está arriba
              (Texto-UX, 30-nov-2026, se quitó imp.history.empty). */}
        </>
      )}

      {/* STEP 1 — Mapear columnas */}
      {step === 1 && parsed && (
        <div style={s.card}>
          {/* Banner detección banco. La pista técnica del formato (detectedBank.hint:
              separador, signo del monto) no se muestra: era jerga y solo en español
              (barrido de hojas, 30-nov-2026); sigue en bankTemplates.js. */}
          {detectedBank ? (
            <div style={{display:'flex',alignItems:'center',gap:12,padding:'12px 14px',background:'rgba(10,92,62,.07)',border: 0,borderRadius:8,marginBottom:16}}>
              <div style={{flexShrink:0,lineHeight:0,color:'var(--grn)'}}><CountryBadge code={detectedBank.country} size={22} title={t(`country.${detectedBank.country}`)} /></div>
              <div style={{flex:1}}>
                <div style={{fontSize:'var(--t-footnote)',fontWeight:600,color:'var(--grn)',marginBottom:2}}>{t('imp.map.detected', { bank: detectedBank.name })}</div>
                <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily:'var(--sans)'}}>{t('imp.map.autoMapped')}</div>
              </div>
              <div style={{fontSize:'var(--t-caption)',padding:'3px 8px',borderRadius:4,background:'rgba(10,92,62,.1)',color:'var(--grn)',fontFamily: 'var(--sans)',flexShrink:0}}>{t('imp.map.auto')}</div>
            </div>
          ) : (
            <div style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',background: 'var(--fill)',border: 0,borderRadius:8,marginBottom:16}}>
              <div style={{fontSize:'var(--t-body)'}}>📄</div>
              <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily:'var(--sans)'}}>{t('imp.map.notDetected')}</div>
            </div>
          )}
          <div style={s.cardTitle}>{t('imp.map.title')}</div>
          <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 16 }}>
            {detectedBank ? t('imp.map.subAuto') : t('imp.map.subManual')}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            {[{ key: 'date', label: t('imp.map.date') }, { key: 'description', label: t('imp.map.desc') }].map(({ key, label }) => (
              <div key={key}>
                <div style={s.label}>{label}</div>
                <SheetSelect style={s.select} aria-label={label} value={mapping[key] || ''} onChange={e => setMapping(m => ({ ...m, [key]: e.target.value }))}>
                  <option value="">{t('imp.map.unassigned')}</option>
                  {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                </SheetSelect>
              </div>
            ))}
          </div>

          <div style={{ marginBottom: 16 }}>
            <div style={s.label}>{t('imp.map.amountFormat')}</div>
            <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
              {[['single', t('imp.map.single')], ['debit_credit', t('imp.map.debitCredit')]].map(([val, lbl]) => (
                <label key={val} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--t-subhead)', cursor: 'pointer', color: 'var(--tx)' }}>
                  <input type="radio" name="mode" value={val} checked={modeConfig.mode === val}
                    onChange={() => setModeConfig(c => ({ ...c, mode: val }))} />
                  {lbl}
                </label>
              ))}
            </div>

            {modeConfig.mode === 'single' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <div style={s.label}>{t('imp.map.amountCol')}</div>
                  <SheetSelect style={s.select} aria-label={t('imp.map.amountCol')} value={mapping.amount || ''} onChange={e => setMapping(m => ({ ...m, amount: e.target.value }))}>
                    <option value="">{t('imp.map.unassigned')}</option>
                    {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                  </SheetSelect>
                </div>
                <div>
                  <div style={s.label}>{t('imp.map.negativeIs')}</div>
                  <SheetSelect style={s.select} aria-label={t('imp.map.negativeIs')} value={modeConfig.negativeIsExpense ? 'expense' : 'income'}
                    onChange={e => setModeConfig(c => ({ ...c, negativeIsExpense: e.target.value === 'expense' }))}>
                    <option value="expense">{t('imp.map.expense')}</option>
                    <option value="income">{t('imp.map.income')}</option>
                  </SheetSelect>
                </div>
              </div>
            )}

            {modeConfig.mode === 'debit_credit' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <div style={s.label}>{t('imp.map.debitCol')}</div>
                  <SheetSelect style={s.select} aria-label={t('imp.map.debitCol')} value={mapping.debit || ''} onChange={e => setMapping(m => ({ ...m, debit: e.target.value }))}>
                    <option value="">{t('imp.map.unassigned')}</option>
                    {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                  </SheetSelect>
                </div>
                <div>
                  <div style={s.label}>{t('imp.map.creditCol')}</div>
                  <SheetSelect style={s.select} aria-label={t('imp.map.creditCol')} value={mapping.credit || ''} onChange={e => setMapping(m => ({ ...m, credit: e.target.value }))}>
                    <option value="">{t('imp.map.unassigned')}</option>
                    {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                  </SheetSelect>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            {[{ key: 'category', label: t('imp.map.categoryOpt') }, { key: 'account', label: t('imp.map.accountOpt') }].map(({ key, label }) => (
              <div key={key}>
                <div style={s.label}>{label}</div>
                <SheetSelect style={s.select} aria-label={label} value={mapping[key] || ''} onChange={e => setMapping(m => ({ ...m, [key]: e.target.value }))}>
                  <option value="">{t('imp.map.noImport')}</option>
                  {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                </SheetSelect>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 8 }}>{t('imp.map.preview')}</div>
          <div style={{ overflowX: 'auto', marginBottom: 16 }}>
            <table style={s.table}>
              <thead><tr>{parsed.headers.map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
              <tbody>{parsed.rows.slice(0, 3).map((row, i) => (
                <tr key={i}>{parsed.headers.map(h => <td key={h} style={{ ...s.td, color: 'var(--tx)' }}>{row[h]}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>

          <div style={s.btnRow}>
            <button style={{ ...s.btn, ...s.btnSecondary }} onClick={() => setStep(0)}>{t('imp.back')}</button>
            <button style={{ ...s.btn, ...s.btnPrimary }}
              disabled={!isMappingComplete(mapping, modeConfig)}
              onClick={() => { setAutoMapped(null); handlePreview() }}>
              {t('imp.map.next')}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 — Revisar */}
      {step === 2 && (
        <>
          <div style={s.card}>
            <div style={s.cardTitle}>{t('imp.review.title')}</div>
            {autoMapped === 'statement' && (
              <div role="note" style={{ padding: '10px 14px', background: 'var(--fill)', borderRadius: 8, marginBottom: 14, fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
                {t('stmt.review.source')}
              </div>
            )}
            {autoMapped && autoMapped !== 'statement' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', background: 'var(--fill)', borderRadius: 8, marginBottom: 14, fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
                <span style={{ flex: 1, minWidth: 180 }}>
                  {autoMapped === 'layout' ? t('imp.review.autoLayout') : t('imp.review.autoBank', { bank: detectedBank?.name || '' })}
                </span>
                <button type="button" style={{ background: 'none', border: 0, padding: 0, color: 'var(--blu)', fontSize: 'var(--t-footnote)', fontWeight: 600, cursor: 'pointer' }} onClick={() => setStep(1)}>
                  {t('imp.review.changeCols')}
                </button>
              </div>
            )}
            <div style={s.summaryGrid}>
              <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.review.total')}</div><div style={s.summaryVal}>{stats.total}</div></div>
              <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.review.valid')}</div><div style={{ ...s.summaryVal, color: 'var(--accent)' }}>{stats.valid}</div></div>
              <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.review.dup')}</div><div style={{ ...s.summaryVal, color: 'var(--amb)' }}>{stats.duplicate}</div></div>
              <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.review.error')}</div><div style={{ ...s.summaryVal, color: 'var(--red)' }}>{stats.error}</div></div>
              <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.review.incomeEst')}</div><div style={{ ...s.summaryVal, color: 'var(--accent)', fontSize: 'var(--t-subhead)' }}><Money>{fmtMoney(stats.incomeAmt, sym)}</Money></div></div>
              <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.review.expenseEst')}</div><div style={{ ...s.summaryVal, color: 'var(--red)', fontSize: 'var(--t-subhead)' }}><Money>{fmtMoney(stats.expenseAmt, sym)}</Money></div></div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 4 }}>
              {[
                [t('imp.review.onlyValid'), () => setRows(r => r.map(row => ({ ...row, _include: row.status === 'valid' })))],
                [t('imp.review.all'), () => setRows(r => r.map(row => ({ ...row, _include: true })))],
                [t('imp.review.none'), () => setRows(r => r.map(row => ({ ...row, _include: false })))],
              ].map(([label, fn]) => (
                <button key={label} style={{ ...s.btn, ...s.btnSecondary, fontSize: 'var(--t-footnote)' }} onClick={fn}>{label}</button>
              ))}
            </div>
          </div>

          <div style={{ ...s.card, maxHeight: 420, overflowY: 'auto' }}>
            <table style={s.table}>
              <thead><tr>
                {/* eslint-disable-next-line jsx-a11y/control-has-associated-label -- header of the include-checkbox column; each row checkbox carries its own aria-label (imp.review.includeRow) and there is no existing i18n key for this header */}
                <th style={{ ...s.th, width: 32 }}></th>
                <th style={s.th}>{t('imp.review.thDate')}</th><th style={s.th}>{t('imp.review.thDesc')}</th>
                <th style={s.th}>{t('imp.review.thAmount')}</th><th style={s.th}>{t('imp.review.thType')}</th>
                <th style={s.th}>{t('imp.review.thCategory')}</th><th style={s.th}>{t('imp.review.thStatus')}</th>
              </tr></thead>
              <tbody>{rows.map((row, i) => (
                <tr key={i} style={{ opacity: row._include || editIdx === i ? 1 : .45 }}>
                  <td style={s.td}><input type="checkbox" aria-label={t('imp.review.includeRow', { desc: row.description || row.date })} style={{width:16,height:16,flexShrink:0}} checked={!!row._include} onChange={e => setRows(r => r.map((x, j) => j === i ? { ...x, _include: e.target.checked } : x))} /></td>
                  <td style={{ ...s.td, color: 'var(--th)' }}>{row.date || '—'}</td>
                  <td style={{ ...s.td, color: 'var(--tx)', maxWidth: 220 }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.description || '—'}</div>
                    {row.stmt && <StatementRowNotes row={row} t={t} main={settings?.currency} missing={cuotaMissing(rows, row).length}
                      onAddMissing={(on) => setRows(rs => setAddMissing(rs, i, on))} />}
                    {isStatement && (
                      <button type="button" className="fos-link" aria-expanded={editIdx === i} aria-label={t('stmt.review.editAria', { desc: row.description || row.date })}
                        onClick={() => setEditIdx(editIdx === i ? -1 : i)} style={{ fontSize: 'var(--t-footnote)', minHeight: 32, padding: 0 }}>
                        {t('stmt.review.edit')}
                      </button>
                    )}
                    {isStatement && editIdx === i && (
                      <StatementRowEditor row={row} t={t}
                        onDone={(patch) => { setRows(rs => linkStatementCuotas(rs.map((x, j) => j === i ? editStatementRow(x, patch, existingRef.current) : x), expensesRef.current, { prev: rs })); setEditIdx(-1) }} />
                    )}
                  </td>
                  <td style={{ ...s.td, color: row.type === 'income' ? 'var(--accent)' : 'var(--red)', fontWeight: 600 }}>{row.type === 'income' ? '+' : '−'}<Money>{fmtMoney(row.amount, sym)}</Money></td>
                  <td style={{ ...s.td, color: 'var(--th)' }}>{row.type === 'income' ? t('imp.review.typeIncome') : t('imp.review.typeExpense')}</td>
                  <td style={s.td}>
                    <SheetSelect
                      value={row.category || ''}
                      onChange={e => {
                        const { rows: next, propagated } = setCategoryForMerchant(rows, i, e.target.value)
                        setRows(next)
                        setPropagatedNote(propagated > 0 ? t(propagated === 1 ? 'imp.review.propagated.one' : 'imp.review.propagated.many', { n: propagated }) : null)
                      }}
                      style={{ ...s.select, width: 'auto', minWidth: 120, padding: '4px 6px', fontSize: 'var(--t-footnote)' }}
                    >
                      <option value="">{t('imp.review.noCategory')}</option>
                      {(row.type === 'income' ? categoriesIncome : categoriesExpense).map(c => <option key={c} value={c}>{catLabel(c, lang)}</option>)}
                    </SheetSelect>
                    {row.categorySuggested && <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--accent)', fontFamily: 'var(--sans)', marginTop: 2 }}><InlineIcon kind="suggested" size={12} />{t('imp.review.suggested')}</div>}
                  </td>
                  <td style={s.td}>
                    <span style={s.badge(row.status)}>{row.status === 'valid' ? t('imp.review.stValid') : row.status === 'duplicate' ? t('imp.review.stDup') : t('imp.review.stError')}</span>
                    {row.errors?.length > 0 && <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--red)', marginTop: 2 }}>{row.errors.map(c => t(`imp.rowErr.${c}`)).join(', ')}</div>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>

          {propagatedNote && (
            <div role="status" style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 10 }}>{propagatedNote}</div>
          )}
          <div style={{ background: 'var(--accent-bg)', border: 0, borderRadius: 8, padding: '12px 14px', fontSize: 'var(--t-footnote)', color: 'var(--tx)', fontFamily: 'var(--sans)', marginBottom: 16 }}>
            {t('imp.review.note')}
          </div>

          <div style={s.btnRow}>
            <button style={{ ...s.btn, ...s.btnSecondary }} onClick={() => (isStatement ? reset() : setStep(1))}>{t('imp.back')}</button>
            <button style={{ ...s.btn, ...s.btnPrimary, opacity: importing ? .6 : 1 }}
              disabled={importing || stats.toImport === 0} onClick={handleImport}>
              {importing ? t('imp.review.importing') : t(stats.toImport === 1 ? 'imp.review.importN.one' : 'imp.review.importN.many', { n: stats.toImport })}
            </button>
          </div>
          <div style={s.disclaimer}>{t('imp.review.disclaimer')}</div>
        </>
      )}

      {/* STEP 3 — Resultado */}
      {step === 3 && (
        <div style={s.card}>
          {result?.demo ? (
            <div style={{ textAlign: 'center', padding: 24 }}>
              <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'center', color: 'var(--pos)' }}><SignalIcon kind="ok" size={28} /></div>
              <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', marginBottom: 8 }}>{t('imp.done.demoTitle')}</div>
              <p style={{ fontSize: 'var(--t-subhead)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('imp.done.demoText')}</p>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: 24 }}>
              <div style={{ fontSize: 'var(--t-title)', marginBottom: 12, color: 'var(--accent)' }}>✓</div>
              <div style={{ fontSize: 'var(--t-headline)', fontWeight: 700, color: 'var(--tx)', marginBottom: 8 }}>
                {t(result?.importedRows === 1 ? 'imp.done.imported.one' : 'imp.done.imported.many', { n: result?.importedRows })}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, margin: '20px auto', maxWidth: 400 }}>
                <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.history.income')}</div><div style={{ ...s.summaryVal, color: 'var(--accent)', fontSize: 'var(--t-body)' }}><Money>{fmtMoney(result?.totalIncome, sym)}</Money></div></div>
                <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.history.expenses')}</div><div style={{ ...s.summaryVal, color: 'var(--red)', fontSize: 'var(--t-body)' }}><Money>{fmtMoney(result?.totalExpense, sym)}</Money></div></div>
                <div style={s.summaryItem}><div style={s.summaryLabel}>{t('imp.history.skipped')}</div><div style={{ ...s.summaryVal, color: 'var(--th)', fontSize: 'var(--t-body)' }}>{(result?.skippedRows||0)+(result?.duplicateRows||0)}</div></div>
              </div>
              <p style={{ fontSize: 'var(--t-subhead)', color: 'var(--th)', fontFamily: 'var(--sans)', marginBottom: 16 }}>{t('imp.done.visible')}</p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {setPage && (
                  <button style={{ ...s.btn, ...s.btnPrimary }} onClick={() => setPage('dashboard')}>{t('imp.done.goDashboard')}</button>
                )}
                <button style={{ ...s.btn, ...(setPage ? {} : s.btnPrimary) }} onClick={reset}>{t('imp.done.again')}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Notas de una fila del resumen: cuota, devolución, pago de la tarjeta, otra moneda.
function StatementRowNotes({ row, t, main, missing = 0, onAddMissing }) {
  const { kind, cuotas, currency, foreign } = row.stmt
  const link = row.cuotaLink
  const addMissing = link && link.status !== 'linked' && link.addMissing !== false
  const notes = []
  if (link?.status === 'linked') notes.push(t('stmt.review.cuotaLinked', { n: link.n, of: link.of }))
  else if (cuotas && addMissing && missing > 0) notes.push(t(missing === 1 ? 'stmt.review.cuotaMissing.one' : 'stmt.review.cuotaMissing.many', { n: cuotas.n, of: cuotas.of, k: missing }))
  else if (cuotas) notes.push(t('stmt.review.cuota', { n: cuotas.n, of: cuotas.of }))
  if (kind === 'credit') notes.push(t('stmt.review.credit'))
  if (kind === 'payment') notes.push(t('stmt.review.payment'))
  if (foreign) notes.push(t('stmt.review.foreign', { cur: currency, main: String(main || '').toUpperCase() }))
  if (!notes.length) return null
  return (
    <div style={{ fontSize: 'var(--t-footnote)', color: kind === 'payment' || foreign ? 'var(--amb)' : 'var(--th)', fontFamily: 'var(--sans)', marginTop: 2, whiteSpace: 'normal' }}>
      {notes.join(' · ')}
      {link && link.status !== 'linked' && row._include && (missing > 0 || link.addMissing === false) && link.n < link.of && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, color: 'var(--tx)', cursor: 'pointer' }}>
          <input type="checkbox" checked={addMissing} onChange={e => onAddMissing?.(e.target.checked)} style={{ width: 16, height: 16, flexShrink: 0 }} />
          {t('stmt.review.cuotaAddMissing')}
        </label>
      )}
    </div>
  )
}

// Edición de una fila leída del resumen: fecha, descripción y monto.
function StatementRowEditor({ row, t, onDone }) {
  const [date, setDate] = useState(row.date || '')
  const [desc, setDesc] = useState(row.description || '')
  const [amount, setAmount] = useState(row.amount ? String(row.amount) : '')
  const field = { width: '100%', background: 'var(--sur2)', border: '.5px solid var(--brd2)', borderRadius: 6, padding: '7px 10px', color: 'var(--tx)', fontSize: 'var(--t-subhead)', fontFamily: 'var(--sans)', minHeight: 40 }
  const lbl = { display: 'block', fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600, margin: '8px 0 4px' }
  const done = () => {
    const n = normalizeAmount(amount)
    onDone({ date, description: desc.trim(), amount: n === null ? 0 : Math.abs(n) })
  }
  return (
    <div style={{ marginTop: 6, minWidth: 200, whiteSpace: 'normal' }}>
      <label style={lbl}>{t('stmt.edit.date')}<input type="date" value={date} onChange={e => setDate(e.target.value)} style={field} /></label>
      <label style={lbl}>{t('stmt.edit.desc')}<input type="text" value={desc} onChange={e => setDesc(e.target.value)} style={field} /></label>
      <label style={lbl}>{t('stmt.edit.amount')}<input type="text" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} style={field} /></label>
      <button type="button" onClick={done} style={{ ...s.btn, ...s.btnPrimary, marginTop: 8, minHeight: 40 }}>{t('stmt.edit.done')}</button>
    </div>
  )
}
