import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { COMEBACK_TEXT, comebackPayload, groupByAccount, runFailed, runLifecyclePush, SEND_BUDGET_MS, STEP, type DueRow } from './lifecyclePushLogic.ts'

const CONFIG = { supabaseUrl: 'https://x.supabase.test', serviceRole: 'sr' }
const row = (user: string, sub: string, lang: string | null = 'es'): DueRow =>
  ({ user_id: user, lang, step: STEP, sub_id: sub, endpoint: `https://fcm.googleapis.com/fcm/send/${sub}`, p256dh: 'p', auth: 'a' })

// fetch falso para las RPC: devuelve `due` y registra las llamadas.
function fakeRpc(due: DueRow[], { claimed = new Set<string>() } = {}) {
  const calls: { fn: string; body: Record<string, unknown> }[] = []
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    const fn = url.split('/rpc/')[1]
    const body = JSON.parse(String(init.body))
    calls.push({ fn, body })
    let out: unknown = null
    if (fn === 'lifecycle_pushes_due') out = due
    if (fn === 'lifecycle_push_claim') out = claimed.has(body.p_user_id) ? null : `claim-${body.p_user_id}`
    return new Response(JSON.stringify(out), { status: 200 })
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}
const status = (map: Record<string, number>) =>
  vi.fn(async (sub: { endpoint: string }) => new Response(null, { status: map[sub.endpoint.split('/').pop()!] ?? 201 }))

