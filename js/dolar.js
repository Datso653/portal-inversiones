// Con qué dólar se valúa cada cliente: el del dato (`dolar_valuacion`) o el que eligió el asesor (preferencia de la demo).
import { preferenciaPorCliente } from "./preferencias.js";

const CLAVE = "portal-asesor:dolar";
/** Los dólares que puede elegir el asesor, en el orden en que los ve (las series vienen en la historia del dato). */
export const TIPOS_DOLAR = ["oficial", "mayorista", "mep", "ccl", "blue", "cripto", "tarjeta"];
/** Los que durante el cepo quedaban muy por debajo del MEP (el rendimiento medido con ellos da más bajo). */
export const CON_CEPO = ["oficial", "mayorista"];

const preferencia = preferenciaPorCliente(CLAVE);

/**
 * El que eligió el asesor o, si no eligió, el del dato; siempre que haya serie para todo el período del cliente
 * (`disponibles`). Si no, MEP (como siempre).
 */
export function dolarDe(cliente, disponibles = ["mep"]) {
  return [preferencia.leer(cliente.id), cliente.dolar_valuacion].find((tipo) => disponibles.includes(tipo)) || "mep";
}

export const elegirDolar = (clienteId, tipo) => preferencia.fijar(clienteId, tipo);
