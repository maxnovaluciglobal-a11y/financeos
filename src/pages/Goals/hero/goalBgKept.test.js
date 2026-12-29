// El fondo elegido no se pierde al apartar ni al deshacer.
import { describe, it, expect } from 'vitest'
import { goalWithSetAside, goalWithoutSetAside } from '../../../utils/setAsideGoal.js'
import { applyContribution } from '../goalFlow.js'

describe('goal.bg se conserva', () => {
  const goal = { id: 'g', name: 'Viaje', target: 100, saved: 10, bg: 'magenta' }
  it('al apartar y al deshacer', () => {
    expect(applyContribution(goal, 5).goal.bg).toBe('magenta')
    const next = goalWithSetAside(goal, { ref: 'r', amount: 5, date: '2026-12-29' })
    expect(next.bg).toBe('magenta')
    expect(goalWithoutSetAside(next, { id: 'r' }).bg).toBe('magenta')
  })
})
