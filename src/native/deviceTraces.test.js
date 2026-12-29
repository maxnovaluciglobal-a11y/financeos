// Al salir de la cuenta en la app de tienda no quedan avisos ni cifras.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const alerts = { getPending: vi.fn(), cancel: vi.fn(), schedule: vi.fn(), createChannel: vi.fn() }
const widget = { setWidgetSnapshot: vi.fn() }
vi.mock('@capacitor/core', () => ({ registerPlugin: (n) => (n === 'MoyiqNative' ? widget : alerts) }))
const signOut = vi.fn()
vi.mock('../core/authClient.js', () => ({ authClient: { auth: { signOut: (...a) => signOut(...a) } }, AUTH_ENABLED: true }))
let native = true
vi.mock('./platform.js', async (orig) => ({ ...(await orig()), isNativeApp: () => native }))

const { clearDeviceTraces, CLEAR_TIMEOUT_MS } = await import('./deviceTraces.js')
const { isLeaving, setLeaving } = await import('./leaving.js')
const { scheduleLocal } = await import('../core/localAlerts/native.js')
const { signOutAuth } = await import('../core/auth.js')

beforeEach(() => {
  native = true
  setLeaving(false)
  for (const f of [...Object.values(alerts), ...Object.values(widget), signOut]) f.mockReset().mockResolvedValue(undefined)
  alerts.getPending.mockResolvedValue({ notifications: [{ id: 1, extra: { src: 'moyiq-local' } }, { id: 2, extra: { src: 'otra' } }] })
  signOut.mockResolvedValue({ error: null })
  globalThis.Capacitor = { isPluginAvailable: () => true, isNativePlatform: () => true, getPlatform: () => 'ios' }
})
afterEach(() => { delete globalThis.Capacitor; vi.useRealTimers() })

describe('clearDeviceTraces', () => {
  it('cancela solo los avisos de moyiq y deja el widget sin cifras', async () => {
    await clearDeviceTraces()
    expect(alerts.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }] })
    const json = JSON.parse(widget.setWidgetSnapshot.mock.calls[0][0].json)
    expect(json).toMatchObject({ cleared: true, availableRaw: null, nextPayments: [] })
  })

  it('durante la salida nadie vuelve a programar avisos', async () => {
    await clearDeviceTraces()
    const r = await scheduleLocal([{ id: 9, at: Date.now() + 60_000, title: 'a', body: 'b', key: 'k' }])
    expect(r).toMatchObject({ ok: false, error: 'leaving' })
    expect(alerts.schedule).not.toHaveBeenCalled()
  })

  it('un plugin que no responde no traba la salida', async () => {
    vi.useFakeTimers()
    alerts.getPending.mockReturnValue(new Promise(() => {}))
    const done = clearDeviceTraces()
    await vi.advanceTimersByTimeAsync(CLEAR_TIMEOUT_MS)
    await expect(done).resolves.toBeUndefined()
  })
})

describe('signOutAuth', () => {
  it('limpia el teléfono antes de cerrar la sesión', async () => {
    signOut.mockImplementation(async () => { expect(alerts.cancel).toHaveBeenCalled(); return { error: null } })
    await signOutAuth()
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(isLeaving()).toBe(true)
  })

  it('si el cierre falla, los avisos y el widget vuelven a funcionar', async () => {
    signOut.mockResolvedValue({ error: new Error('red') })
    await signOutAuth()
    expect(isLeaving()).toBe(false)
  })

  it('en la web no toca nada', async () => {
    native = false
    await signOutAuth()
    expect(alerts.getPending).not.toHaveBeenCalled()
    expect(signOut).toHaveBeenCalled()
  })
})
