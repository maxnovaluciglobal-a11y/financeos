// src/pages/Investments/glossary/terms.js — glosario en contexto de Inversiones
// (benchmark 18-dic-2026, P3 / Fase 1.4). Un solo archivo con los 4 idiomas:
// cada término trae su nombre, UNA oración llana (def), un ejemplo de la vida
// diaria (ex) y las formas en que aparece dentro de los textos de la app
// (match: fuentes de RegExp sin distinguir mayúsculas), para que <TermText>
// subraye la palabra justa en cualquier idioma.
//
// Reglas: español neutro con "tú" (nunca voseo), alemán con "Sie"; explicar,
// nunca aconsejar (nada de "conviene", "deberías", comprar o vender). Los
// ejemplos usan cifras redondas y dicen que son un ejemplo.
// Viaja en el chunk de Inversiones (lo importa Term.jsx): no pesa en la carga
// inicial. glossary.test.js exige los 4 idiomas completos y que cada `match`
// encuentre la palabra en los textos donde se usa.

// Orden de "Lo básico" en la Ayuda (de lo más cotidiano a lo más técnico).
export const TERM_IDS = ['gain', 'dividend', 'etf', 'cash', 'volatility', 'badYear', 'ma', 'rebalance', 'projection', 'hypothetical']

export const TERMS = {
  gain: {
    es: {
      name: 'Ganancia total',
      def: 'Cuánto más (o menos) vale hoy tu dinero invertido frente a lo que pusiste desde que empezaste, sumando lo que cambió el precio y los dividendos que cobraste.',
      ex: 'Ejemplo: depositaste US$1.000 en total y hoy tu cuenta vale US$1.150. Tu ganancia total es +US$150 (+15 %).',
      match: ['ganancia total', 'desde que empezaste'],
    },
    en: {
      name: 'Total gain',
      def: 'How much more (or less) your invested money is worth today compared with what you put in since you started, adding up price changes and the dividends you received.',
      ex: 'Example: you deposited US$1,000 in total and today your account is worth US$1,150. Your total gain is +US$150 (+15%).',
      match: ['total gain', 'since you started'],
    },
    pt: {
      name: 'Ganho total',
      def: 'Quanto a mais (ou a menos) vale hoje o seu dinheiro investido em relação ao que você colocou desde que começou, somando a variação do preço e os dividendos recebidos.',
      ex: 'Exemplo: você depositou US$ 1.000 no total e hoje sua conta vale US$ 1.150. Seu ganho total é +US$ 150 (+15 %).',
      match: ['ganho total', 'desde que você começou'],
    },
    de: {
      name: 'Gesamtgewinn',
      def: 'Wie viel mehr (oder weniger) Ihr investiertes Geld heute wert ist als das, was Sie seit Ihrem Start eingezahlt haben, mit Kursänderungen und erhaltenen Dividenden zusammen.',
      ex: 'Beispiel: Sie haben insgesamt 1.000 US$ eingezahlt, heute ist Ihr Konto 1.150 US$ wert. Ihr Gesamtgewinn beträgt +150 US$ (+15 %).',
      match: ['Gesamtgewinn', 'seit Ihrem Start'],
    },
  },
  dividend: {
    es: {
      name: 'Dividendo',
      def: 'Una parte de las ganancias de una empresa o de un fondo que se paga en dinero a quienes tienen sus acciones, por lo general cada tres meses.',
      ex: 'Ejemplo: tienes 10 acciones y la empresa paga US$0,50 por acción. Recibes US$5 en tu cuenta del bróker.',
      match: ['dividendos?'],
    },
    en: {
      name: 'Dividend',
      def: 'A share of a company’s or fund’s profits paid in cash to the people who own its shares, usually every three months.',
      ex: 'Example: you own 10 shares and the company pays US$0.50 per share. You receive US$5 in your brokerage account.',
      match: ['dividends?'],
    },
    pt: {
      name: 'Dividendo',
      def: 'Uma parte do lucro de uma empresa ou de um fundo paga em dinheiro a quem tem as suas ações, geralmente a cada três meses.',
      ex: 'Exemplo: você tem 10 ações e a empresa paga US$ 0,50 por ação. Você recebe US$ 5 na sua conta da corretora.',
      match: ['dividendos?'],
    },
    de: {
      name: 'Dividende',
      def: 'Ein Teil des Gewinns eines Unternehmens oder Fonds, der in Geld an die Besitzer seiner Anteile ausgezahlt wird, meist alle drei Monate.',
      ex: 'Beispiel: Sie besitzen 10 Aktien und das Unternehmen zahlt 0,50 US$ pro Aktie. Sie erhalten 5 US$ auf Ihr Brokerkonto.',
      match: ['Dividenden?'],
    },
  },
  etf: {
    es: {
      name: 'ETF (fondo cotizado)',
      def: 'Un fondo que junta muchas acciones o bonos en una sola compra y que se compra y se vende en la bolsa igual que una acción.',
      ex: 'Ejemplo: con una sola parte de un ETF del S&P 500 tienes un pedacito de unas 500 empresas de EE. UU.',
      match: ['ETF', 'fondos?'],
    },
    en: {
      name: 'ETF (exchange-traded fund)',
      def: 'A fund that bundles many stocks or bonds into a single purchase and is bought and sold on the stock exchange just like a share.',
      ex: 'Example: with a single share of an S&P 500 ETF you own a small piece of about 500 US companies.',
      match: ['ETF', 'funds?'],
    },
    pt: {
      name: 'ETF (fundo negociado em bolsa)',
      def: 'Um fundo que reúne muitas ações ou títulos em uma só compra e é comprado e vendido na bolsa como uma ação.',
      ex: 'Exemplo: com uma única cota de um ETF do S&P 500 você tem um pedacinho de cerca de 500 empresas dos EUA.',
      match: ['ETF', 'fundos?'],
    },
    de: {
      name: 'ETF (börsengehandelter Fonds)',
      def: 'Ein Fonds, der viele Aktien oder Anleihen in einem einzigen Kauf bündelt und an der Börse wie eine Aktie gekauft und verkauft wird.',
      ex: 'Beispiel: Mit einem einzigen Anteil eines S&P-500-ETF besitzen Sie ein kleines Stück von rund 500 US-Unternehmen.',
      match: ['ETF', 'Fonds'],
    },
  },
  cash: {
    es: {
      name: 'Efectivo en el bróker',
      def: 'El dinero que está en tu cuenta de inversión pero todavía no compró nada: lo que depositaste o cobraste y no usaste.',
      ex: 'Ejemplo: depositaste US$500 y compraste por US$400. Los US$100 que quedan son tu efectivo en el bróker.',
      match: ['efectivo en el bróker', 'efectivo del bróker'],
    },
    en: {
      name: 'Cash at your broker',
      def: 'The money sitting in your investment account that has not bought anything yet: what you deposited or received and did not use.',
      ex: 'Example: you deposited US$500 and bought US$400 worth. The US$100 left is your cash at your broker.',
      match: ['cash at your broker'],
    },
    pt: {
      name: 'Dinheiro na corretora',
      def: 'O dinheiro que está na sua conta de investimento mas ainda não comprou nada: o que você depositou ou recebeu e não usou.',
      ex: 'Exemplo: você depositou US$ 500 e comprou US$ 400. Os US$ 100 que sobram são o seu dinheiro na corretora.',
      match: ['dinheiro na corretora'],
    },
    de: {
      name: 'Bargeld beim Broker',
      def: 'Das Geld auf Ihrem Anlagekonto, mit dem noch nichts gekauft wurde: was Sie eingezahlt oder erhalten und nicht verwendet haben.',
      ex: 'Beispiel: Sie haben 500 US$ eingezahlt und für 400 US$ gekauft. Die übrigen 100 US$ sind Ihr Bargeld beim Broker.',
      match: ['Bargeld beim Broker'],
    },
  },
  volatility: {
    es: {
      name: 'Volatilidad (riesgo)',
      def: 'Cuánto sube y baja un precio de un día a otro: más volatilidad quiere decir saltos más grandes, hacia arriba y hacia abajo.',
      ex: 'Ejemplo: un precio que se mueve 1 % al día es menos volátil que uno que se mueve 5 % al día, aunque al final del año terminen igual.',
      match: ['volatilidad', 'riesgo'],
    },
    en: {
      name: 'Volatility (risk)',
      def: 'How much a price goes up and down from one day to the next: more volatility means bigger jumps, both up and down.',
      ex: 'Example: a price that moves 1% a day is less volatile than one that moves 5% a day, even if both end the year in the same place.',
      match: ['volatility', 'risk'],
    },
    pt: {
      name: 'Volatilidade (risco)',
      def: 'Quanto um preço sobe e desce de um dia para o outro: mais volatilidade quer dizer saltos maiores, para cima e para baixo.',
      ex: 'Exemplo: um preço que se move 1 % ao dia é menos volátil que um que se move 5 % ao dia, mesmo que no fim do ano terminem iguais.',
      match: ['volatilidade', 'risco'],
    },
    de: {
      name: 'Volatilität (Risiko)',
      def: 'Wie stark ein Kurs von einem Tag zum nächsten steigt und fällt: mehr Volatilität bedeutet größere Sprünge, nach oben wie nach unten.',
      ex: 'Beispiel: Ein Kurs, der sich 1 % am Tag bewegt, ist weniger volatil als einer, der sich 5 % am Tag bewegt, auch wenn beide das Jahr gleich beenden.',
      match: ['Volatilität', 'Risiko'],
    },
  },
  badYear: {
    es: {
      name: 'Caída en un mal año',
      def: 'Cuánto bajó un tipo de inversión en uno de sus peores años recientes. Sirve para imaginar un mal momento en dinero, no para adivinar el año que viene.',
      ex: 'Ejemplo: en 2008 un fondo amplio de acciones del mundo bajó cerca de 40 %: US$1.000 pasaron a valer unos US$600 y se recuperaron en los años siguientes.',
      match: ['un mal año', 'un año muy malo'],
    },
    en: {
      name: 'Drop in a bad year',
      def: 'How much a type of investment fell in one of its worst recent years. It helps you picture a bad moment in money, not guess what next year will bring.',
      ex: 'Example: in 2008 a broad world stock fund fell about 40%: US$1,000 became about US$600 and recovered over the following years.',
      match: ['a bad year', 'a very bad year'],
    },
    pt: {
      name: 'Queda em um ano ruim',
      def: 'Quanto um tipo de investimento caiu em um dos seus piores anos recentes. Serve para imaginar um momento ruim em dinheiro, não para adivinhar o próximo ano.',
      ex: 'Exemplo: em 2008 um fundo amplo de ações do mundo caiu cerca de 40 %: US$ 1.000 passaram a valer uns US$ 600 e se recuperaram nos anos seguintes.',
      match: ['um ano ruim', 'um ano muito ruim'],
    },
    de: {
      name: 'Rückgang in einem schlechten Jahr',
      def: 'Wie stark eine Anlageart in einem ihrer schlechtesten Jahre der letzten Zeit gefallen ist. Es hilft, sich eine schlechte Phase in Geld vorzustellen, nicht das nächste Jahr vorherzusagen.',
      ex: 'Beispiel: 2008 fiel ein breiter Weltaktienfonds um etwa 40 %: Aus 1.000 US$ wurden rund 600 US$, die sich in den folgenden Jahren erholten.',
      match: ['einem schlechten Jahr', 'einem sehr schlechten Jahr'],
    },
  },
  ma: {
    es: {
      name: 'Media de 20, 50, 100 o 200 días',
      def: 'Es el precio promedio de los últimos 20, 50, 100 o 200 días de bolsa: suaviza los saltos de cada día y muestra hacia dónde venía yendo el precio.',
      ex: 'Ejemplo: si el pan costó en promedio $1.000 en los últimos 50 días y hoy cuesta $950, hoy está 5 % bajo su media de 50 días.',
      match: ['medias? de \\d[\\d, yo]* días'],
    },
    en: {
      name: '20, 50, 100 or 200-day average',
      def: 'The average price over the last 20, 50, 100 or 200 trading days: it smooths out daily jumps and shows which way the price had been heading.',
      ex: 'Example: if bread cost $1.00 on average over the last 50 days and costs $0.95 today, today it is 5% below its 50-day average.',
      match: ['\\d[\\d, andor]*-day averages?'],
    },
    pt: {
      name: 'Média de 20, 50, 100 ou 200 dias',
      def: 'É o preço médio dos últimos 20, 50, 100 ou 200 dias de bolsa: suaviza os saltos de cada dia e mostra para onde o preço vinha indo.',
      ex: 'Exemplo: se o pão custou em média $ 10 nos últimos 50 dias e hoje custa $ 9,50, hoje está 5 % abaixo da média de 50 dias.',
      match: ['médias? de \\d[\\d, eou]* dias'],
    },
    de: {
      name: '20-, 50-, 100- oder 200-Tage-Durchschnitt',
      def: 'Der Durchschnittspreis der letzten 20, 50, 100 oder 200 Börsentage: Er glättet die täglichen Sprünge und zeigt, in welche Richtung der Kurs zuletzt lief.',
      ex: 'Beispiel: Hat Brot in den letzten 50 Tagen im Schnitt 1,00 € gekostet und kostet heute 0,95 €, liegt es heute 5 % unter seinem 50-Tage-Durchschnitt.',
      match: ['\\d[\\d\\-, undoder]*-Tage-Durchschnitt\\w*'],
    },
  },
  rebalance: {
    es: {
      name: 'Rebalancear',
      def: 'Volver a acercar tu reparto al que tú elegiste, porque con el tiempo lo que más sube pasa a pesar más. Es una decisión tuya: moyiq solo muestra la distancia.',
      ex: 'Ejemplo: elegiste mitad y mitad, un activo subió y ahora es 70 % y 30 %. Rebalancear es llevarlo otra vez cerca de 50 % y 50 %.',
      match: ['rebalancear', 'ajustes para llegar'],
    },
    en: {
      name: 'Rebalancing',
      def: 'Bringing your mix back toward the one you chose, because over time whatever rises most ends up weighing more. It is your decision: moyiq only shows the gap.',
      ex: 'Example: you chose half and half, one asset rose and now it is 70% and 30%. Rebalancing is bringing it back close to 50% and 50%.',
      match: ['rebalanc\\w*', 'adjustments to get there'],
    },
    pt: {
      name: 'Rebalancear',
      def: 'Aproximar de novo a sua divisão daquela que você escolheu, porque com o tempo o que mais sobe passa a pesar mais. A decisão é sua: o moyiq só mostra a distância.',
      ex: 'Exemplo: você escolheu metade e metade, um ativo subiu e agora é 70 % e 30 %. Rebalancear é levar de novo para perto de 50 % e 50 %.',
      match: ['rebalancear', 'ajustes para chegar'],
    },
    de: {
      name: 'Rebalancing',
      def: 'Ihre Aufteilung wieder an die von Ihnen gewählte annähern, denn mit der Zeit wiegt das, was am stärksten steigt, mehr. Die Entscheidung liegt bei Ihnen: moyiq zeigt nur den Abstand.',
      ex: 'Beispiel: Sie haben halb und halb gewählt, ein Wert ist gestiegen und jetzt sind es 70 % und 30 %. Rebalancing heißt, wieder in die Nähe von 50 % und 50 % zu kommen.',
      match: ['Rebalancing', 'Anpassungen zum Ziel'],
    },
  },
  projection: {
    es: {
      name: 'Proyección',
      def: 'Una cuenta de cuánto podría valer tu dinero en el futuro según supuestos; como nadie sabe cómo le irá al mercado, se muestra como un rango de caminos posibles y no como una sola cifra.',
      ex: 'Ejemplo: con US$100 al mes durante 10 años y un 6 % real típico, el camino malo podría terminar cerca de US$10.000, el típico cerca de US$17.000 y el bueno cerca de US$28.000.',
      match: ['proyecci[oó]n(es)?'],
    },
    en: {
      name: 'Projection',
      def: 'An estimate of what your money could be worth in the future based on assumptions; since nobody knows how the market will do, it is shown as a range of possible paths rather than a single figure.',
      ex: 'Example: with US$100 a month for 10 years and a typical 6% real return, the bad path could end near US$10,000, the typical one near US$17,000 and the good one near US$28,000.',
      match: ['projections?'],
    },
    pt: {
      name: 'Projeção',
      def: 'Uma conta de quanto o seu dinheiro poderia valer no futuro com base em suposições; como ninguém sabe como o mercado vai se sair, ela aparece como uma faixa de caminhos possíveis e não como um único número.',
      ex: 'Exemplo: com US$ 100 por mês durante 10 anos e 6 % real típico, o caminho ruim poderia terminar perto de US$ 10.000, o típico perto de US$ 17.000 e o bom perto de US$ 28.000.',
      match: ['proje[cç][aã]o', 'proje[cç][oõ]es'],
    },
    de: {
      name: 'Projektion',
      def: 'Eine Rechnung, wie viel Ihr Geld in Zukunft wert sein könnte, auf Grundlage von Annahmen; da niemand weiß, wie sich der Markt entwickelt, erscheint sie als Spanne möglicher Wege statt als eine einzige Zahl.',
      ex: 'Beispiel: Mit 100 US$ im Monat über 10 Jahre und typischen 6 % real könnte der schlechte Weg bei etwa 10.000 US$ enden, der typische bei etwa 17.000 US$ und der gute bei etwa 28.000 US$.',
      match: ['Projektion(en)?'],
    },
  },
  hypothetical: {
    es: {
      name: 'Hipotético',
      def: 'Una cifra calculada con supuestos, no un resultado real ni una promesa: muestra qué pasaría si esos supuestos se cumplieran.',
      ex: 'Ejemplo: «si apartas US$50 al mes durante 10 años al 6 % anual, tendrías unos US$8.200» es hipotético: el 6 % no está garantizado.',
      match: ['hipotétic[oa]s?'],
    },
    en: {
      name: 'Hypothetical',
      def: 'A figure calculated from assumptions, not a real result or a promise: it shows what would happen if those assumptions held.',
      ex: 'Example: “if you set aside US$50 a month for 10 years at 6% a year, you would have about US$8,200” is hypothetical: the 6% is not guaranteed.',
      match: ['hypothetical'],
    },
    pt: {
      name: 'Hipotético',
      def: 'Um número calculado com suposições, não um resultado real nem uma promessa: mostra o que aconteceria se essas suposições se cumprissem.',
      ex: 'Exemplo: «se você separar US$ 50 por mês durante 10 anos a 6 % ao ano, teria cerca de US$ 8.200» é hipotético: os 6 % não são garantidos.',
      match: ['hipotétic[oa]s?'],
    },
    de: {
      name: 'Hypothetisch',
      def: 'Eine aus Annahmen berechnete Zahl, kein echtes Ergebnis und kein Versprechen: Sie zeigt, was passieren würde, wenn die Annahmen zuträfen.',
      ex: 'Beispiel: „Wenn Sie 10 Jahre lang 50 US$ im Monat zu 6 % pro Jahr zurücklegen, hätten Sie etwa 8.200 US$“ ist hypothetisch: Die 6 % sind nicht garantiert.',
      match: ['hypothetisch\\w*'],
    },
  },
}

