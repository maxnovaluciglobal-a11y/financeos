// src/components/QuickAddForm.jsx
// Cuerpo del registro rápido (monto grande primero, fecha, método, chips de las
// categorías más usadas, toggle Ingreso/Egreso), sin contenedor: QuickAdd.jsx lo
// envuelve en Sheet y el onboarding lo embebe directo en su paso 2.
//   onSaved(type)  se llama después de guardar (QuickAdd cierra la hoja ahí)
//   resetKey       al cambiar, vuelve el formulario a cero
//   amountRef      ref opcional al campo del monto (Sheet lo usa para el foco inicial)
//   autoFocus      enfoca el monto al montarse
//   stickySave     "Guardar" fijo al pie (dentro de Sheet; decisión W3, B4a)
//   allowMoreDetails  muestra "Más detalles" (abre el gasto detallado con lo escrito;
//                  necesita Shell montado, así que el onboarding no lo usa)
//   onDirtyChange(bool)  avisa si hay un monto escrito, en cada cambio del monto
//                  (QuickAdd pregunta antes de descartarlo, UX-N9)
//   allowSetAside  agrega "Apartar" junto a Gasto e Ingreso (F-1): mueve plata de
//                  lo que te queda a una meta o al "Apartado para invertir" (utils/setAside.js)
import { useState, useMemo, useEffect, useLayoutEffect, useRef, lazy, Suspense } from 'react'
import SignalIcon from './icons/SignalIcon.jsx'
import { Calendar, Check, ChevronDown, LayoutGrid, Mic, Pencil, Square } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useT } from '../i18n/useT.js'
import { useMoney } from './Money.jsx'
import { parseTransactionText } from '../utils/smsParser.js'
import { hapticTap } from '../utils/haptics.js'
import { orderQuickChips, hasProfileTemplate, rankByRecency } from '../utils/quickChips.js'
import { UI_FLAGS } from '../utils/uiFlags.js'
import config from '../config.js'
import {
  localDateStr, dateLocale, moneyLocale, catName, methodLabel,
  getCategoriesExpense, getCategoriesIncome, CATS_EXPENSE, CATS_INCOME,
  currencySymbol, fmtMoney, fmtMoneyFor, localeForCurrency, uid,
} from '../utils/index.js'
import {
  pressKey, keypadToNumber, currencyDecimals, amountToKeypad, formatKeypadDisplay, decimalSeparator,
  KEY_BACKSPACE, KEY_DECIMAL, KEY_THOUSAND,
} from '../utils/keypad.js'
import { FREQS, monthPlan, findPendingMatch, detectRecurring, ruleFromRecord } from '../utils/recurring.js'
import { logClientError } from '../utils/errorLog.js'
import { refEligible, resolveRefRate, toRef, SOURCE_LABEL } from '../utils/refRate.js'
import {
  ruleKey, nextAutoCategory, topRepeats, keyToKeypad, isTextEntryTarget,
  buildDetailedPrefill, DETAILED_PREFILL_KEY, ENTRY_MEMORY_KEY, entryMemoryValue, readEntryDate, footerSaveVisible,
  initialCategory,
} from '../utils/quickAdd.js'
import { parseQuickLine, lineFormPatch, findCategory } from '../utils/quickLine.js'
import { spokenToLine, parseVoiceLine, speechLang } from '../utils/voiceEntry.js'
import { intakeFormValues, isIosSafariTab } from '../utils/autoEntry.js'
import { withReview, quickAddNeedsReview } from '../utils/reviewFlags.js'
import { registroAutomaticoHere } from '../utils/uiFlags.js'
import { goalAcceptsSetAside } from '../utils/setAsideGoal.js'
import { moduleOn } from '../utils/modules.js'
import { propertyNames } from '../utils/properties.js'
import PropertySelect from './PropertySelect.jsx'
import { useSpeechEntry } from '../hooks/useSpeechEntry.js'
import QuickLineField from './QuickLineField.jsx'
import { navigateTo } from './quickAddBus.js'
import { defaultExpenseType } from '../core/finance/policy.js'
import css from './QuickAddForm.module.css'
import SheetSelect from './ui/SheetSelect.jsx'
import OptionSheet from './ui/OptionSheet.jsx'
// Píldoras con emoji y reglas de categoría (24-nov-2026). Este archivo ya es un
// chunk diferido (QuickAdd lo carga con lazy), así que las reglas se importan
// estáticamente acá: hacen falta mientras se escribe, no solo al guardar, y no
// suman nada a la carga inicial. La hoja de edición se carga al tocarla.
import CategoryPills from './categories/CategoryPills.jsx'
import { findRule, rulesOf } from '../utils/categoryRules.js'
import { prefsOf, visibleCats, emojiFor, nameFor } from '../utils/categoryPrefs.js'
import { withCategoryStrings } from '../i18n/categories/index.js'
const CategoryManagerSheet = lazy(() => import('./categories/CategoryManager.jsx'))
// Fase 2 (benchmark 18-dic-2026): moneda por movimiento con «tu tasa» (2.2) y
// compras con tarjeta en cuotas (2.3). Todo en este chunk diferido; sus textos
// en la sección src/i18n/fxcuotas.
import { currencyChoices, fxOptions, fxLoaders, resolveFx, fxPrefsPatch, toMain, fxFields, withoutFx, fmtRateNumber } from '../utils/fx.js'
import { buildInstallmentRows, cuotasCount, installmentDates, splitAmount } from '../utils/installments.js'
import { evalAmount, usesDecimalComma } from '../utils/converter.js'
import { loadTasaVE } from '../utils/tasaVE.js'
import { loadTasaAR } from '../utils/tasaAR.js'
import { loadFixerRates } from '../utils/tasaFixer.js'
import { currencyOptionLabel } from '../pages/shared/constants.js'
import CuotasField from './fx/CuotasField.jsx'
import fxs from './fx/fx.module.css'
import { withFxStrings } from '../i18n/fxcuotas/index.js'
const FxRateSheet = lazy(() => import('./fx/FxRateSheet.jsx'))
// Imagen compartida desde otra app (Fase 3, 3.3): solo cuando llega una.
const SharedImage = lazy(() => import('./SharedImage.jsx'))

const readStorage = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const writeStorage = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* almacenamiento no disponible: se sigue sin recordar */ } }
const MORE_OPEN_KEY = 'fos_qa_more_open'

const todayStr = () => localDateStr()
const yesterdayStr = () => { const d = new Date(); d.setDate(d.getDate() - 1); return localDateStr(d) }
// "2026-10-05" -> fecha corta en el idioma de la interfaz (sin pasar por UTC)
const fmtShortDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
}
// Fallback de categoría: el gasto usa el plural 'Otros' y el ingreso el
// singular 'Otro' (ver CATS_EXPENSE / CATS_INCOME en utils).
const FALLBACK_CAT = { expense: 'Otros', income: 'Otro' }
const DEFAULT_METHOD = config.paymentMethods[0]

// Teclado numérico propio — evita el teclado del sistema (y su zoom) en el campo
// más usado de la app. Con una moneda sin decimales, la coma pasa a ser "000".
// B4a (W3): 4.ª columna con ⌫ arriba y ✓ (guardar) a la altura del pulgar; el
// ✓ se activa solo con monto y categoría.
function NumericKeypad({ setAmount, decimals, locale, t, canConfirm, onConfirm, onBlocked, primaryOk = false }) {
  const decimalKey = decimals > 0 ? KEY_DECIMAL : KEY_THOUSAND
  const sep = decimalSeparator(locale || moneyLocale())
  const label = (k) => (k === KEY_BACKSPACE ? t('qa.keypadBackspace') : k === KEY_DECIMAL ? t('qa.keypadDecimal') : k === KEY_THOUSAND ? t('qa.keypadThousand') : k)
  const key = (k, extra = '') => (
    <button key={k} type="button" className={`${css.key} ${extra}`}
      onClick={() => setAmount(a => pressKey(a, k, decimals))} aria-label={label(k)}>
      {k === KEY_DECIMAL ? sep : k}
    </button>
  )
  return (
    <div role="group" aria-label={t('qa.amount')} className={css.keypad}>
      {key('1')}{key('2')}{key('3')}{key(KEY_BACKSPACE)}
      {key('4')}{key('5')}{key('6')}
      <button type="button" className={`${css.key} ${css.keyOk} ${primaryOk ? css.keyOkPrimary : ''}`} onClick={canConfirm ? onConfirm : onBlocked} aria-disabled={!canConfirm} aria-label={t('qa.keypadSave')}>
        <Check size={22} strokeWidth={2.2} aria-hidden="true" />
        <span aria-hidden="true">{t('qa.keypadSave')}</span>
      </button>
      {key('7')}{key('8')}{key('9')}
      {key(decimalKey)}{key('0', css.keyZero)}
    </div>
  )
}

