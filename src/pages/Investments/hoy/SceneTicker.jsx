// src/pages/Investments/hoy/SceneTicker.jsx — el mercado dentro de la escena
// (15-dic-2026, pedido de Walter: opción B, "cinta horizontal continua").
// Todos los índices (S&P 500, Dow, Nasdaq…) pasan de derecha a izquierda sin
// parar, como una cinta de bolsa. Tocarla abre Mercado.
//
// - Mismos datos que la cinta de Mercado (d.market y d.sparks): no pide nada.
// - Solo describe el índice (valor y cambio de hoy), nunca qué hacer.
// - WCAG 2.2.2: se mueve sin fin, así que tiene su propio botón de pausa
//   (44 px, fuera del botón que navega). La pausa se recuerda en el dispositivo.
//   También se frena con el puntero encima (solo mouse) o con el foco de
//   teclado en la línea. Con menos de MIN_RUN índices no corre (dejaría hueco).
// - Con "reducir movimiento" no corre: queda fijo el primer índice y no hay
//   botón de pausa (no hay nada que pausar).
// - El lector de pantalla no oye la cinta: el botón dice todos los índices y el
//   retraso de la fuente de una vez; lo que se mueve va aria-hidden.
import { useEffect, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, Minus, Pause, Play } from 'lucide-react'
import Sparkline from '../../../components/charts/Sparkline.jsx'
import s from './hoy.module.css'

// Segundos por índice: la velocidad se mantiene parecida con 3 o con 10.
export const SEC_PER_ITEM = 4
export const MIN_RUN = 4
export const PAUSE_KEY = 'fos_invest_ticker_paused'

export function tickerDuration(n) {
  return Math.max(1, n) * SEC_PER_ITEM
}

const RM = '(prefers-reduced-motion: reduce)'
function useReducedMotion() {
  const [rm, setRm] = useState(() => { try { return !!window.matchMedia?.(RM).matches } catch { return false } })
  useEffect(() => {
    let mq = null
    try { mq = window.matchMedia?.(RM) } catch { mq = null }
    if (!mq?.addEventListener) return undefined
    const on = (e) => setRm(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return rm
}

function readPaused() {
  try { return localStorage.getItem(PAUSE_KEY) === '1' } catch { return false }
}

function Item({ it }) {
  const Ic = it.dir === 'up' ? ArrowUp : it.dir === 'down' ? ArrowDown : Minus
  return (
    <span className={s.tickItem}>
      <span className={s.tickName}>{it.name}</span>
      <span className={s.tickValue}>{it.value}</span>
      <span className={s.tickPct}><Ic size={12} strokeWidth={2.4} aria-hidden="true" />{it.pct}</span>
      {it.spark && it.spark.length > 1 && <span className={s.tickSpark}><Sparkline values={it.spark} width={40} height={14} /></span>}
    </span>
  )
}

export default function SceneTicker({ items, loading = false, label, aria, onOpen, pauseLabel }) {
  const [paused, setPaused] = useState(readPaused)
  const still = useReducedMotion()
  const n = items?.length || 0

  if (loading) return <div className={`${s.tick} ${s.tickSkeleton}`} aria-hidden="true" />
  if (!n) return null
  const runs = n >= MIN_RUN && !still
  // Dos copias seguidas: al llegar a la mitad la cinta vuelve al inicio y el
  // corte no se ve (la segunda copia ocupa justo el lugar de la primera).
  const list = runs ? [...items, ...items] : items.slice(0, 1)
  const toggle = () => {
    const v = !paused
    setPaused(v)
    try { localStorage.setItem(PAUSE_KEY, v ? '1' : '0') } catch { /* sin almacenamiento: solo esta vez */ }
  }
  return (
    <div className={s.tick}>
      <button type="button" className={s.tickOpen} onClick={onOpen} aria-label={aria}>
        <span className={s.tickLabel} aria-hidden="true">{label}</span>
        <Activity size={16} aria-hidden="true" className={s.tickIc} />
        <span className={s.tickWindow} aria-hidden="true">
          <span className={s.tickTrack} data-run={runs || undefined} data-paused={(runs && paused) || undefined}
            style={runs ? { animationDuration: `${tickerDuration(n)}s` } : undefined}>
            {list.map((it, k) => <Item key={`${it.sym}-${k}`} it={it} />)}
          </span>
        </span>
      </button>
      {runs && (
        // Toggle WAI-ARIA: nombre fijo y el estado en aria-pressed.
        <button type="button" className={s.tickPause} onClick={toggle} aria-pressed={paused} aria-label={pauseLabel}>
          {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
        </button>
      )}
    </div>
  )
}
