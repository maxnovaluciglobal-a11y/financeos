// enablePush / refreshPushOnOpen: a qué RPC va la suscripción según la cuenta
// tenga licencia Pro o no (Starter web, migración 20261212140000).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.test')
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')

let pro = false
const markTrialFeatureUsed = vi.fn()
vi.mock('../utils/licenseValidator.js', () => ({ getLicenseKey: () => (pro ? 'FNOS-KEY' : ''), hasProEntitlement: () => pro }))
vi.mock('../utils/syncCrypto.js', () => ({ licenseKeyHash: async (k) => `h(${k})` }))
vi.mock('./authClient.js', () => ({ authClient: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } } }))
vi.mock('../utils/errorLog.js', () => ({ logClientError: vi.fn(), logRejection: () => () => {} }))
vi.mock('./proTrial.js', () => ({ markTrialFeatureUsed }))

const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'P'.repeat(87), auth: 'a'.repeat(22) } }
let calls = []
let replies = {}
const mem = new Map()

beforeEach(() => {
  pro = false; calls = []; replies = {}; mem.clear(); markTrialFeatureUsed.mockClear()
  globalThis.window = globalThis.window || {}
  globalThis.window.PushManager = function PushManager() {}
  const reg = { pushManager: { getSubscription: async () => ({ toJSON: () => SUB }), subscribe: async () => ({ toJSON: () => SUB }) } }
  Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { ready: Promise.resolve(reg) } }, configurable: true })
  globalThis.Notification = { permission: 'granted', requestPermission: async () => 'granted' }
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) }
  globalThis.sessionStorage = { getItem: () => null, setItem: () => {} }
  globalThis.fetch = vi.fn(async (url, init) => {
    const fn = String(url).split('/rpc/')[1]
    calls.push({ fn, body: JSON.parse(init.body) })
    return { ok: true, json: async () => replies[fn] ?? { ok: true } }
  })
})
afterEach(() => { delete globalThis.Notification })

const { enablePush, refreshPushOnOpen, pushServerReady } = await import('./push.js')

describe('enablePush', () => {
  it('Starter (sin licencia): guarda por cuenta y no exige licencia', async () => {
    expect(pushServerReady()).toBe(true)
    const r = await enablePush()
    expect(r).toEqual({ ok: true })
    expect(calls.map(c => c.fn)).toEqual(['save_account_push_subscription'])
    expect(calls[0].body).toEqual({ p_endpoint: SUB.endpoint, p_p256dh: SUB.keys.p256dh, p_auth: SUB.keys.auth })
    expect(mem.get('fnos_push_on')).toBe('1')
    await Promise.resolve()
    expect(markTrialFeatureUsed).not.toHaveBeenCalled()
  })

  it('Pro: guarda con la licencia (como antes) y marca el uso en la prueba', async () => {
    pro = true
    const r = await enablePush()
    expect(r).toEqual({ ok: true })
    expect(calls.map(c => c.fn)).toEqual(['save_push_subscription'])
    expect(calls[0].body.p_key).toBe('h(FNOS-KEY)')
    await vi.waitFor(() => expect(markTrialFeatureUsed).toHaveBeenCalledWith('push'))
  })

  it('licencia que el servidor ya no acepta (prueba vencida): cae a la cuenta', async () => {
    pro = true
    replies.save_push_subscription = { ok: false, error: 'invalid_license' }
    const r = await enablePush()
    expect(r).toEqual({ ok: true })
    expect(calls.map(c => c.fn)).toEqual(['save_push_subscription', 'save_account_push_subscription'])
  })

  it('otro error con licencia (endpoint inválido): no reintenta por cuenta', async () => {
    pro = true
    replies.save_push_subscription = { ok: false, error: 'bad_endpoint' }
    const r = await enablePush()
    expect(r).toEqual({ ok: false, error: 'bad_endpoint' })
    expect(calls.map(c => c.fn)).toEqual(['save_push_subscription'])
    expect(mem.get('fnos_push_on')).toBeUndefined()
  })

  it('error del servidor por cuenta: no queda activado', async () => {
    replies.save_account_push_subscription = { ok: false, error: 'no_session' }
    const r = await enablePush()
    expect(r).toEqual({ ok: false, error: 'no_session' })
    expect(mem.get('fnos_push_on')).toBeUndefined()
  })
})

describe('refreshPushOnOpen', () => {
  it('Starter con avisos activos: vuelve a guardar por cuenta al abrir', async () => {
    mem.set('fnos_push_on', '1')
    expect(await refreshPushOnOpen()).toBe('saved')
    expect(calls.map(c => c.fn)).toEqual(['save_account_push_subscription'])
  })
})
