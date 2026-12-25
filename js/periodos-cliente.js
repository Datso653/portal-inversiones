// Qué períodos ve cada cliente (en Mi cartera y en su ficha). Los elige el asesor; si no eligió, ve todos.
import { PERIODOS } from "./historia.js";
import { preferenciaPorCliente } from "./preferencias.js";

const preferencia = preferenciaPorCliente("portal-asesor:periodos");

export const periodosDe = (clienteId) => preferencia.leer(clienteId) || PERIODOS;

/** Prende o apaga un período para el cliente (siempre le queda al menos uno). */
export function alternarPeriodo(clienteId, id) {
  const actual = periodosDe(clienteId);
  const nuevo = PERIODOS.filter((x) => (x === id ? !actual.includes(x) : actual.includes(x)));
  if (!nuevo.length) return;
  preferencia.fijar(clienteId, nuevo.length === PERIODOS.length ? null : nuevo);
}
