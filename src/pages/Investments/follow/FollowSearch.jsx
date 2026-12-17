// "Seguir" de Mi lista con la búsqueda real (combobox del patrón APG: flechas,
// Enter, Esc). Usa el ranking puro del buscador del encabezado
// (hub/tickerSearch.js) sobre tu portafolio y los tickers conocidos, sin los
// que ya sigues. Elegir una sugerencia sigue ese activo (no abre la ficha). Un
// símbolo escrito que no está en la lista se comprueba antes con su
// cotización: así un error de tipeo no queda en Mi lista "Sin precio".
import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { investApi } from '../../../core/investApi.js'
import { demoMarketApi } from '../../../demo/demoMarketApi.js'
import { SEARCH_TICKER_RE, defaultPick, searchMatches } from '../hub/tickerSearch.js'
import { SEARCH_UNIVERSE } from './assetInfo.js'
import h from '../hub/hub.module.css'

// Grupos del buscador sin lo que ya se sigue (portafolio primero).
export function followGroups(held = [], watch = []) {
  const skip = new Set((watch || []).map(x => String(x).toUpperCase()))
  const keep = (items) => items.filter(x => !skip.has(String(x.t).toUpperCase()))
  return [
    { key: 'portfolio', items: keep([...new Set(held || [])].map(x => ({ t: x }))) },
    { key: 'popular', items: keep(SEARCH_UNIVERSE) },
  ]
}

export default function FollowSearch({ t, inputId, held = [], watch = [], demo = false, busy = false, focusOnMount = false, onFollow, onClose = null, quoteApi = null }) {
  const listId = `${inputId}-list`
  const noteId = `${inputId}-note`
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [note, setNote] = useState(null) // { tone?, text }
  const [checking, setChecking] = useState(false)
  const inputRef = useRef(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { if (focusOnMount) inputRef.current?.focus() }, [focusOnMount])

  const groups = useMemo(() => followGroups(held, watch), [held, watch])
  const results = useMemo(() => searchMatches(query, groups), [query, groups])
  const typed = query.trim().toUpperCase()
  const invalid = typed.length > 0 && !SEARCH_TICKER_RE.test(typed) && results.length === 0
  const showList = open && results.length > 0 && !checking

  async function choose(r) {
    if (!r || busy || checking) return
    const tk = r.t
    // Escrito a mano (y no es algo que ya sigues): primero, que tenga precio.
    if (r.group === 'typed' && !watch.includes(tk)) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { setNote({ tone: 'error', text: t('fl.find.offline') }); return }
      setChecking(true); setOpen(false); setNote({ text: t('fl.find.checking', { t: tk }) })
      let q = null
      try { q = await (quoteApi || (demo ? demoMarketApi : investApi)).quote(tk) } catch { q = null }
      if (!alive.current) return
      setChecking(false)
      if (!q || !(Number(q.price) > 0)) { setNote({ tone: 'error', text: t('fl.find.notFound', { t: tk }) }); return }
    }
    setNote(null)
    const ok = await onFollow?.(tk)
    if (!alive.current) return
    if (ok !== false) { setQuery(''); setActive(-1); setOpen(false) }
  }
  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(i => (results.length ? (i + 1) % results.length : -1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setActive(i => (results.length ? (i <= 0 ? results.length - 1 : i - 1) : -1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (active >= 0 && results[active]) choose(results[active])
      else if (results.length === 1) choose(results[0])
      else if (defaultPick(query, results)) { const p = defaultPick(query, results); choose(results.find(r => r.t === p) || { t: p, group: 'typed' }) }
      else if (!typed) setNote({ tone: 'error', text: t('fl.cmp.err.empty') })
    } else if (e.key === 'Escape') {
      if (query) { setQuery(''); setActive(-1); setNote(null) } else { setOpen(false); onClose?.() }
    }
  }

  const shown = invalid ? { tone: 'error', text: t('invest.search.invalid') }
    : note || (open && query && results.length === 0 ? { text: t('invest.search.empty') } : null)

  let lastGroup = null
  return (
    <div className={h.search}>
      <label htmlFor={inputId} className={h.searchLabel}>{t('fl.list.addLabel')}</label>
      <div className={h.searchField}>
        <Search size={18} strokeWidth={2} aria-hidden="true" className={h.searchIcon} />
        <input
          ref={inputRef} id={inputId} className={h.searchInput} type="text" role="combobox" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          aria-autocomplete="list" aria-expanded={showList} aria-controls={listId}
          aria-activedescendant={showList && active >= 0 ? `${inputId}-opt-${active}` : undefined}
          aria-invalid={invalid || shown?.tone === 'error' || undefined} aria-describedby={noteId} aria-busy={checking || busy || undefined}
          placeholder={t('invest.search.placeholder')} value={query} maxLength={24}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(-1); setNote(null) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => { if (alive.current) setOpen(false) }, 120)}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul id={listId} role="listbox" aria-label={t('fl.list.addLabel')} className={h.listbox} hidden={!showList}>
        {results.map((r, i) => {
          const header = r.group !== lastGroup && r.group !== 'typed' ? r.group : null
          lastGroup = r.group
          return [
            header && <li key={`g-${header}`} role="presentation" className={h.groupLabel}>{t(`invest.search.group.${header}`)}</li>,
            // El teclado va por el combobox (aria-activedescendant): la opción solo recibe el toque o el clic.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <li key={r.t} id={`${inputId}-opt-${i}`} role="option" aria-selected={i === active} className={h.option}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(r)}>
              <span className={h.optionTicker}>{r.group === 'typed' ? t('fl.find.follow', { t: r.t }) : r.t}</span>
              {r.name && <span className={h.optionName}>{r.name}</span>}
            </li>,
          ]
        })}
      </ul>
      <p id={noteId} className={h.searchNote} data-tone={shown?.tone} role="status" aria-live="polite">
        {shown?.text || t('fl.list.addHint')}
      </p>
    </div>
  )
}
