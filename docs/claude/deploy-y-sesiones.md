# Deploy, sesiones paralelas, CI y Edge Functions (detalle)

> Movido desde `CLAUDE.md` el 13-dic-2026 sin cambios de contenido (recorte del CLAUDE.md). Las reglas no negociables siguen resumidas en `CLAUDE.md`.

## Deploy

**Hay dos caminos a producción y los dos salen de `main`** (verificado con la API de Vercel el 19-oct-2026):

1. **Push a `main`.** El proyecto de Vercel `financeos-app` está enlazado al repo `maxnovaluciglobal-a11y/financeos` con `main` como rama de producción, y los dos dominios (`app.moyiq.app` y `demo.moyiq.app`) están asignados al proyecto: cada push a `main` compila y publica a producción solo. (Esta sección decía que un push no actualizaba el dominio: era falso, casi todos los deploys de producción del 18-oct fueron `source=git`.)
2. **`./deploy.sh`** (desde 2026-09-06; guard desde el 19-oct; dos dominios desde el 20-oct): guard (rama `main`, sin cambios rastreados sin commitear, igual a `origin/main`, ver "Sesiones paralelas y despliegue"), tests, build local (gate), `vercel deploy --prod` por CLI, los DOS alias y un smoke test de `curl` a `/app/` y a `fonts.css` en los dos dominios. Aborta si falla cualquier paso. Con el guard, el CLI y git publican el mismo commit.

El dominio anterior de FinanceOS (app./demo.) **se desconectó el 20-oct-2026** por decisión de Walter (sin redirección; quien tuviera datos solo locales en ese origen los pierde): no figura en `vercel.json`, `deploy.sh`, CORS ni código. No volver a agregarlo.

Manual, si hace falta un paso suelto:

```bash
npx vercel --prod --yes
```

Con la URL que devuelve, aliasear **los cuatro** dominios (`moyiq.app` es el primario desde 11-sep-2026):

```bash
npx vercel alias <url-nueva> app.moyiq.app
```

Y repetir con `demo.moyiq.app`. Si solo se aliasea uno, el otro se queda en la versión vieja.

El navegador integrado tiene bloqueado `*.moyiq.app` por política: verificar producción con `curl` por contenido, o en `localhost` con el servidor de desarrollo.

## Sesiones paralelas y despliegue

Varias sesiones de Claude trabajan este repo a la vez, y `vercel deploy` sube el árbol de trabajo tal como está. El 18-oct-2026 una sesión dejó el árbol en `security/cloudsync-encryption-guard` (sin mergear) y `./deploy.sh` publicó esa rama en producción (auditoría 360: OPS-5, GOB-5). Reglas:

1. **Trabajar en worktrees.** El árbol principal se queda siempre en `main`: nadie le cambia la rama. Todo cambio, y toda sesión que no sea la principal, va en un worktree propio: `git worktree add "/private/tmp/claude-501/moyiq-wt/financeos-app-<tema>" -b <fix|feat>/<tema> main`, con `node_modules` enlazado al del árbol principal (`ln -s`) salvo que el cambio toque `package.json`.
2. **Desplegar solo desde `main` limpio y con el candado.** Antes de integrar o desplegar: `mkdir /private/tmp/claude-501/moyiq-locks/financeos-app.lock` (atómico; si existe, esperar y reintentar hasta 20 min; si tiene más de 60 min es de una sesión caída y se toma). Al terminar: `rmdir` del mismo directorio. Secuencia: suite completa de tests → `git merge --ff-only` a `main` → `git push origin main` → `./deploy.sh` desde el árbol principal.
3. **`./deploy.sh` lo hace cumplir**, antes de cualquier paso: aborta si la rama no es `main`, si hay cambios rastreados sin commitear (los archivos no rastreados no cuentan) o si `HEAD` no coincide con `origin/main` tras `git fetch` (ni atrás ni adelante). `./deploy.sh --check` corre solo esa verificación, sin desplegar. Test del guard: `scripts/deployGuard.test.js` (corre con `npm test`).
4. **CI:** `.github/workflows/test.yml` tiene dos jobs. `test`: `npm ci`, `npm run lint` (ESLint con `--max-warnings 0` desde el 21-oct-2026: un aviso nuevo rompe el CI; los `eslint-disable` llevan regla y motivo), `npm run typecheck`, `npm test` y `npm run build`. `db` (desde el 28-oct-2026): levanta un Postgres vacío sin red con la imagen de Supabase que simula el cambio del 30-oct (sin permisos automáticos), reproduce todas las migraciones (`scripts/test-db/`: `start.sh`, `apply-migrations.sh`, que corre primero `20260101000000` —las 4 funciones que solo existían en producción— y el baseline dos veces), ejecuta los 12 `.sql` de `supabase/tests/` (`runSqlTests.sh`: cada uno debe terminar en ROLLBACK y tener un `assert`/`raise exception`) y compara la ACL resultante con `acl-esperada.json`. Los dos corren en cada push y en cada PR a `main`. Local: `bash scripts/test-db/start.sh && bash scripts/test-db/apply-migrations.sh && bash scripts/test-db/runSqlTests.sh; bash scripts/test-db/stop.sh`. Una migración nueva se aplica sola en ese job: si no se puede reproducir en una base vacía, el job falla. `tests/setup/guardProduccion.js` (vitest `globalSetup`) aborta si una variable de conexión apunta a producción. Proteger `main` (PR obligatorio con el check en verde) necesita permisos de dueño en GitHub: queda con Walter (W-27 de la auditoría).
5. **Edge Functions** (`supabase/functions/`, 24 funciones al 12-dic-2026; `uptime-alert` y `cron-health-alert` son el monitoreo, ver `docs/monitoreo.md`; desde el 21-oct todas envuelven su handler con `withErrorReporting("<nombre>", …)` de `_shared/errorReport.ts`, que guarda excepciones y 5xx en `edge_function_errors` para el aviso por correo: función nueva = mismo wrapper, lo exige `_shared/errorReport.test.ts`): no pasan por `./deploy.sh`; se despliegan a mano desde el árbol principal en `main`, con el mismo candado: `supabase functions deploy <fn> --project-ref nelwgbcddwiaimzbcuas --no-verify-jwt` (todas salvo `send-push`, que verifica JWT: sin la bandera). `supabase/config.toml` fija `verify_jwt` por función con los valores de producción (C-12 de la auditoría: un redeploy sin la bandera dejó el nurture de Starter con 401 del 08 al 18-oct) y `supabase/functions/_shared/verifyJwtConfig.test.ts` lo verifica, porque el CLI ignora en silencio las claves mal escritas. Función nueva = entrada nueva en `config.toml` y en ese test. Migraciones: aplicarlas con `supabase db query --linked -f` + `supabase migration repair --status applied <versión> --linked` (historial compartido con `invest-web`), y dar los grants explícitos: desde el 19-oct una tabla o función nueva en `public` no nace abierta para `anon`/`authenticated` (`docs/esquema-base.md`). **Nunca `supabase config push`** (este `config.toml` no describe Auth, SMTP, hooks ni OAuth y los pisaría). El CLI se corre desde la raíz del repo o con `--workdir`, nunca con el cwd en `supabase/functions/`, y siempre con `--project-ref`.