// Hoy · Ayer · [calendario]. El tercer segmento es un <input type="date">
// nativo transparente encima del chip: en móvil abre el selector del sistema
// con un toque, en escritorio showPicker() lo abre al hacer clic.
function DateSegment({ date, setDate, t }) {
  const today = todayStr()
  const yesterday = yesterdayStr()
  const isCustom = date !== today && date !== yesterday
  return (
    <div role="group" aria-label={t('qa.dateLabel')} style={{ display: 'flex', gap: 6 }}>
      <button type="button" className="fos-chip fos-chip--tall" aria-pressed={date === today} onClick={() => setDate(today)}>
        {t('qa.today')}
      </button>
      <button type="button" className="fos-chip fos-chip--tall" aria-pressed={date === yesterday} onClick={() => setDate(yesterday)}>
        {t('qa.yesterday')}
      </button>
      <span className="fos-chip fos-chip--tall" data-pressed={isCustom} style={{ minWidth: 44, padding: isCustom ? '8px 10px' : '8px 12px' }}>
        <Calendar size={16} strokeWidth={1.7} aria-hidden="true" />
        {isCustom && <span className="num" aria-hidden="true" style={{ fontSize: 'var(--t-subhead)' }}>{fmtShortDate(date)}</span>}
        <input
          type="date"
          value={date}
          onChange={e => { if (e.target.value) setDate(e.target.value) }}
          onClick={e => { try { e.currentTarget.showPicker?.() } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }}
          aria-label={isCustom ? `${t('qa.pickDate')}: ${fmtShortDate(date)}` : t('qa.pickDate')}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, padding: 0, border: 'none', cursor: 'pointer', fontSize: 'var(--t-callout)' }}
        />
      </span>
    </div>
  )
}

// Nota escrita + nota de US$ (B4b), en ese orden.
const joinNotes = (a, b) => [String(a || '').trim(), b].filter(Boolean).join(' · ')

