# Metodología financiera de moyiq

Todos los umbrales viven en **`src/core/finance/policy.js`** y `policy.test.js` los fija. Coach (Diagnóstico), IQ Score, Modo Asesor, Reportes y sus PDF, Inicio, Panorama, Presupuestos, Metas y los avisos del teléfono leen de ahí. Para cambiar un número hay que cambiarlo en `policy.js` y en esta tabla.

Origen: auditoría de reglas del 08-dic-2026 (`02 - MOY IQ/01 - Estrategia e Inversion/2026-12-08-auditoria-reglas-financieras.md`), que encontró el mismo concepto definido con números distintos en varias pantallas.

| Concepto | Valor | Cómo se mide | Fuente |
|---|---|---|---|
| Tasa de ahorro, objetivo | 20 % | (ingreso − gasto) / ingreso del mes | Regla 50/30/20 |
| Tasa de ahorro, piso | 10 % | ídem; por debajo, atención | Clason, *The Richest Man in Babylon* ("aparta al menos el 10 %") |
| Presupuesto "cerca del límite" | 80 % | gasto / límite efectivo de la categoría | Decisión de producto (FIN-16) |
| Aviso del teléfono por presupuesto | 90 % | ídem | Más tarde a propósito, para no avisar de más |
| Carga de deuda | ok ≤ 30 % · atención ≤ 40 % · riesgo > 40 % | cuotas mínimas personales / ingreso del mes | FIN-11 (19-oct-2026) |
| Deuda cara | tasa anual > 15 % | campo `rate` de la deuda | Valor único para todos los países (pendiente D4) |
| Fondo de emergencia | 3 meses (ampliable a 6) · atención < 1 mes | ahorrado en la meta de emergencia / gasto mensual | Decisión de Walter, 10-jul-2026 |
| Base de gasto del fondo | promedio de los últimos 3 meses completos con gastos, sin inversión; sin historia, el gasto proyectado del mes | `core/finance/emergency.js`, la misma para Coach, IQ Score, Asesor y Metas | Unificado el 12-dic-2026 (antes: proyectado en Coach e IQ, promedio en Metas) |
| Suscripciones | bajo < 3 % · alto ≥ 7 % · aviso fuerte ≥ 12 % | gasto mensual en suscripciones / ingreso | — |
| Deseos | máximo 30 % del **ingreso** | gastos con `type: 'Deseo'` / ingreso del mes | Regla 50/30/20 |
| Metas | por **ritmo**, no por porcentaje | ¿lo disponible del mes alcanza el aporte que pide la fecha? (`goalStatus.js`) | UI-Q5 |

**Necesidad o deseo.** Un gasto nuevo se marca 'Deseo' si su categoría está en `LIFESTYLE_CATEGORIES`: Entretención, Ropa, Viajes, Deporte, Educación, Streaming, Música y Delivery. El resto se marca 'Necesidad'. Se cambia en Movimientos. El asistente de Presupuestos usa la misma separación. "Educación hijos" es necesidad.

## Pendiente de decisión (Walter)

D1–D8 del informe: método de presupuesto, meta de ahorro única (hoy Reportes usa además `savingGoalPct`, 25 %), fondo de emergencia escalonado, umbrales de deuda por país, IQ Score v2, perfiles que cambian reglas, tono de los textos e Inversiones.