export const TERM_LANGS = ['es', 'en', 'pt', 'de']

/** El término en el idioma pedido (o en español). null si el id no existe. */
export function termEntry(id, lang = 'es') {
  const t = TERMS[id]
  if (!t) return null
  return t[lang] || t.es
}

/**
 * Parte `text` en trozos [{ text, id? }] marcando la PRIMERA aparición de cada
 * término de `ids` (en ese orden de prioridad, sin solaparse). Puro: lo usa
 * <TermText> y se prueba sin React.
 */
export function splitTerms(text, ids, lang = 'es') {
  const src = String(text ?? '')
  if (!src || !ids?.length) return [{ text: src }]
  const hits = []
  for (const id of ids) {
    const e = termEntry(id, lang)
    if (!e) continue
    let best = null
    for (const m of e.match || []) {
      let re
      try { re = new RegExp(m, 'iu') } catch { continue }
      const r = re.exec(src)
      if (r && r[0] && (!best || r.index < best.index)) best = { index: r.index, end: r.index + r[0].length }
    }
    if (best && !hits.some(h => best.index < h.end && best.end > h.index)) hits.push({ ...best, id })
  }
  if (!hits.length) return [{ text: src }]
  hits.sort((a, b) => a.index - b.index)
  const out = []
  let at = 0
  for (const h of hits) {
    if (h.index > at) out.push({ text: src.slice(at, h.index) })
    out.push({ text: src.slice(h.index, h.end), id: h.id })
    at = h.end
  }
  if (at < src.length) out.push({ text: src.slice(at) })
  return out
}
