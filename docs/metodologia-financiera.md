# Metodología financiera de moyiq

Todos los umbrales viven en **`src/core/finance/policy.js`** y `policy.test.js` los fija. Coach (Diagnóstico), IQ Score, Modo Asesor, Reportes y sus PDF, Inicio, Panorama, Presupuestos, Metas y los avisos del teléfono leen de ahí. Para cambiar un número hay que cambiarlo en `policy.js` y en esta tabla.

Origen: auditoría de reglas del 08-dic-2026 (`02 - MOY IQ/01 - Estrategia e Inversion/2026-12-08-auditoria-reglas-financieras.md`), que encontró el mismo concepto definido con números distintos en varias pantallas.

| Concepto | Valor | Cómo se mide | Fuente |
|---|---|---|---|
| Tasa de ahorro, piso | 10 % | (ingreso − gasto) / ingreso del mes; por debajo, en riesgo | Clason, *The Richest Man in Babylon* ("aparta al menos el 10 %") · D2 |
| Tasa de ahorro, objetivo | 15 % por defecto | ídem; entre el piso y el objetivo, "en camino" | Curso de finanzas personales (75/10/15) · D2 |
| Tasa de ahorro, excelente | 20 % o más | ídem | D2 |
| Meta de ahorro del usuario | una sola: `settings.savingsTargetPct` | se fija una vez (Presupuestos o el asistente) y la leen Coach, IQ Score, Asesor, Reportes, Inicio y Panorama | D2, 12-dic-2026 (se retiró `savingGoalPct`, 25 % que nadie elegía) |
| Presupuesto "cerca del límite" | 80 % | gasto / límite efectivo de la categoría | Decisión de producto (FIN-16) |
| Aviso del teléfono por presupuesto | 90 % | ídem | Más tarde a propósito, para no avisar de más |
| Carga de deuda de consumo | ok < 20 % · atención 20–35 % · alta ≥ 35 % | cuotas mínimas personales **sin la hipoteca** / ingreso del mes | D4, 12-dic-2026 (antes 30/40 % con hipoteca incluida) |
| Deuda cara | Chile: tasa anual ≥ 17,23 % (la mitad de la TMC). Otros países: ≥ 15 %. Argentina y Venezuela: solo la tarjeta con saldo | campo `rate` y `settings.country`; la tarjeta con saldo e interés cuenta siempre | TMC de la CMF, certificado n.º 07/2026 (Diario Oficial 15-jul-2026), tramo ≥ 90 días, 50–200 UF: 34,46 % · D4. Con inflación alta un umbral fijo no sirve, por eso AR y VE no lo usan |
| Reglas de deuda | deuda cara antes de invertir · el mínimo no cubre el interés · pagar el total de la tarjeta | Coach (`debt_before_invest`, `debt_min_not_interest`, `card_pay_full`), Asesor y Deudas | D4 |
| Fondo de emergencia | escalonado: 1 mes (primer paso) · 3 meses (objetivo) · 6 meses en perfil independiente (freelancer, pyme) | ahorrado en la meta de emergencia / gasto esencial mensual | D3, 12-dic-2026 (se borró `emergencyFundMonths: 5`) |
| Base de gasto del fondo | promedio de los últimos 3 meses completos de **gasto esencial** (sin deseos, inversión ni ahorro); sin historia, el gasto proyectado del mes | `core/finance/emergency.js`, la misma para Coach, IQ Score, Asesor y Metas | D3 |
| Suscripciones | bajo < 3 % · alto ≥ 7 % · aviso fuerte ≥ 12 % | gasto mensual en suscripciones / ingreso | — |
| Plan de gasto (D1) | costos fijos 50–60 % · inversión 10 % · metas 5–10 % · gasto sin culpa 20–35 % | sobre el ingreso neto; `SPENDING_PLAN` y `spendingPlanSplit` | Ramit Sethi, *I Will Teach You to Be Rich* (plan de gasto consciente). Reemplaza al 50/30/20 |
| Págate primero | la meta de ahorro sale antes de gastar y **no es una categoría con límite** | Presupuestos (primera línea del reparto y del modelo), el asistente (paso 1 de reparto) y el ritmo del mes: "vas bien" se mide contra lo disponible después de apartar la meta (`paceVerdict` con `reserveRate`; "Te queda" no cambia; si la meta no cabe, el ritmo vuelve a la cuenta sin reserva) | Clason, Thaler y Clear · D1, R2 y R4 de la auditoría |
| Reparto sugerido del asistente | lo que queda tras el ahorro se reparte 55:30 entre costos fijos y gasto sin culpa | `budgetWizard.js` `splitSpendingPlan` | D1 |
| Gasto sin culpa (deseos) | máximo 35 % del **ingreso** | gastos con `type: 'Deseo'` / ingreso del mes; Asesor y Reportes avisan por encima | D1 (antes 30 %, regla 50/30/20) |
| Reportes, "Plan de gasto consciente" | págate primero ≥ meta · fijos ≤ 60 % · gasto sin culpa ≤ 35 % | `reportsModel.js` `spendingPlanRows`, la misma cuenta en pantalla y PDF | D1 (el PDF sumaba además la deuda total a las necesidades) |
| Metas | por **ritmo**, no por porcentaje | ¿lo disponible del mes alcanza el aporte que pide la fecha? (`goalStatus.js`) | UI-Q5 |

**Necesidad o deseo.** Un gasto nuevo se marca 'Deseo' si su categoría está en `LIFESTYLE_CATEGORIES`: Entretención, Ropa, Viajes, Deporte, Educación, Streaming, Música y Delivery. El resto se marca 'Necesidad'. Se cambia en Movimientos. El asistente de Presupuestos usa la misma separación. "Educación hijos" es necesidad.

## Decisiones aplicadas (12-dic-2026)

D1, D2, D3 y D4 están aplicadas. D5 (IQ Score v2), D6 (perfiles), D7 (tono) y D8 (Inversiones) se documentan abajo a medida que entran.
