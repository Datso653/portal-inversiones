// Ruta #c-<token>: la ficha de un cliente al día, en solo lectura, sin menú ni ingreso.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { obtenerCliente } from "../datos.js";
import { leerTokenCliente } from "../enlaces.js";
import { fueAnulado } from "../enlaces-clientes.js";
import { registrarAcceso } from "../accesos.js";
import { icono } from "../componentes.js";
import { fichaDelEnlace } from "./enlace-ficha.js";

const monedas = new Map(); // por enlace: { moneda } (se recuerda al redibujar)

/** Como leerToken, más "anulado" si el asesor lo reemplazó o lo dio de baja. */
export async function leerEnlaceCliente(token) {
  const datos = await leerTokenCliente(token);
  if (!datos.ok) return datos;
  if (!obtenerCliente(datos.cliente)) return { ok: false, motivo: "alterado" };
  return fueAnulado(datos.cliente, datos.n) ? { ok: false, motivo: "anulado" } : datos;
}

export function fichaDelCliente(datos, token, redibujar) {
  const c = obtenerCliente(datos.cliente);
  if (!estado.usuario) registrarAcceso({ quien: c.nombre, rol: "cliente", cliente: c.id, via: "enlace" });
  if (!monedas.has(token)) monedas.set(token, { moneda: "USD" });
  return h("div", {},
    h("p", { class: "enlace-aviso", id: "enlace-aviso" }, icono("candado", 16), t("enlace.aviso_cliente", { fecha: fecha(datos.vence) })),
    fichaDelEnlace(c, null, monedas.get(token), redibujar));
}
