// Revisión previa al lanzamiento (fuente): el pedido automático de avisos
// locales sale al crear el primer pago fijo (0.3, 18-dic-2026; antes, al guardar
// desde el Registro rápido), no al abrir; y el foco de las hojas anidadas no se
// pierde en cada guardado.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = (p) => readFileSync(join(import.meta.dirname, '..', '..', p), 'utf8')

describe('pedido automático de avisos locales', () => {
  it('Host lo evalúa con el evento del primer pago fijo y no encima de otra hoja', () => {
    const host = src('core/localAlerts/Host.jsx')
    expect(host).toMatch(/addEventListener\(FIRST_FIXED_EVENT/)
    expect(host).not.toMatch(/addEventListener\(QUICKADD_SAVED_EVENT/)
    expect(host).toMatch(/aria-modal="true"/)
    // Solo el "Ahora no" del pedido automático pospone.
    expect(host).toMatch(/wasAuto && r\?\.error === 'dismissed'/)
    const shell = src('components/layout/Shell.jsx')
    expect(shell).toMatch(/dispatchEvent\(new Event\(FIRST_FIXED_EVENT\)\)/)
    // El Registro rápido ya no dispara el pedido de avisos.
    expect(shell).not.toMatch(/onSaved=\{\(\) => \{ setPushCheck/)
  })
})

describe('foco en diálogos', () => {
  it('useDialogA11y no depende de onClose (un onClose nuevo no devuelve el foco al disparador)', () => {
    const hook = src('hooks/useDialogA11y.js')
    expect(hook).toMatch(/closeRef\.current\?\.\(\); return/)
    expect(hook).toMatch(/\}, \[open, containerRef, focusRef\]\)/)
  })
  it('sin regiones en vivo duplicadas: el toast es el único aviso', () => {
    for (const f of ['components/categories/CategoryManager.jsx', 'components/categories/Proposals.jsx', 'components/plan/PlanChecklist.jsx']) {
      expect(src(f), f).not.toMatch(/aria-live/)
    }
  })
})
