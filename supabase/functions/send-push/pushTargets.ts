// Suscripciones a las que send-push manda el recordatorio de prueba de una
// licencia. Desde el 12-dic-2026 (migración 20261212140000) se piden con la RPC
// push_targets_for_license: las filas de la licencia más las de las cuentas que
// la usan (una cuenta que activó los avisos siendo Starter y después empezó la
// prueba). La base ya solo guarda endpoints de servicios Web Push (migración
// 20261123000100) y devuelve 10 como mucho; acá se vuelve a filtrar con la
// misma lista y se manda a 5 como mucho, las más recientes (igual que
// invest_alert_push_targets): una fila vieja nunca recibe un POST y la corrida
// no pasa el límite de reloj.
import { pushEndpointAllowed } from "../_shared/pushEndpoint.ts";

export const MAX_SUBS_PER_LICENSE = 5;
// La RPC devuelve algunas de más por si alguna no pasa el filtro (10 como mucho).
export const SUBS_FETCH_LIMIT = 10;

export function licenseTargetsRequest(keyHash: string): { path: string; init: RequestInit } {
  return {
    path: "rpc/push_targets_for_license",
    init: { method: "POST", body: JSON.stringify({ p_key_hash: keyHash }) },
  };
}

export function pickPushTargets<T extends { endpoint: string }>(subs: T[], max = MAX_SUBS_PER_LICENSE): T[] {
  return (Array.isArray(subs) ? subs : []).filter(s => pushEndpointAllowed(s?.endpoint)).slice(0, max);
}
