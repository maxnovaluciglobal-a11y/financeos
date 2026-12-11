# Glosario de datos: nombres heredados y qué significan

Auditoría 360, DAT-11 (cierre de la parte de glosario, 11-dic-2026). El producto se llama **moyiq** (antes FinanceOS y MOY IQ), pero muchos nombres técnicos conservan el nombre viejo. **No se renombran:** cambiar el nombre de una base, una tabla o una clave local rompe los datos de quien ya usa la app (IndexedDB y localStorage no se migran solos) o las políticas y triggers de Supabase. Este glosario explica qué es cada uno.

Complementa `docs/esquema-base.md` (de dónde sale cada tabla) y `docs/retencion-datos.md` (cuánto se guarda).

## Prefijos y nombres de producto

| Nombre | Qué es | Por qué se llama así |
|---|---|---|
| `financeos`, `financeos-app`, `financeos-landing`, `financeos-prod` | Repos, base de IndexedDB histórica y proyecto de Supabase de moyiq | Nombre del producto hasta oct-2026 |
| `fnos_` | Prefijo de claves de `localStorage`, funciones SQL (`fnos_resolve_hash`, `fnos_license_id`…) y la versión de las licencias | Abreviatura de FinanceOS |
| `fos_` | Prefijo de claves de `localStorage` más viejas (filtros, avisos vistos por mes, como `fos_close_<mes>`) | Primera abreviatura; convive con `fnos_` |
| `FNOS-XXXX-XXXX-XXXX` | Formato de la clave de licencia Pro | Ídem |
| `fnos2:` | Prefijo de una copia de sincronización cifrada con frase de paso (modelo v2). Sin prefijo = modelo anterior (v1, llave derivada de la licencia) | Versión del sobre cifrado |
| `maxnova-invest`, `invest-web`, `invest_*` | MOY IQ Invest (módulo Inversiones) | Nombre del proyecto antes de integrarse |

## En el dispositivo (no sale del teléfono o navegador)

| Nombre | Qué guarda |
|---|---|
| IndexedDB `financeos` | Las finanzas de la primera cuenta que usó ese navegador (base histórica) |
| IndexedDB `financeos__<uid>` | Las finanzas de cualquier otra cuenta del mismo dispositivo (una base por cuenta, `core/deviceOwner.js`) |
| Stores `incomes`, `expenses`, `budgets`, `debts`, `goals`, `subscriptions`, `importBatches`, `recurring` | Datos financieros (`DATA_STORES` en `core/db/index.js`). `subscriptions` son las suscripciones que el usuario registra, no su plan de moyiq. `recurring` son los fijos |
| Stores `settings`, `security`, `backups` | Ajustes; bloqueo con PIN o biometría (hash del PIN, credencial WebAuthn, intentos: no viaja en respaldos ni sync); respaldos locales |
| `fnos_device_owner` | Cuenta activa del dispositivo `{ uid, email, at }` |
| `fnos_db_legacy_uid` | Dueña de la base histórica `financeos` (`?` = desconocida) |
| `fnos_acct__<uid>` / `fnos_acct__legacy` | Bolsa con las claves locales de una cuenta que no está activa |
| `fnos_account_switch_notice` | Aviso de una sola vez después de cambiar de cuenta (dispositivo, no de la cuenta) |
| `fnos_license_v2` | Licencia Pro de la cuenta activa (clave o hash) |
| `fnos_tasa_*`, `fnos_indicadores_v1` | Cotizaciones públicas en caché (del dispositivo, no de una cuenta) |
| `fnos_error_log` | Registro técnico local; solo sale si la persona lo marca al enviar comentarios |

Regla: toda clave `fos_`/`fnos_` es **de la cuenta activa** salvo las de `DEVICE_KEYS` en `core/deviceOwner.js`. Una clave nueva que no sea de una cuenta tiene que entrar en esa lista, o viaja en la bolsa al cambiar de cuenta.

## En el servidor (Supabase `financeos-prod`, compartido con Invest)

| Tabla | Qué es | Nombre que confunde |
|---|---|---|
| `licenses` | Licencias Pro emitidas (por hash `key_hash`, HMAC con pimienta desde el 20-oct) | La clave en claro no se guarda |
| `user_entitlements` | Plan de cada cuenta. `license_key` guarda el **hash**; la clave en claro solo mientras exista una copia del modelo anterior (trigger `forget_license_key_after_v2_sync`). Al 11-dic-2026: 0 claves en claro | `license_key` no es una clave |
| `synced_data` | Copia cifrada de la sincronización, una por licencia (`key_hash`) | "data" son finanzas cifradas, ilegibles para el servidor con v2 |
| `cloud_backups` | Respaldos cifrados en la nube por cuenta | Distinto del store local `backups` |
| `trial_emails` | Correos de la prueba de MOY IQ Invest cuando era un producto aparte (`invest-web`, jul-2026) | No es de la prueba de Pro actual |
| `trial_activation_emails` | Correos de los días 1, 3 y 10 de la prueba de Pro **con tarjeta** (licencia `is_trial` emitida por Stripe, oct-2026) | No es de la prueba sin tarjeta |
| `pro_trials`, `pro_trial_emails`, `pro_trial_tombstones` | Prueba de Pro sin tarjeta (desde el 26-nov). Tombstone = HMAC del correo, sin correo | |
| `starter_leads`, `demo_leads`, `diagnostico_leads`, `tax_calculator_leads`, `invest_leads`, `newsletter_signups` | Altas de formularios (doble opt-in) por origen | `*_leads` no son clientes |
| `crm_contacts`, `crm_activities`, `crm_funnel` | CRM interno (`?admin=crm`) | |
| `profiles` | Perfil de la cuenta heredado de Invest: correo, `capital` de Inversiones y columnas de su plan y prueba de cuando era aparte (`plan`, `trial_started_at`, `stripe_*`). Lo crea `handle_new_user` en `auth` | `plan` no es el plan de moyiq (ese está en `user_entitlements`) |
| `portfolio_holdings`, `watchlist`, `invest_operations`, `invest_alerts`, `invest_activity_days`, `invest_weekly_active` | Inversiones, por cuenta, **sin cifrado de extremo a extremo** | |
| `push_subscriptions` | Suscripciones de avisos push por licencia (hash) | |
| `report_email_sends`, `feedback_sends`, `nps_answers`, `help_progress` | Topes y estado de envíos; sin contenido | |
| `webhook_events`, `webhook_events_processed`, `subscription_expiry_pending`, `cancellation_requests` | Integración con Stripe | |
| `uptime_*`, `cron_health`, `cron_http_log`, `edge_function_errors`, `funnel_report_runs`, `leads_retention_*`, `account_deletions` | Operación y monitoreo; sin datos financieros | |

## Correos en la base (DAT-11, estado al 11-dic-2026)

- Con `CHECK` de formato: `starter_leads`, `demo_leads`, `diagnostico_leads`, `tax_calculator_leads`, `invest_leads`, `newsletter_signups`.
- Con índice único: `newsletter_signups (email, product)`, `crm_contacts (email, producto, origen)`, `trial_activation_emails`.
- Desde el 11-dic-2026 (migración `20261211120000_leads_email_unique`): las cinco tablas `*_leads` (starter, demo, diagnostico, tax_calculator, invest) tienen índice único en `lower(email)` (`<tabla>_email_lower_key`) y `CHECK email = lower(btrim(email))` (`<tabla>_email_normalized_check`). Las funciones `register_*_lead` siguen siendo las que deduplican (bloqueo por correo y búsqueda antes de insertar); la base es el respaldo.
