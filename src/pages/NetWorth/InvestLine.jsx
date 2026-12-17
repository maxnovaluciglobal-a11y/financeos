// src/pages/NetWorth/InvestLine.jsx — la línea "Inversiones" de Patrimonio neto.
// Es una estimación de Invest y se ve como tal: etiqueta, fecha y fuente de la
// tasa. Sin tasa con fecha va en US$, aparte, y no entra al total.
// La cifra es el total de Inversiones (posiciones + efectivo en el bróker), la
// misma del Inicio y de Resumen; debajo, sus dos partes, con "Efectivo en el
// bróker" como línea propia (decisión de Walter del 17-dic-2026).
import Money from '../../components/Money.jsx'
import { StateTag } from '../../components/ledger/index.js'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { fmtMoney } from '../../utils/index.js'
import { fmtInvestAt, fmtUsd } from '../../utils/investNetWorth.js'

export default function InvestLine({ inv, sym }) {
  const { t } = useT()
  const { settings } = useApp()
  const inTotal = inv.amount != null
  const usd = fmtUsd(inv.usd, settings?.currency)
  const at = fmtInvestAt(inv.at)
  const cash = Number(inv.cashUsd) > 0.005
  const part = (usdPart, amountPart) => (inTotal && amountPart != null ? fmtMoney(amountPart, sym) : fmtUsd(usdPart, settings?.currency))
  const sub = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, paddingLeft: 12, marginTop: 2 }
  const subTxt = { fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }
  return (
    <div style={{ padding: '5px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('networth.investments')}</span>
        <span className="num" style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: inTotal ? 'var(--pos)' : 'var(--tm)' }}>
          <Money>{inTotal ? fmtMoney(inv.amount, sym) : usd}</Money>
        </span>
      </div>
      {cash && (
        <>
          <div style={sub} data-testid="nw-invest-positions">
            <span style={subTxt}>{t('networth.investments.positions')}</span>
            <span className="num" style={subTxt}><Money>{part(inv.positionsUsd, inTotal ? inv.amount - inv.cashAmount : null)}</Money></span>
          </div>
          <div style={sub} data-testid="nw-invest-cash">
            <span style={subTxt}>{t('networth.investments.cash')}</span>
            <span className="num" style={subTxt}><Money>{part(inv.cashUsd, inv.cashAmount)}</Money></span>
          </div>
        </>
      )}
      {!cash && inv.scope === 'positions' && <p style={{ ...subTxt, margin: '2px 0 0' }}>{t('networth.investments.onlyPositions')}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 8px', marginTop: 2 }}>
        <StateTag tone="muted" size={12} label={t('networth.investments.tag')} style={{ fontSize: 'var(--t-footnote)', fontWeight: 600 }} />
        <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', lineHeight: 1.5 }}>
          {inTotal ? t('networth.investments.note', { at }) : t('networth.investments.noRate', { at })}
        </span>
        {/* Una moneda por pantalla: la cifra va en la moneda de la persona y la
            conversión desde US$ se dice, no se supone. */}
        {inTotal && inv.rate?.rate > 0 && inv.rate.rate !== 1 && (
          <span className="num" style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', lineHeight: 1.5 }}>
            <Money>{t('networth.investments.conv', { usd, rate: fmtMoney(inv.rate.rate, sym) })}</Money>
          </span>
        )}
      </div>
    </div>
  )
}
