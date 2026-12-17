import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { searchMatches, defaultPick, POPULAR, LATAM } from './tickerSearch.js'
import { SEARCH_UNIVERSE } from '../follow/assetInfo.js'

const groups = [
  { key: 'portfolio', items: [{ t: 'AAPL' }, { t: 'SQM-B.SN' }] },
  { key: 'watch', items: [{ t: 'aapl' }, { t: 'NVDA' }] },
  { key: 'popular', items: POPULAR },
]

describe('searchMatches (gsMatches de Invest)', () => {
  it('sin texto: lo de la persona (portafolio y lista), sin repetir', () => {
    expect(searchMatches('', groups).map(x => [x.t, x.group])).toEqual([['AAPL', 'portfolio'], ['SQM-B.SN', 'portfolio'], ['NVDA', 'watch']])
  })
  it('prefijo del ticker antes que contiene y antes que el nombre', () => {
    const r = searchMatches('me', groups).map(x => x.t)
    expect(r.slice(0, 2).sort()).toEqual(['MELI', 'META'])
    expect(searchMatches('sq', groups)[0].t).toBe('SQM-B.SN')
    expect(searchMatches('apple', groups)[0]).toMatchObject({ t: 'AAPL', group: 'portfolio', name: 'Apple' })
    expect(searchMatches('alphabet', groups)[0].t).toBe('GOOGL')
  })
  it('cualquier ticker válido escrito se puede abrir aunque no esté en la lista', () => {
    const r = searchMatches('ggal.ba', groups)
    expect(r.at(-1)).toEqual({ t: 'GGAL.BA', name: null, group: 'typed', open: true })
    expect(searchMatches('AAPL', groups).filter(x => x.open)).toHaveLength(0)
    expect(searchMatches('no válido', groups).some(x => x.open)).toBe(false)
  })
  it('hasta 7 resultados más la opción de abrir', () => {
    expect(searchMatches('a', groups).filter(x => !x.open).length).toBeLessThanOrEqual(7)
  })
  it('ignora tildes y mayúsculas en el nombre', () => {
    expect(searchMatches('BÍTCOIN', groups)[0].t).toBe('BTC-USD')
  })
})

// I-12 (17-dic-2026): "apple" encontraba AAPL pero además decía "No
// encontramos una cotización para APPLE" y ofrecía "Abrir la ficha de APPLE".
describe('buscar por nombre (I-12)', () => {
  const uni = [{ key: 'portfolio', items: [] }, { key: 'watch', items: [] }, { key: 'popular', items: SEARCH_UNIVERSE }]
  const first = (q) => searchMatches(q, uni)[0]?.t
  it('por nombre, sin importar tildes, mayúsculas ni espacios', () => {
    expect(first('apple')).toBe('AAPL')
    expect(first('APPLE')).toBe('AAPL')
    expect(first('microsoft')).toBe('MSFT')
    expect(first('mercado libre')).toBe('MELI')
    expect(first('america movil')).toBe('AMX')
    expect(first('América Móvil')).toBe('AMX')
    expect(first('bitcoin')).toBe('BTC-USD')
  })
  it('nombres de América Latina', () => {
    expect(first('ecopetrol')).toBe('EC')
    expect(first('Bancolombia')).toBe('CIB')
    expect(first('credicorp')).toBe('BAP')
    expect(first('southern copper')).toBe('SCCO')
    expect(first('pampa energia')).toBe('PAM')
    expect(searchMatches('vale', uni).map(x => x.t)).toEqual(expect.arrayContaining(['VALE', 'VALE3.SA']))
    expect(searchMatches('falabella', uni).map(x => x.t)).toContain('FALABELLA.SN')
    expect(searchMatches('bimbo', uni).map(x => x.t)).toContain('BIMBOA.MX')
  })
  it('con un nombre que coincide no ofrece abrir lo escrito como símbolo ni busca su cotización', () => {
    for (const q of ['apple', 'ecopetrol', 'bancolombia', 'tesla']) {
      const r = searchMatches(q, uni)
      expect(r.some(x => x.open), q).toBe(false)
      expect(r.some(x => x.t === q.toUpperCase()), q).toBe(false)
      expect(defaultPick(q, r), q).toBe(r[0].t)
    }
  })
  it('un símbolo escrito sigue abriéndose como antes', () => {
    expect(searchMatches('ggal.ba', uni).at(-1)).toMatchObject({ t: 'GGAL.BA', open: true })
    expect(searchMatches('V', uni).some(x => x.t === 'V' && x.open)).toBe(true)
    expect(defaultPick('ggal.ba', searchMatches('ggal.ba', uni))).toBe('GGAL.BA')
    expect(defaultPick('AAPL', searchMatches('AAPL', uni))).toBe('AAPL')
    expect(defaultPick('', [])).toBeNull()
  })
  it('sin símbolos repetidos en el universo y la lista latina con nombre', () => {
    const ts = SEARCH_UNIVERSE.map(x => x.t)
    expect(new Set(ts).size).toBe(ts.length)
    expect(LATAM.every(x => x.t && x.name)).toBe(true)
    expect(ts.length).toBeGreaterThan(90)
  })
  it('los dos buscadores usan el universo por nombre y defaultPick', () => {
    for (const f of ['./TickerSearch.jsx', '../follow/FollowSearch.jsx']) {
      const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8')
      expect(src, f).toContain('SEARCH_UNIVERSE')
      expect(src, f).toContain('defaultPick(query, results)')
    }
  })
})

