// src/utils/goalDraft.js — una meta pedida desde otra pantalla (benchmark
// 18-dic-2026, Fase 1.5): "Todavía no invierto" en Inversiones lleva a Metas
// con el alta corta abierta y el nombre ya escrito ("Para empezar a
// invertir"). El monto lo elige la persona: nunca se propone uno.
// En memoria (se lee una sola vez, como investNav): no guarda nada en el
// dispositivo ni sobrevive a una recarga.
let queued = null

export function queueGoalDraft({ name = '' } = {}) {
  const n = String(name || '').trim().slice(0, 80)
  queued = n ? { name: n } : null
}

export function takeGoalDraft() {
  const d = queued
  queued = null
  return d
}
