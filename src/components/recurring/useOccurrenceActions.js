// src/components/recurring/useOccurrenceActions.js — confirmar / omitir
// ocurrencias desde cualquier pantalla (hoja del mes, página Fijos, Movimientos),
// con un mensaje para la región aria-live de quien lo use.
import { useState, useCallback } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { monthOf } from '../../utils/recurring.js'
import { localDateStr } from '../../utils/index.js'

export function useOccurrenceActions() {
  const ctx = useApp()
  const { t } = useT()
  const [live, setLive] = useState('')

  // "Pagado" en un toque (decisión 4 de Walter, 18-dic-2026): registra el gasto
  // con el monto, la categoría y el medio de pago del fijo, con fecha de HOY
  // (también si venció antes), marca esa ocurrencia como pagada y ofrece
  // "Deshacer" en el aviso. Los fijos nunca se registran solos por esto.
  // Una ocurrencia de un mes ya pasado se registra en su fecha (se está
  // poniendo al día, no pagando hoy).
  const markPaid = useCallback(async (occ) => {
    const rule = occ.rule
    const paidToday = monthOf(occ.date) >= monthOf(localDateStr())
    const prevDebt = rule.source === 'debt' && rule.sourceId ? (ctx.debts || []).concat(ctx.receivables || []).find(d => d?.id === rule.sourceId) : null
    const res = await ctx.confirmOccurrences?.([{ rule, date: occ.date, paidToday }])
    const name = rule.description || ''
    setLive(t('rec.live.paid', { name }))
    if (res?.records?.length && ctx.undoConfirmations) {
      ctx.showToast?.(t('rec.toast.paid', { name }), 'ok', {
        label: t('common.undo'),
        onAction: async () => {
          await ctx.undoConfirmations(res, prevDebt ? [prevDebt] : [])
          setLive(t('rec.live.unpaid', { name }))
        },
      })
    }
    return res
  }, [ctx, t])

  const confirm = useCallback(async (occ, { amount, fromNow } = {}) => {
    // Un toque sobre un fijo de GASTO = "Pagado" (con Deshacer).
    if (amount == null && !fromNow && occ?.kind === 'expense') return markPaid(occ)
    let rule = occ.rule
    // "Desde ahora": el monto nuevo queda en el historial de la regla a partir
    // del mes de esta ocurrencia; sin la casilla es "solo este mes".
    if (fromNow && amount > 0) rule = (await ctx.setRuleAmountFrom?.(rule, monthOf(occ.date), amount)) || rule
    await ctx.confirmOccurrences?.([{ rule, date: occ.date, amount }])
    setLive(t('rec.live.confirmed', { name: rule.description }))
  }, [ctx, t, markPaid])

  const confirmMany = useCallback(async (occs) => {
    if (!occs?.length) return
    await ctx.confirmOccurrences?.(occs.map(o => ({ rule: o.rule, date: o.date })))
    setLive(t(occs.length === 1 ? 'rec.live.allOne' : 'rec.live.all', { n: occs.length }))
  }, [ctx, t])

  const skip = useCallback(async (occ) => {
    await ctx.skipOccurrence?.(occ.rule, occ.date, true)
    setLive(t('rec.live.skipped', { name: occ.rule.description }))
  }, [ctx, t])

  const unskip = useCallback(async (occ) => {
    await ctx.skipOccurrence?.(occ.rule, occ.date, false)
    setLive(t('rec.live.unskipped', { name: occ.rule.description }))
  }, [ctx, t])

  return { confirm, markPaid, confirmMany, skip, unskip, live }
}
