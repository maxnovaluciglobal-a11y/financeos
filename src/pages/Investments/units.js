// Plural real de "unidades" (barrido de texto, 30-nov-2026): "1 unidad" y
// "12 unidades" en vez de "u.". Las claves llevan la forma plural y, al lado,
// la misma clave con ".one" para exactamente 1. Fracciones (0,025) van en plural.
export const unitKey = (key, n) => (Number(n) === 1 ? `${key}.one` : key)
