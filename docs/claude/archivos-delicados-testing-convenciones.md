# Archivos delicados, testing, convenciones y gotchas de verificación (detalle)

> Movido desde `CLAUDE.md` el 13-dic-2026 sin cambios de contenido (recorte del CLAUDE.md). Las reglas no negociables siguen resumidas en `CLAUDE.md`.

## Archivos delicados

- `src/core/db/migrations.js` — `DB_VERSION` y los pasos de esquema versionados (fuente de verdad; `index.js` solo hace wiring)
- `src/utils/licenseValidator.js` — formato `FNOS-XXXX-XXXX-XXXX`. También tiene `clearServerEntitlement`/`resetPasswordForEmail`/`registerStarterLead` — el `useEffect` de sincronización de entitlement en `App.jsx` repone el plan server-side en cada carga, así que "desactivar" algo acá SIEMPRE necesita limpiar el lado server (`user_entitlements`), no solo localStorage (ver memoria `financeos_moy_iq_licencia_root_cause_fix_20260914` si este bug reaparece)
- `src/utils/taxCalcCL.js` — UTM de Chile hardcodeada, se queda vieja
- `src/utils/taxCalcDE.js` — Beitragsbemessungsgrenze DE + Grundfreibetrag hardcodeados
- `src/utils/apvCalc.js` — fórmula de valor futuro
- `src/utils/taxIdValidation.js` — checksums de ID fiscal (6 países), tiene tests en `taxIdValidation.test.js`
- `src/pages/Import/fileParser.js` — `GENERIC_WORDS` en `suggestCategory()`: sin esa lista de exclusión, palabras de cartola como "COMPRA"/"PAGO" generan falsos positivos en la sugerencia de categoría (bug real, atrapado por `fileParser.test.js` antes de llegar a producción)
- `supabase/functions/stripe-webhook/` — el branch de `checkout.session.completed` es lo único que emite licencias pagas. Desde 2026-09-05 la lógica vive en `webhookLogic.ts` (firma, guards, `planFromAmount`, llamadas a Supabase/Resend), con 120 tests vía vitest (`webhookLogic.test.ts`, fetch mockeado; 19-oct-2026) — `index.ts` es solo wiring y NO se testea (lee `Deno.env.get()`, no importable desde Node). Correr `npm test` antes de deployar; un error acá rompe la entrega de licencias a clientes nuevos. `CHECKOUT_EVENT_TYPES` vive una sola vez en `webhookLogic.ts` — no volver a hardcodear la lista de eventos en `index.ts` (así se desincronizó una vez, ver auditoría 2026-09-01 más abajo). **Clave de Resend (19-oct-2026, auditoría 360 C-05):** `index.ts` la arma con `resolveResendApiKey` (`_shared/resendKey.ts`): `NURTURE_RESEND_API_KEY` (cuenta de empresa, scopeada a `moyiq.app`) primero y `RESEND_API_KEY` solo de respaldo, porque ese secret es del 29-jun y da 403 desde `@moyiq.app`; el aviso interno de "pagó y no recibió su clave" usa la misma clave, así que un fallo ahí es silencioso. `send-report-email` igual. La prueba de punta a punta con un pago real queda para el primer pago (o un pago de prueba de Walter): este camino nunca se probó en vivo.
- `docs/novedades.html` (vive en `../financeos-landing/docs/`, no en este repo) — histórico, preservar

## Testing (desde 2026-08-22)

`npm test` corre vitest sobre `src/**/*.test.js`, `api/**/*.test.js`, `supabase/functions/**/*.test.ts` y `scripts/**/*.test.js` (1344 tests en 86 archivos al 19-oct-2026; GitHub Actions lo corre en cada push y PR a `main`). Antes del 2026-08-22 no había ningún test en el repo. `vitest.config.js` está separado de `vite.config.js` a propósito (no carga el plugin de React ni VitePWA) y corre en `environment: 'node'`, con `esbuild.jsx: 'automatic'` para poder renderizar componentes con `renderToStaticMarkup` (ver `components/planOffer.test.js`, que reemplaza `useT`, y `pages/legal/legal.test.js`, que renderiza el contenido sin contexto). Cobertura: funciones puras de `src/utils/` (impuestos por país, `apvCalc`, `taxIdValidation`, `fileParser`, `pricing`, `deepLink`…), `api/fixer.js`, `AppContext.jsx` (reducer, 36 tests por dominio), `core/db/migrations.js` (motor de migraciones de IndexedDB vía `fake-indexeddb`, ver sección de arriba), la lógica de las Edge Functions (`*Logic.test.ts` con fetch mockeado), el guard de `deploy.sh` (`scripts/deployGuard.test.js`) y `supabase/config.toml`. **No** cubre nada que toque DOM real ni las acciones async de `AppContext` (dependen de `document`/`Blob`/`FileReader`, fuera del alcance de `environment: 'node'` a propósito); eso se verifica a mano o con un navegador headless contra un build local.

