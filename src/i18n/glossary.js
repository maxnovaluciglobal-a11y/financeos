// src/i18n/glossary.js — glosario único de moyiq (F-1 hilo del dinero,
// 20-nov-2026; benchmark/05-coherencia-360.md §4).
//
// Una palabra por concepto y en los cuatro idiomas, para que gasto, ahorro,
// inversión, patrimonio y metas se lean como una sola historia. No se importa
// desde la app (no pesa en el JS): es la fuente que consultan los textos
// nuevos y la que vigila `glossary.test.js`:
//  · `keys`: claves de los diccionarios que DEBEN usar el término canónico.
//  · RETIRED: sinónimos retirados que NO pueden aparecer en los diccionarios.
// Reglas de escritura: tono neutro con "tú" (nunca voseo), sin jerga sin
// explicar; la palabra técnica va con su explicación la primera vez.

/**
 * @typedef {{ es: string, en: string, pt: string, de: string, def: string,
 *   keys?: string[], cognate?: boolean }} Term
 * `cognate`: el término es igual en portugués y en español a propósito.
 */

/** @type {Record<string, Term>} */
export const GLOSSARY = {
  // ── El mes ────────────────────────────────────────────────────────────────
  ingresos: { es: 'Ingresos', en: 'Income', pt: 'Receitas', de: 'Einnahmen', def: 'Dinero que entró este mes', keys: ['mov.kpi.income'] },
  gastos: { es: 'Gastos', en: 'Expenses', pt: 'Despesas', de: 'Ausgaben', def: 'Dinero que salió por consumo o pagos', keys: ['mov.kpi.totalOut'] },
  teQueda: { es: 'Te queda este mes', en: 'Left this month', pt: 'Sobra este mês', de: 'Diesen Monat übrig', def: 'Ingresos − gastos − apartado − fijos por pagar (UX-N2, 23-nov-2026; utils/monthLeft.js)', keys: ['home.kpi.left'] },
  fijosPorPagar: { es: 'fijos por pagar', en: 'recurring bills to pay', pt: 'contas fixas a pagar', de: 'offene feste Ausgaben', def: 'Gastos fijos del mes en curso que todavía no se registraron (previstos, sin los omitidos ni las reglas de inversión). "Te queda" ya los descuenta', keys: ['home.kpi.pendingFixed', 'home.kpi.leftSub'] },
  // Un solo nombre para la sección `recurring` (decisión de Walter, 30-nov-2026).
  // "fijos por pagar" (arriba) sigue siendo el término de la cifra "Te queda", e
  // "Ingresos fijos"/"Gastos fijos" describen el tipo dentro de la sección.
  pagosFijos: { es: 'Pagos fijos', en: 'Fixed payments', pt: 'Pagamentos fixos', de: 'Feste Zahlungen', def: 'Lo que se repite (sueldo, alquiler, servicios, suscripciones, cuotas) y queda previsto hasta que lo confirmas. Las suscripciones son parte de los pagos fijos', keys: ['nav.recurring', 'rec.title', 'more.recurringSubs', 'movl.filter.fixed', 'rec.mov.title', 'rec.mov.pendingKpi'] },
  // Suscripciones es una pestaña de Pagos fijos (decisión de Walter, 1-dic-2026),
  // no una pantalla aparte: "la pestaña Suscripciones", nunca "la sección".
  suscripciones: { es: 'Suscripciones', en: 'Subscriptions', pt: 'Assinaturas', de: 'Abos', def: 'Pestaña de Pagos fijos con los servicios que se cobran solos (streaming, software, gimnasio): su costo mensual y anual y la lista para pausar o editar. Desde el 1-dic-2026 no es una pantalla aparte', keys: ['rec.tab.subs', 'subs.title'] },
  teFalta: { es: 'Te falta este mes', en: 'Short this month', pt: 'Falta este mês', de: 'Diesen Monat im Minus', def: 'Lo mismo que "Te queda", cuando da negativo', keys: ['home.kpi.short'] },
  apartar: { es: 'Apartar', en: 'Set aside', pt: 'Reservar', de: 'Zurücklegen', def: 'Mover dinero de lo que te queda a una meta o a Para invertir. No es un gasto', keys: ['qa.setAside', 'goals.r9.add.submit', 'goals.r9.bucket.add'] },
  apartado: { es: 'Apartado', en: 'Set aside', pt: 'Reservado', de: 'Zurückgelegt', def: 'Lo que apartaste este mes', keys: ['qa.savedSetAside'] },
  paraInvertir: { es: 'Para invertir', en: 'To invest', pt: 'Para investir', de: 'Zum Investieren', def: 'Lo que apartaste para Inversiones y todavía no compró nada', keys: ['qa.setAside.invest'] },
  ritmo: { es: 'Ritmo del mes', en: "this month's pace", pt: 'Ritmo do mês', de: 'Monatstempo', def: 'Cómo vas comparado con un gasto parejo durante el mes', keys: ['home.lupa.pace.even'] },
  tasaAhorro: { es: 'Tasa de ahorro', en: 'Savings rate', pt: 'Taxa de poupança', de: 'Sparquote', def: 'Lo que no gastaste (incluye lo apartado) ÷ ingresos', keys: ['dash.kpi.savingRate'] },
  // ── Metas y patrimonio ────────────────────────────────────────────────────
  metas: { es: 'Metas', en: 'Goals', pt: 'Metas', de: 'Ziele', def: 'Algo para lo que juntas dinero, con monto y fecha', keys: ['nav.goals', 'goals.title'], cognate: true },
  ahorrado: { es: 'ahorrado', en: 'saved', pt: 'poupado', de: 'gespart', def: 'Lo que llevas en una meta', keys: ['goals.kpi.saved'] },
  patrimonioNeto: { es: 'Patrimonio neto', en: 'Net worth', pt: 'Patrimônio líquido', de: 'Nettovermögen', def: 'Lo que tienes menos lo que debes', keys: ['networth.title'] },
  // ── Inversiones ───────────────────────────────────────────────────────────
  inversiones: { es: 'Inversiones', en: 'Investments', pt: 'Investimentos', de: 'Investments', def: 'La sección de moyiq donde ves lo que invertiste', keys: ['nav.investments'] },
  resumen: { es: 'Resumen', en: 'Summary', pt: 'Resumo', de: 'Übersicht', def: 'Primera pestaña de Inversiones (reemplaza a "Hoy" como nombre de pestaña)' },
  portafolio: { es: 'Portafolio', en: 'Portfolio', pt: 'Carteira', de: 'Portfolio', def: 'Todo lo que tienes invertido', keys: ['invest.hub.tab.portafolio'] },
  // 17-dic-2026 (etapa 3): la pestaña que se llamaba Siguiendo es "Mercado"; los activos que sigues son "Mi lista".
  miLista: { es: 'Mi lista', en: 'My list', pt: 'Minha lista', de: 'Meine Liste', def: 'Los activos que sigues sin tenerlos, en Mercado (reemplaza a "Lista" y a la pestaña Siguiendo)' },
  planificar: { es: 'Planificar', en: 'Plan', pt: 'Planejar', de: 'Planen', def: 'Aporte mensual y cómo repartirlo', keys: ['invest.hub.tab.planificar'] },
  mercado: { es: 'Mercado', en: 'Market', pt: 'Mercado', de: 'Markt', def: 'Cómo está el mercado hoy, en general', keys: ['invest.hub.tab.mercado', 'invest.hub.tab.siguiendo'], cognate: true },
  aporte: { es: 'Aporte', en: 'Contribution', pt: 'Aporte', de: 'Einzahlung', def: 'Dinero que mandas a Inversiones', cognate: true },
  // Resumen y Portafolio, una sola pareja (decisión de Walter, 25-nov-2026): reemplaza a "Pusiste / El mercado sumó".
  depositado: { es: 'Depositado', en: 'Deposited', pt: 'Depositado', de: 'Eingezahlt', def: 'Tus depósitos menos tus retiros, más lo que compraste con dinero de afuera', cognate: true },
  ganancia: { es: 'Ganancia', en: 'Gain', pt: 'Ganho', de: 'Gewinn', def: 'Valor de hoy menos lo depositado; si es negativa se llama "Pérdida"' },
  posicion: { es: 'Posición', en: 'Holding', pt: 'Posição', de: 'Position', def: 'Lo que tienes de un activo (por ejemplo, 3 unidades de VOO)' },
  simbolo: { es: 'Símbolo', en: 'Symbol', pt: 'Símbolo', de: 'Kürzel', def: 'El código del activo (AAPL, VOO)', cognate: true },
  invertido: { es: 'Invertido', en: 'Invested', pt: 'Investido', de: 'Investiert', def: 'Lo que pagaste en total por una posición' },
  precioPromedio: { es: 'Precio promedio', en: 'Average price', pt: 'Preço médio', de: 'Durchschnittspreis', def: 'Invertido ÷ unidades' },
  resultado: { es: 'Resultado', en: 'Return', pt: 'Resultado', de: 'Ergebnis', def: 'Valor − invertido: ganancia si es positivo, pérdida si es negativo', cognate: true },
  estimacion: { es: 'Estimación', en: 'Estimate', pt: 'Estimativa', de: 'Schätzung', def: 'Cifra calculada con precios con retraso; puede diferir de tu bróker', keys: ['panorama.grid.inv.est'] },
}