describe('send-lifecycle-push', () => {
  it('texto neutro en 4 idiomas: sin montos, sin exclamaciones, sin voseo, Sie en alemán', () => {
    for (const t of Object.values(COMEBACK_TEXT)) {
      expect(t).not.toMatch(/[!¡$€%]|\d/)
      expect(t.length).toBeLessThan(120)
    }
    expect(COMEBACK_TEXT.es).not.toMatch(/\b(abrís|tenés|podés|querés)\b/)
    expect(COMEBACK_TEXT.de).toMatch(/\bSie\b/)
    expect(COMEBACK_TEXT.de).not.toMatch(/\b(du|dich|dein)\b/i)
  })

  it('el service worker muestra el mismo texto en el idioma del navegador', () => {
    const SRC = readFileSync(new URL('../../../public/push-sw.js', import.meta.url), 'utf8')
    const run = (language: string, payload: unknown) => {
      const listeners: Record<string, (e: unknown) => void> = {}
      let shown: { title: string; body: string } | null = null
      const self = {
        navigator: { language },
        addEventListener: (n: string, f: (e: unknown) => void) => { listeners[n] = f },
        registration: { showNotification: (title: string, o: { body: string }) => { shown = { title, ...o } } },
        clients: {},
      }
      new Function('self', SRC)(self)
      listeners.push({ data: { json: () => payload }, waitUntil: () => {} })
      return shown as unknown as { title: string; body: string }
    }
    for (const [lang, browser] of [['es', 'es-CL'], ['en', 'en-US'], ['pt', 'pt-BR'], ['de', 'de-DE']] as const) {
      expect(run(browser, comebackPayload('es')).body).toBe(COMEBACK_TEXT[lang])
    }
  })

  it('payload: respaldo en el idioma de la cuenta, español si no hay', () => {
    expect(comebackPayload('pt-BR')).toEqual({ title: 'moyiq', body: COMEBACK_TEXT.pt, i18n: { key: 'comeback' }, url: '/app/', tag: 'comeback' })
    expect(comebackPayload(null).body).toBe(COMEBACK_TEXT.es)
    expect(comebackPayload('fr').body).toBe(COMEBACK_TEXT.es)
  })

  it('agrupa por cuenta y descarta filas sin cuenta, sin endpoint o de otro paso', () => {
    const g = groupByAccount([row('u1', 's1'), row('u2', 's2'), row('u1', 's3'), { ...row('u3', 's4'), step: 'otro' }, { ...row('', 's5') }])
    expect([...g.keys()]).toEqual(['u1', 'u2'])
    expect(g.get('u1')!.map(r => r.sub_id)).toEqual(['s1', 's3'])
  })

  it('reclama, manda a cada dispositivo y registra ok y gone', async () => {
    const { calls, fetchImpl } = fakeRpc([row('u1', 's1', 'de'), row('u1', 's2', 'de'), row('u2', 's3')])
    const sendPush = status({ s2: 410 })
    const r = await runLifecyclePush(CONFIG, { sendPush, fetchImpl, now: Date.UTC(2026, 11, 30) })
    expect(r).toMatchObject({ accounts: 2, devices: 3, sent: 2, delivered: 2, gone: 1, failed: 0, undelivered: 0, skipped: 0 })
    expect(sendPush.mock.calls[0][1]).toMatchObject({ body: COMEBACK_TEXT.de, i18n: { key: 'comeback' } })
    expect(calls.filter(c => c.fn === 'lifecycle_push_claim').map(c => c.body)).toEqual([
      { p_user_id: 'u1', p_step: STEP }, { p_user_id: 'u2', p_step: STEP },
    ])
    const rec = calls.find(c => c.fn === 'push_subscriptions_record')!.body
    expect(rec).toMatchObject({ p_ok: ['s1', 's3'], p_failed: [], p_gone: ['s2'] })
    expect(calls.some(c => c.fn === 'lifecycle_push_release')).toBe(false)
    expect(runFailed(r)).toBe(false)
  })

  it('si no llega a ningún dispositivo, suelta el reclamo (se reintenta mañana)', async () => {
    const { calls, fetchImpl } = fakeRpc([row('u1', 's1'), row('u1', 's2')])
    const sendPush = vi.fn(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith('s1')) throw new Error('timeout')
      return new Response(null, { status: 500 })
    })
    const r = await runLifecyclePush(CONFIG, { sendPush, fetchImpl })
    expect(r).toMatchObject({ sent: 0, undelivered: 1, failed: 2, delivered: 0 })
    expect(calls.filter(c => c.fn === 'lifecycle_push_release').map(c => c.body)).toEqual([{ p_user_id: 'u1', p_step: STEP }])
    // Sin ok ni gone no hay nada que registrar; un 5xx no suma fallos a la suscripción.
    expect(calls.some(c => c.fn === 'push_subscriptions_record')).toBe(false)
    expect(runFailed(r)).toBe(true)
  })

  it('no manda a una cuenta que otro proceso ya reclamó', async () => {
    const { fetchImpl } = fakeRpc([row('u1', 's1'), row('u2', 's2')], { claimed: new Set(['u1']) })
    const sendPush = status({})
    const r = await runLifecyclePush(CONFIG, { sendPush, fetchImpl })
    expect(r).toMatchObject({ skipped: 1, sent: 1 })
    expect(sendPush).toHaveBeenCalledTimes(1)
  })

  it('dry_run: cuenta sin reclamar ni mandar', async () => {
    const { calls, fetchImpl } = fakeRpc([row('u1', 's1'), row('u1', 's2'), row('u2', 's3')])
    const sendPush = status({})
    const r = await runLifecyclePush(CONFIG, { sendPush, fetchImpl, dryRun: true })
    expect(r).toMatchObject({ accounts: 2, devices: 3, dryRun: true, sent: 0 })
    expect(calls.map(c => c.fn)).toEqual(['lifecycle_pushes_due'])
    expect(sendPush).not.toHaveBeenCalled()
  })

  it('sin tiempo, deja el resto para mañana sin reclamarlo', async () => {
    const { calls, fetchImpl } = fakeRpc([row('u1', 's1'), row('u2', 's2'), row('u3', 's3')])
    let t = 0
    const clock = () => t
    const sendPush = vi.fn(async () => { t += SEND_BUDGET_MS + 1; return new Response(null, { status: 201 }) })
    const r = await runLifecyclePush(CONFIG, { sendPush, fetchImpl, clock })
    expect(r).toMatchObject({ sent: 1, deferred: 2 })
    expect(calls.filter(c => c.fn === 'lifecycle_push_claim')).toHaveLength(1)
  })

  it('un error de la base corta la corrida (500 en index.ts)', async () => {
    const fetchImpl = vi.fn(async () => new Response('x', { status: 503 })) as unknown as typeof fetch
    await expect(runLifecyclePush(CONFIG, { sendPush: status({}), fetchImpl })).rejects.toThrow('rpc_lifecycle_pushes_due_503')
  })

  it('index.ts exige x-cron-secret y envuelve con withErrorReporting', () => {
    const src = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
    expect(src).toMatch(/secretEquals\(req\.headers\.get\("x-cron-secret"\)/)
    expect(src).toMatch(/withErrorReporting\("send-lifecycle-push"/)
  })
})
