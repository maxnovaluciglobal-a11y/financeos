import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { shouldAskReview, maybeAskStoreReview, STORE_REVIEW_KEY } from './storeReview.js'
import { reviewTrigger, REVIEW_DAYS, REVIEW_MOVEMENTS } from '../utils/storeReviewTrigger.js'

function memStore() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}
const DAY = 24 * 60 * 60 * 1000

describe('storeReview', () => {
  it('only in the store app, only once — never depends on a score', () => {
    expect(shouldAskReview({ native: true, asked: false })).toBe(true)
    expect(shouldAskReview({ native: false, asked: false })).toBe(false)
    expect(shouldAskReview({ native: true, asked: true })).toBe(false)
    expect(shouldAskReview.length).toBe(1)
  })

  it('asks the store dialog once and remembers it', async () => {
    const store = memStore(); const plugin = { requestReview: vi.fn().mockResolvedValue() }
    expect(await maybeAskStoreReview({ native: true, store, plugin })).toBe(true)
    expect(await maybeAskStoreReview({ native: true, store, plugin })).toBe(false)
    expect(plugin.requestReview).toHaveBeenCalledTimes(1)
    expect(store.getItem(STORE_REVIEW_KEY)).toBeTruthy()
  })

  it('without the native plugin (older app) it does nothing and never throws', async () => {
    const win = { Capacitor: { isPluginAvailable: () => false } }
    expect(await maybeAskStoreReview({ native: true, store: memStore(), win })).toBe(false)
    const bad = { requestReview: vi.fn().mockRejectedValue(new Error('x')) }
    expect(await maybeAskStoreReview({ native: true, store: memStore(), plugin: bad })).toBe(false)
  })
})

describe('review trigger by usage (C-11)', () => {
  const now = Date.UTC(2026, 11, 17)
  it(`day ${REVIEW_DAYS} or ${REVIEW_MOVEMENTS} movements, whichever comes first`, () => {
    expect(reviewTrigger({ useDays: 10, native: true, createdAt: now - 5 * DAY, movements: 3, now })).toBe(null)
    expect(reviewTrigger({ useDays: 10, native: true, createdAt: now - REVIEW_DAYS * DAY, movements: 3, now })).toBe('day20')
    expect(reviewTrigger({ useDays: 10, native: true, createdAt: new Date(now - DAY).toISOString(), movements: REVIEW_MOVEMENTS, now })).toBe('movements30')
  })
  it('never on the web, never twice', () => {
    expect(reviewTrigger({ useDays: 10, native: false, createdAt: now - 90 * DAY, movements: 99, now })).toBe(null)
    expect(reviewTrigger({ useDays: 10, native: true, asked: true, createdAt: now - 90 * DAY, movements: 99, now })).toBe(null)
  })
  it('NpsPrompt no longer gates the review on the NPS score', () => {
    const nps = readFileSync(join(import.meta.dirname, '..', 'components', 'NpsPrompt.jsx'), 'utf8')
    expect(nps).not.toMatch(/score\s*>=\s*9/)
    expect(nps).not.toMatch(/maybeAskStoreReview\(score/)
    expect(nps).toMatch(/reviewTrigger\(/)
    expect(nps).toMatch(/claimAutoSheet\('review'\)/)
  })
})