// prefill: alta que llegó por URL (utils/autoEntry.js, el Atajo de Apple Pay).
// Solo rellena: guardar sigue siendo un toque de la persona.
function QuickAddForm({ defaultType = 'expense', onSaved, resetKey, amountRef: externalAmountRef, autoFocus = false, stickySave = false, allowMoreDetails = false, allowSetAside = false, prefill = null, onDirtyChange }) {
  const { addExpense, addIncome, delExpense, delIncome, expenses, incomes, settings, updateSettings, showToast, recurring, addWithRule, saveRule, goals, addSetAside, delSetAside } = useApp() || {}
  const { t, lang } = useT()
  // N3 (ola A, 30-oct-2026): "Repetir: … $X" respeta "ocultar montos" (T13).
  const { m: maskMoney } = useMoney()
  const startType = defaultType === 'setAside' && !(allowSetAside && addSetAside) ? 'expense' : defaultType
  const [type, setType] = useState(startType)
  const isAside = type === 'setAside'
  const [dest, setDest] = useState('')             // Apartar: 'invest' o 'goal:<id>'
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [cat, setCat] = useState('')
  const [date, setDate] = useState(todayStr)
  const [method, setMethod] = useState(DEFAULT_METHOD)
  const [saving, setSaving] = useState(false)
  // Bloque "Ahora": en la hoja, una sola tarea (monto, fecha y categoría). El
  // onboarding sigue con el formulario entero porque no tiene "Más opciones".
  const compact = stickySave && UI_FLAGS.quickAddCompact
  const [moreOpen, setMoreOpen] = useState(() => readStorage(MORE_OPEN_KEY) === '1')
  const [allCatsOpen, setAllCatsOpen] = useState(false)
  const showMore = !compact || moreOpen
  const baseDate = useRef(todayStr())               // la fecha de partida de esta apertura
  const [repeat, setRepeat] = useState(false)       // "Se repite" → crea un fijo
  const [freq, setFreq] = useState('monthly')
  const [pasteOpen, setPasteOpen] = useState(false)  // 1.1 · captura por pegado
  const [pasteText, setPasteText] = useState('')
  const [detected, setDetected] = useState(false)    // feedback "detectado"
  const [pastedDate, setPastedDate] = useState(null) // fecha que trae el SMS (YYYY-MM-DD), si la hay
  // 2.2 · moneda del movimiento ('' = la principal). B4b ("Escribir en US$")
  // es ahora elegir US$ en este selector.
  const [entryCur, setEntryCur] = useState('')
  const setUsdMode = (on) => setEntryCur(on ? 'USD' : '')
  const [curOpen, setCurOpen] = useState(false)
  const [rateOpen, setRateOpen] = useState(false)
  const [fxOpts, setFxOpts] = useState([])
  const [fxLoading, setFxLoading] = useState(false)
  // 2.3 · En cuotas (solo con Crédito)
  const [cuotasOn, setCuotasOn] = useState(false)
  const [cuotasN, setCuotasN] = useState(3)
  const [cuotasOther, setCuotasOther] = useState('')
  const [cuotasFree, setCuotasFree] = useState(true)
  const [cuotasTotal, setCuotasTotal] = useState('')
  const [suggestedMsg, setSuggestedMsg] = useState('') // anuncio de la categoría sugerida
  const [line, setLine] = useState('')               // #2 · el movimiento en una línea
  const [lineResult, setLineResult] = useState(null)
  const lineFill = useRef({})                        // lo último que la línea escribió en cada campo
  const lineMode = useRef('text')                    // 'voice': la línea viene del dictado
  const [voiceHeard, setVoiceHeard] = useState('')   // lo que se escuchó, para confirmarlo a la vista
  const [intakeInfo, setIntakeInfo] = useState(null) // aviso del alta por URL
  const [sharedImage, setSharedImage] = useState('') // imagen compartida (solo se muestra)
  // F-13 (18-dic-2026): Ingresos se registra solo desde aquí, así que el "+"
  // trae lo que tenía su formulario: propiedad (de la lista, F-33), nota y
  // "es de inversión" (en los ingresos).
  const [project, setProject] = useState('')
  const [notes, setNotes] = useState('')
  const [inv, setInv] = useState(false)
  const autoOn = registroAutomaticoHere()
  // ¿El usuario eligió la categoría a mano en esta apertura? La sugerencia
  // mientras escribe (B4a) nunca la pisa.
  const catManual = useRef(false)
  // UX-N9: la categoría que la hoja dejó elegida sola al abrir; se marca como
  // sugerencia hasta que la persona la toque o elija otra.
  const [autoCat, setAutoCat] = useState('')
  // Regla de la persona que puso la categoría actual ({ cat, match }): si no la
  // cambia, cuenta como elegida (no entra a Por revisar por la categoría).
  const ruleCat = useRef(null)
  const [manage, setManage] = useState(null)       // hoja de categorías: { cat } o null
  const ownAmountRef = useRef(null)
  const amountRef = externalAmountRef || ownAmountRef

  // Reglas comercio→categoría aprendidas (1.2). Viven en settings (local, se exportan/sincronizan).
  const merchantRules = (settings && typeof settings.merchantRules === 'object') ? settings.merchantRules : {}
  const lastMethod = config.paymentMethods.includes(settings?.lastPaymentMethod) ? settings.lastPaymentMethod : DEFAULT_METHOD
  const showEmoji = settings?.showCategoryEmoji === true
  const userRules = useMemo(() => rulesOf(settings), [settings])
  const catPrefs = useMemo(() => prefsOf(settings), [settings])

  const currency = settings?.currency
  const sym = currencySymbol(currency, settings?.language)
  const decimals = currencyDecimals(currency)

  // Tasa de referencia (R12): la del usuario o la última consultada, con su
  // fecha. Sin tasa, no hay equivalente ni "Escribir en US$": nunca se inventa.
  const refOn = refEligible(settings || {})
  const rateInfo = useMemo(() => (refOn ? resolveRefRate(settings || {}, readStorage) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refOn, settings?.usdRate, settings?.usdRateAt, settings?.usdRateSource, settings?.country, settings?.currency])
  const rate = rateInfo?.rate || 0
  // Moneda en la que se escribe el monto (2.2). En otra moneda, la tasa es
  // «tu tasa» del par (utils/fx.js); sin tasa no se guarda: nunca se inventa.
  const cur = entryCur && entryCur !== currency ? entryCur : (currency || '')
  const foreign = !!currency && cur !== currency
  const entrySym = currencySymbol(cur, lang)
  const usdDecimals = currencyDecimals('USD')
  const entryDecimals = foreign ? currencyDecimals(cur) : decimals
  const fx = foreign ? resolveFx(settings || {}, cur, fxOpts) : null
  const fxRate = fx?.rate || 0
  // "$" solo no dice qué moneda es: ahí va el código (COP, MXN…).
  const curShort = (c) => { const sy = currencySymbol(c, lang); return sy === '$' ? c : sy }
  const rateSource = rateInfo ? t(SOURCE_LABEL[rateInfo.source] || SOURCE_LABEL.manual) : ''
  const rateDate = rateInfo?.at
    ? new Date(rateInfo.at).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
    : t('refcur.noDate')

  // Al abrir (o al cambiar resetKey): resetea el formulario. Dentro de una hoja,
  // la accesibilidad de diálogo (Esc, focus-trap, foco inicial en el monto,
  // retorno de foco al cerrar) la maneja Sheet.jsx.
  useEffect(() => {
    baseDate.current = (compact && UI_FLAGS.quickAddEntryMemory && readEntryDate(readStorage(ENTRY_MEMORY_KEY), todayStr(), Date.now())) || todayStr()
    setType(startType); setDest(''); setAmount(''); setDesc(''); setCat(''); setSaving(false)
    setDate(baseDate.current); setMethod(lastMethod); setRepeat(false); setFreq('monthly')
    setPasteOpen(false); setPasteText(''); setDetected(false); setPastedDate(null)
    setUsdMode(false); setCurOpen(false); setRateOpen(false)
    setCuotasOn(false); setCuotasN(3); setCuotasOther(''); setCuotasFree(true); setCuotasTotal('')
    setSuggestedMsg(''); catManual.current = false; setAutoCat(''); ruleCat.current = null
    setLine(''); setLineResult(null); lineFill.current = {}; lineMode.current = 'text'
    setVoiceHeard(''); setIntakeInfo(null); setSharedImage('')
    setProject(''); setNotes(''); setInv(false)
    if (prefill && autoOn) {
      if (typeof prefill.sharedText === 'string' || prefill.sharedImage) {
        applyShared(prefill.sharedText)
        if (typeof prefill.sharedImage === 'string') setSharedImage(prefill.sharedImage)
      } else applyPrefill(prefill)
    }
    // lastMethod se lee al abrir; cambiarlo mientras el formulario está abierto no lo resetea
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, startType, prefill])

  // Apartar (F-1): destinos = metas sin completar + "Apartado para invertir" (con
  // Inversiones encendido). Con uno solo, queda elegido.
  const propsOn = moduleOn(settings || {}, 'properties')
  const propNames = useMemo(() => (propsOn ? propertyNames({ settings, incomes, expenses }) : []), [propsOn, settings, incomes, expenses])

  const destinations = useMemo(() => {
    const out = (Array.isArray(goals) ? goals : []).filter(goalAcceptsSetAside)
      .map(g => ({ value: `goal:${g.id}`, dest: 'goal', goalId: g.id, label: g.name || t('qa.setAside.goal') }))
    if (moduleOn(settings || {}, 'investments')) out.push({ value: 'invest', dest: 'invest', goalId: null, label: t('qa.setAside.invest') })
    return out
  }, [goals, settings, t])
  const destOn = destinations.find(d => d.value === dest) || (destinations.length === 1 ? destinations[0] : null)

  function applyPrefill(p) {
    const v = intakeFormValues(p, { currency, rate, lang })
    if (!v) return
    setType(v.type)
    if (v.amount != null) { setUsdMode(v.usd); setAmount(amountToKeypad(v.amount, v.usd ? usdDecimals : decimals)) }
    if (v.desc) setDesc(v.desc)
    if (v.date) setDate(v.date)
    const allowed = v.type === 'expense' ? getCategoriesExpense(settings) : getCategoriesIncome(settings)
    const byRule = v.desc ? findRule(v.desc, userRules, { kind: v.type, allowed }) : null
    const c = byRule ? byRule.category : v.desc ? findCategory({ description: v.desc, text: v.desc, type: v.type, rules: merchantRules, allowed }) : null
    if (byRule) ruleCat.current = { cat: byRule.category, match: byRule.match }
    if (c) { setCat(c); lineFill.current = { cat: c }; setSuggestedMsg(t('qa.suggested', { cat: catName(c, lang) })) }
    let safari = false
    try { safari = isIosSafariTab(navigator, window.matchMedia?.('(display-mode: standalone)').matches === true) } catch { safari = false }
    setIntakeInfo({ source: p.source, note: v.note, code: v.code, merchant: p.merchant, amountText: p.amountText, safari })
  }

  // "Compartir a moyiq" (P4, utils/shareIntake.js): el texto compartido entra
  // por el mismo camino que "Pegar mensaje del banco" (handlePaste, 100 % local).
  function applyShared(text) {
    if (!text) return
    setMoreOpen(true)
    setPasteOpen(true)
    handlePaste(text)
  }

  async function copyIntake() {
    const text = [intakeInfo?.merchant, intakeInfo?.amountText].filter(Boolean).join(' ')
    try { await navigator.clipboard.writeText(text); showToast?.(t('qa.intake.copied'), 'ok') } catch { showToast?.(t('qa.intake.copyFail'), 'err') }
  }

  useEffect(() => { if (autoFocus) amountRef.current?.focus() }, [autoFocus, amountRef])

  // Movimientos personales del tipo activo (los marcados como inversión no cuentan)
  const ownOfType = useMemo(() => {
    const src = (type === 'expense' ? expenses : incomes) || []
    return src.filter(r => r && !r.inv)
  }, [type, expenses, incomes])

  // Categorías más usadas del historial + las efectivas de la cuenta (canónicas
  // + las de la plantilla activa). Antes salían de config.categoriesExpense, que
  // no coincide con CATS_EXPENSE y no pasaba por catLabel (B3).
  const effectiveCats = useMemo(() => (type === 'expense' ? getCategoriesExpense(settings) : getCategoriesIncome(settings)), [type, settings])
  const chips = useMemo(() => {
    const counts = {}
    ownOfType.slice(-120).forEach(r => { if (r.category) counts[r.category] = (counts[r.category] || 0) + 1 })
    const ranked = compact && UI_FLAGS.quickAddRecentCats
      ? rankByRecency(ownOfType)
      : Object.entries(counts).sort((a, b) => b[1] - a[1]).map(e => e[0])
    // Plantilla de perfil activa (ej. freelancer): sus categorías primero (M5)
    const templateCats = (type === 'expense' ? settings?.categoriesExpense : settings?.categoriesIncome) || []
    const ordered = orderQuickChips({ ranked, effective: effectiveCats, templateCats, canonical: type === 'expense' ? CATS_EXPENSE : CATS_INCOME, templateActive: hasProfileTemplate(settings) })
    // Las que la persona quitó de las píldoras no se ofrecen (siguen en "Todas").
    const shown = visibleCats(ordered, catPrefs, type)
    return shown.length ? shown : ordered
  }, [type, ownOfType, settings, effectiveCats, compact, catPrefs])
  // Categorías válidas para una sugerencia: las del tipo activo (el mapa de
  // reglas es compartido entre gastos e ingresos).
  const allowedCats = useMemo(() => [...new Set([...chips, ...effectiveCats, ...(type === 'expense' ? CATS_EXPENSE : CATS_INCOME)])], [chips, effectiveCats, type])

  // Fija la primera categoría al abrir / cambiar de tipo
  // (la que acaba de escribir la línea o eligió la persona se respeta aunque no
  // esté entre los chips). En la hoja (UX-N9) solo si se usó hace un día o menos.
  useEffect(() => {
    const next = compact ? initialCategory({ chips, records: ownOfType, now: Date.now() }) : (chips[0] || '')
    setCat(c => (chips.includes(c) || (c && (c === lineFill.current.cat || catManual.current)) ? c : next))
    setAutoCat(catManual.current ? '' : next)
    // ownOfType ya cambia chips; compact es fijo por apertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chips, resetKey])

  // "Repetir" (B4b): los 3 movimientos más frecuentes de los últimos 90 días
  // (si no hay, el último de todos, como antes).
  const repeats = useMemo(() => topRepeats(ownOfType, { today: todayStr() }), [ownOfType])

  function changeType(k) {
    if (k === type) return
    setType(k); catManual.current = false; setSuggestedMsg('')
    if (k === 'setAside') setEntryCur('') // Apartar mueve plata de la moneda principal
  }

  function pickCategory(c) {
    catManual.current = true
    ruleCat.current = null
    setAutoCat('')
    setSuggestedMsg('')
    setCat(c)
  }

  // B4a: categoría sugerida mientras se escribe, con lo aprendido al guardar.
  function changeDesc(value) {
    setDesc(value)
    // Una regla de la persona manda sobre lo aprendido al guardar.
    const byRule = catManual.current ? null : findRule(value, userRules, { kind: type, allowed: allowedCats })
    if (byRule) {
      ruleCat.current = { cat: byRule.category, match: byRule.match }
      if (byRule.category !== cat) { setCat(byRule.category); setAutoCat('') }
      setSuggestedMsg(t('crules.fromRule', { match: byRule.match }))
      return
    }
    if (ruleCat.current && ruleCat.current.cat === cat) ruleCat.current = null
    const next = nextAutoCategory({ desc: value, rules: merchantRules, allowed: allowedCats, manual: catManual.current, current: cat })
    if (next) {
      setCat(next)
      setSuggestedMsg(t('qa.suggested', { cat: catName(next, lang) }))
    }
  }

  function applyRepeat(r) {
    if (!r) return
    setUsdMode(false)
    setAmount(amountToKeypad(r.amount, decimals))
    setDesc(r.description || '')
    if (r.category) { setCat(r.category); catManual.current = true; setAutoCat('') }
    setSuggestedMsg('')
    hapticTap()
  }

  // 1.1 · Interpreta el texto pegado (SMS/notificación bancaria) — 100% local (smsParser.js).
  // Rellena monto, descripción, tipo y fecha; y aplica la regla aprendida del comercio si existe (1.2).
  function handlePaste(text) {
    setPasteText(text)
    const r = parseTransactionText(text)
    if (!r || r.confidence !== 'high') { setDetected(false); setPastedDate(null); return }
    // El SMS trae el monto en la moneda principal: se sale de "Escribir en US$".
    setUsdMode(false)
    if (r.amount != null) setAmount(amountToKeypad(r.amount, decimals))
    // Fecha del SMS: solo si no es futura (un dd/mm mal interpretado, o un SMS
    // con formato mm/dd, no debe dejar un gasto en el futuro). Pasa al selector
    // de fecha, donde se ve y se puede corregir.
    const smsDate = r.date && r.date <= todayStr() ? r.date : null
    setPastedDate(smsDate)
    if (smsDate) setDate(smsDate)
    if (r.type) setType(r.type)
    if (r.merchant) {
      setDesc(r.merchant)
      const byRule = findRule(r.merchant, userRules, { kind: r.type || type })
      const learned = byRule ? byRule.category : merchantRules[ruleKey(r.merchant)]
      if (byRule) ruleCat.current = { cat: byRule.category, match: byRule.match }
      if (learned) setCat(learned)   // 2ª vez que aparece este comercio, ya tiene categoría
    }
    setDetected(true)
  }

  // #2 · Interpreta la línea en cada tecla (100 % local, utils/quickLine.js) y
  // rellena los campos que sigan libres; nunca guarda. `choice` es la opción
  // tocada cuando el monto se puede leer de dos formas.
  function applyLine(text, choice = null, mode = lineMode.current) {
    lineMode.current = mode
    setLine(text)
    const parse = mode === 'voice' ? parseVoiceLine : parseQuickLine
    const r = parse(text, {
      currency, lang, rate, rules: merchantRules, defaultType, today: todayStr(), choice,
      monthFirst: settings?.country === 'US',
      allowedFor: (k) => (k === 'expense' ? getCategoriesExpense(settings) : getCategoriesIncome(settings)),
    })
    setLineResult(r)
    const { patch, filled } = lineFormPatch(r, { type, amount, desc, date, usd: foreign, cat }, lineFill.current,
      { type: defaultType, date: baseDate.current }, { manualCat: catManual.current, decimals })
    lineFill.current = filled
    if ('type' in patch) setType(patch.type)
    if ('amount' in patch) setAmount(patch.amount)
    if ('desc' in patch) setDesc(patch.desc)
    if ('date' in patch) setDate(patch.date)
    if ('usd' in patch) setUsdMode(patch.usd)
    if ('cat' in patch) { setCat(patch.cat); setSuggestedMsg(t('qa.suggested', { cat: catName(patch.cat, lang) })) }
    // Línea o dictado: una regla de la persona manda sobre la sugerencia.
    const lineDesc = 'desc' in patch ? patch.desc : desc
    const lineType = 'type' in patch ? patch.type : type
    const byRule = !catManual.current && lineDesc ? findRule(`${lineDesc} ${text}`, userRules, { kind: lineType }) : null
    if (byRule) {
      ruleCat.current = { cat: byRule.category, match: byRule.match }
      lineFill.current = { ...lineFill.current, cat: byRule.category }
      setCat(byRule.category); setAutoCat('')
      setSuggestedMsg(t('crules.fromRule', { match: byRule.match }))
    }
    return r
  }

  // Dictado (Web Speech API): la frase pasa a una línea y rellena como si se
  // hubiera escrito. Si el monto no queda claro, se abre "Más opciones" para
  // que la pregunta y la línea estén a la vista. Nunca guarda.
  const speech = useSpeechEntry({
    lang: speechLang(lang, settings?.country),
    onFinal: (heard) => {
      setVoiceHeard(heard)
      const spoken = spokenToLine(heard, { lang, today: todayStr(), monthFirst: settings?.country === 'US' })
      const r = applyLine(spoken, null, 'voice')
      if (r?.status !== 'ok' && compact) setMoreOpen(true)
      hapticTap()
    },
  })
  const voiceOn = autoOn && speech.supported
  const voiceStatus = speech.state === 'listening'
    ? (speech.interim ? `${t('qa.voice.listening')} ${speech.interim}` : t('qa.voice.listening'))
    : speech.state === 'error' ? t(`qa.voice.err.${speech.error || 'generic'}`)
      : voiceHeard ? t('qa.voice.heard', { text: voiceHeard }) : ''

  // Guarda en UNA escritura de settings la regla comercio→categoría (1.2) y el
  // último método usado: dos updateSettings seguidos con el mismo `settings`
  // se pisarían entre sí.
  async function rememberChoices(merchant, category, usedMethod) {
    const k = ruleKey(merchant)
    const patch = {}
    if (k && category && merchantRules[k] !== category) patch.merchantRules = { ...merchantRules, [k]: category }
    if (usedMethod && settings?.lastPaymentMethod !== usedMethod) patch.lastPaymentMethod = usedMethod
    if (Object.keys(patch).length === 0) return
    try { await updateSettings?.({ ...settings, ...patch }) } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'quickadd.updateSettings' }) }
  }

  const typed = keypadToNumber(amount)
  // Monto que se guarda, siempre en la moneda principal (B4b: US$ → local).
  const amt = foreign ? toMain(typed, fxRate, decimals) : typed
  const canSave = amt > 0 && !saving
  // UX-N9: el contenedor sabe si cerrar perdería un monto escrito.
  const dirty = typed > 0
  const onDirtyRef = useRef(onDirtyChange)
  onDirtyRef.current = onDirtyChange
  // También en cada cambio del monto: QuickAdd retira la pregunta de descarte.
  useEffect(() => { onDirtyRef.current?.(dirty) }, [dirty, amount])
  const entryLocale = foreign ? localeForCurrency(cur, lang) : moneyLocale()
  // 2.3 · En cuotas: solo un gasto con Crédito. El total es lo escrito (sin
  // intereses) o el total con intereses, en la moneda en que se escribe.
  const cuotasActive = cuotasOn && type === 'expense' && method === 'Crédito'
  const cuotasNum = cuotasOther ? cuotasCount(cuotasOther) : cuotasN
  const interestTotal = cuotasFree ? 0 : (evalAmount(cuotasTotal, { decimalComma: usesDecimalComma(entryLocale) }) || 0)
  const cuotasOrigTotal = cuotasFree ? typed : interestTotal
  const cuotasMainTotal = foreign ? toMain(cuotasOrigTotal, fxRate, decimals) : cuotasOrigTotal
  const cuotasOk = cuotasNum > 0 && cuotasMainTotal > 0
  const canConfirm = canSave && (isAside ? !!destOn : !!cat) && (!cuotasActive || cuotasOk)
  const accent = isAside ? 'var(--accent)' : type === 'expense' ? 'var(--neg)' : 'var(--pos)'
  const display = formatKeypadDisplay(amount, entryLocale)
  const amountSize = display.length > 11 ? 32 : display.length > 8 ? 38 : 44

  // Equivalente en vivo bajo el monto (B4a): en US$ si se escribe en la moneda
  // principal, o en la moneda principal si se escribe en US$. Pasa por
  // "ocultar montos".
  // En otra moneda (2.2): el equivalente en la moneda principal, con «tu tasa».
  const equivText = foreign
    ? (fxRate > 0 && typed > 0 ? maskMoney(fmtMoney(amt, sym)) : '')
    : (rate > 0 && typed > 0 ? maskMoney(fmtMoneyFor(toRef(typed, rate), 'USD', lang)) : '')
  const rateChip = rate > 0 ? `1 US$ = ${fmtMoney(rate, sym)} · ${rateSource} · ${rateDate}` : ''
  const fxChip = fx
    ? `1 ${curShort(cur)} = ${sym}\u00a0${fmtRateNumber(fx.rate, moneyLocale())} · ${t(SOURCE_LABEL[fx.source] || SOURCE_LABEL.manual)} · ${
        fx.at ? new Date(fx.at).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }) : t('refcur.noDate')}`
    : t('fx.rate.none')

  // Tasas consultadas del par: primero la caché (sin red, con su fecha), y
  // después la consulta con los loaders de siempre (tasaVE, tasaAR, Fixer).
  useEffect(() => {
    if (!foreign) { setFxOpts([]); setFxLoading(false); return undefined }
    let alive = true
    setFxOpts(fxOptions(cur, currency, readStorage))
    setFxLoading(true)
    const loads = fxLoaders(cur, currency).map(k => (k === 've' ? loadTasaVE() : k === 'ar' ? loadTasaAR() : loadFixerRates()))
    Promise.allSettled(loads).then(() => {
      if (!alive) return
      setFxOpts(fxOptions(cur, currency, readStorage))
      setFxLoading(false)
    })
    return () => { alive = false }
  }, [foreign, cur, currency])

  // Cambiar de moneda deja la cifra escrita (es la del movimiento), con los
  // decimales de la moneda nueva. Lo ya guardado no cambia.
  function pickCurrency(c) {
    const d = currencyDecimals(c)
    setAmount(a => { const n = keypadToNumber(a); return n > 0 ? amountToKeypad(Math.round(n * 10 ** d) / 10 ** d, d) : '' })
    setEntryCur(c === currency ? '' : c)
  }

  // «Tu tasa»: queda guardada para el par (settings.fxPrefs).
  async function useFx(choice) {
    if (!choice) return
    try { await updateSettings?.({ ...settings, fxPrefs: fxPrefsPatch(settings || {}, cur, choice) }) } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'quickadd.fxPrefs' }) }
  }

  // El campo del monto mide exactamente su texto (espejo invisible): con un
  // ancho fijo en `ch` quedaba un hueco entre el símbolo y la cifra.
  const mirrorRef = useRef(null)
  const [amountWidth, setAmountWidth] = useState(60)
  useLayoutEffect(() => {
    const w = mirrorRef.current?.offsetWidth
    if (w) setAmountWidth(Math.ceil(w) + 4)
  }, [display, amountSize])

  // Apartar: no es un gasto (no lleva categoría ni método); resta de "Te queda".
  // M15 (QA): "Guardar" sin monto (o sin categoría o destino) dice qué falta
  // en vez de no responder.
  function explainBlocked() {
    if (saving) return
    if (foreign && !(fxRate > 0) && typed > 0) { showToast?.(t('fx.need.rate', { cur: curShort(cur), main: curShort(currency) }), 'error'); return }
    if (cuotasActive && !cuotasOk && amt > 0 && (isAside || cat)) { showToast?.(t(cuotasNum ? 'cuotas.need.total' : 'cuotas.need.count'), 'error'); return }
    showToast?.(t(!(amt > 0) ? 'qa.need.amount' : isAside ? 'qa.need.dest' : 'qa.need.category'), 'error')
  }

  async function saveSetAside() {
    if (!canConfirm || !destOn || !addSetAside) return
    setSaving(true)
    try {
      const rec = await addSetAside({ amount: amt, date: date || todayStr(), dest: destOn.dest, goalId: destOn.goalId, description: destOn.label })
      if (!rec) { setSaving(false); showToast?.(t('qa.setAside.noRoom'), 'error'); return }
      hapticTap()
      showToast?.(t('qa.savedSetAside', { v: maskMoney(fmtMoney(rec.amount, sym)), dest: destOn.label }), 'ok',
        rec.id && delSetAside ? { label: t('common.undo'), onAction: () => delSetAside(rec.id) } : null)
      setSaving(false)
      onSaved?.(type)
    } catch {
      setSaving(false)
    }
  }

  async function save() {
    if (isAside) { await saveSetAside(); return }
    if (!canSave) return
    if (cuotasActive && !cuotasOk) { explainBlocked(); return }
    setSaving(true)
    const finalDesc = desc.trim() || catName(cat, lang)
    // 2.2: en otra moneda se guardan el monto original, la moneda y la tasa
    // (utils/fx.js); `amount` queda en la moneda principal, como siempre.
    // (Antes, B4b dejaba "US$ X → Bs Y" en la nota.)
    const usdNote = ''
    const fxData = foreign && fx ? fxFields({ origAmount: typed, currency: cur, fx }) : {}
    const base = { description: finalDesc, amount: amt, date: date || todayStr(), category: cat || FALLBACK_CAT[type], ...fxData }
    // Los ingresos llevan el nombre en `source` (lo que muestra Ingresos); se
    // conserva también `description` como antes.
    const data = type === 'expense'
      // Necesidad o Deseo según la categoría (policy.js); antes todo era
      // 'Necesidad' y la regla de deseos casi nunca se activaba.
      ? { ...base, subcategory: '', method, type: defaultExpenseType(base.category), notes: joinNotes(notes, usdNote), project: project || '' }
      : { ...base, source: finalDesc, ...(joinNotes(notes, usdNote) ? { notes: joinNotes(notes, usdNote) } : {}), ...(project ? { project } : {}), ...(inv ? { inv: true } : {}) }
    // "Por revisar": lo que llegó por el Atajo de Apple Pay, otro enlace o el
    // dictado, guardado con la categoría que eligió la app (utils/review.js).
    const origin = intakeInfo ? (intakeInfo.source === 'applepay' ? 'applepay' : 'link')
      : lineMode.current === 'voice' ? 'voice' : null
    // Una regla de la persona cuenta como elección (utils/categoryRules.js).
    const byUserRule = !!ruleCat.current && ruleCat.current.cat === cat
    if (origin) Object.assign(data, withReview(data, origin, { needs: quickAddNeedsReview({ origin, categoryChosen: catManual.current || byUserRule }) }))
    let savedItem = null
    if (cuotasActive) { await saveCuotas(data, finalDesc); return }
    try {
      if (repeat && addWithRule) {
        // "Se repite": el movimiento y su regla, con este registro como primera ocurrencia.
        await addWithRule(type, data, freq)
      } else {
        // ¿Cubre un fijo previsto de este mes? Se vincula para no contarlo dos veces.
        const plan = monthPlan(recurring || [], data.date.slice(0, 7), { incomes, expenses })
        const match = findPendingMatch(data, plan, type)
        const linked = match ? { ...data, recurringId: match.ruleId, occurrenceDate: match.date } : data
        if (type === 'expense') savedItem = await addExpense?.(linked)
        else savedItem = await addIncome?.(linked)
        // "¿Lo marcamos como fijo?": mismo comercio 2 de los últimos 3 meses.
        const hit = !match && saveRule && detectRecurring(data,
          type === 'expense' ? expenses : incomes, recurring, { kind: type })
        if (hit) {
          setTimeout(() => showToast?.(t('rec.suggest.text', { name: finalDesc }), 'ok', {
            label: t('rec.suggest.action'),
            onAction: async () => {
              await saveRule(ruleFromRecord(data, { kind: type, freq: hit.freq }))
              showToast?.(t('rec.toast.created'), 'ok')
            },
          }), 900)
        }
      }
      // aprende comercio→categoría (usa la descripción como comercio) y el método usado
      rememberChoices(finalDesc, cat, type === 'expense' ? method : null)
      if (compact && UI_FLAGS.quickAddEntryMemory) writeStorage(ENTRY_MEMORY_KEY, entryMemoryValue(date, todayStr(), Date.now()))
      hapticTap()
      // A9 (30-oct-2026): "Deshacer" en el toast de guardado (solo altas simples:
      // un "Se repite" crea además la regla, que se deshace desde Fijos).
      const undoDel = type === 'expense' ? delExpense : delIncome
      showToast?.(type === 'expense' ? t('qa.savedExpense') : t('qa.savedIncome'), 'ok',
        savedItem?.id && undoDel ? { label: t('common.undo'), onAction: () => undoDel(savedItem.id) } : null)
      setSaving(false)
      onSaved?.(type)
    } catch {
      setSaving(false)
    }
  }

  // 2.3 · Una compra en N cuotas = N gastos, uno por período (utils/installments.js).
  async function saveCuotas(data, finalDesc) {
    try {
      const base = withoutFx(data)
      delete base.amount; delete base.date
      const rows = buildInstallmentRows(base, {
        count: cuotasNum, total: cuotasMainTotal, start: data.date, planId: `cuotas-${uid()}${uid()}`, free: cuotasFree, decimals,
        fx: foreign && fx ? { origTotal: cuotasOrigTotal, currency: cur, rate: fx.rate, source: fx.source, at: fx.at, origDecimals: entryDecimals } : null,
      })
      const saved = []
      for (const r of rows) { const it = await addExpense?.(r); if (it?.id) saved.push(it.id) }
      rememberChoices(finalDesc, cat, method)
      if (compact && UI_FLAGS.quickAddEntryMemory) writeStorage(ENTRY_MEMORY_KEY, entryMemoryValue(date, todayStr(), Date.now()))
      hapticTap()
      showToast?.(t('cuotas.saved', { n: rows.length }), 'ok',
        saved.length && delExpense ? { label: t('common.undo'), onAction: async () => { for (const id of saved) await delExpense(id) } } : null)
      setSaving(false)
      onSaved?.(type)
    } catch {
      setSaving(false)
    }
  }

  // "Más detalles" (B4a): el gasto detallado de Movimientos (subcategoría,
  // tipo, notas, inversión, proyecto) con lo ya escrito. Contrato:
  // sessionStorage[DETAILED_PREFILL_KEY]; Shell cierra la hoja y navega.
  function openDetailed() {
    const prefill = buildDetailedPrefill({ description: desc, amount: amt, date, category: cat, method })
    try { sessionStorage.setItem(DETAILED_PREFILL_KEY, JSON.stringify(prefill)) } catch { /* almacenamiento no disponible: se abre el formulario vacío */ }
    navigateTo('movements')
  }

  // Teclado físico en escritorio (B4a): dígitos, coma/punto, Backspace y
  // Enter, mientras el foco no esté en un campo de texto. El monto sigue
  // readOnly con inputMode="none": en el celular no aparece el teclado del sistema.
  const keyHandler = useRef(null)
  keyHandler.current = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    const k = keyToKeypad(e.key, entryDecimals)
    if (!k) return
    if (isTextEntryTarget(e.target, { forEnter: k === 'save' })) return
    e.preventDefault()
    // Enter = el ✓ del teclado: pide categoría (UX-N9, sin preselección vieja)
    if (k === 'save') { if (canConfirm) save(); return }
    setAmount(a => pressKey(a, k, entryDecimals))
  }
  useEffect(() => {
    const onKey = (e) => keyHandler.current?.(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function toggleMore() {
    setMoreOpen(o => { writeStorage(MORE_OPEN_KEY, o ? null : '1'); return !o })
  }

  // La categoría elegida siempre a la vista: en la fila deslizable puede quedar
  // fuera, y no ver qué se va a guardar es peor que un salto de la fila.
  const catRowRef = useRef(null)
  useLayoutEffect(() => {
    const row = catRowRef.current
    const on = row?.querySelector('[aria-pressed="true"]')
    if (!on) return
    const r = row.getBoundingClientRect(), c = on.getBoundingClientRect()
    if (c.left < r.left) row.scrollLeft -= r.left - c.left + 8
    else if (c.right > r.right) row.scrollLeft += c.right - r.right + 8
  }, [cat, chips])

  // AND-11 (ronda 3): con letra grande la fila deslizable cortaba un chip en seco
  // ("Fo…") y parecía un error. Si la fila no entra, el borde que tiene más
  // chips se desvanece: se lee como "desliza para ver más" (todas siguen en el
  // botón de la grilla).
  const [catFade, setCatFade] = useState('')
  useLayoutEffect(() => {
    const row = catRowRef.current
    if (!row) return undefined
    const update = () => {
      const max = row.scrollWidth - row.clientWidth
      if (max <= 1) { setCatFade(''); return }
      const x = row.scrollLeft
      setCatFade(x <= 1 ? 'end' : x >= max - 1 ? 'start' : 'both')
    }
    update()
    row.addEventListener('scroll', update, { passive: true })
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    ro?.observe(row)
    return () => { row.removeEventListener('scroll', update); ro?.disconnect() }
  }, [chips, compact, type])

  // UX-N9: un solo "Guardar" a la vista. En la hoja compacta el ✓ del teclado
  // basta; el del pie aparece solo si el teclado quedó fuera de la vista.
  const keypadRef = useRef(null)
  const [keypadVisible, setKeypadVisible] = useState(true)
  useEffect(() => {
    const el = keypadRef.current
    if (!compact || !el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([entry]) => setKeypadVisible(entry.isIntersecting), { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [compact])
  const footerOn = footerSaveVisible({ stickySave, compact, showMore, keypadVisible, needsFallback: canSave && !canConfirm })
  // UX-N9: la preselección se ve como sugerencia; sin categoría, se pide elegir.
  const catSuggested = !isAside && compact && !!cat && cat === autoCat
  const ruleHint = !isAside && ruleCat.current && ruleCat.current.cat === cat ? t('crules.fromRule', { match: ruleCat.current.match }) : ''
  const catHint = isAside ? '' : ruleHint || (catSuggested ? t('qa.catSuggestedHint') : (compact && !cat && typed > 0 ? t('qa.catPickHint') : ''))

  const chipLabel = (c) => (showEmoji ? `${emojiFor(c, catPrefs)} ${nameFor(c, catPrefs, lang)}` : nameFor(c, catPrefs, lang))
  const openManage = (c) => setManage({ cat: c || null })
  const repeatLabel = (r) => r.description || catName(r.category, lang) || ''

  const moreDetailsLink = allowMoreDetails && type === 'expense' && !isAside ? (
    <div className={css.moreRow}>
      <button type="button" className="fos-link" onClick={openDetailed} style={{ fontSize: 'var(--t-subhead)' }}>
        {t('qa.moreDetails')}
      </button>
    </div>
  ) : null

  const cuotasSummary = (() => {
    if (!cuotasActive || !cuotasOk) return ''
    const dates = installmentDates(date || todayStr(), cuotasNum)
    const per = splitAmount(cuotasMainTotal, cuotasNum, decimals)[0]
    const mon = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), { month: 'short', year: 'numeric' }) }
    return t('cuotas.summary', { n: cuotasNum, amount: maskMoney(fmtMoney(per, sym)), from: mon(dates[0]), to: mon(dates[dates.length - 1]) })
  })()

  const saveButton = (
    <button type="button" className="fos-btn-primary" onClick={(!canSave || (isAside && !destOn)) && !saving ? explainBlocked : save} aria-disabled={!canSave || (isAside && !destOn)} style={{ minHeight: 48 }}>
      {saving ? '…' : t('qa.save')}
    </button>
  )

  return (
    <>
        {/* Alta por URL (Atajo de Apple Pay u otra fuente): se ve de dónde vino y que falta confirmar */}
        {intakeInfo && (
          <div role="status" className={css.intake}>
            <div className={css.intakeTitle}>{t(intakeInfo.source === 'applepay' ? 'qa.intake.fromApplePay' : 'qa.intake.fromLink')}</div>
            <div>{t('qa.intake.confirm')}</div>
            {intakeInfo.note && (
              <div className={css.intakeNote}>
                {t(`qa.intake.note.${intakeInfo.note}`, { code: intakeInfo.code || '', amount: intakeInfo.amountText || '', currency: String(sym || '').replace(/\.$/, '') })}
              </div>
            )}
            {intakeInfo.safari && (
              <div className={css.intakeNote}>
                {t('qa.intake.safari')}{' '}
                <button type="button" className="fos-link" onClick={copyIntake}>{t('qa.intake.copy')}</button>
              </div>
            )}
          </div>
        )}

        {sharedImage && <Suspense fallback={null}><SharedImage image={sharedImage} /></Suspense>}

        {/* Toggle tipo — único lugar, junto al monto, con color semántico */}
        <div style={{ display: 'flex', gap: 4, background: 'var(--sur3)', borderRadius: 'var(--r-pill)', padding: 3, marginBottom: 12 }}>
          {[['expense', t('qa.expense')], ['income', t('qa.income')], ...(allowSetAside && addSetAside ? [['setAside', t('qa.setAside')]] : [])].map(([k, lb]) => (
            <button key={k} type="button" aria-pressed={type === k} onClick={() => changeType(k)}
              style={{ flex: 1, minHeight: 44, borderRadius: 'var(--r-pill)', border: 'none', cursor: 'pointer', fontSize: 'var(--t-headline)', fontWeight: 700, fontFamily: 'var(--sans)',
                background: type === k ? 'var(--sur)' : 'transparent', color: type === k ? (k === 'expense' ? 'var(--neg)' : k === 'setAside' ? 'var(--accent)' : 'var(--pos)') : 'var(--tm)',
                boxShadow: type === k ? 'var(--sh-1)' : 'none' }}>
              {lb}
            </button>
          ))}
        </div>

        {/* Monto grande — readOnly + inputMode="none": evita el teclado del sistema
            (y su zoom) porque el teclado numérico propio de abajo escribe acá.
            Se muestra con separador de miles del locale de la moneda. */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 6, marginBottom: 4, minHeight: 56 }}>
          <span style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-title)', fontWeight: 600, color: 'var(--th)' }}>{foreign ? entrySym : sym}</span>
          <span ref={mirrorRef} aria-hidden="true" className="num"
            style={{ position: 'absolute', visibility: 'hidden', whiteSpace: 'pre', fontSize: amountSize, fontWeight: 700, letterSpacing: '-0.02em' }}>
            {display || '0'}
          </span>
          <input
            ref={amountRef} type="text" inputMode="none" readOnly value={display}
            placeholder="0"
            aria-label={foreign ? `${t('qa.amount')} (US$)` : t('qa.amount')}
            className="num"
            style={{ width: amountWidth, maxWidth: !isAside ? '64%' : '82%', border: 'none', background: 'transparent', textAlign: 'center', caretColor: accent,
              fontSize: amountSize, fontWeight: 700, color: accent, padding: 0, letterSpacing: '-0.02em' }}
          />
          {/* 2.2 · Moneda del movimiento (antes B4b, "Escribir en US$"): por defecto la principal */}
          {!isAside && (
            <button type="button" className={css.usdToggle} aria-pressed={foreign} aria-haspopup="dialog" onClick={() => setCurOpen(true)}
              aria-label={t('fx.pick.aria', { cur: currencyOptionLabel(cur, lang) })} title={t('fx.pick.title')}>
              {cur}
            </button>
          )}
        </div>

        {/* Equivalente en vivo + chip de la tasa usada (fuente y fecha) */}
        {(foreign || rate > 0) && (
          <div className={css.equiv}>
            {equivText && (
              <span>
                <span className="num" aria-hidden="true">≈ {equivText}</span>
                <span className="sr-only">{t('qa.equivAria', { amount: equivText })}</span>
              </span>
            )}
            {foreign ? (
              <button type="button" className={fxs.rateBtn} data-missing={fx ? undefined : ''} aria-haspopup="dialog"
                onClick={() => setRateOpen(true)} aria-label={`${t('fx.rate.change', { cur: curShort(cur) })}. ${fxChip}`}>
                <span aria-hidden="true">{fxChip}</span>
              </button>
            ) : (
              <span className={css.rateChip} title={rateChip}>
                <span aria-hidden="true">{rateChip}</span>
                <span className="sr-only">{t('qa.rateUsed', { rate: rateChip })}</span>
              </span>
            )}
          </div>
        )}

        {/* Fecha + 1.1 · Pegar SMS/notificación bancaria (se interpreta 100% local) */}
        <div className={css.dateRow}>
          <DateSegment date={date} setDate={setDate} t={t} />
          {voiceOn && (
            <button type="button" className={css.micBtn} aria-pressed={speech.state === 'listening'}
              onClick={() => (speech.state === 'listening' ? speech.stop() : speech.start())}
              aria-label={speech.state === 'listening' ? t('qa.voice.stop') : t('qa.voice.start')} aria-describedby="qa-voice-hint">
              {speech.state === 'listening'
                ? <Square size={16} strokeWidth={2} aria-hidden="true" />
                : <Mic size={18} strokeWidth={1.8} aria-hidden="true" />}
              <span>{speech.state === 'listening' ? t('qa.voice.stopShort') : t('qa.voice.short')}</span>
            </button>
          )}
          {showMore && !pasteOpen && (
            <button type="button" className={css.pasteBtn} onClick={() => setPasteOpen(true)} aria-label={t('qa.pasteCta')} title={t('qa.pasteCta')}>
              <span aria-hidden>⎘</span> {t('qa.pasteShort')}
            </button>
          )}
        </div>
        {voiceOn && (
          <div className={css.voice}>
            {voiceStatus && <div role="status" className={speech.state === 'error' ? css.voiceErr : css.voiceStatus}>{voiceStatus}</div>}
            <div id="qa-voice-hint" className={css.voiceHint}>{t('qa.voice.privacy')}</div>
          </div>
        )}
        {/* Apartar: a dónde va la plata (una meta o "Apartado para invertir"), en vez de la categoría. */}
        {isAside ? (
          <div className={css.aside}>
            {destinations.length > 0 ? (
              <div role="group" aria-label={t('qa.setAside.destLabel')} className={css.asideDests}>
                {destinations.map(d => (
                  <button key={d.value} type="button" className="fos-chip" aria-pressed={destOn?.value === d.value} onClick={() => setDest(d.value)}>
                    {d.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className={css.asideEmpty}>
                {t('qa.setAside.noDest')}{' '}
                <button type="button" className="fos-link" onClick={() => navigateTo('goals')}>{t('qa.setAside.createGoal')}</button>
              </p>
            )}
            <p className={css.asideHint}>{t('qa.setAside.hint')}</p>
          </div>
        ) : compact ? (
          <div className={css.catRow}>
            <CategoryPills ref={catRowRef} layout="scroll" className={css.catScroll} pillClassName={css.catChip} fade={catFade}
              cats={chips.includes(cat) || !cat ? chips : [cat, ...chips]} value={cat} onPick={pickCategory} onEdit={openManage} editPill={false}
              prefs={catPrefs} lang={lang} t={t} label={t('qa.category')} suggested={catSuggested ? cat : ''} describedBy="qa-cat-hint" />
            {/* Equivalente visible de la pulsación larga: siempre a la vista, fuera de la fila deslizable */}
            <button type="button" className={css.catAll} onClick={() => openManage(null)} aria-haspopup="dialog" aria-label={t('cats.edit')} title={t('cats.hint')}>
              <Pencil size={17} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button type="button" className={css.catAll} onClick={() => setAllCatsOpen(true)} aria-label={t('qa.allCats')} title={t('qa.allCats')}>
              <LayoutGrid size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <OptionSheet open={allCatsOpen} onClose={() => setAllCatsOpen(false)} title={t('qa.category')}
              options={allowedCats.map(c => ({ value: c, label: chipLabel(c) }))} value={cat} onPick={pickCategory} />
          </div>
        ) : (
          <div style={{ marginBottom: 10 }}>
            <CategoryPills cats={chips.includes(cat) || !cat ? chips : [...chips, cat]} value={cat} onPick={pickCategory} onEdit={openManage}
              prefs={catPrefs} lang={lang} t={t} label={t('qa.category')} />
          </div>
        )}

        {catHint && <div id="qa-cat-hint" className={css.catHint}>{catHint}</div>}

        <div ref={keypadRef}>
          <NumericKeypad setAmount={setAmount} decimals={entryDecimals} locale={entryLocale} t={t} canConfirm={canConfirm} onConfirm={save} onBlocked={explainBlocked} primaryOk={compact} />
        </div>

        {/* Lo que no hace falta para registrar: a un toque, con el método a la vista */}
        {compact && !isAside && (
          <button type="button" className={css.moreToggle} aria-expanded={moreOpen} onClick={toggleMore}>
            <span>{t('qa.moreOptions')}</span>
            {type === 'expense' && <span className={css.moreHint}>{methodLabel(method, lang)}</span>}
            <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" className={css.moreChev} data-open={moreOpen || undefined} />
          </button>
        )}
        {showMore && !isAside && (
          <>
          {/* #2 · Opcional: escribir como en un mensaje; lo de abajo se rellena y sigue editable */}
          <QuickLineField value={line} result={lineResult} sym={sym} onChange={(v) => applyLine(v, null, 'text')}
            onPick={(i) => applyLine(line, i)} onEnter={() => { if (canConfirm) save() }}
            summary={lineResult?.status === 'ok' && amt > 0 ? { type: type === 'expense' ? t('qa.expense') : t('qa.income'), amount: maskMoney(fmtMoney(amt, sym)), cat: catName(cat, lang) } : null} />

          {pasteOpen && (
            <div style={{ marginBottom: 12 }}>
              <textarea
                value={pasteText}
                onChange={e => handlePaste(e.target.value)}
                placeholder={t('qa.pastePh')}
                rows={2}
                aria-label={t('qa.pasteCta')}
                style={{ resize: 'none', fontSize: 'var(--t-callout)', textAlign: 'left', marginBottom: 6 }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span role="status" style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: detected ? 'var(--pos)' : 'var(--th)' }}>
                  {detected
                    ? `✓ ${pastedDate && pastedDate !== todayStr()
                        ? t('qa.pasteDetectedDate', { date: fmtShortDate(pastedDate) })
                        : t('qa.pasteDetected')}`
                    : t('qa.pasteLocal')}
                </span>
                <button type="button" className="fos-link" style={{ fontSize: 'var(--t-subhead)', flexShrink: 0 }}
                  onClick={() => { setPasteOpen(false); setPasteText(''); setDetected(false); setPastedDate(null) }}>
                  {t('qa.pasteClose')}
                </button>
              </div>
            </div>
          )}

          {/* Descripción + método de pago (solo gastos) */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <input
              type="text" value={desc} onChange={e => changeDesc(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && save()}
              placeholder={t('qa.descPh')}
              aria-label={t('qa.desc')}
              style={{ flex: 1, minWidth: 0, minHeight: 44, textAlign: type === 'expense' ? 'left' : 'center' }}
            />
            {type === 'expense' && (
              <SheetSelect
                value={method}
                onChange={e => setMethod(e.target.value)}
                aria-label={t('qa.method')}
                style={{ width: 'auto', maxWidth: '40%', minHeight: 44, padding: '8px 10px', color: 'var(--tm)', fontWeight: 600, cursor: 'pointer' }}
              >
                {config.paymentMethods.map(m => <option key={m} value={m}>{methodLabel(m, lang)}</option>)}
              </SheetSelect>
            )}
          </div>
          <span className="sr-only" aria-live="polite">{suggestedMsg}</span>

          {/* 2.3 · En cuotas: solo con tarjeta de crédito */}
          {type === 'expense' && method === 'Crédito' && (
            <CuotasField t={t} on={cuotasOn} setOn={(v) => { setCuotasOn(v); if (v) setRepeat(false) }}
              n={cuotasN} setN={setCuotasN} other={cuotasOther} setOther={setCuotasOther}
              free={cuotasFree} setFree={setCuotasFree} total={cuotasTotal} setTotal={setCuotasTotal}
              summary={cuotasSummary} totalPh={`${t('cuotas.total')} (${entrySym})`} />
          )}

          {/* Repetir (B4b): los 3 más frecuentes, de un toque; rellena sin guardar */}
          {repeats.length > 0 && (
            <div role="group" aria-label={t('qa.repeatGroup')} className={css.repeats}>
              {repeats.map(r => {
                const money = maskMoney(fmtMoney(r.amount, sym))
                return (
                  <button key={r.key} type="button" className={`fos-chip ${css.repeatChip}`} onClick={() => applyRepeat(r)}
                    aria-label={t('qa.repeat', { desc: repeatLabel(r), amount: money })}>
                    <SignalIcon kind="subs" size={14} />
                    <span aria-hidden="true" className={css.repeatDesc}>{repeatLabel(r)}</span>{' '}
                    <span aria-hidden="true" className={`num ${css.repeatAmt}`}>{money}</span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Propiedad (F-33): de la lista, con el módulo Propiedades encendido y alguna creada. */}
          {propsOn && propNames.length > 0 && (
            <PropertySelect value={project} onChange={setProject} names={propNames} />
          )}
          {/* F-13: lo que traía el formulario de Ingresos. */}
          {type === 'income' && (
            <>
              <input type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder={`${t('income.form.notes')} (${t('income.form.notesPh')})`}
                aria-label={t('income.form.notes')} style={{ width: '100%', minHeight: 44, marginBottom: 8, textAlign: 'left' }} />
              <label className={css.repeatLabel} style={{ marginBottom: 8 }}>
                <input type="checkbox" checked={inv} onChange={e => setInv(e.target.checked)} />
                {t('income.form.invCheck')}
              </label>
            </>
          )}

          {/* Se repite → movimiento fijo (con frecuencia). Toda la fila es el objetivo táctil.
              Una compra en cuotas ya cae mes a mes: no se ofrece repetirla. */}
          {!cuotasActive && <div className={css.repeatRow}>
            <label className={css.repeatLabel}>
              <input type="checkbox" checked={repeat} onChange={e => setRepeat(e.target.checked)} />
              {t('rec.repeat.toggle')}
            </label>
            {repeat && (
              <SheetSelect value={freq} onChange={e => setFreq(e.target.value)} aria-label={t('rec.repeat.freq')}>
                {FREQS.map(f => <option key={f} value={f}>{t(`rec.freq.${f}`)}</option>)}
              </SheetSelect>
            )}
          </div>}

          {/* Más detalles → gasto detallado con lo ya escrito (secundario).
              En la hoja compacta va fuera de "Más opciones" (UX-N9: un nivel menos). */}
          {!compact && moreDetailsLink}
          </>
        )}
        {compact && moreDetailsLink}


        {/* Guardar — Latón con texto Navy en los dos tipos. En la hoja, fijo al pie (W3),
            y en la compacta solo cuando el ✓ del teclado no se ve (UX-N9). Se oculta
            con visibility para que la hoja no cambie de alto al desplazarse. */}
        {stickySave
          ? (showMore && <div className={css.footer} data-hidden={footerOn ? undefined : ''}>{saveButton}</div>)
          : <div style={{ marginTop: 8 }}>{saveButton}</div>}
        <OptionSheet open={curOpen} onClose={() => setCurOpen(false)} title={t('fx.pick.title')} value={cur} onPick={pickCurrency}
          options={currencyChoices(currency).map(c => ({ value: c, label: c === currency ? t('fx.pick.main', { cur: currencyOptionLabel(c, lang) }) : currencyOptionLabel(c, lang) }))} />
        {rateOpen && (
          <Suspense fallback={null}>
            <FxRateSheet open onClose={() => setRateOpen(false)} cur={curShort(cur)} main={curShort(currency)}
              options={fxOpts} loading={fxLoading} current={fx} onUse={useFx} mainCode={currency} />
          </Suspense>
        )}
        {manage && (
          <Suspense fallback={null}>
            <CategoryManagerSheet onClose={() => setManage(null)} initialKind={type === 'income' ? 'income' : 'expense'} initialEdit={manage.cat}
              onPicked={(c) => pickCategory(c)} />
          </Suspense>
        )}
    </>
  )
}

// Los textos de las píldoras y las reglas viven en una sección diferida
// (src/i18n/categories): la hoja espera su idioma con el <Suspense> de QuickAdd.
export default withFxStrings(withCategoryStrings(QuickAddForm))
