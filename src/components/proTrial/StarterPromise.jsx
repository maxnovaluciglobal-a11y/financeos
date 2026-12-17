// src/components/proTrial/StarterPromise.jsx — decisión 6 (18-dic-2026): una
// línea corta «Lo que es gratis en Starter sigue gratis.» con «Ver qué incluye
// Starter» que despliega la lista (utils/starterFeatures.js). Texto de producto,
// no cláusula legal: los términos y la licencia no cambian.
import { useState, useId } from 'react'
import { useTrialUiT } from './uiDict.js'
import { STARTER_FEATURES } from '../../utils/starterFeatures.js'

export default function StarterPromise({ style }) {
  const { t } = useTrialUiT()
  const [open, setOpen] = useState(false)
  const listId = useId()
  return (
    <div data-testid="starter-promise" style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5, ...style }}>
      <p style={{ margin: 0 }}>
        {t('starter.promise')}{' '}
        <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(v => !v)}
          style={{ background: 'none', border: 0, padding: 0, minHeight: 32, color: 'var(--tx)', textDecoration: 'underline', font: 'inherit', cursor: 'pointer' }}>
          {t(open ? 'starter.hideIncluded' : 'starter.seeIncluded')}
        </button>
      </p>
      <ul id={listId} hidden={!open} style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {STARTER_FEATURES.map(id => <li key={id}>{t(`starter.feature.${id}`)}</li>)}
      </ul>
    </div>
  )
}
