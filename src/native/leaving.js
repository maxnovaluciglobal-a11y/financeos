// src/native/leaving.js — true mientras se cierra la sesión. La recarga lo
// vuelve a false; si el cierre falla, core/auth.js lo apaga.
let leaving = false
export const isLeaving = () => leaving
export const setLeaving = (v) => { leaving = v === true }
