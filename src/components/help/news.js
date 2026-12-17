// src/components/help/news.js — Novedades de la ayuda (26-nov-2026): cambios
// reales de las últimas semanas (historial de git desde el 15-oct y el tablero
// ESTADO.md), contados para quien usa la app. Lo más nuevo primero. Textos en
// la sección diferida src/i18n/help/: help.news.<id>.title / .text.
// `page`: a dónde lleva "Ir a…" (opcional; acepta los alias de navConfig.js,
// p. ej. 'subscriptions'). `sub`: subpantalla de Ajustes que se abre al llegar
// (settingsIndex.js › requestSettingsSub). `pro`: habla del plan Pro; no se
// muestra donde la app no puede anunciar planes (app de tienda, NAT-1).
// `web`: solo en la web (la app de tienda no recibe push web).
// Hasta 15: al sumar las nuevas salen las más viejas (help.test.js).
// La hoja "Novedades" de cada versión (WhatsNew.jsx, data/releaseNotes.js)
// sigue aparte: esa sale una vez; esta lista se consulta cuando se quiere.
import { canShowProMarketing } from '../../native/storePolicy.js'
import { isNativeApp } from '../../native/platform.js'

export const NEWS = [
  { id: 'n1212push',   date: '2026-12-12', page: 'settings', sub: 'notifications', web: true },
  { id: 'n1212plan',   date: '2026-12-12', page: 'budgets' },
  { id: 'n1212score',  date: '2026-12-12', page: 'dashboard' },
  { id: 'n0112subs',   date: '2026-12-01', page: 'subscriptions' },
  { id: 'n2611bar',    date: '2026-11-26', page: 'budgets' },
  { id: 'n2611help',   date: '2026-11-26', page: 'help' },
  { id: 'n2611trial',  date: '2026-11-26', pro: true },
  { id: 'n2611rules',  date: '2026-11-26', page: 'investments' },
  { id: 'n2511words',  date: '2026-11-25', page: 'investments' },
  { id: 'n2511tramos', date: '2026-11-25', page: 'investments' },
  { id: 'n2411review', date: '2026-11-24', page: 'dashboard' },
  { id: 'n2411cats',   date: '2026-11-24', page: 'settings' },
  { id: 'n2411alerts', date: '2026-11-24', page: 'dashboard' },
  { id: 'n2411fixed',  date: '2026-11-24', page: 'recurring' },
  { id: 'n2411home',   date: '2026-11-24', page: 'dashboard' },
]

// Novedades de Inversiones: solo si la sección existe para esta persona.
const INVEST_NEWS = new Set(['n2611rules', 'n2511words', 'n2511tramos'])

/** Las novedades que corresponden a esta persona y este build. */
export function visibleNews({ investments = true, proMarketing = canShowProMarketing(), native = isNativeApp() } = {}) {
  return NEWS.filter(n => (proMarketing || !n.pro) && (investments || !INVEST_NEWS.has(n.id)) && (!native || !n.web))
}

export function unreadCount(list, read = []) {
  const r = new Set(read)
  return list.filter(n => !r.has(n.id)).length
}

// ── Primer uso (revisión 30-nov-2026, #7) ──
// Quien recién instala veía "9+" novedades: para esa persona nada es nuevo.
// La primera vez que corre en esta cuenta y dispositivo, si no hay señales de
// uso anterior (recorridos vistos, la hoja de Novedades de una versión o
// novedades ya leídas), las novedades de hasta hoy cuentan como leídas y el
// "?" solo cuenta las que lleguen después. Quien ya usaba la app conserva las
// suyas sin leer (decisión del 26-nov-2026). Va a la lista de leídas, así el
// panel de ayuda y la pantalla Ayuda dicen lo mismo que el contador.
export const NEWS_SEEDED_KEY = 'fos_news_seeded'
const PRIOR_USE_KEYS = ['fos_tours_seen', 'fos_release_seen', 'fos_news_read']

const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Ids de las novedades publicadas hasta `today` (inclusive). */
export function newsUpTo(list, today = new Date()) {
  const day = typeof today === 'string' ? today : localDay(today)
  return list.filter(n => typeof n.date === 'string' && n.date <= day).map(n => n.id)
}

const hasPriorUse = (storage) => PRIOR_USE_KEYS.some(k => {
  const v = storage.getItem(k)
  return v != null && v !== '' && v !== '[]'
})

/**
 * Una vez por cuenta y dispositivo. `markRead(ids)` guarda las leídas
 * (helpCore.markNewsRead). Devuelve los ids marcados ([] si no hizo nada).
 * @param {{ storage: Storage|null, markRead: (ids: string[]) => any, list?: any[], today?: Date|string }} o
 */
export function seedNewsOnFirstUse({ storage, markRead, list = NEWS, today = new Date(), newAccount = false }) {
  try {
    if (!storage || storage.getItem(NEWS_SEEDED_KEY)) return []
    // El onboarding de una cuenta nueva guarda fos_release_seen antes de que
    // corra esta siembra: ahí no cuenta como uso anterior (newAccount).
    const prior = !newAccount && hasPriorUse(storage)
    storage.setItem(NEWS_SEEDED_KEY, '1')
    if (prior) return []
    const ids = newsUpTo(list, today)
    if (ids.length) markRead(ids)
    return ids
  } catch { return [] }
}

export const newsKeys = (id) => ({ title: `help.news.${id}.title`, text: `help.news.${id}.text` })
