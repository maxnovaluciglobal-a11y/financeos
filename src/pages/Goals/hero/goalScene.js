// src/pages/Goals/hero/goalScene.js — geometría y fondos de la meta. Sin React.
// `goal.bg` es opcional, como `icon`: sin él (o con un valor desconocido) la
// meta usa el horizonte. No necesita migración.
export const GOAL_COLORS = ['violet', 'purple', 'magenta', 'graphite']
export const goalBg = (goal) => (GOAL_COLORS.includes(goal?.bg) ? goal.bg : 'horizon')

export const goalPct = (goal) => {
  const target = Number(goal?.target) || 0
  return target > 0 ? Math.min(1, Math.max(0, (Number(goal?.saved) || 0) / target)) : 0
}

// Camino de la lupa: curva cuadrática en un lienzo de 390 × 600.
const CURVE = [[64, 344], [104, 190], [314, 190]]
export const PATH = `M${CURVE[0]}Q${CURVE[1]} ${CURVE[2]}`
export const END = CURVE[2]
export const pointAt = (p) => [0, 1].map((k) => (1 - p) ** 2 * CURVE[0][k] + 2 * (1 - p) * p * CURVE[1][k] + p * p * CURVE[2][k])

// Parte del largo ya recorrida (0 a 100), para que la línea termine justo en la lupa.
export function traveled(p) {
  let total = 0
  let done = 0
  let prev = pointAt(0)
  for (let k = 1; k <= 100; k++) {
    const next = pointAt(k / 100)
    const step = Math.hypot(next[0] - prev[0], next[1] - prev[1])
    total += step
    if (k / 100 <= p + 1e-9) done += step
    prev = next
  }
  return Math.round(done / total * 1000) / 10
}
