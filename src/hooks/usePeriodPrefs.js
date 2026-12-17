// src/hooks/usePeriodPrefs.js — preferencias del período (utils/period.js) como
// valor estable: cambia solo cuando la persona cambia "Mi mes" en Ajustes, así
// los useMemo que filtran por período se recalculan en ese momento.
import { useMemo } from 'react'
import { periodPrefs } from '../utils/period.js'

export function usePeriodPrefs(settings) {
  const mode = settings?.periodMode
  const day = settings?.periodStartDay
  return useMemo(() => periodPrefs({ periodMode: mode, periodStartDay: day }), [mode, day])
}
