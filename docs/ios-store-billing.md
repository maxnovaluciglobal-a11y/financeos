# iOS: Sign in with Apple y compra de Pro en la App Store (RevenueCat)

Rama `feat/store-billing-apple-login` (este repo y `moyiq-ios-capacitor`). Todo queda **apagado** hasta que existan las claves: sin `VITE_REVENUECAT_IOS_KEY` la app de iOS se comporta como antes (sin precios ni compra) y sin `VITE_APPLE_SIGN_IN=1` no muestra botones sociales. La web (Stripe) y Android no cambian.

## Qué hace

| Pieza | Dónde |
|---|---|
| Flags y reglas de tienda | `src/native/storePolicy.js` (`publicRevenueCatIosKey`, `NATIVE_FLAGS.iapIos`, `storePurchaseAllowed`, `canShowStorePurchase`) |
| Apple nativo (nonce: hash a Apple, crudo a Supabase) | `src/native/appleSignIn.js`, `src/core/auth.js` (`signInWithApple`), botón en `src/components/AuthGate.jsx` |
| Google en iOS | el mismo flujo de Android: navegador del sistema + `moyiq://auth-callback` |
| Compra, restaurar, espera del servidor | `src/native/storeBilling.js` (appUserID de RevenueCat = id de la cuenta de Supabase) |
| Paywall (precio y periodo de la tienda, Términos y Privacidad, renovación) | `src/native/StorePaywall.jsx`, usado por `ProGate`, `Settings/UpgradeCard` y `Settings/PlanScreen` |
| Webhook (RevenueCat → licencia Pro atada a la cuenta) | `supabase/functions/revenuecat-webhook/` (lógica y tests en `revenuecatLogic*.ts`) |
| Plugins nativos | `@capawesome/capacitor-apple-sign-in` y `@revenuecat/purchases-capacitor` en `moyiq-ios-capacitor` |

El webhook reutiliza las RPC de Stripe (`issue_license`, `extend_license_expiry`, `revoke_license_by_subscription`, `attach_license_to_account`): **no hay migración**. Cada suscripción de Apple se guarda como `licenses.stripe_subscription_id = rc:<uid>:<original_transaction_id>` y su clave es `HMAC-SHA256(REVENUECAT_LICENSE_SECRET, ref)`, así cada renovación vuelve a atar la licencia a la cuenta.

| Evento de RevenueCat | Efecto |
|---|---|
| INITIAL_PURCHASE, RENEWAL, UNCANCELLATION, PRODUCT_CHANGE, SUBSCRIPTION_EXTENDED, TEMPORARY_ENTITLEMENT_GRANT, NON_RENEWING_PURCHASE | emite o extiende hasta `expiration_at_ms` y ata a la cuenta |
| CANCELLATION con `CUSTOMER_SUPPORT` (reembolso) | revoca ya |
| CANCELLATION, EXPIRATION, BILLING_ISSUE | nada: vence sola en `expires_at` |
| TRANSFER | revoca en la cuenta de origen y emite en la de destino |

Límite conocido: si Apple reembolsa y la misma suscripción (mismo `original_transaction_id`) se reactiva, la licencia revocada no vuelve sola; hay que reactivarla a mano.

## Checklist de Walter (en orden)

### 1. App Store Connect
1. **Acuerdos, impuestos y banca**: firmar el acuerdo de **Paid Apps** con los datos de la LLC (sin esto no se puede vender).
2. App `app.moyiq` → **Suscripciones** → grupo "MOY IQ Pro" con dos productos auto-renovables:
   - `app.moyiq.pro.monthly`: 1 mes, US$ 4,99
   - `app.moyiq.pro.annual`: 1 año, US$ 39,99
   Cada uno con nombre y descripción en es/en/pt/de y la captura de revisión del paywall.
3. **Usuarios y acceso → Integraciones → In-App Purchase**: generar una clave de compras (.p8) para RevenueCat, y anotar el *Issuer ID*. Guardarla en 1Password, nunca en el repo.
4. En la ficha de la app: URL de Términos (EULA) y de Privacidad, y en "Privacidad de la app" declarar **Compras** (vinculadas a la cuenta, no para rastreo).
5. **Sandbox**: crear un usuario de prueba en Usuarios y acceso → Sandbox.

### 2. RevenueCat (solo plan gratis, sin upgrades pagos)
1. Crear la cuenta con `maxnovaluciglobal@gmail.com` y un proyecto "MOY IQ".
2. Agregar la app **App Store** con bundle `app.moyiq`, subir la clave .p8 del paso 1.3 (Issuer ID y Key ID).
3. **Entitlements**: crear `pro` y asignarle los dos productos.
4. **Offerings**: la `default` como *current*, con los paquetes `$rc_monthly` (`app.moyiq.pro.monthly`) y `$rc_annual` (`app.moyiq.pro.annual`).
5. **API keys**: copiar la clave **pública** de iOS (empieza con `appl_`). Nunca la secreta (`sk_`): la app la rechaza.
6. **Integrations → Webhooks**:
   - URL: `https://nelwgbcddwiaimzbcuas.supabase.co/functions/v1/revenuecat-webhook`
   - Authorization header: un valor largo al azar (por ejemplo `openssl rand -hex 32`), guardado en 1Password. Es el mismo valor de `REVENUECAT_WEBHOOK_AUTH`.
   - Entorno: ambos (producción y sandbox).

