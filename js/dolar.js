// Con qué dólar se valúa cada cliente: el del dato (`dolar_valuacion`) o el que eligió el asesor (preferencia de la demo).
const CLAVE = "portal-asesor:dolar";
export const TIPOS_DOLAR = ["oficial", "mep"];

let memoria = null;

function preferencias() {
  if (memoria) return memoria;
  memoria = {};
  try {
    memoria = JSON.parse(localStorage.getItem(CLAVE)) || {};
  } catch (e) {
    /* sin almacenamiento (o dato dañado): se recuerda solo mientras dure la sesión */
  }
  return memoria;
}

/** "oficial" solo si el cliente lo pide y los datos traen ese tipo de cambio; si no, MEP (como siempre). */
export function dolarDe(cliente, hayOficial) {
  if (!hayOficial) return "mep";
  const tipo = preferencias()[cliente.id] || cliente.dolar_valuacion;
  return tipo === "oficial" ? "oficial" : "mep";
}

export function elegirDolar(clienteId, tipo) {
  preferencias()[clienteId] = tipo;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(memoria));
  } catch (e) {
    /* queda en memoria */
  }
}
