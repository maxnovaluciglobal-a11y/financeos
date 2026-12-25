import { describe, it, expect } from 'vitest'
import ar, { mesVigencia } from './ar.js'

// El aviso de la herramienta dice "Serie hasta X" (disclaimer) y "Datos hasta X"
// (pages/Inflacion arma esa frase con config.vigencia). Hasta el 30-nov-2026
// decía dic-2025 en una y may-2026 en la otra. Este test falla si alguna fecha
// del aviso deja de ser el último mes de la serie.
describe('Inflación AR — fecha del aviso = último mes de la serie', () => {
  it('formatea AAAA-MM como mes-año abreviado', () => {
    expect(mesVigencia('2026-05')).toBe('may-2026')
    expect(mesVigencia('2025-12')).toBe('dic-2025')
    expect(mesVigencia('2026-13')).toBe('')
    expect(mesVigencia('')).toBe('')
  })

  it('vigencia sale del último mes de la serie', () => {
    expect(ar.ultimo).toBe(ar.meses[ar.meses.length - 1])
    expect(ar.vigencia).toBe(mesVigencia(ar.ultimo))
  })

  it('toda fecha mes-año del aviso coincide con la serie', () => {
    const aviso = `${ar.disclaimer} Datos hasta ${ar.vigencia} (${ar.fuente}).`
    const fechas = aviso.match(/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)-\d{4}\b/g) || []
    expect(fechas.length).toBe(2)
    for (const f of fechas) expect(f).toBe(mesVigencia(ar.ultimo))
  })

  it('el texto legal no cambió salvo la fecha', () => {
    expect(ar.disclaimer).toBe(`Estimación educativa con datos del IPC nacional (INDEC). No es asesoría financiera. Serie hasta ${ar.vigencia}; los meses nuevos se agregan cuando INDEC publica.`)
  })
})

// Valores publicados por INDEC (serie_ipc_divisiones.csv, columna v_m_IPC, nivel
// general nacional), consultados el 2026-12-25: el índice tiene que reproducirlos.
describe('Inflación AR — serie y resultados ya publicados', () => {
  it('los meses son consecutivos, sin huecos ni repetidos', () => {
    const [y0, m0] = ar.primero.split('-').map(Number)
    ar.meses.forEach((ym, i) => {
      const n = m0 - 1 + i
      expect(ym).toBe(`${y0 + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`)
    })
  })

  // La landing publica este ejemplo (sección Argentina): si cambia acá, cambia allá.
  // La landing publica este ejemplo (sección Argentina): si cambia acá, cambia allá.
  it('100.000 de enero de 2025 son 128.703 en diciembre de 2025', () => {
    const r = ar.calcular({ monto: 100000, desde: '2025-01', hasta: '2025-12' })
    expect(r.valorAjustado).toBe(128703)
    expect(r.inflacionAcumPct).toBeCloseTo(28.7, 1)
  })

  it('el mes de origen no suma su propia inflación', () => {
    for (const ym of ar.meses) expect(ar.calcular({ monto: 100, desde: ym, hasta: ym }).valorAjustado).toBe(100)
  })

  it.each([['2023-12', '2024-12', 117.8], ['2024-12', '2025-12', 31.5]])('de %s a %s: inflación anual publicada %s', (desde, hasta, pct) => {
    expect(ar.calcular({ monto: 100, desde, hasta }).inflacionAcumPct.toFixed(1)).toBe(pct.toFixed(1))
  })

  it.each([
    ['2025-10', '2025-11', 2.5], ['2025-11', '2025-12', 2.8],
    ['2026-05', '2026-06', 1.9], ['2026-06', '2026-07', 2.1], ['2026-07', '2026-08', 1.7],
    ['2026-08', '2026-09', 1.9], ['2026-09', '2026-10', 2.2], ['2026-10', '2026-11', 1.5],
  ])('de %s a %s: variación mensual publicada %s', (desde, hasta, pct) => {
    expect(ar.calcular({ monto: 100, desde, hasta }).inflacionAcumPct.toFixed(1)).toBe(pct.toFixed(1))
  })
})

// La serie se carga a mano y ya quedó seis meses vieja (may-2026 hasta el
// 25-dic-2026). INDEC publica cada mes a mediados del siguiente: el límite es el
// día 20 de ese mes, y se corre solo al agregar un dato.
function limiteCarga(ultimo) {
  const [y, m] = ultimo.split('-').map(Number)
  return new Date(Date.UTC(y, m + 1, 20)).toISOString().slice(0, 10)
}

describe('Inflación AR — la serie no queda vieja', () => {
  it('el límite es el día 20 del mes en que sale el dato siguiente', () => {
    expect(limiteCarga('2026-05')).toBe('2026-07-20')
    expect(limiteCarga('2026-11')).toBe('2027-01-20')
    expect(limiteCarga('2026-12')).toBe('2027-02-20')
  })

  it('no falta ningún mes que INDEC ya haya publicado', () => {
    const hoy = new Date().toISOString().slice(0, 10)
    const limite = limiteCarga(ar.ultimo)
    expect(hoy <= limite, `IPC de Argentina: el último mes cargado es ${ar.ultimo} y el siguiente se tenía que sumar antes del ${limite}. Fuente y pasos en la cabecera de src/config/inflacion/ar.js`).toBe(true)
  })
})
