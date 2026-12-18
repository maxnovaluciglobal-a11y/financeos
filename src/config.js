// ─────────────────────────────────────────────────────────────────────────────
// FinanceOS — config.js
// Archivo de configuración centralizado para licencias Pro y Enterprise.
// ESTE es el único archivo que necesitas editar para personalizar la app.
// No toques ningún otro archivo a menos que quieras cambiar lógica de negocio.
// ─────────────────────────────────────────────────────────────────────────────

import { STORE_BUILD } from './native/storeBuild.js'

const config = {

  // ── IDENTIDAD ──────────────────────────────────────────────────────────────
  // Rebranding moyiq: mergeado y en producción (10-sep-2026). Falta búsqueda
  // de marca paga confirmada (alcance legal, no de código) — ver memoria
  // financeos_renaming_moy_ronda. Walter compró moyiq.app el 11-sep sin
  // esperar esa confirmación. moyiq.app es ahora el dominio PRIMARIO (11-sep):
  // DNS + hosting en Vercel (app./demo. incluidos) + Resend para envío.
  // El dominio anterior de FinanceOS se desconectó el 20-oct-2026 (decisión
  // de Walter): la app solo vive en app.moyiq.app y demo.moyiq.app.
  app: {
    name:        'moyiq',              // Nombre que aparece en sidebar y título
    tagline:     'Tu dinero, bajo control total',
    version:     '1.5.0',
    supportEmail:'support@moyiq.app',  // Aparece en Ajustes > soporte
    website:     'https://moyiq.app',
    logoText:    'MI',                  // Iniciales para favicon SVG si no hay imagen
  },

  // ── DEFAULTS DEL USUARIO ───────────────────────────────────────────────────
  defaults: {
    currency:            'CLP',   // 'CLP' | 'USD' | 'EUR' | 'VES' | 'MXN' | 'ARS' | 'COP'
    language:            'es',    // 'es' | 'en'
    theme:               'system', // 'system' | 'light' | 'dark' (N4: sigue a prefers-color-scheme)
    // Meta de ahorro: tampoco es un default acá. La elige la persona en
    // Presupuestos (settings.savingsTargetPct); sin elegir, 15 % (policy.js, D2).
    // Fondo de emergencia: no es un ajuste. Lo fija core/finance/policy.js
    // (EMERGENCY.targetMonths = 3); el viejo `emergencyFundMonths: 5` nadie lo leía.
  },

  // ── MONEDAS DISPONIBLES ────────────────────────────────────────────────────
  // Agrega o elimina monedas según tu mercado objetivo.
  currencies: [
    { code: 'CLP', label: 'CLP — Peso chileno',     symbol: '$'   },
    { code: 'USD', label: 'USD — Dólar',             symbol: 'US$' },
    { code: 'EUR', label: 'EUR — Euro',              symbol: '€'   },
    { code: 'VES', label: 'VES — Bolívar',           symbol: 'Bs.' },
    { code: 'MXN', label: 'MXN — Peso mexicano',    symbol: '$'   },
    { code: 'ARS', label: 'ARS — Peso argentino',   symbol: '$'   },
    { code: 'COP', label: 'COP — Peso colombiano',  symbol: '$'   },
    { code: 'PEN', label: 'PEN — Sol peruano',       symbol: 'S/.' },
  ],

  // ── CATEGORÍAS DE INGRESOS ─────────────────────────────────────────────────
  // Personaliza para tu audiencia. Ej: si tus clientes son freelancers,
  // agrega 'Proyecto web', 'Consultoría', etc.
  categoriesIncome: [
    'Salario',
    'Freelance',
    'Inversión',
    'Arriendo',
    'Bono',
    'Pensión',
    'Negocio propio',
    'Otro',
  ],

  // ── CATEGORÍAS DE GASTOS ───────────────────────────────────────────────────
  categoriesExpense: [
    'Vivienda',
    'Alimentación',
    'Transporte',
    'Salud',
    'Educación',
    'Entretención',
    'Servicios',
    'Ropa',
    'Tecnología',
    'Mascota',
    'Inversión',
    'Propiedad',
    'Otros',
  ],

  // ── COLORES POR CATEGORÍA ──────────────────────────────────────────────────
  // Asigna un color hex a cada categoría. Si una categoría no tiene color
  // asignado aquí, usa el fallback '#878B93'.
  // Paleta derivada de la marca moyiq (morados, colores de dato y grises de
  // tokens.css) — cosmético, sin relación con datos financieros reales.
  categoryColors: {
    Vivienda:        '#3C2282',   // purple-700
    Alimentación:    '#1FB57A',   // green-500
    Transporte:      '#B07414',   // amber-600
    Salud:           '#0E8C8C',   // teal-600
    Educación:       '#6B6F78',   // gray-600
    Entretención:    '#E5484D',   // red-500
    Servicios:       '#0E7A50',   // green-700
    Ropa:            '#F5A524',   // amber-500
    Tecnología:      '#8169C6',   // purple-400
    Mascota:         '#B45309',   // amber-700
    Propiedad:       '#6045AE',   // purple-500
    Otros:           '#3F4249',   // gray-700
    Salario:         '#3C2282',
    Freelance:       '#0E8C8C',
    Inversión:       '#6B6F78',
    Arriendo:        '#B07414',
    Bono:            '#1FB57A',
    Pensión:         '#3F4249',
    'Negocio propio':'#0E7A50',
  },

  // ── EMOJIS POR CATEGORÍA (opcional) ────────────────────────────────────────
  // Se muestran junto al nombre en chips de captura rápida para hacer el
  // registro más ágil y amigable (inspirado en apps de gastos LATAM). Si una
  // categoría no tiene emoji, simplemente se muestra el nombre sin icono.
  categoryEmojis: {
    Vivienda:        '🏠',
    Alimentación:    '🛒',
    Transporte:      '🚗',
    Salud:           '⚕️',
    Educación:       '📚',
    Entretención:    '🎬',
    Servicios:       '💡',
    Ropa:            '👕',
    Tecnología:      '💻',
    Mascota:         '🐾',
    Propiedad:       '🏢',
    Inversión:       '📈',
    Otros:           '📦',
    Salario:         '💼',
    Freelance:       '🧑‍💻',
    Arriendo:        '🔑',
    Bono:            '🎁',
    Pensión:         '🏦',
    'Negocio propio':'🏪',
  },

  // ── MÉTODOS DE PAGO ────────────────────────────────────────────────────────
  // Fuente única (QuickAdd, formulario de gasto de Movements). El VALOR guardado
  // sigue en español, como las categorías y las recurrencias; la etiqueta que ve
  // el usuario sale de las claves i18n 'method.<valor>' (methodLabel en utils).
  // Antes había 3 listas distintas (esta, utils/index.js y Movements).
  paymentMethods: [
    'Débito',
    'Crédito',
    'Efectivo',
    'Transferencia',
    'Billetera digital',
    'Otro',
  ],

  // ── DECIMALES POR MONEDA ──────────────────────────────────────────────────
  // Cuántos decimales acepta el teclado de QuickAdd. Lo que no está acá usa 2.
  // Mapa explícito a propósito: Intl da resultados distintos según el navegador
  // para COP (ISO dice 2, en la práctica nadie usa centavos). Con 0 decimales
  // la tecla "," del teclado se reemplaza por "000".
  currencyDecimals: { CLP: 0, COP: 0, PYG: 0, JPY: 0, KRW: 0, VND: 0, ISK: 0 },

  // ── RECURRENCIAS ───────────────────────────────────────────────────────────
  recurrences: [
    'Único',
    'Semanal',
    'Quincenal',
    'Mensual',
    'Anual',
  ],

  // ── COLORES DE LA APP (BRAND) ──────────────────────────────────────────────
  // Para cambiar el color primario (verde por defecto), edita estos valores.
  // Luego copia los mismos valores en src/styles/globals.css → :root
  // para que afecten también los estilos CSS que no usan este config.
  brand: {
    primary:      '#3C2282', // morado 700 — color principal (acción, estructura)
    primaryLight: '#F4F1FB', // morado 50 — fondo claro del color principal
    primaryMid:   '#7A21FF', // violeta de acción (nivel 3) — "+" y pestaña activa
  },

  // ── FEATURES ON/OFF ────────────────────────────────────────────────────────
  // Activa o desactiva módulos según el plan que estás vendiendo.
  features: {
    budgets:      true,  // Módulo de presupuestos
    debts:        true,  // Módulo de deudas
    goals:        true,  // Módulo de metas
    reports:      true,  // Módulo de reportes
    exportCSV:    true,  // Botón exportar CSV
    exportJSON:   true,  // Botón exportar JSON
    importJSON:   true,  // Botón importar JSON
    darkMode:     true,  // Toggle de tema oscuro
    demoData:     true,  // Botón "Cargar demo" en Ajustes
    onboarding:   true,  // Pantalla de bienvenida al primer uso
    // Límites de Inversiones en Starter (decisión del 26-nov-2026): construidos y
    // APAGADOS hasta tener la licencia comercial de los datos de precios y 100
    // usuarios activos por semana. Con true, Starter queda en 1 portafolio de
    // hasta 10 posiciones, 10 activos en Siguiendo, Tus tramos para 3 activos,
    // alertas de precio solo dentro de la app e importar CSV/Excel solo en Pro
    // (utils/investLimits.js). Con false (hoy) nada cambia para nadie.
    investStarterLimits: false,
    // Resumen de la tarjeta en PDF o captura (benchmark 3.4, Pro para 2027):
    // construido y APAGADO mientras el cobro está pausado (vuelve ~6-ene-2027).
    // Con true, Starter ve qué hace y la oferta de Pro (ProGate) y Pro lo usa;
    // con false (hoy) lo usa cualquiera. Qué plan es Pro: utils/plans.js.
    statementImportProOnly: false,
  },

  // ── ONBOARDING ─────────────────────────────────────────────────────────────
  onboarding: {
    enabled:       true,
    welcomeTitle:  'Bienvenido a moyiq',
    welcomeText:   'Tus datos se guardan en este dispositivo. Cifrado de extremo a extremo.',
    steps: [
      { id: 'currency',    title: 'Elige tu moneda',         desc: '¿Con qué moneda trabajas día a día?' },
      { id: 'income',      title: 'Tu ingreso principal',    desc: '¿Cuánto recibes este mes?' },
      { id: 'goal',        title: 'Meta de ahorro',          desc: '¿Qué porcentaje quieres ahorrar?' },
    ],
  },

  // ── DISCLAIMER LEGAL ───────────────────────────────────────────────────────
  // Aparece en el footer de Ajustes y en los reportes.
  legalDisclaimer: 'Orientación general sobre finanzas personales. No constituye asesoría financiera, tributaria ni legal certificada. Consulta a un profesional para decisiones financieras importantes.',

  // ── PLAN / TIER (fallback para features gating) ───────────────────────────
  // El plan REAL viene de la licencia validada (usePlan → getLicensePlan()).
  // Esto es solo el fallback si no hay licencia cacheada — o sea, el plan de
  // cualquiera que nunca compró Pro. Desde el 12-sep-2026 ese es el plan
  // gratis real (Starter), no un remanente del viejo "Personal" de pago único.
  // 'starter' | 'pro' | 'enterprise'
  plan: 'starter',

  // ── PRECIOS (fuente única en la app) ───────────────────────────────────────
  // Los leen ProGate, LicenseGate, DemoShell y las claves i18n con {m}/{y}
  // (vía utils/pricing.js). Deben coincidir con los Payment Links de Stripe y
  // con la landing (repo aparte: financeos-landing, no lee este archivo).
  //
  // Prueba de Pro (modelo A, decisión del 26-nov-2026): 30 días de Pro SIN
  // (14 hasta la decisión 5 del 18-dic-2026; el servidor lo fija en
  // start_pro_trial(), migración 20261218120000_pro_trial_30_days.sql)
  // tarjeta que la cuenta empieza en la app (core/proTrial.js → RPC
  // start_pro_trial). Ya no hay prueba con tarjeta: comprar durante o después de
  // la prueba va directo a los Payment Links sin prueba.
  // checkoutUrl / checkoutUrlAnnual: Payment Links de Pro SIN prueba (mensual
  // …fnO00 = plink_1UEgvJ…, anual …fnO01 = plink_1UEgve…). Los links con prueba
  // de 14 días con tarjeta (…fnO04 / …fnO05) ya no se ofrecen, pero
  // stripe-webhook los sigue reconociendo (quien tenga uno abierto o guardado).
  pricing: {
    proMonthly: 4.99, proAnnual: 39.99, currency: 'USD', trialDays: 30,
    noCardTrial: true,
    // AND-5: la compilación de las tiendas no vende ni enlaza a Stripe (storeBuild.js).
    checkoutUrl: STORE_BUILD ? '' : 'https://buy.stripe.com/6oU9AM8Ht3aggzi8qZfnO00',
    checkoutUrlAnnual: STORE_BUILD ? '' : 'https://buy.stripe.com/3cI14gbTF7qwbeYaz7fnO01',
  },

}

export default config
