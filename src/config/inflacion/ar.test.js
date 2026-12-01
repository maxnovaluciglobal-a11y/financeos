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
