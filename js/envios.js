// Estado (simulado) del envío de cada enlace trimestral: se guarda en este navegador.
const CLAVE = "portal-asesor:envios";
let memoria = {};

function leer() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || memoria; } catch (e) { return memoria; }
}

/** "no" | "enviado" | "abierto" */
export const estadoEnvio = (cliente, trimestre) => leer()[`${cliente}-${trimestre}`] || "no";

export function marcarEnvio(cliente, trimestre, estado) {
  const todo = { ...leer() };
  const clave = `${cliente}-${trimestre}`;
  if (todo[clave] === "abierto") return;
  todo[clave] = estado;
  memoria = todo;
  try { localStorage.setItem(CLAVE, JSON.stringify(todo)); } catch (e) { /* queda en memoria */ }
}
