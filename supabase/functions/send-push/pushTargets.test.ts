import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { licenseTargetsRequest, MAX_SUBS_PER_LICENSE, pickPushTargets } from './pushTargets.ts'

describe('send-push: destinos por licencia', () => {
  it('pide los destinos a la RPC por licencia y cuenta (POST con el key_hash en el cuerpo)', () => {
    const r = licenseTargetsRequest('abc123')
    expect(r.path).toBe('rpc/push_targets_for_license')
    expect(r.init.method).toBe('POST')
    expect(JSON.parse(String(r.init.body))).toEqual({ p_key_hash: 'abc123' })
    // Un key_hash raro viaja en el cuerpo JSON, nunca en la URL.
    expect(licenseTargetsRequest('a&b=c').path).toBe('rpc/push_targets_for_license')
  })

  it('descarta endpoints fuera de la lista y deja 5 como mucho', () => {
    const subs = [
      { id: 'x', endpoint: 'https://attacker.example/hook' },
      { id: 'y', endpoint: 'http://fcm.googleapis.com/fcm/send/plain' },
      ...Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, endpoint: `https://fcm.googleapis.com/fcm/send/${i}` })),
    ]
    const out = pickPushTargets(subs)
    expect(out.map(s => s.id)).toEqual(['s0', 's1', 's2', 's3', 's4'])
    expect(out).toHaveLength(MAX_SUBS_PER_LICENSE)
    expect(pickPushTargets(null as unknown as [])).toEqual([])
  })

  it('index.ts usa el filtro y el tope (no lee push_subscriptions sin ellos)', () => {
    const src = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
    expect(src).toMatch(/licenseTargetsRequest\(lic\.key_hash\)/)
    expect(src).toMatch(/sbFetch\(target\.path, target\.init\)/)
    expect(src).not.toMatch(/push_subscriptions\?key_hash=/)
    expect(src).toMatch(/pickPushTargets\(/)
    expect(src).not.toMatch(/select=\*/)
  })
})
