// Con qué dólar se valúa cada cliente: el del dato (`dolar_valuacion`) o el que eligió el asesor (preferencia de la demo).
import { preferenciaPorCliente } from "./preferencias.js";

const CLAVE = "portal-asesor:dolar";
export const TIPOS_DOLAR = ["oficial", "mep"];

const preferencia = preferenciaPorCliente(CLAVE);

/** "oficial" solo si el cliente lo pide y los datos traen ese tipo de cambio; si no, MEP (como siempre). */
export function dolarDe(cliente, hayOficial) {
  if (!hayOficial) return "mep";
  const tipo = preferencia.leer(cliente.id) || cliente.dolar_valuacion;
  return tipo === "oficial" ? "oficial" : "mep";
}

export const elegirDolar = (clienteId, tipo) => preferencia.fijar(clienteId, tipo);
