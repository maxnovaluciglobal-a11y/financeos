// Etiqueta del origen de una regla de Pagos fijos. Una regla manual de ingreso
// (sueldo, clases) dice "Ingreso fijo", no "Pago fijo" (Walter, 30-nov-2026:
// la sección se llama Pagos fijos, pero un ingreso no es un pago).
export function sourceKey(source, isIncome = false) {
  const s = source || 'manual'
  return s === 'manual' && isIncome ? 'movl.tag.fixedIncome' : `rec.source.${s}`
}
