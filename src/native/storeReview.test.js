import { describe, it, expect, vi } from 'vitest'
import { shouldAskReview, maybeAskStoreReview, STORE_REVIEW_KEY } from './storeReview.js'

function memStore() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}

describe('storeReview', () => {
  it('only promoters (9-10), only in the store app, only once', () => {
    expect(shouldAskReview({ score: 9, native: true, asked: false })).toBe(true)
    expect(shouldAskReview({ score: 10, native: true, asked: false })).toBe(true)
    expect(shouldAskReview({ score: 8, native: true, asked: false })).toBe(false)
    expect(shouldAskReview({ score: 10, native: false, asked: false })).toBe(false)
    expect(shouldAskReview({ score: 10, native: true, asked: true })).toBe(false)
    expect(shouldAskReview({ score: null, native: true, asked: false })).toBe(false)
  })

  it('asks the store dialog once and remembers it', async () => {
    const store = memStore(); const plugin = { requestReview: vi.fn().mockResolvedValue() }
    expect(await maybeAskStoreReview(10, { native: true, store, plugin })).toBe(true)
    expect(await maybeAskStoreReview(10, { native: true, store, plugin })).toBe(false)
    expect(plugin.requestReview).toHaveBeenCalledTimes(1)
    expect(store.getItem(STORE_REVIEW_KEY)).toBeTruthy()
  })

  it('without the native plugin (older app) it does nothing and never throws', async () => {
    const win = { Capacitor: { isPluginAvailable: () => false } }
    expect(await maybeAskStoreReview(10, { native: true, store: memStore(), win })).toBe(false)
    const bad = { requestReview: vi.fn().mockRejectedValue(new Error('x')) }
    expect(await maybeAskStoreReview(10, { native: true, store: memStore(), plugin: bad })).toBe(false)
  })
})
