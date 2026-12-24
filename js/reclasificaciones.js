// Reclasificaciones hechas por el asesor. En la demostración viven en este navegador.
const CLAVE = "portal-asesor:reclasificaciones";

let memoria = null;

function todas() {
  if (memoria) return memoria;
  memoria = {};
  try {
    memoria = JSON.parse(localStorage.getItem(CLAVE)) || {};
  } catch (e) {
    /* sin almacenamiento (o dato dañado) */
  }
  return memoria;
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(memoria));
  } catch (e) {
    /* queda en memoria */
  }
}

export const cambiosDe = (clienteId) => todas()[clienteId] || {};

/** Guarda el tipo nuevo de un movimiento; con `null` (o el original) se deshace. */
export function reclasificar(clienteId, clave, tipo, original) {
  const cambios = { ...cambiosDe(clienteId) };
  if (!tipo || tipo === original) delete cambios[clave];
  else cambios[clave] = tipo;
  if (Object.keys(cambios).length) todas()[clienteId] = cambios;
  else delete todas()[clienteId];
  guardar();
}

export function deshacerTodo(clienteId) {
  delete todas()[clienteId];
  guardar();
}