/**
 * Sinónimos retirados (§4, columna "Reemplaza a"). `scope`: solo en claves
 * que empiezan con alguno de esos prefijos (el término es válido en otro
 * contexto, p. ej. "ingreso neto" en la regla 50/30/20 de Reportes).
 * @type {Array<{ lang: 'es'|'en'|'pt'|'de', re: RegExp, use: string, scope?: string[] }>}
 */
export const RETIRED = [
  // Te queda (I-16)
  { lang: 'es', re: /disponible este mes para ahorrar/i, use: 'Te queda este mes' },
  { lang: 'en', re: /available to save this month/i, use: 'Left this month' },
  { lang: 'pt', re: /dispon[ií]vel este m[eê]s para poupar/i, use: 'Sobra este mês' },
  { lang: 'de', re: /verfügbar zum Sparen/i, use: 'Diesen Monat übrig' },
  { lang: 'es', re: /est[aá]s en rojo/i, use: 'Te falta este mes' },
  { lang: 'en', re: /in the red/i, use: 'Short this month' },
  { lang: 'pt', re: /no vermelho/i, use: 'Falta este mês' },
  // Pagos fijos (30-nov-2026): los seis nombres que tenía la sección `recurring`
  { lang: 'es', re: /movimientos? fijos?|fijos y suscripciones|suscripciones y pagos fijos|(?<!pagos )fijos del mes|\b(nuevo|ver|crea un|agregar) fijos?\b/i, use: 'Pagos fijos' },
  { lang: 'es', re: /\ben Fijos\b|^Fijos$/, use: 'Pagos fijos' },
  { lang: 'en', re: /recurring (transaction|payment|item)s?|recurring and subscriptions|\b(in|new|view|mark as) recurring\b(?! (bills|income|expenses))|^Recurring( this month)?$/i, use: 'Fixed payments' },
  { lang: 'pt', re: /movimentos? fixos?|fixos e assinaturas|assinaturas e pagamentos fixos|(?<!pagamentos )fixos do m[eê]s|\b(novo|ver|crie um|adicionar) fixos?\b|\bem Fixos\b|^Fixos$/i, use: 'Pagamentos fixos' },
  { lang: 'de', re: /fest(e|en|er) Buchung|Fixkosten und Abos|Abos und feste Zahlungen/i, use: 'Feste Zahlungen' },
  // Suscripciones (1-dic-2026): pestaña de Pagos fijos, ya no sección ni pantalla
  { lang: 'es', re: /(secci[oó]n|pantalla) (de )?suscripciones/i, use: 'la pestaña Suscripciones' },
  { lang: 'en', re: /subscriptions (section|screen|page)/i, use: 'the Subscriptions tab' },
  { lang: 'pt', re: /(se[cç][aã]o|tela) (de )?assinaturas/i, use: 'a aba Assinaturas' },
  { lang: 'de', re: /Bereich Abos|Abo-Seite/i, use: 'den Tab Abos' },
  // Apartar
  { lang: 'es', re: /asignar a (tus )?metas/i, use: 'Apartar' },
  { lang: 'en', re: /assign(ing)? to goals/i, use: 'Set aside' },
  { lang: 'de', re: /Zielen zuweisen/i, use: 'Zurücklegen' },
  { lang: 'es', re: /ingreso neto/i, use: 'Ingresos', scope: ['goals.'] },
  { lang: 'en', re: /net income/i, use: 'Income', scope: ['goals.'] },
  { lang: 'pt', re: /receita l[ií]quida/i, use: 'Receitas', scope: ['goals.'] },
  { lang: 'de', re: /Nettoeinkommen/i, use: 'Einnahmen', scope: ['goals.'] },
  // Ritmo del mes (I-22: la palabra; la referencia la decide Walter)
  { lang: 'es', re: /ritmo ideal|por detr[aá]s del ritmo/i, use: 'Ritmo del mes' },
  { lang: 'en', re: /ideal pace/i, use: "this month's pace" },
  { lang: 'pt', re: /ritmo ideal/i, use: 'Ritmo do mês' },
  { lang: 'de', re: /idealen? Tempo/i, use: 'Monatstempo' },
  // Metas (I-11)
  { lang: 'es', re: /metas de ahorro/i, use: 'Metas' },
  { lang: 'en', re: /savings goals/i, use: 'Goals' },
  { lang: 'pt', re: /metas de poupan[cç]a/i, use: 'Metas' },
  { lang: 'de', re: /Sparziele/, use: 'Ziele' },
  // Patrimonio neto (I-10)
  { lang: 'es', re: /ahorraste y generaste/i, use: 'Lo que tienes menos lo que debes' },
  { lang: 'en', re: /saved and earned/i, use: 'What you own minus what you owe' },
  { lang: 'pt', re: /poupou e gerou/i, use: 'O que você tem menos o que deve' },
  { lang: 'de', re: /erspart und erwirtschaftet/i, use: 'Was Sie besitzen minus Ihre Schulden' },
  // Inversiones (I-6, I-8, I-9): un solo nombre y las palabras del portafolio
  { lang: 'es', re: /\bInvest\b/, use: 'Inversiones' },
  { lang: 'en', re: /\bin Invest\b/, use: 'Investments' },
  { lang: 'pt', re: /\bno Invest\b/, use: 'Investimentos' },
  { lang: 'de', re: /\bin Invest\b/, use: 'Investments' },
  { lang: 'es', re: /\bcartera\b/i, use: 'Portafolio' },
  { lang: 'es', re: /\bholdings?\b/i, use: 'Posición' },
  { lang: 'es', re: /costo promedio/i, use: 'Precio promedio' },
  { lang: 'en', re: /average cost/i, use: 'Average price' },
  { lang: 'pt', re: /custo m[eé]dio/i, use: 'Preço médio' },
  { lang: 'de', re: /Durchschnittskosten/i, use: 'Durchschnittspreis' },
  // Mi lista (reemplaza a "Lista" y a Siguiendo)
  { lang: 'es', re: /\btu lista\b/i, use: 'Mi lista' },
  { lang: 'en', re: /watchlist/i, use: 'My list' },
  { lang: 'pt', re: /\bsua lista\b/i, use: 'Minha lista' },
  { lang: 'es', re: /lista de seguimiento/i, use: 'los activos que sigues' },
  { lang: 'pt', re: /lista de acompanhamento/i, use: 'os ativos que você segue' },
  { lang: 'de', re: /Beobachtungsliste/i, use: 'die Werte, die Sie verfolgen' },
  { lang: 'de', re: /Watchlist|\bIhrer Liste\b/i, use: 'Meine Liste' },
  { lang: 'de', re: /\bBeobachtet\b/, use: 'Verfolgt' },
  // Resultado: sin "no realizado" sin explicar
  { lang: 'es', re: /resultado no realizado/i, use: 'Resultado (si vendieras hoy)' },
  { lang: 'en', re: /unrealized result/i, use: 'Return (if you sold today)' },
  { lang: 'pt', re: /resultado n[aã]o realizado/i, use: 'Resultado (se vendesse hoje)' },
  { lang: 'de', re: /nicht realisiertes Ergebnis/i, use: 'Ergebnis (bei Verkauf heute)' },
  // Un nombre que nadie conoce para la versión web
  { lang: 'es', re: /Inversiones web/, use: 'la versión web de Inversiones' },
  { lang: 'es', re: /\bal costo\b|costo de compra/i, use: 'Invertido / "Sin precio, a lo invertido"' },
  { lang: 'es', re: /ganancia o p[eé]rdida|ganancia total|^En total$/i, use: 'Resultado' },
  { lang: 'es', re: /efectivo disponible/i, use: 'Para invertir' },
  // Depositado / Ganancia (25-nov-2026): una sola pareja en Resumen y Portafolio
  { lang: 'es', re: /\bpusiste\b|el mercado (sum[oó]|rest[oó])/i, use: 'Depositado / Ganancia / Pérdida' },
  { lang: 'en', re: /\byou put in\b|the market (added|took away)/i, use: 'Deposited / Gain / Loss' },
  { lang: 'pt', re: /voc[eê] colocou|o mercado (somou|tirou)/i, use: 'Depositado / Ganho / Perda' },
  { lang: 'de', re: /der Markt (gab dazu|nahm weg|brachte)/i, use: 'Eingezahlt / Gewinn / Verlust' },
]

/**
 * Claves que todavía usan un sinónimo retirado y que corrige el trabajo de la
 * vista de Inversiones (otra rama, en paralelo con F-1). Es un trinquete: el
 * test falla si aparece uno nuevo y también si una de estas ya no lo usa
 * (entonces se borra de la lista). Formato: 'lang:clave'.
 */
export const PENDING_INVEST_VIEW = new Set([])

/** Término canónico en un idioma (cae al español). */
export function term(id, lang = 'es') {
  const t = GLOSSARY[id]
  return t ? (t[lang] || t.es) : id
}
