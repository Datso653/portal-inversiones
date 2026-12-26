// Con qué dólar se valúa cada cliente: el del dato (`dolar_valuacion`) o el que eligió el asesor (preferencia de la demo).
import { preferenciaPorCliente } from "./preferencias.js";

const CLAVE = "portal-asesor:dolar";
/** Los dólares que puede elegir el asesor, en el orden en que los ve (las series vienen en la historia del dato). */
export const TIPOS_DOLAR = ["oficial", "mayorista", "mep", "ccl", "blue", "cripto", "tarjeta"];
/** Los que durante el cepo quedaban muy por debajo del MEP (el rendimiento medido con ellos da más bajo). */
export const CON_CEPO = ["oficial", "mayorista"];

const preferencia = preferenciaPorCliente(CLAVE);
// Lo que elige el propio cliente en su ficha (acceso simple) va aparte: no pisa la elección del asesor.
const preferenciaCliente = preferenciaPorCliente("portal-cliente:dolar");
let vistaCliente = false;

/** La vista actual la mira el cliente (sesión de cliente o enlace): vale también su propia elección. */
export const usarVistaCliente = (si) => { vistaCliente = Boolean(si); };

/** El dólar que eligió el asesor o, si no eligió, el del dato (sin mirar lo que eligió el cliente). */
export function dolarDelAsesor(cliente, disponibles = ["mep"]) {
  return [preferencia.leer(cliente.id), cliente.dolar_valuacion].find((tipo) => disponibles.includes(tipo)) || "mep";
}

/**
 * Con qué dólar se muestra al cliente: en su vista, lo que eligió él; si no, el del asesor o el del dato.
 * Siempre uno con serie para todo el período del cliente (`disponibles`); si no, MEP (como siempre).
 */
export function dolarDe(cliente, disponibles = ["mep"]) {
  const propio = vistaCliente ? preferenciaCliente.leer(cliente.id) : null;
  return disponibles.includes(propio) ? propio : dolarDelAsesor(cliente, disponibles);
}

export const elegirDolar = (clienteId, tipo) => preferencia.fijar(clienteId, tipo);
export const elegirDolarCliente = (clienteId, tipo) => preferenciaCliente.fijar(clienteId, tipo);

/**
 * Los dólares que ve el cliente en su selector: el que eligió el asesor (aunque sea CCL, blue…), el oficial y
 * el MEP, sin repetir y solo los que tienen serie. El del asesor va primero.
 */
export const dolaresParaCliente = (delAsesor, disponibles) =>
  [delAsesor, "oficial", "mep"].filter((tipo, i, todos) => disponibles.includes(tipo) && todos.indexOf(tipo) === i);