### 3. Supabase (proyecto `nelwgbcddwiaimzbcuas`)
1. Secrets de la función (Dashboard → Edge Functions → Secrets, o `supabase secrets set … --project-ref nelwgbcddwiaimzbcuas`, sin pegarlos en el chat):
   - `REVENUECAT_WEBHOOK_AUTH`: el valor del header del paso 2.6.
   - `REVENUECAT_LICENSE_SECRET`: otro valor al azar (`openssl rand -hex 32`). **No se rota nunca** (con otro valor las licencias ya emitidas no se pueden volver a atar).
   - Opcionales: `REVENUECAT_ENTITLEMENT_ID` (por defecto `pro`), `REVENUECAT_ALLOW_SANDBOX` (por defecto `true`; ponerlo en `false` solo si se quiere ignorar compras de prueba. Apple revisa la app con sandbox, así que mientras esté en revisión tiene que quedar en `true`).
2. Desplegar la función desde el árbol principal en `main` y con el candado (ver `CLAUDE.md`):
   `supabase functions deploy revenuecat-webhook --project-ref nelwgbcddwiaimzbcuas --no-verify-jwt`
3. Probar con el botón "Send test event" de RevenueCat: debe responder 200 (`type: TEST, action: none`).
4. **Auth → Providers → Apple**: activarlo. En *Client IDs* poner `app.moyiq` (el bundle: los tokens nativos traen ese `aud`) y, si se quiere Apple también en la web, el Services ID. Secret: el JWT generado con la clave .p8 de Sign in with Apple (paso 4.3). El login nativo con `signInWithIdToken` solo necesita el bundle en Client IDs.
5. **Auth → URL Configuration → Redirect URLs**: confirmar que está `moyiq://auth-callback` (Google en iOS lo usa, igual que Android).

### 4. Apple Developer (Certificates, IDs & Profiles)
1. App ID `app.moyiq`: activar **Sign in with Apple** (Primary App ID) y **In-App Purchase**.
2. (Solo para Apple en la web) Services ID, por ejemplo `app.moyiq.signin`, con dominio `nelwgbcddwiaimzbcuas.supabase.co` y return URL `https://nelwgbcddwiaimzbcuas.supabase.co/auth/v1/callback`.
3. Keys → nueva clave con **Sign in with Apple** (.p8) para el secret de Supabase. Guardarla en 1Password.
4. Regenerar el perfil de aprovisionamiento después de activar las capacidades (Xcode lo hace solo con firma automática).

### 5. Build nativo (`moyiq-ios-capacitor`)
1. En `store.env` (fuera de git):
   ```
   VITE_REVENUECAT_IOS_KEY=appl_…
   VITE_APPLE_SIGN_IN=1
   ```
2. `npm run sync` (compila este repo con esas variables y corre `cap sync`), abrir Xcode, firmar con el equipo de la LLC y subir a TestFlight.
3. Probar en TestFlight con el usuario sandbox: comprar mensual, ver Pro en la app (puede tardar unos segundos: la app espera al webhook), cerrar sesión y entrar en otro dispositivo, "Restaurar compras", y cancelar desde Ajustes de iOS.

### 6. Antes de mandar a revisión
- Notas para el revisor: cuenta de prueba (correo y contraseña de una cuenta de MOY IQ hecha para eso), y que Pro se compra en Más › Ajustes › Suscripción y plan.
- La revisión de nombres de competidores de `CLAUDE.md` (grep antes del push) vacía en los dos repos.

## Variables

| Nombre | Dónde | Qué |
|---|---|---|
| `VITE_REVENUECAT_IOS_KEY` | `store.env` del repo nativo (build) | clave pública `appl_…`; vacía = sin compra |
| `VITE_APPLE_SIGN_IN` | `store.env` del repo nativo (build) | `1` = Apple + Google en iOS |
| `REVENUECAT_WEBHOOK_AUTH` | secret de Supabase | header Authorization del webhook |
| `REVENUECAT_LICENSE_SECRET` | secret de Supabase | deriva la clave de cada licencia; no se rota |
| `REVENUECAT_ENTITLEMENT_ID` | secret de Supabase (opcional) | por defecto `pro` |
| `REVENUECAT_ALLOW_SANDBOX` | secret de Supabase (opcional) | por defecto `true` |
