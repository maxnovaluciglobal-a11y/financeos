// src/components/recap/YearStoryEntry.jsx — la entrada a «Tu año en moyiq»
// desde Más y Reportes (2.5): siempre visible del 1-dic al 31-ene; fuera de esa
// ventana no pinta nada. Lo cargan esas pantallas con lazy() y la historia
// (YearStory.jsx) baja recién al tocarla.
import { Suspense, lazy, useState } from 'react'
import { Sparkles, ChevronRight } from 'lucide-react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { yearRecapYear, YEAR_CARD_KEY } from '../../utils/yearRecap.js'
import { moduleOn } from '../../utils/modules.js'
import { RecapStringsGate } from './strings.js'
import s from './recap.module.css'

const YearStory = lazy(() => import('./YearStory.jsx'))

export default function YearStoryEntry() {
  const [year] = useState(() => yearRecapYear(new Date()))
  if (year == null) return null
  return (
    <Suspense fallback={null}>
      <RecapStringsGate><Entry year={year} /></RecapStringsGate>
    </Suspense>
  )
}

function Entry({ year }) {
  const { settings = {} } = useApp() || {}
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const start = () => {
    // Abrirla desde acá también cuenta como vista: la invitación del Inicio ya no sale.
    try { localStorage.setItem(YEAR_CARD_KEY + year, '1') } catch { /* sin almacenamiento */ }
    setOpen(true)
  }
  return (
    <div className={s.linkWrap}>
      <button type="button" className={s.link} onClick={start} aria-haspopup="dialog">
        <span className={s.linkIc} aria-hidden="true"><Sparkles size={18} strokeWidth={1.7} /></span>
        <span className={s.linkText}>
          <span className={s.linkTitle}>{t('recap.year.title', { year })}</span>
          <span className={s.linkSub}>{t('recap.year.entrySub')}</span>
        </span>
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {open && (
        <Suspense fallback={null}>
          <YearStory open={open} year={year} investOn={moduleOn(settings, 'investments')} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}
