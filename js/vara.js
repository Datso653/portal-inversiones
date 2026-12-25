// La vara de cada cliente: contra qué se mide su rendimiento (el veredicto de la ficha y el «vs.» de la lista).
// La elige el asesor por cliente (preferencia de la demo); si no eligió, va la de su perfil.
// Una vara puede ser compuesta, como la de un fondo dedicado: 50 % bonos en dólares + 50 % S&P 500.

const CLAVE = "portal-asesor:vara";
/** Las que se ofrecen en el selector ("perfil" = la que trae su perfil). */
export const VARAS = ["perfil", "inflacion", "dolar_mep", "plazo_fijo", "bonos_usd", "sp500", "mixto_usd"];
/** Composición de las varas compuestas: [{ id del índice, peso }]. */
const COMPOSICION = { mixto_usd: [{ id: "bonos_usd", peso: 0.5 }, { id: "sp500", peso: 0.5 }] };
/** Nombre de las compuestas (las simples usan el nombre de su índice). */
export const NOMBRES_VARA = {
  mixto_usd: { es: "50 % bonos en dólares + 50 % S&P 500", en: "50% dollar bonds + 50% S&P 500" },
};

export const componentesDe = (id) => COMPOSICION[id] || [{ id, peso: 1 }];

let memoria = null;
function preferencias() {
  if (memoria) return memoria;
  try {
    memoria = JSON.parse(localStorage.getItem(CLAVE)) || {};
  } catch (e) {
    memoria = {}; // sin almacenamiento: se recuerda mientras dure la sesión
  }
  return memoria;
}

export const varaElegida = (clienteId) => preferencias()[clienteId] || null;

export function elegirVara(clienteId, vara) {
  if (vara === "perfil") delete preferencias()[clienteId];
  else preferencias()[clienteId] = vara;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(memoria));
  } catch (e) {
    /* queda en memoria */
  }
}

/**
 * Valor de una vara en j relativo a j0 (1 = igual), comprando sus componentes en j0 con sus pesos
 * y dejándolos quietos. serieDe(id) → serie del índice alineada. Null si a algún componente le falta el dato.
 */
export function factorVara(id, serieDe, j0, j) {
  let total = 0;
  for (const { id: indice, peso } of componentesDe(id)) {
    const s = serieDe(indice);
    if (!s?.[j0] || !s?.[j]) return null;
    total += peso * (s[j] / s[j0]);
  }
  return total;
}
