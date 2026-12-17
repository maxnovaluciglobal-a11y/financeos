// src/components/ui/sheetStack.js — una sola hoja a la vista (revisión integral
// 17-dic-2026, sensación nativa). Cuando una hoja abre otra (la lista de un
// selector dentro de un formulario, "Más opciones"), la de abajo no queda
// asomando detrás con dos velos sumados: se aparta mientras la de arriba está
// abierta y vuelve cuando se cierra. El orden lo lleva esta pila; Sheet.jsx la
// lee con useSyncExternalStore.

let list = []
const subs = new Set()
const emit = () => subs.forEach(fn => fn())

export function pushSheet(token) {
  if (list.includes(token)) return
  list = [...list, token]
  emit()
}

export function removeSheet(token) {
  if (!list.includes(token)) return
  list = list.filter(t => t !== token)
  emit()
}

export function subscribeSheets(fn) {
  subs.add(fn)
  return () => subs.delete(fn)
}

export const sheetsSnapshot = () => list

// Lugar de una hoja en la pila: tapada (hay otra encima) y anidada (abrió
// sobre otra: su velo no se suma al de abajo). Pura.
export function sheetPlace(stack, token) {
  const i = stack.indexOf(token)
  return { covered: i >= 0 && i < stack.length - 1, nested: i > 0 }
}
