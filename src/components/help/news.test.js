// Novedades para quien recién instala (revisión Android 30-nov-2026, #7): el
// "?" no puede abrir con "9+" para alguien para quien nada es nuevo.
import { describe, it, expect } from 'vitest'
import { NEWS, newsUpTo, seedNewsOnFirstUse, unreadCount, NEWS_SEEDED_KEY } from './news.js'
import { readNewsRead, markNewsRead, TOURS_SEEN_KEY } from './helpCore.js'

function memStorage(init = {}) {
  const m = new Map(Object.entries(init))
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)) },
    removeItem: (k) => { m.delete(k) },
  }
}

const LIST = [
  { id: 'n-new', date: '2026-12-05' },
  { id: 'n-same', date: '2026-11-30' },
  { id: 'n-old', date: '2026-11-20' },
]

describe('novedades en el primer uso', () => {
  it('newsUpTo: lo publicado hasta ese día, inclusive', () => {
    expect(newsUpTo(LIST, '2026-11-30')).toEqual(['n-same', 'n-old'])
    expect(newsUpTo(LIST, new Date(2026, 10, 30, 23))).toEqual(['n-same', 'n-old'])
  })

  it('instalación nueva: lo anterior cuenta como leído y el contador queda en 0', () => {
    const storage = memStorage()
    const ids = seedNewsOnFirstUse({ storage, markRead: (x) => markNewsRead(x, storage), list: NEWS, today: '2026-11-30' })
    expect(ids.length).toBe(NEWS.length)
    expect(unreadCount(NEWS, readNewsRead(storage))).toBe(0)
    expect(storage.getItem(NEWS_SEEDED_KEY)).toBe('1')
  })

  it('una novedad publicada después de instalar sí cuenta', () => {
    const storage = memStorage()
    seedNewsOnFirstUse({ storage, markRead: (x) => markNewsRead(x, storage), list: LIST, today: '2026-11-30' })
    expect(unreadCount(LIST, readNewsRead(storage))).toBe(1)
  })

  it('una sola vez: la segunda llamada no marca nada', () => {
    const storage = memStorage()
    seedNewsOnFirstUse({ storage, markRead: (x) => markNewsRead(x, storage), list: LIST, today: '2026-11-30' })
    expect(seedNewsOnFirstUse({ storage, markRead: () => { throw new Error('no') }, list: LIST, today: '2026-12-31' })).toEqual([])
  })

  it('quien ya usaba la app conserva sus novedades sin leer (decisión del 26-nov)', () => {
    const storage = memStorage({ [TOURS_SEEN_KEY]: JSON.stringify(['dashboard']) })
    expect(seedNewsOnFirstUse({ storage, markRead: (x) => markNewsRead(x, storage), list: LIST, today: '2026-11-30' })).toEqual([])
    expect(unreadCount(LIST, readNewsRead(storage))).toBe(3)
    const storage2 = memStorage({ fos_release_seen: '1.0.7' })
    expect(seedNewsOnFirstUse({ storage: storage2, markRead: () => {}, list: LIST, today: '2026-11-30' })).toEqual([])
  })

  it('sin almacenamiento no falla', () => {
    expect(seedNewsOnFirstUse({ storage: null, markRead: () => {}, list: LIST })).toEqual([])
  })
})

describe('seedNewsOnFirstUse en una cuenta nueva (onboarding)', () => {
  it('marca lo publicado aunque el onboarding ya haya guardado fos_release_seen', () => {
    const store = new Map([['fos_release_seen', '1.0.8']])
    const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
    const marked = []
    const ids = seedNewsOnFirstUse({ storage, markRead: (x) => marked.push(...x), list: [{ id: 'a', date: '2026-11-01' }, { id: 'b', date: '2026-12-31' }], today: '2026-11-30', newAccount: true })
    expect(ids).toEqual(['a'])
    expect(marked).toEqual(['a'])
  })
})
