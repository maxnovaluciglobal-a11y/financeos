// src/pages/Dashboard/available/AvailableSheet.jsx — «Cómo se calcula»: el
// Disponible del mes como una resta a la vista (benchmark de mercado
// 18-dic-2026, Finanzas P1; Fase 1, punto 1.1). Cada tramo con su monto y un
// toque a la pantalla de donde sale; lo que no entra, en gris con su motivo.
// Los tramos y el total vienen hechos (utils/availableBreakdown.js): esta hoja
// no calcula nada. Se carga a demanda (LazyAvailableSheet.jsx) con sus textos.
import { ChevronRight } from 'lucide-react'
import Sheet from '../../../components/ui/Sheet.jsx'
import { useT } from '../../../i18n/useT.js'
import { periodRangeLabel } from '../../../utils/period.js'
import { dateLocale } from '../../../utils/index.js'
import { AvailableStringsGate } from './strings.js'
import s from './available.module.css'

const PAGE_NAME = { movements: 'nav.movements', recurring: 'nav.recurring', goals: 'nav.goals' }
const MINUS = '−'

function lineMeta(t, line) {
  if (line.key === 'setAside') return line.amount > 0 ? t('avail.count.setAside') : t('avail.count.none')
  if (!line.count) return t('avail.count.none')
  return t(`avail.count.${line.key}.${line.count === 1 ? 'one' : 'many'}`, { n: line.count })
}

function go(onOpen, onClose, line) {
  if (line.filter) { try { sessionStorage.setItem('fos_mov_filter', line.filter) } catch { /* modo privado: abre sin filtro */ } }
  onClose()
  onOpen(line.page)
}

function Row({ op, name, meta, amount, onTap, t, page, className = '' }) {
  const Tag = onTap ? 'button' : 'div'
  return (
    <Tag type={onTap ? 'button' : undefined} className={`${s.row} ${className}`} onClick={onTap}>
      <span className={s.op} aria-hidden="true">{op}</span>
      <span className={s.text}>
        <span className={s.name}>{name}</span>
        <span className={s.meta}>{meta}{page ? ` · ${page}` : ''}</span>
      </span>
      <span className={`num ${s.amt}`}>{amount}</span>
      {onTap && <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" className={s.chev} />}
      {onTap && <span className="sr-only">{t('avail.open', { page })}</span>}
    </Tag>
  )
}

function Body({ open, onClose, breakdown, fmt, onOpen }) {
  const { t } = useT()
  if (!breakdown) return null
  const { lines, excluded, total, period } = breakdown
  const pageOf = (line) => (onOpen && PAGE_NAME[line.page] ? t(PAGE_NAME[line.page]) : '')
  const tap = (line) => (onOpen && PAGE_NAME[line.page] ? () => go(onOpen, onClose, line) : undefined)
  return (
    <Sheet open={open} onClose={onClose} ariaLabel={t('avail.title')} maxWidth={440}>
      <h2 className={s.title}>{t('avail.title')}</h2>
      <p className={s.sub}>{t('avail.sub', { range: periodRangeLabel(period, dateLocale()) })}</p>
      <ol className={s.ladder}>
        {lines.map((line, i) => (
          <li key={line.key}>
            <Row t={t} op={i === 0 ? '' : line.op === '-' ? MINUS : '+'}
              name={<>{i > 0 && <span className="sr-only">{t(line.op === '-' ? 'avail.op.minus' : 'avail.op.plus')} </span>}{t(`avail.line.${line.key}`)}</>}
              meta={lineMeta(t, line)} page={pageOf(line)}
              amount={`${line.op === '-' && line.amount > 0 ? MINUS : ''}${fmt(Math.abs(line.amount))}`}
              onTap={tap(line)} />
          </li>
        ))}
      </ol>
      <div className={s.total}>
        <span className={s.op} aria-hidden="true">=</span>
        <span className={s.totalName}><span className="sr-only">{t('avail.op.equals')} </span>{t('avail.total')}</span>
        <span className={`num ${s.totalAmt}`} style={{ color: total < 0 ? 'var(--neg)' : 'var(--tx)' }}>
          {total < 0 ? MINUS : ''}{fmt(Math.abs(total))}
        </span>
      </div>
      {excluded.length > 0 && (
        <div className={s.out}>
          <p className={s.outTitle}>{t('avail.out.title')}</p>
          <ul className={s.ladder}>
            {excluded.map(x => (
              <li key={x.key}>
                <Row t={t} className={s.outRow} op="" name={t(`avail.out.${x.key}`)} meta={t(`avail.out.${x.key}.why`)}
                  page={pageOf(x)} amount={`${x.amount < 0 ? MINUS : ''}${fmt(Math.abs(x.amount))}`} onTap={tap(x)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={s.note}>{t('avail.note')}</p>
    </Sheet>
  )
}

export default function AvailableSheet(props) {
  return <AvailableStringsGate><Body {...props} /></AvailableStringsGate>
}
