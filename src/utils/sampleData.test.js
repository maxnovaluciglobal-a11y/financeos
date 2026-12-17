// C-13 / C-14: los datos de ejemplo se marcan y se pueden quitar sin tocar lo real.
import { describe, it, expect } from 'vitest'
import { buildSeed } from './index.js'
import { tagSample, isSample, withoutSampleFlag, sampleIdsByStore, countSample, SAMPLE_STORES } from './sampleData.js'

describe('datos de ejemplo marcados', () => {
  const seed = tagSample(buildSeed(new Date(2026, 11, 17)))

  it('marca cada registro del seed', () => {
    for (const store of SAMPLE_STORES) {
      expect(seed[store].length, store).toBeGreaterThan(0)
      expect(seed[store].every(isSample), store).toBe(true)
    }
  })

  it('no cambia el seed original', () => {
    const raw = buildSeed(new Date(2026, 11, 17))
    tagSample(raw)
    expect(raw.expenses.some(isSample)).toBe(false)
  })

  it('cuenta y lista solo lo de ejemplo, nunca lo real', () => {
    const real = { id: 'real-1', amount: 100, date: '2026-12-01' }
    const data = { ...seed, expenses: [...seed.expenses, real], incomes: [...seed.incomes, { id: 'real-2' }] }
    const ids = sampleIdsByStore(data)
    expect(ids.expenses).not.toContain('real-1')
    expect(ids.incomes).not.toContain('real-2')
    expect(countSample(data)).toBe(SAMPLE_STORES.reduce((n, s) => n + seed[s].length, 0))
  })

  it('sin datos de ejemplo no hay nada que quitar', () => {
    expect(countSample({ expenses: [{ id: 'a' }], incomes: [] })).toBe(0)
    expect(sampleIdsByStore({})).toEqual({})
    expect(countSample(null)).toBe(0)
  })

  it('un registro editado deja de ser de ejemplo', () => {
    const edited = withoutSampleFlag({ ...seed.expenses[0], amount: 1 })
    expect(isSample(edited)).toBe(false)
    expect('sample' in edited).toBe(false)
    const real = { id: 'x' }
    expect(withoutSampleFlag(real)).toBe(real)
  })
})
