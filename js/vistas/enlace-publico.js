// Ruta #t-<token>: la foto de un cliente en solo lectura, sin menú ni ingreso. Valida firma y vencimiento.
import { h, montar } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { obtenerCliente } from "../datos.js";
import { leerToken } from "../enlaces.js";
import { parsearTrimestre, rangoTrimestre } from "../historia.js";
import { marcarEnvio } from "../envios.js";
import { logoMarca, conPunto } from "../componentes.js";
import { selectorIdioma } from "../encabezado.js";
import { fotoCliente } from "./resumen.js";

export const nombreTrimestre = ({ anio, q }) => t("tri.nombre", { q: t(`tri.q${q}`), anio });

function rechazo(motivo, vence) {
  return h("div", { class: "enlace-error", role: "alert", id: `enlace-${motivo}` },
    selectorIdioma(),
    h("h1", {}, conPunto(t(`enlace.${motivo}_t`))),
    h("p", {}, t(`enlace.${motivo}`, { fecha: vence ? fecha(vence) : "" })));
}

function foto(datos) {
  const trimestre = parsearTrimestre(datos.trimestre);
  if (!obtenerCliente(datos.cliente)) return rechazo("alterado");
  if (!estado.usuario) marcarEnvio(datos.cliente, datos.trimestre, "abierto");
  return fotoCliente({
    id: datos.cliente,
    enlace: { clave: datos.trimestre, aviso: t("enlace.aviso", { trimestre: nombreTrimestre(trimestre), fecha: fecha(datos.vence) }) },
    rango: (fechas) => rangoTrimestre(fechas, trimestre) || [0, fechas.length - 1],
  });
}

export function renderEnlace({ id: token }) {
  const cuerpo = h("div", {}, h("p", { class: "cargando", role: "status" }, t("enlace.validando")));
  leerToken(token)
    .then((datos) => montar(cuerpo, datos.ok ? foto(datos) : rechazo(datos.motivo, datos.vence)))
    .catch((error) => { console.error(error); montar(cuerpo, rechazo("alterado")); });
  return h("div", { class: "vista-enlace" }, h("div", { class: "enlace-marca" }, logoMarca(34)), cuerpo);
}
