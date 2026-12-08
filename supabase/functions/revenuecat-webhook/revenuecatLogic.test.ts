// Webhook de RevenueCat: mapeo de eventos de la App Store a licencias Pro
// (mismas RPC que stripe-webhook), con fetch mockeado.
import { describe, it, expect, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import {
  isAuthorized, accountIdOf, subscriptionRef, licenseKeyFor, expiresIso, isRefund, hasEntitlement,
  handleRevenueCatEvent, type RcConfig,
} from './revenuecatLogic.ts'

const UID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const UID2 = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const FUTURE = Date.now() + 30 * 86400_000

type Call = { url: string; method: string; body: any }

function mockFetch({ existing = null as null | { status: string }, failRpc = '' } = {}) {
  const calls: Call[] = []
  const impl = vi.fn(async (url: string, init: any = {}) => {
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, method: init.method || 'GET', body })
    if (url.includes('/rest/v1/licenses?')) return new Response(JSON.stringify(existing ? [existing] : []), { status: 200 })
    if (url.includes('/auth/v1/admin/users/')) return new Response(JSON.stringify({ email: 'Ana@Example.com ' }), { status: 200 })
    const name = url.split('/rpc/')[1]
    if (name && name === failRpc) return new Response('boom', { status: 500 })
    if (name === 'attach_license_to_account') return new Response(JSON.stringify({ ok: true }), { status: 200 })
    if (name === 'revoke_license_by_subscription') return new Response(JSON.stringify({ revoked: 1 }), { status: 200 })
    return new Response('null', { status: 200 })
  })
  return { impl, calls, rpcs: () => calls.filter(c => c.url.includes('/rpc/')).map(c => [c.url.split('/rpc/')[1], c.body]) }
}

const cfg = (fetchImpl: any, extra: Partial<RcConfig> = {}): RcConfig => ({
  supabaseUrl: 'https://proj.supabase.co', serviceRole: 'srv', licenseSecret: 'lic-secret',
  entitlementId: 'pro', allowSandbox: true, fetchImpl, ...extra,
})

const ev = (over: Record<string, unknown> = {}) => ({
  event: {
    type: 'INITIAL_PURCHASE', app_user_id: UID, original_app_user_id: UID, aliases: [UID],
    entitlement_ids: ['pro'], original_transaction_id: '2000000123', transaction_id: '2000000999',
    expiration_at_ms: FUTURE, environment: 'PRODUCTION', store: 'APP_STORE', ...over,
  },
})

