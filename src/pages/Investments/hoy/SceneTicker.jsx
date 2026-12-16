// src/pages/Investments/hoy/SceneTicker.jsx — el mercado dentro de la escena
// (15-dic-2026, pedido de Walter: "que la barra tome protagonismo, corriendo de
// forma vertical"). Una línea fina con un índice por vez (S&P 500, Dow, Nasdaq…)
// que sube y deja lugar al siguiente cada ROTATE_MS. Tocarla abre Mercado.
//
// - Mismos datos que la cinta de Mercado (d.market y d.sparks): no pide nada.
// - Solo describe el índice (valor y cambio de hoy), nunca qué hacer.
// - Da UNA vuelta por todos los índices y queda fijo en el primero (WCAG 2.2.2:
//   en el teléfono no hay cómo pausar sin salir de la pantalla). Vuelve a girar
//   cada vez que se entra a Resumen.
// - Se detiene con el puntero encima, con el foco, con la pestaña en segundo
//   plano y con "reducir movimiento" (también si se activa con la app abierta).
// - El lector de pantalla no oye la rotación: el botón dice todos los índices
//   y el retraso de la fuente de una vez; lo que se mueve va aria-hidden.
import { useEffect, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, ChevronRight, Minus } from 'lucide-react'
import Sparkline from '../../../components/charts/Sparkline.jsx'
import s from './hoy.module.css'

export const ROTATE_MS = 3200
const SLIDE_MS = 450

// Índice siguiente; con la copia del primero al final, el salto de vuelta es
// invisible (se pasa de la copia al original sin transición).
export function nextTick(i, n) {
  if (n <= 1) return 0
  return i >= n ? 1 : i + 1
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

export default function SceneTicker({ items, loading = false, label, aria, onOpen }) {
  const [i, setI] = useState(0)
  const [anim, setAnim] = useState(true)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [done, setDone] = useState(false)
  const still = useReducedMotion()
  const n = items?.length || 0

  useEffect(() => { setI(0); setDone(false) }, [n])

  // Avanza; al llegar a la copia del primero, vuelve al 0 sin animación.
  useEffect(() => {
    if (n <= 1 || hover || focus || still || done) return undefined
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      setAnim(true)
      setI(x => nextTick(x, n))
    }, ROTATE_MS)
    return () => clearInterval(id)
  }, [n, hover, focus, still, done])
  useEffect(() => {
    if (i !== n || n <= 1) return undefined
    // Vuelta completa: queda fijo en el primero.
    const id = setTimeout(() => { setAnim(false); setI(0); setDone(true) }, SLIDE_MS + 30)
    return () => clearTimeout(id)
  }, [i, n])

  if (loading) return <div className={`${s.tick} ${s.tickSkeleton}`} aria-hidden="true" />
  if (!n) return null
  const list = n > 1 ? [...items, items[0]] : items
  return (
    <button type="button" className={s.tick} onClick={onOpen} aria-label={aria}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onPointerCancel={() => setHover(false)}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}>
      {/* En el teléfono la etiqueta cede su lugar a un ícono: el nombre del
          índice no se corta (a 390 px "Petróleo (WTI)" quedaba en "P"). */}
      <span className={s.tickLabel} aria-hidden="true">{label}</span>
      <Activity size={16} aria-hidden="true" className={s.tickIc} />
      <span className={s.tickWindow} aria-hidden="true">
        <span className={s.tickTrack} data-anim={anim || undefined} style={{ transform: `translateY(calc(${-i} * var(--tick-h)))` }}>
          {list.map((it, k) => <Item key={`${it.sym}-${k}`} it={it} />)}
        </span>
      </span>
      <ChevronRight size={16} aria-hidden="true" className={s.tickChev} />
    </button>
  )
}
