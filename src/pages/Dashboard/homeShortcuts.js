// src/pages/Dashboard/homeShortcuts.js — el primer atajo del Inicio.
// F-30 (decisión de Walter, 18-dic-2026): era Presupuestos, que ya es pestaña
// de la barra; ahora es Deudas. Si Inversiones ocupa la pestaña de
// Presupuestos (decisión 10), el atajo vuelve a ser Presupuestos para que
// siga a un toque desde el Inicio.
import { Wallet, CreditCard } from 'lucide-react'

export function homePlanShortcut(budgetsTab, t, go) {
  return budgetsTab
    ? { key: 'debts', label: t('nav.debts'), Ic: CreditCard, run: () => go('debts') }
    : { key: 'bud', label: t('nav.budgets'), Ic: Wallet, run: () => go('budgets') }
}
