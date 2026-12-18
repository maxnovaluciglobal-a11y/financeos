# MOY IQ (ex FinanceOS) — App

PWA de finanzas personales. React 18 + Vite + IndexedDB. **Privacy-first: los datos financieros viven en el dispositivo** y el servidor no los lee. Supabase (proyecto compartido con Invest) guarda cuentas (login obligatorio desde el 12-sep-2026), licencias y entitlements, leads/CRM y el estado de los correos de seguimiento; el sync de blobs *ya cifrados en el cliente* existe pero está apagado (ver "Auth compartido" y "Sync en la nube").

```bash
npm run dev      # vite
npm run build    # node build.js -> dist/index.html (redirect) + dist/app/ (la app real)
npm test         # vitest run — src/, api/, supabase/functions/ y scripts/ (ver "Testing")
```

**Variables locales en `.env.local`** (nunca en `.env`, que se retiró del repo el 20-oct-2026): `npm run dev` necesita `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (nombres en `.env.example`; los valores de producción están en Vercel). Ningún script local usa claves de servidor. `.vercelignore` excluye `.env*` para que el CLI no las suba.

**El build produce dos cosas.** `dist/index.html` es solo un redirect a la landing; la app de verdad está en `dist/app/index.html`. Para verificar algo del `<head>` (fuentes, meta), mirar **`dist/app/index.html`**, no el de la raíz.

Recortado el 13-dic-2026: el detalle se movió, sin cambios, a `docs/claude/`. **Leer el archivo del área antes de tocarla:**
| Archivo | Qué tiene |
|---|---|
| `docs/claude/deploy-y-sesiones.md` | Los dos caminos a producción, alias de dominios, worktrees y candado, `deploy.sh`, CI (`test` y `db`), Edge Functions y migraciones |
| `docs/claude/reglas-de-la-app.md` | Supabase sin Realtime/Storage, paridad i18n, ocultar montos, centavos, demo por idioma, migraciones de IndexedDB, movimientos fijos, cuentas separadas y push, oferta Pro y prueba de 14 días, cifrado y la excepción del reporte de Modo Asesor |
| `docs/claude/supabase-y-auth.md` | `.sql` de la raíz, `fnos_resolve_hash`, HMAC de licencias, revocación, grants explícitos, CRM, borrado de cuenta, módulo Inversiones, auth-email-hook, doble opt-in |
| `docs/claude/sistema-visual.md` | Rebrand v3.1 vigente e histórico MOY IQ (paleta, cifras, navegación, Inicio v2, logo, íconos, motion, IQ Score), fuentes autoalojadas, gotcha de `base: '/app/'` |
| `docs/claude/archivos-delicados-testing-convenciones.md` | Archivos delicados, testing, checkbox, agregar país o idioma, deep links de correos, service worker |
| `docs/claude/moviles-y-sync.md` | Android (TWA), Capacitor, sync con frase de paso, `cloudSync.js` |

## Reglas no negociables (resumen; el detalle está en los docs)
- **Nada de datos financieros al servidor sin cifrar.** El sync sube blobs AES-GCM cifrados en el cliente. Única excepción consentida: el botón manual de enviar por correo el PDF de Modo Profesional (ex Modo Asesor), **nunca un envío automático**.
- **Repo público** hasta D-06/D16: nada de kits pagos (UI8: Keel, Marlow, Pennwise…), ni código nativo, firma o llaves (van en `moyiq-ios-capacitor`, privado).
- **Varias sesiones trabajan este repo a la vez:** el árbol principal queda siempre en `main`; todo cambio va en un worktree propio. Se despliega solo desde `main` limpio, igual a `origin/main` y con el candado `mkdir /private/tmp/claude-501/moyiq-locks/financeos-app.lock` (`./deploy.sh` lo verifica; `./deploy.sh --check` sin desplegar). Push a `main` = producción.
- **Supabase compartido con Invest** (`nelwgbcddwiaimzbcuas`): **nunca `supabase config push`** ni volver a correr los `.sql` de la raíz (quedaron viejos: HMAC de licencias desde el 20-oct). Todo lo que toque `licenses` pasa por `fnos_resolve_hash`/`fnos_license_key_id`. Antes de "arreglar" un `.sql`, comparar con producción (`pg_get_functiondef`). La pimienta `license_hash_pepper` no se rota ni se borra.
- **Migraciones** en `supabase/migrations/`, aplicadas con `supabase db query --linked -f` + `supabase migration repair --status applied <versión> --linked`. Toda tabla o función nueva lleva su `grant` en la misma migración y su fila en `supabase/tests/acl-esperada.json`; un `grant … to anon` lleva `-- anon-ok: <motivo>`.
- **Edge Functions**: se despliegan a mano desde `main` con el candado, siempre `--project-ref` y `--no-verify-jwt` (salvo `send-push`). Función nueva = wrapper `withErrorReporting`, entrada en `config.toml` y en `verifyJwtConfig.test.ts`. `invest-handoff` sigue desplegada a propósito: no borrarla sin OK de Walter. Nunca pasar el refresh token entre productos.
- **CRM:** solo `maxnovaluciglobal@gmail.com`. Tareas y agentes escriben solo con las RPC `crm_add_activity`, `crm_set_next_action`, `crm_set_estado`, `crm_followup_check`, por `crm_contacts.id`; nunca `update` libre ni correos en el archivo de la tarea.
- **Borrar datos de usuarios** (retención, GDPR) es decisión de Walter; `revoke_license()` solo cambia el estado. El borrado de cuenta nunca toca datos de otra cuenta.
- **Plaid se retiró el 22-ago-2026: no reintroducirlo** sin releer la auditoría (`docs/historial.md`).
- **Textos:** todo texto visible por `useT()` en los 4 idiomas (es, en, pt, de; `translate.test.js`); voz de `../financeos-workspace/branding/voz-de-producto.md`, sin exclamaciones ni emoji de entusiasmo, sin voseo.
- **Montos:** toda cifra nueva por `<Money>`/`useMoney().m()` (respeta "Ocultar montos") y `fmtMoney`/`fmtPct`/`fmtAxis`; nada de `toFixed` + "%" ni guion ASCII como signo menos.
- **IndexedDB:** nunca editar un paso de `MIGRATIONS` ya publicado; cambios de forma = paso nuevo. Nunca fallback silencioso si la base no abre.
- **Cada cuenta es un espacio separado:** nunca borrar datos locales de otra cuenta; clave local nueva de dispositivo → `DEVICE_KEYS`.
- **Pro:** comprar va siempre a los Payment Links sin prueba (`pricing.test.js` frena otros links); `utils/plans.js` es la única regla de qué abre Pro. En la app de tienda no hay checkout de Stripe, precios ni clave de licencia.
- **Diseño vigente v3.1:** no volver a Navy/Latón, Instrument Sans ni IBM Plex; fuentes siempre autoalojadas, **nunca Google Fonts**; nada de emoji de bandera (`CountryBadge`).
- El dominio viejo de FinanceOS se desconectó el 20-oct-2026: no volver a agregarlo. Las apps de tienda están publicadas (Walter cambió D-09 el 23-nov); cada versión de tienda necesita su OK explícito y sale después de validar todo en la web.

## Historial

**Plaid se retiró el 22-ago-2026: no reintroducirlo sin releer la auditoría** (contradecía el ADN privacy-first). Ese caso y la auditoría de seguridad del 18-oct viven en `docs/historial.md`.

## Kits de terceros y repos públicos (17-nov-2026)
Este repo es **público** hasta que se ejecute D-06/D16 (pasar a privado, decidido el 17-nov-2026). **Ningún archivo, captura exportada, componente ni código copiado línea a línea de kits pagos (UI8: Keel, Marlow, Pennwise, etc.) entra acá**: su licencia prohíbe redistribuirlos en repos públicos. Las fuentes OFL (Inter) sí. Una futura app Expo nace en un repo privado. Plan: `../../04 - Marca y Diseno/rebrand-startup-2026-11/PLAN.md`.

## Reglas agregadas el 18-dic-2026
- **Tope de JS inicial: 266 kB** gzip (`scripts/bundleBudget.js`; mide script + modulepreload de `dist/app/index.html`). Subirlo solo con OK de Walter; lo nuevo y pesado va en chunks diferidos (`createSection` para textos).
- **Agentes en paralelo:** worktrees en `../.worktrees/<nombre>` con `node_modules` enlazado al árbol principal, nunca en `/private/tmp` (un reinicio los borró) ni en el árbol principal (un build vació la carpeta el 18-dic).
- **Gratis para siempre (decisión de Walter):** «Resumen de la tarjeta» (PDF/captura, `config.features.statementImportProOnly: false`) y todo lo que hoy es Starter. La prueba de Pro sin tarjeta dura 30 días.
- **Fondos con datos oficiales** (`src/utils/investSectors.js`, `src/pages/Investments/portfolio/xray.js`): solo de la gestora, con fecha a la vista; revisar cada trimestre (próxima ~mar-2027). Un fondo sin datos va a «Otros fondos», nunca se inventa.
- Estado y decisiones abiertas: `../../00 - Gestion/PENDIENTES.md` › «LEER PRIMERO».
