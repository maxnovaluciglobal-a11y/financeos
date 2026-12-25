// src/config/inflacion/ar.js
// Argentina — Ajuste por inflación (poder adquisitivo). Fuente: INDEC (IPC nacional).
// SERIE guarda el NIVEL del índice (nivel general nacional, base dic-2016 = 100), no la
// variación mensual: encadenar porcentajes con un decimal acumula redondeo.
// Consultado el 2026-12-25 en:
//   - datos.gob.ar, serie 148.3_INIVELNAL_DICI_M_26 (la API puede ir un mes atrás)
//   - INDEC, columna Indice_IPC (nov-2026): https://www.indec.gob.ar/ftp/cuadros/economia/serie_ipc_divisiones.csv
// Regla del INDEC, la misma que explica la guía de la landing:
//   monto actualizado = monto × índice del mes destino ÷ índice del mes origen
// Hasta el 25-dic-2026 se sumaba también la inflación del propio mes de origen.
// MANTENIMIENTO: agregar 1 índice por mes a medida que INDEC publica (los datos
// pasados no cambian → solo se hace append). No hay actualización automática.
// La serie arranca en dic-2023 para poder medir todo 2024.
const SERIE = [
  ['2023-12', 3533.1922], ['2024-01', 4261.5324], ['2024-02', 4825.7881], ['2024-03', 5357.0929],
  ['2024-04', 5830.2271], ['2024-05', 6073.7165], ['2024-06', 6351.7145], ['2024-07', 6607.7479],
  ['2024-08', 6883.4412], ['2024-09', 7122.2421], ['2024-10', 7313.9542], ['2024-11', 7491.4314],
  ['2024-12', 7694.0075], ['2025-01', 7864.1257], ['2025-02', 8052.9927], ['2025-03', 8353.3158],
  ['2025-04', 8585.6078], ['2025-05', 8714.4871], ['2025-06', 8855.5681], ['2025-07', 9023.9730],
  ['2025-08', 9193.2441], ['2025-09', 9384.0922], ['2025-10', 9603.8623], ['2025-11', 9841.3581],
  ['2025-12', 10121.3715], ['2026-01', 10413.0309], ['2026-02', 10714.6255], ['2026-03', 11077.0608],
  ['2026-04', 11363.0904], ['2026-05', 11607.3937], ['2026-06', 11826.4103], ['2026-07', 12076.3937],
  ['2026-08', 12276.7660], ['2026-09', 12514.1508], ['2026-10', 12785.9321], ['2026-11', 12980.6780],
]
const MESES = SERIE.map(([ym]) => ym)
const ULTIMO = MESES[MESES.length - 1]
const PRIMERO = MESES[0]
const INDICE = Object.fromEntries(SERIE)

// Fecha de vigencia del aviso ('may-2026'): sale del último mes de SERIE, no se
// escribe a mano. Antes el aviso decía "Serie hasta dic-2025" y a la vez "Datos
// hasta may-2026" porque al agregar meses solo se actualizó uno de los dos.
const MES_ABBR = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export function mesVigencia(ym) {
  const [y, m] = String(ym || '').split('-').map(Number)
  if (!y || !(m >= 1 && m <= 12)) return ''
  return `${MES_ABBR[m - 1]}-${y}`
}
const VIGENCIA = mesVigencia(ULTIMO)

// Fuera de la serie se usa el extremo más cercano.
function indice(ym) {
  return INDICE[ym] ?? (ym < PRIMERO ? INDICE[PRIMERO] : INDICE[ULTIMO])
}

export default {
  pais: 'AR',
  nombre: 'Argentina',
  moneda: 'ARS',
  sym: '$',
  vigencia: VIGENCIA,
  fuente: 'INDEC',
  titulo: 'Ajuste por inflación',
  subtitulo: 'Cuánto vale hoy el dinero de antes',
  disclaimer: `Estimación educativa con datos del IPC nacional (INDEC). No es asesoría financiera. Serie hasta ${VIGENCIA}; los meses nuevos se agregan cuando INDEC publica.`,
  meses: MESES,
  primero: PRIMERO,
  ultimo: ULTIMO,

  calcular({ monto = 0, desde = PRIMERO, hasta = ULTIMO }) {
    const m = Number(monto) || 0
    const ratio = indice(hasta) / indice(desde)
    const valorAjustado = m * ratio
    const inflacionAcumPct = (ratio - 1) * 100
    // Si guardaste ese dinero en efectivo, hoy compra lo que (m/ratio) compraba antes
    const poderHoy = m / ratio
    const poderPerdidoPct = (1 - 1 / ratio) * 100
    return {
      valorAjustado: Math.round(valorAjustado),
      inflacionAcumPct,
      poderHoy: Math.round(poderHoy),
      poderPerdidoPct,
      desde, hasta,
    }
  },
}