describe('autorización y mapeo básico', () => {
  it('acepta el valor configurado con o sin Bearer y rechaza el resto', () => {
    expect(isAuthorized('s3cret', 's3cret')).toBe(true)
    expect(isAuthorized('Bearer s3cret', 's3cret')).toBe(true)
    expect(isAuthorized('Bearer otro', 's3cret')).toBe(false)
    expect(isAuthorized(null, 's3cret')).toBe(false)
    expect(isAuthorized('s3cret', '')).toBe(false)
  })
  it('la cuenta es el primer UUID (los $RCAnonymousID no cuentan)', () => {
    expect(accountIdOf({ app_user_id: '$RCAnonymousID:abc', aliases: ['$RCAnonymousID:abc', UID.toUpperCase()] })).toBe(UID)
    expect(accountIdOf({ app_user_id: '$RCAnonymousID:abc' })).toBe(null)
  })
  it('clave determinista = HMAC-SHA256(secreto, ref) en hex', async () => {
    const ref = subscriptionRef(UID, '2000000123')
    expect(ref).toBe(`rc:${UID}:2000000123`)
    const k = await licenseKeyFor(ref, 'lic-secret')
    expect(k).toBe(createHmac('sha256', 'lic-secret').update(ref).digest('hex'))
    expect(await licenseKeyFor(ref, 'lic-secret')).toBe(k)
    expect(await licenseKeyFor(subscriptionRef(UID2, '2000000123'), 'lic-secret')).not.toBe(k)
  })
  it('vencimiento, reembolso y entitlement', () => {
    expect(expiresIso({ expiration_at_ms: 0 })).toBe(null)
    expect(expiresIso({ expiration_at_ms: 1767225600000 })).toBe('2026-01-01T00:00:00.000Z')
    expect(isRefund({ type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' })).toBe(true)
    expect(isRefund({ type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE' })).toBe(false)
    expect(hasEntitlement({ entitlement_id: 'pro' }, 'pro')).toBe(true)
    expect(hasEntitlement({ entitlement_ids: ['other'] }, 'pro')).toBe(false)
  })
})

describe('handleRevenueCatEvent', () => {
  it('compra inicial: emite la licencia con la ref rc: y la ata a la cuenta', async () => {
    const m = mockFetch()
    const r = await handleRevenueCatEvent(ev(), cfg(m.impl))
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ action: 'issued', attach: 'ok', ref: `rc:${UID}:2000000123` })
    const [[n1, issue], [n2, attach]] = m.rpcs()
    expect(n1).toBe('issue_license')
    expect(issue).toMatchObject({ p_plan: 'pro', p_email: 'ana@example.com', p_subscription: `rc:${UID}:2000000123`, p_session: null, p_payment_intent: null })
    expect(issue.p_expires_at).toBe(new Date(FUTURE).toISOString())
    expect(issue.p_key).toMatch(/^[0-9a-f]{64}$/)
    expect(n2).toBe('attach_license_to_account')
    expect(attach).toEqual({ p_user_id: UID, p_key: issue.p_key })
  })
  it('renovación: extiende la misma licencia y la vuelve a atar', async () => {
    const m = mockFetch({ existing: { status: 'active' } })
    const r = await handleRevenueCatEvent(ev({ type: 'RENEWAL' }), cfg(m.impl))
    expect(r.body.action).toBe('extended')
    expect(m.rpcs().map(x => x[0])).toEqual(['extend_license_expiry', 'attach_license_to_account'])
    expect(m.rpcs()[0][1]).toEqual({ p_subscription: `rc:${UID}:2000000123`, p_expires_at: new Date(FUTURE).toISOString() })
  })
  it('una licencia revocada (reembolso) no se reactiva sola', async () => {
    const m = mockFetch({ existing: { status: 'revoked' } })
    const r = await handleRevenueCatEvent(ev({ type: 'RENEWAL' }), cfg(m.impl))
    expect(r.body.action).toBe('skipped_revoked')
    expect(m.rpcs()).toEqual([])
  })
  it('reembolso de Apple: revoca por la ref', async () => {
    const m = mockFetch()
    const r = await handleRevenueCatEvent(ev({ type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' }), cfg(m.impl))
    expect(r.body).toMatchObject({ action: 'revoked', revoked: 1 })
    expect(m.rpcs()).toEqual([['revoke_license_by_subscription', { p_subscription_id: `rc:${UID}:2000000123` }]])
  })
  it('cancelar, vencer o problema de cobro: nada (vence solo en expires_at)', async () => {
    for (const type of ['CANCELLATION', 'EXPIRATION', 'BILLING_ISSUE', 'TEST']) {
      const m = mockFetch()
      const r = await handleRevenueCatEvent(ev({ type, cancel_reason: 'UNSUBSCRIBE' }), cfg(m.impl))
      expect(r).toEqual({ status: 200, body: { received: true, type, action: 'none' } })
      expect(m.calls).toEqual([])
    }
  })
  it('ignora sandbox si no se permite, otras tiendas, otro entitlement y eventos sin cuenta', async () => {
    const m = mockFetch()
    expect((await handleRevenueCatEvent(ev({ environment: 'SANDBOX' }), cfg(m.impl, { allowSandbox: false }))).body.ignored).toBe('sandbox')
    expect((await handleRevenueCatEvent(ev({ store: 'PLAY_STORE' }), cfg(m.impl))).body.ignored).toBe('other_store')
    expect((await handleRevenueCatEvent(ev({ entitlement_ids: ['otro'] }), cfg(m.impl))).body.ignored).toBe('other_entitlement')
    expect((await handleRevenueCatEvent(ev({ app_user_id: '$RCAnonymousID:x', original_app_user_id: '$RCAnonymousID:x', aliases: [] }), cfg(m.impl))).body.ignored).toBe('no_account_id')
    expect((await handleRevenueCatEvent(ev({ expiration_at_ms: null }), cfg(m.impl))).body.ignored).toBe('missing_transaction_or_expiry')
    expect((await handleRevenueCatEvent({}, cfg(m.impl))).body.ignored).toBe('no_event')
    expect(m.calls).toEqual([])
  })
  it('sandbox permitido por defecto (revisión de Apple y TestFlight)', async () => {
    const m = mockFetch()
    expect((await handleRevenueCatEvent(ev({ environment: 'SANDBOX' }), cfg(m.impl))).body.action).toBe('issued')
  })
  it('transferencia: revoca en el origen y emite en el destino', async () => {
    const m = mockFetch()
    const r = await handleRevenueCatEvent(ev({ type: 'TRANSFER', transferred_from: [UID, '$RCAnonymousID:z'], transferred_to: [UID2] }), cfg(m.impl))
    expect(r.status).toBe(200)
    expect(m.rpcs().map(x => x[0])).toEqual(['revoke_license_by_subscription', 'issue_license', 'attach_license_to_account'])
    expect(m.rpcs()[0][1]).toEqual({ p_subscription_id: `rc:${UID}:2000000123` })
    expect(m.rpcs()[1][1].p_subscription).toBe(`rc:${UID2}:2000000123`)
  })
  it('si falla Supabase responde 500 para que RevenueCat reintente', async () => {
    const m = mockFetch({ failRpc: 'issue_license' })
    expect(await handleRevenueCatEvent(ev(), cfg(m.impl))).toEqual({ status: 500, body: { error: 'supabase_failed' } })
  })
})
