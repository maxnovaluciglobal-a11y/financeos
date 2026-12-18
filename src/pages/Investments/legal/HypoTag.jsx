// src/pages/Investments/legal/HypoTag.jsx — la etiqueta "hipotético" pegada a
// una cifra simulada (benchmark 18-dic-2026, P13 / Fase 0.4): proyecciones,
// "¿Cuánto podrías tener?" y los resultados de Repartir. Una palabra, junto a
// la cifra; el aviso largo va una sola vez por pestaña (al pie).
// Desde la Fase 1.4 la palabra es un término del glosario: al tocarla, una
// hoja explica qué quiere decir "hipotético" (glossary/Term.jsx).
import { useT } from '../../../i18n/useT.js'
// Registra los textos de Inversiones (invest.hypo).
import '../i18n/investStrings.js'
import Term from '../glossary/Term.jsx'
import s from './legalNotices.module.css'

export default function HypoTag() {
  const { t } = useT()
  return <span className={s.hypo} data-hypo=""><Term id="hypothetical">{t('invest.hypo')}</Term></span>
}
