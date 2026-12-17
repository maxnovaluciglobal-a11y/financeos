// src/pages/Panorama/index.jsx — "¿Cómo voy en general?" (poda P1, 30-oct-2026).
// F-11 (decisión de Walter, 18-dic-2026): Panorama es un ÍNDICE. Arriba, el
// mes en palabras; debajo, cuatro tarjetas con su cifra clave (Señales del
// mes, Patrimonio, Cierre del mes, Reportes) y la de Inversiones si el módulo
// está encendido. Salieron la fila del IQ (el IQ abre siempre Señales del
// mes, F-09), el bloque "Señales del mes activas" (era la tercera vez que
// salían en la pantalla) y "Proyección fin de mes" (su contenido vive en
// Cierre del mes: un solo nombre). Las cifras del mes ya están en el Inicio,
// el gráfico por categoría en Reportes, la herramienta del país en Más ›
// Herramientas e "Ingreso esperado vs recibido" en Ingresos.
import { useT } from '../../i18n/useT.js'
import { PageHeader } from '../../components/ui/index.jsx'
import { useHomeData } from '../Dashboard/useHomeData.jsx'
import AnalysisGrid from './AnalysisGrid.jsx'
import { MonthReadingLong } from '../Dashboard/MonthReading.jsx'
import { monthLabel } from '../shared/constants.js'
import hs from '../Dashboard/Home.module.css'

export default function Panorama({ setPage }) {
  const { t } = useT()
  const d = useHomeData()
  const { settings, sym, activeMonth, kpis } = d

  return (
    <div>
      <PageHeader title={t('nav.panorama')} sub={monthLabel(activeMonth)} />
      <div className={hs.home}>
        <div className={hs.stack}>
          {/* El mes en palabras: lo primero que se lee. */}
          <MonthReadingLong kpis={kpis} expenses={d.expenses} budgets={d.budgets} pending={d.pendingSum} activeMonth={activeMonth} settings={settings} sym={sym} />

          {/* El índice: cada análisis completo a un toque, con su cifra. */}
          <AnalysisGrid d={d} setPage={setPage} />
        </div>
      </div>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.6, marginTop: 16 }}>
        {t('dash.disclaimer')}
      </div>
    </div>
  )
}
