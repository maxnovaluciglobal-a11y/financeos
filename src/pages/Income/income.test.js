// F-13 (decisión de Walter, 18-dic-2026): Ingresos = Movimientos filtrado a
// ingresos + resumen Fijo/Variable; se registra solo desde el "+" › Ingreso.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { moreSections } from '../../components/layout/navConfig.js'

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const income = src('./index.jsx')
const qa = src('../../components/QuickAddForm.jsx')

describe('Ingresos sin formulario propio (F-13)', () => {
  it('sin formulario incrustado, sin "Limpiar" ni "Pegar mensaje del banco"', () => {
    for (const gone of ["t('income.form.clear')", "t('income.paste.btn')", 'parseTransactionText', "t('income.form.source')", 'addIncome']) {
      expect(income, gone).not.toContain(gone)
    }
  })
  it('registrar abre el "+" con Ingreso elegido, también desde el vacío', () => {
    expect(income.match(/openQuickAdd\('income'\)/g)?.length).toBeGreaterThanOrEqual(2)
  })
  it('conserva el resumen Fijo / Variable, la lista con editar y borrar, y "Ver en Movimientos"', () => {
    for (const k of ["t('income.kpi.fixed')", "t('income.kpi.variable')", 'saveEdit', 'deleteWithUndo', "sessionStorage.setItem('fos_mov_filter', 'income')"]) expect(income, k).toContain(k)
  })
  it('lo que tenía su formulario vive en el "+": pegar mensaje, nota, inversión y propiedad', () => {
    for (const k of ["t('qa.pasteCta')", "t('income.form.notes')", "t('income.form.invCheck')", '<PropertySelect', '...(inv ? { inv: true } : {})', '...(project ? { project } : {})']) expect(qa, k).toContain(k)
  })
  it('Ingresos ya no es fila de Más', () => {
    for (const cc of ['CL', 'AR', 'MX', 'US']) expect(moreSections(cc, {}).flatMap(g => g.items.map(i => i.id)), cc).not.toContain('income')
  })
})
