import { describe, it, expect, vi } from 'vitest'
import { shouldSend, eventRequest, trackEvent, readSent, EVENTS_KEY } from './productEvents.js'

function memStore() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }
}
const DAY = Date.parse('2026-12-12T15:00:00Z')
const okFetch = () => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) })
const base = { url: 'https://x.supabase.co/', anonKey: 'anon', getToken: async () => 'tok' }

describe('productEvents', () => {
  it('daily events once per UTC day, milestones once ever, unknown never', () => {
    expect(shouldSend('active', {}, DAY)).toBe(true)
    expect(shouldSend('active', { active: '2026-12-12' }, DAY)).toBe(false)
    expect(shouldSend('active', { active: '2026-12-11' }, DAY)).toBe(true)
    expect(shouldSend('first_tx', { first_tx: true }, DAY)).toBe(false)
    expect(shouldSend('first_tx', {}, DAY)).toBe(true)
    expect(shouldSend('amount_1000', {}, DAY)).toBe(false)
  })

  it('the request carries only the event name, never data', () => {
    const { url, init } = eventRequest({ url: 'https://x.supabase.co/', anonKey: 'a', token: 't', event: 'first_tx' })
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/track_event')
    expect(JSON.parse(init.body)).toEqual({ p_event: 'first_tx' })
    expect(init.headers.Authorization).toBe('Bearer t')
  })

  it('sends once and remembers it in fos_events', async () => {
    const store = memStore(); const f = okFetch()
    expect(await trackEvent('active', { ...base, store, fetchImpl: f, now: DAY })).toBe(true)
    expect(await trackEvent('active', { ...base, store, fetchImpl: f, now: DAY })).toBe(false)
    expect(f).toHaveBeenCalledTimes(1)
    expect(readSent(store)).toEqual({ active: '2026-12-12' })
    expect(store.map.has(EVENTS_KEY)).toBe(true)
  })

  it('does not mark a failed send (retries next time) and never throws', async () => {
    const store = memStore()
    expect(await trackEvent('first_tx', { ...base, store, fetchImpl: vi.fn().mockRejectedValue(new Error('net')), now: DAY })).toBe(false)
    expect(await trackEvent('first_tx', { ...base, store, fetchImpl: vi.fn().mockResolvedValue({ ok: false }), now: DAY })).toBe(false)
    expect(readSent(store)).toEqual({})
    expect(await trackEvent('first_tx', { ...base, store, fetchImpl: okFetch(), now: DAY })).toBe(true)
  })

  it('demo, no session or no config send nothing', async () => {
    const f = okFetch()
    expect(await trackEvent('active', { ...base, isDemo: true, store: memStore(), fetchImpl: f })).toBe(false)
    expect(await trackEvent('active', { ...base, getToken: async () => null, store: memStore(), fetchImpl: f })).toBe(false)
    expect(await trackEvent('active', { ...base, url: '', store: memStore(), fetchImpl: f })).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
})
