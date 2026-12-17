// src/pages/Investments/legal/HypoTag.jsx — la etiqueta "hipotético" pegada a
// una cifra simulada (benchmark 18-dic-2026, P13 / Fase 0.4): proyecciones,
// "¿Cuánto podrías tener?" y los resultados de Repartir. Una palabra, junto a
// la cifra; el aviso largo va una sola vez por pestaña (al pie).
import { useT } from '../../../i18n/useT.js'
// Registra los textos de Inversiones (invest.hypo).
import '../i18n/investStrings.js'
import s from './legalNotices.module.css'

export default function HypoTag() {
  const { t } = useT()
  return <span className={s.hypo} data-hypo="">{t('invest.hypo')}</span>
}