## Convenciones sensibles al no violar

**Checkbox: siempre con `style={{width:16, height:16, flexShrink:0}}`.** La regla global `input { width:100% }` en `globals.css` aplica también a checkboxes; sin este override el checkbox ocupa el ancho completo del contenedor flex y empuja el texto lejos. Ver `Debts/Income/Movements/Steuer`.

**Agregar un país nuevo requiere tocar estos lugares:**
1. `src/data/countries.js` — `COUNTRIES` (código + moneda sugerida); de ahí leen el onboarding (con `CountryBadge`) y el `CountrySelect` de Ajustes. La plantilla de perfil ya no depende del país (09-oct-2026): la elige la pregunta "¿Trabajas por tu cuenta?" del onboarding (`templateIdForProfile`/`profileTemplateSettings` en `data/templates.js`)
2. i18n — clave `country.<CODE>` en los 4 idiomas
3. `Dashboard/CountryTool.jsx` — map `TOOL_BY_COUNTRY`
4. `layout/navConfig.js` — entry con `countries: ['XX']` y `cc: 'XX'` (el nav dibuja `CountryBadge`)
5. `App.jsx` + `demo/DemoShell.jsx` — lazy import + case
6. Página `pages/<Tool>/index.jsx` — usando `useT()` para todos los textos
7. `src/i18n/{es,en,pt,de}.js` — claves de la página en los 4 idiomas

**Agregar un idioma nuevo requiere** (lugares verificados con `grep` el 19-oct-2026; los diccionarios viven en `src/i18n/<code>.js`, `translations.js` solo los agrega):
1. `src/i18n/<code>.js` exportando `<code>` con paridad completa de claves (`translate.test.js` lo exige) y su loader en `src/i18n/langCache.js`
2. `src/i18n/translations.js` (el objeto `translations` y `SUPPORTED_LANGUAGES`) y `SUPPORTED_LANGS` en `src/i18n/translate.js`
3. `LANGUAGE_OPTIONS` en `pages/Settings/CurrencyScreen.jsx` (hoja de selección de Ajustes › Moneda e idioma, desde R10) y el array `LANGUAGES` en `components/Onboarding.jsx`
4. Listas fijas de los 4 idiomas: `core/auth.js` (`syncUserLang`), `utils/index.js` (`LANG_DATE_LOCALE`), `utils/leadsLang.js`, `utils/pricing.js` (`LANG_NUMBER_LOCALE` y `withCheckoutLang`), `components/lock/AppLock.jsx`, `pages/legal/legalMeta.js` (`LEGAL_LANGS`, más el contenido legal en cada idioma)
5. Edge Functions de correo: `supabase/functions/_shared/emailLang.ts` y las plantillas de cada función

**Textos hardcoded en JSX = bug.** Si escribís `<div>Título</div>`, el usuario que cambie idioma va a ver solo esa isla en español. Todo texto visible debe pasar por `useT()` con `t('key')`. Aplica también a `label`/`placeholder`/`title`/`aria-*`.

## Gotchas de deploy y verificación

- **Los botones de los correos van a `https://app.moyiq.app/app/?open=<destino>&ref=<origen>`** (`supabase/functions/_shared/appLinks.ts`, `appLink()`). La app vive bajo `/app/` y no enruta por ruta: `src/utils/deepLink.js` lee `?open=` (`import`, `dashboard`, `upgrade` → Modo Asesor, que para quien no es Pro es la pantalla `ProGate` con precio y prueba de 14 días, `signup` → pestaña de crear cuenta en `AuthGate`) y cualquier otro valor se ignora. `vercel.json` redirige `/signup`, `/upgrade`, `/import` y `/dashboard` a esa forma (para los correos ya enviados, que apuntaban a rutas que daban 404; auditoría 360, COM-2). Destino nuevo = `appLinks.ts` + `deepLink.js` + `vercel.json`; `src/utils/deepLink.test.js` verifica las tres piezas y todos los botones de las plantillas.
- **Service worker cachea agresivamente**. Post-deploy, para verificar cambios: `navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()))` + `caches.keys().then(ks => ks.forEach(k => caches.delete(k)))` + hard reload.
- **`~/Documents/.claude/launch.json`** es la config raíz de preview servers (fuera del repo). Si la ruta canónica del repo cambia, ese archivo también.

