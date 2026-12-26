// El enlace propio de cada cliente: uno vigente por cliente. En la demo se recuerda en este navegador;
// en la versión real lo guarda el servidor, y por eso anularlo corta el acceso en cualquier lado.
import { preferenciaPorCliente } from "./preferencias.js";
import { aIso, vencimiento } from "./enlaces.js";

export const VIGENCIAS = [30, 90, 365]; // días
const guardados = preferenciaPorCliente("portal-asesor:enlace-cliente"); // { n, vence: AAAAMMDD, anulado }

/** "sin" | "vigente" | "vencido" | "anulado" */
export function estadoEnlace(clienteId, hoy = new Date()) {
  const e = guardados.leer(clienteId);
  if (!e) return "sin";
  if (e.anulado) return "anulado";
  return vencimiento(hoy, 0) > e.vence ? "vencido" : "vigente";
}

/** { n, vence (AAAAMMDD), venceIso } del último enlace, o null. */
export function enlaceDe(clienteId) {
  const e = guardados.leer(clienteId);
  return e ? { n: e.n, vence: e.vence, venceIso: aIso(e.vence) } : null;
}

/** Hace uno nuevo; el anterior deja de servir. */
export function nuevoEnlace(clienteId, dias, hoy = new Date()) {
  const n = (guardados.leer(clienteId)?.n || 0) + 1;
  guardados.fijar(clienteId, { n, vence: vencimiento(hoy, dias), anulado: false });
  return enlaceDe(clienteId);
}

export function anularEnlace(clienteId) {
  const e = guardados.leer(clienteId);
  if (e) guardados.fijar(clienteId, { ...e, anulado: true });
}

/** ¿Este número de enlace fue reemplazado o anulado? Sin registro en este navegador no se puede saber: false. */
export function fueAnulado(clienteId, n) {
  const e = guardados.leer(clienteId);
  return Boolean(e && (n < e.n || (n === e.n && e.anulado)));
}
