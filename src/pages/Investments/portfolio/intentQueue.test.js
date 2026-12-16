// Lo que Resumen pide abrir en Portafolio se lee una sola vez y solo acepta
// las acciones conocidas.
import { describe, it, expect } from 'vitest'
import { queuePortIntent, takePortIntent } from './intentQueue.js'

describe('intentQueue', () => {
  it('una vez, y nada desconocido', () => {
    queuePortIntent('deposit')
    expect(takePortIntent()).toBe('deposit')
    expect(takePortIntent()).toBeNull()
    queuePortIntent('borrar-todo')
    expect(takePortIntent()).toBeNull()
  })
  it('Operación abre "Registrar operación" y los enlaces "Ver…" eligen la sub-pestaña', () => {
    for (const k of ['trade', 'posiciones', 'movimientos', 'dividendos']) {
      queuePortIntent(k)
      expect(takePortIntent()).toBe(k)
    }
  })
})
