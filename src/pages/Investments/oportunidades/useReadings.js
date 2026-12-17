// Lecturas de medias para Oportunidades: una historia diaria de 1 año por
// activo (investApi, caché en memoria de 5 min compartida con Resumen y la
// ficha), de a 4 en paralelo. En el demo, demoMarketApi: datos reales y, si
// una pieza no responde, la de ejemplo marcada (isSample). Nada se guarda en
// el dispositivo.
// Desde el 17-dic-2026 la historia sale de reglas/readingSource.js, la misma
// fuente que Resumen ("Tu plan de compras hoy"): en el demo, demoHoyApi (antes
// demoMarketApi, cuyo respaldo de ejemplo era otra serie y daba otra media).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isSample } from '../../../demo/demoMarketApi.js'
import { runLimited } from '../../../utils/investHoy.js'
import { readingApi, readingRows } from '../reglas/readingSource.js'
import { readingOf } from './signals.js'

export function useReadings({ demo = false, items = [] } = {}) {
  const api = readingApi(demo)
  const key = items.map(i => `${i.t}:${i.type || ''}`).join(',')
  const list = useMemo(() => items, [key]) // eslint-disable-line react-hooks/exhaustive-deps -- la clave resume la lista
  const [st, setSt] = useState({ key: '', phase: 'idle', readings: {}, sample: [] })
  const [retry, setRetry] = useState(0)
  const run = useRef(0)

  useEffect(() => {
    if (!list.length) { setSt({ key, phase: 'ready', readings: {}, sample: [] }); return undefined }
    const my = ++run.current
    setSt(s => ({ key, phase: 'loading', readings: s.key === key ? s.readings : {}, sample: [] }))
    runLimited(list.map(it => async () => {
      const rows = await readingRows(api, it)
      return rows
    }), 4, () => my === run.current).then(out => {
      if (my !== run.current) return
      const readings = {}
      const sample = []
      list.forEach((it, i) => {
        const rows = out[i]
        readings[it.t] = readingOf(rows, { crypto: it.type === 'Crypto' })
        if (rows && isSample(rows)) sample.push(it.t)
      })
      const failed = out.every(r => r == null)
      setSt({ key, phase: failed ? 'error' : 'ready', readings, sample })
    })
    const ref = run
    return () => { ref.current++ }
  }, [api, list, key, retry])

  const reload = useCallback(() => setRetry(n => n + 1), [])
  return { ...st, reload }
}
