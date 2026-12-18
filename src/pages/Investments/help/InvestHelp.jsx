// src/pages/Investments/help/InvestHelp.jsx — Ayuda de Inversiones (F7).
// Hoja con las preguntas de la ayuda de Invest reescritas para moyiq, en grupos
// de <details>/<summary> (mismo acordeón que Mercado). Se carga con lazy()
// desde el hub de Inversiones (botón "Ayuda") y desde Ajustes › Inversiones:
// ni la hoja ni sus textos pesan en la carga inicial.
import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import Sheet from '../../../components/ui/Sheet.jsx'
import { HELP_EMAIL, HELP_GROUPS, helpAnswerKey, helpQuestionKey, useHelpT } from './dict.js'
import { investV3Here } from '../../../utils/uiFlags.js'
import { useT } from '../../../i18n/useT.js'
import { TERM_IDS, termEntry } from '../glossary/terms.js'
import s from './help.module.css'

// Cuerpo de la ayuda (sin la hoja), para poder probarlo con renderToStaticMarkup.
// `v3`: Inversiones fase 3 (uiFlags.investV3), con las respuestas que
// describen su orden (4 pestañas, Planificar sin sub-pestañas).
export function HelpBody({ t, titleRef = null, onClose = null, v3 = false, lang = 'es' }) {
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        <div>
          <h2 ref={titleRef} tabIndex={-1} className={s.title} id="invest-help-title">{t('hlp.title')}</h2>
          <p className={s.intro}>{t('hlp.intro')}</p>
        </div>
        {onClose && (
          <button type="button" className={s.close} onClick={onClose} aria-label={t('hlp.close')}>
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* Lo básico (Fase 1.4, I-28): cada término del glosario en contexto, con
          su oración y su ejemplo, en el idioma de la persona. */}
      <section className={s.group} aria-labelledby="invest-help-g-basics" data-help-basics="">
        <h3 id="invest-help-g-basics" className={s.groupTitle}>{t('hlp.g.basics')}</h3>
        <p className={s.groupIntro}>{t('hlp.basics.intro')}</p>
        <div className={s.list}>
          {TERM_IDS.map(id => {
            const e = termEntry(id, lang)
            return (
              <details key={id} className={s.item} data-term-help={id}>
                <summary>{e.name}</summary>
                <div className={s.answer}><p>{e.def}</p><p>{e.ex}</p></div>
              </details>
            )
          })}
        </div>
      </section>
      {HELP_GROUPS.map(g => (
        <section key={g.id} className={s.group} aria-labelledby={`invest-help-g-${g.id}`}>
          <h3 id={`invest-help-g-${g.id}`} className={s.groupTitle}>{t(`hlp.g.${g.id}`)}</h3>
          <div className={s.list}>
            {g.qs.map(q => (
              <details key={q} className={s.item} data-help={q}>
                <summary>{t(helpQuestionKey(q, v3))}</summary>
                <div className={s.answer}>
                  {String(t(helpAnswerKey(q, v3))).split('\n\n').map((p, i) => <p key={i}>{p}</p>)}
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}
      <p className={s.contact}>
        {String(t('hlp.contact', { email: '\u0000' })).split('\u0000').flatMap((part, i) => (i ? [<a key="m" href={`mailto:${HELP_EMAIL}`}>{HELP_EMAIL}</a>, part] : [part]))}
      </p>
      <p className={s.foot} role="note">{t('hlp.foot')}</p>
    </div>
  )
}

export default function InvestHelp({ open, onClose }) {
  const { t, ready } = useHelpT()
  const { lang } = useT()
  const titleRef = useRef(null)
  const [v3] = useState(investV3Here)
  return (
    <Sheet open={open} onClose={onClose} ariaLabel={t('hlp.title')} initialFocusRef={titleRef} maxWidth={560} initialDetent="full">
      {ready
        ? <HelpBody t={t} titleRef={titleRef} onClose={onClose} v3={v3} lang={lang} />
        : <p className={s.status} role="status" ref={titleRef} tabIndex={-1}>{t('hlp.loading')}</p>}
    </Sheet>
  )
}
