// src/pages/Dashboard/available/LazyAvailableSheet.jsx — lo único de «Cómo se
// calcula» que viaja en el JS inicial: baja la hoja (y sus textos) la primera
// vez que se abre y la deja montada para que cierre con su animación.
import { lazy, Suspense, useState } from 'react'

const AvailableSheet = lazy(() => import('./AvailableSheet.jsx'))

export default function LazyAvailableSheet(props) {
  const [mounted, setMounted] = useState(false)
  if (props.open && !mounted) setMounted(true)
  if (!props.open && !mounted) return null
  return <Suspense fallback={null}><AvailableSheet {...props} /></Suspense>
}
