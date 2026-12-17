// src/components/onboardingNext.js — "Siguiente paso sugerido" del paso 3 del
// onboarding (Onboarding.jsx). Pura, para testearla sin React.
// C-08 (revisión integral, 17-dic-2026): enjoyMargin lleva a Presupuestos y
// PAGE_LABEL no tenía 'budgets': el enlace decía "Abrir {undefined}".
// onboardingNext.test.js exige que cada destino tenga su etiqueta.

// Página a la que lleva cada factor del IQ Score.
export const NEXT_PAGE = { cashFlow: 'income', emergencyCushion: 'goals', debtLoad: 'debts', goalsProgress: 'goals', enjoyMargin: 'budgets', dataConsistency: 'movements' }
// Clave i18n del nombre de cada página destino.
export const PAGE_LABEL = { income: 'nav.income', goals: 'nav.goals', debts: 'nav.debts', budgets: 'nav.budgets', movements: 'nav.expenses' }
