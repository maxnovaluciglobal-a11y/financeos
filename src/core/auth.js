// src/core/auth.js
// Login obligatorio — email/contraseña + Google. Requerido para usar la app
// desde el 12-sep-2026 (antes moyiq no tenía ningún concepto de cuenta).
import { authClient, AUTH_ENABLED } from './authClient.js'
import { logClientError } from '../utils/errorLog.js'
import { withCaptcha } from './turnstile.js'
import { isNativeApp, authEmailRedirect } from '../native/platform.js'

export function isAuthConfigured() {
  return AUTH_ENABLED
}

export async function getSession() {
  if (!authClient) return null
  // Sin timeout, un getSession() colgado (red rara, Supabase caído) deja el
  // useEffect de App.jsx esperando para siempre — Inner() devuelve null y la
  // pantalla queda en blanco sin salida. Si no sabemos la sesión a tiempo,
  // tratamos como "no logueado" en vez de colgar (AuthGate deja reintentar).
  const timeout = new Promise(resolve => setTimeout(() => resolve(null), 10000))
  const result = await Promise.race([authClient.auth.getSession(), timeout])
  return result?.data?.session || null
}

export function onAuthChange(callback, onEvent) {
  if (!authClient) return () => {}
  // onEvent es opcional — App.jsx lo usa para detectar PASSWORD_RECOVERY
  // (el link del correo de reset abre la app con una sesión YA válida, así
  // que mirar solo `session` no alcanza para distinguir "inició sesión
  // normal" de "vino a poner una contraseña nueva").
  const { data } = authClient.auth.onAuthStateChange((event, session) => {
    callback(session)
    onEvent?.(event)
  })
  return () => data?.subscription?.unsubscribe()
}

// Manda el correo de recuperación (Supabase Auth). redirectTo vuelve al
// mismo origen/path actual — App.jsx detecta el evento PASSWORD_RECOVERY
// cuando ese link se abre y muestra la pantalla de "elige una contraseña
// nueva" en vez del flujo normal de login.
// captchaToken (SEG-7): token de Turnstile; vacío mientras no exista VITE_TURNSTILE_SITE_KEY.
// Con el captcha de Supabase Auth prendido, signUp/signIn/reset/resend sin token fallan.
export async function resetPasswordForEmail(email, captchaToken) {
  if (!authClient) return { error: 'auth_not_configured' }
  const { error } = await authClient.auth.resetPasswordForEmail(email, withCaptcha({
    redirectTo: authEmailRedirect(window),
  }, captchaToken))
  if (error) return { error: error.message }
  return {}
}

// Se llama con la sesión de recuperación ya activa (ver PASSWORD_RECOVERY
// arriba) — Supabase no pide la contraseña vieja en este flujo, el link del
// correo ya es la prueba de identidad.
export async function updatePassword(newPassword) {
  if (!authClient) return { error: 'auth_not_configured' }
  const { error } = await authClient.auth.updateUser({ password: newPassword })
  if (error) return { error: error.message }
  return {}
}

export async function signUpWithPassword(email, password, lang, captchaToken) {
  if (!authClient) return { error: 'auth_not_configured' }
  // emailRedirectTo: sin esto, el correo de confirmación de signup usa el
  // Site URL único del proyecto (compartido con Invest) en vez del origen
  // real — auth-email-hook/emailHookLogic.ts detecta la marca (moyiq vs
  // Invest) mirando este valor, igual que ya hacía resetPasswordForEmail.
  const { data, error } = await authClient.auth.signUp({
    email,
    password,
    // data.lang → user_metadata.lang: auth-email-hook manda la confirmación
    // (y después los resets) en ese idioma. Ver syncUserLang().
    options: withCaptcha({ emailRedirectTo: authEmailRedirect(window), ...(lang ? { data: { lang } } : {}) }, captchaToken),
  })
  if (error) return { error: error.message }
  return { data }
}

// Reenvía el correo de confirmación de signup -- botón "reenviar" en la
// pantalla de checkEmail de AuthGate.jsx. Mismo emailRedirectTo que signUp()
// para que el hook siga detectando la marca correcta (ver signUpWithPassword).
export async function resendSignupConfirmation(email, captchaToken) {
  if (!authClient) return { error: 'auth_not_configured' }
  const { error } = await authClient.auth.resend({
    type: 'signup',
    email,
    options: withCaptcha({ emailRedirectTo: authEmailRedirect(window) }, captchaToken),
  })
  if (error) return { error: error.message }
  return {}
}

export async function signInWithPassword(email, password, captchaToken) {
  if (!authClient) return { error: 'auth_not_configured' }
  const { data, error } = await authClient.auth.signInWithPassword(
    captchaToken ? { email, password, options: { captchaToken } } : { email, password }
  )
  if (error) return { error: error.message }
  return { data }
}

// Mínimo de la app al crear o cambiar contraseña (C-31). El mínimo del servidor
// (Supabase Auth, hoy 6) lo sube Walter en el panel (SEG-7).
export const MIN_PASSWORD_LENGTH = 8

export async function signInWithGoogle() {
  return signInWithProvider('google')
}

// Sign in with Apple (App Store 4.8). Solo se muestra con NATIVE_FLAGS.appleSignIn
// (native/storePolicy.js), cuando el proveedor esté configurado en Supabase Auth.
export async function signInWithApple() {
  return signInWithProvider('apple')
}

// En la app nativa el inicio con un proveedor no puede volver a
// capacitor://native.moyiq.app: se abre en el navegador del sistema y vuelve por
// moyiq://auth-callback (native/nativeAuth.js).
async function signInWithProvider(provider) {
  if (!authClient) return { error: 'auth_not_configured' }
  if (isNativeApp()) {
    const { nativeOAuth } = await import('../native/nativeAuth.js')
    return nativeOAuth(authClient, provider)
  }
  const { error } = await authClient.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin + window.location.pathname },
  })
  if (error) return { error: error.message }
  return {}
}

// Mantiene user_metadata.lang igual al idioma de la app, para que los correos
// de auth (reset de contraseña, cambio de email) lleguen en ese idioma también
// a quien se registró antes de que existiera el campo o entró con Google.
// Best-effort: un fallo no afecta nada más.
export async function syncUserLang(session, lang) {
  if (!authClient || !session?.user || !['es', 'en', 'pt', 'de'].includes(lang)) return
  if (session.user.user_metadata?.lang === lang) return
  try { await authClient.auth.updateUser({ data: { lang } }) } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'auth.updateLang' }) }
}

// En la app de tienda, antes de recargar: cancela los avisos programados y
// vacía el widget (native/deviceTraces.js). En la web no hace nada.
export async function clearNativeTraces() {
  if (!isNativeApp()) return
  try { await (await import('../native/deviceTraces.js')).clearDeviceTraces() } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'auth.clearTraces' }) }
}

export async function signOutAuth() {
  if (!authClient) return
  await clearNativeTraces()
  const { error } = (await authClient.auth.signOut()) || {}
  if (error && isNativeApp()) (await import('../native/leaving.js')).setLeaving(false)
}
