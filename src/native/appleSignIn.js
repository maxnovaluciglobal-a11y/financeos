// src/native/appleSignIn.js — Sign in with Apple con la hoja nativa de iOS
// (App Store 4.8). Solo se usa en la app de iOS con NATIVE_FLAGS.appleSignIn.
//
// Plugin: @capawesome/capacitor-apple-sign-in (repo nativo; nombre JS
// "AppleSignIn"). Acá solo hace falta @capacitor/core: el plugin se pide por
// nombre, igual que el resto de native/.
//
// Nonce (protección contra repetición): se genera uno al azar en cada intento.
// Apple recibe su SHA-256 en hexadecimal y lo devuelve dentro del idToken;
// Supabase recibe el nonce SIN hashear, lo hashea y compara
// (signInWithIdToken({ provider: 'apple', token, nonce })). Mandarle a Apple el
// nonce crudo o a Supabase el hash hace fallar el inicio con "nonces mismatch".
//
// El nombre solo llega la primera vez que la persona autoriza la app: si
// viene, se guarda en user_metadata (best-effort; nunca rompe el inicio).
import { registerPlugin } from '@capacitor/core'

let pluginCache = null
function defaultPlugin() {
  if (!pluginCache) pluginCache = registerPlugin('AppleSignIn')
  return pluginCache
}

function hex(bytes) {
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
}

/** Nonce al azar (hex). 32 bytes = 64 caracteres. */
export function randomNonce(bytes = 32, cryptoImpl = globalThis.crypto) {
  const buf = new Uint8Array(bytes)
  cryptoImpl.getRandomValues(buf)
  return hex(buf)
}

/** SHA-256 en hexadecimal (minúsculas), lo que Apple espera en `nonce`. */
export async function sha256Hex(text, cryptoImpl = globalThis.crypto) {
  const digest = await cryptoImpl.subtle.digest('SHA-256', new TextEncoder().encode(String(text)))
  return hex(digest)
}

// La persona cerró la hoja de Apple: no es un error que haya que mostrar.
// El plugin rechaza con code SIGN_IN_CANCELED; ASAuthorizationError.canceled es 1001.
export function isAppleCancel(e) {
  const code = String(e?.code ?? '')
  return code === 'SIGN_IN_CANCELED' || code === '1001'
}

/**
 * Inicia sesión con Apple en iOS. Devuelve {} si la sesión quedó iniciada,
 * { cancelled: true } si la persona cerró la hoja, o { error }.
 */
export async function nativeAppleSignIn(authClient, { plugin = defaultPlugin(), cryptoImpl = globalThis.crypto } = {}) {
  if (!authClient) return { error: 'auth_not_configured' }
  const rawNonce = randomNonce(32, cryptoImpl)
  const hashedNonce = await sha256Hex(rawNonce, cryptoImpl)
  let res
  try {
    res = await plugin.signIn({ scopes: ['EMAIL', 'FULL_NAME'], nonce: hashedNonce })
  } catch (e) {
    if (isAppleCancel(e)) return { cancelled: true }
    return { error: String(e?.message || e || 'apple_failed') }
  }
  const token = res?.idToken
  if (!token) return { error: 'apple_no_token' }
  const { error } = await authClient.auth.signInWithIdToken({ provider: 'apple', token, nonce: rawNonce })
  if (error) return { error: error.message || String(error) }
  const given = res.givenName || ''
  const family = res.familyName || ''
  if (given || family) {
    const fullName = [given, family].filter(Boolean).join(' ')
    try { await authClient.auth.updateUser({ data: { full_name: fullName, given_name: given || null, family_name: family || null } }) } catch { /* el nombre es opcional */ }
  }
  return {}
}
