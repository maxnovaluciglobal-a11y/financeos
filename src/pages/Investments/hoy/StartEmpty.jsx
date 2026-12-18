// src/pages/Investments/hoy/StartEmpty.jsx — Resumen sin posiciones
// (benchmark 18-dic-2026, P4 / Fase 1.5; cierra I-25). Antes solo servía a
// quien ya invierte ("Agregar / Importar / Ver ejemplo"). Ahora dice para qué
// sirve el módulo y ofrece tres caminos:
//  · "Registrar mi primera compra" (la hoja de operación, compra);
//  · "Ver un ejemplo" (el portafolio de muestra, que no se guarda);
//  · "Todavía no invierto": Metas, con el alta corta abierta y el nombre
//    "Para empezar a invertir" ya escrito; el monto lo elige la persona.
// Importar un archivo sigue a un toque, como enlace debajo. Sin consejos:
// no dice qué comprar, cuánto ni cuándo.
import { FileUp, FlaskConical, PiggyBank, Plus } from 'lucide-react'
import { EmptyChoice, EmptyChoices } from '../../../components/ui/index.jsx'
import { useT } from '../../../i18n/useT.js'
import { navigateTo } from '../../../components/quickAddBus.js'
import { queueGoalDraft } from '../../../utils/goalDraft.js'
// Registra los textos de Inversiones (invest.start.*).
import '../i18n/investStrings.js'
import s from './hoy.module.css'

// Lleva a Metas con el borrador de la meta (nombre en el idioma de la persona).
export function goToStartGoal(t, nav = navigateTo) {
  queueGoalDraft({ name: t('invest.start.goalName') })
  nav('goals')
}

export default function StartEmpty({ onFirstBuy, onSample, onImport, onNotYet = null }) {
  const { t } = useT()
  const notYet = onNotYet || (() => goToStartGoal(t))
  return (
    <section className={s.empty} aria-labelledby="hoy-empty-title" data-testid="invest-start">
      <h2 id="hoy-empty-title" className={s.cardTitle}>{t('invest.start.title')}</h2>
      <p className={s.text}>{t('invest.start.body')}</p>
      <EmptyChoices label={t('invest.start.label')}>
        <EmptyChoice icon={Plus} label={t('invest.start.first')} sub={t('invest.start.firstSub')} onClick={onFirstBuy} />
        <EmptyChoice icon={FlaskConical} label={t('invest.hoy.empty.sample')} sub={t('invest.hoy.empty.sampleSub')} onClick={onSample} />
        <EmptyChoice icon={PiggyBank} label={t('invest.start.notYet')} sub={t('invest.start.notYetSub')} onClick={notYet} />
      </EmptyChoices>
      {onImport && (
        <button type="button" className={s.link} onClick={onImport}>
          <FileUp size={14} aria-hidden="true" />{t('invest.start.import')}
        </button>
      )}
    </section>
  )
}