// Encabezado de una fila (26-nov-2026, propuesta 3): interruptor + lupa, sin
// "Ayuda" en la fila (el "?" de arriba es la ayuda de la pantalla) y con el
// aviso educativo y la ayuda de Inversiones al pie.
describe('encabezado de Inversiones', () => {
  const hub = fs.readFileSync(new URL('./InvestHub.jsx', import.meta.url), 'utf8')
  // Desde 14-dic-2026 la lupa y el buscador se arman una vez (searchToggle,
  // searchPanel) y van en la fila clásica o, con la escena, junto a las pestañas.
  const row = hub.slice(hub.indexOf('const searchToggle'), hub.indexOf('role="tabpanel"'))
  it('una fila: interruptor compacto y lupa que despliega el buscador', () => {
    expect(row).toContain('<ViewToggle view={view} onChange={setView} compact />')
    expect(row).toMatch(/className=\{s\.searchBtn\}[\s\S]*aria-label=\{t\('invest\.search\.label'\)\}[\s\S]*aria-expanded=\{search\}[\s\S]*aria-controls="invest-search"/)
    // El buscador solo se monta al abrirlo, con el foco en el campo, y al cerrarlo el foco vuelve a la lupa.
    expect(row).toMatch(/\{search && <TickerSearch[\s\S]*?focusOnMount onClose=\{closeSearch\}/)
    expect(hub).toMatch(/closeSearch = useCallback\(\(\) => \{ setSearch\(false\); searchBtn\.current\?\.focus\(\) \}/)
    // Ni "Ayuda" ni el aviso educativo en la fila de arriba.
    expect(row).not.toContain('helpBtn')
    expect(row).not.toContain('<EduNotice')
  })
  it('con la escena: 4 pestañas (Mercado es la de Siguiendo desde el 17-dic-2026), la lupa en la fila de pestañas y sin el interruptor', () => {
    expect(hub).toContain('const tabs = INVEST_TABS')
    expect(hub).toContain('<div className={s.tabRow}>{tabBar}{searchToggle}</div>')
    const sceneHead = hub.slice(hub.indexOf('const head = scene'), hub.indexOf(': ('))
    expect(sceneHead).not.toContain('ViewToggle')
  })
  it('al pie: la ayuda de Inversiones; el aviso legal va una vez por pestaña, dentro de cada panel (18-dic-2026)', () => {
    const foot = hub.slice(hub.indexOf('className={s.foot}'))
    expect(hub.indexOf('className={s.foot}')).toBeGreaterThan(hub.indexOf('role="tabpanel"'))
    expect(foot).not.toContain('<EduNotice')
    const follow = fs.readFileSync(new URL('../follow/Follow.jsx', import.meta.url), 'utf8')
    expect(follow).toContain("{sub !== 'noticias' && <EduNotice />}")
    const plan = fs.readFileSync(new URL('../planificar/Planificar.jsx', import.meta.url), 'utf8')
    expect(plan).toContain("{pill === 'planes' && <EduNotice />}")
    expect(foot).toMatch(/onClick=\{\(\) => setHelp\(true\)\} aria-haspopup="dialog"/)
  })
  it('la lupa mide 44 px', () => {
    const css = fs.readFileSync(new URL('./hub.module.css', import.meta.url), 'utf8')
    expect(css).toMatch(/\.searchBtn \{[^}]*width: 44px; height: 44px;[^}]*border-radius: 50%/)
  })
})
