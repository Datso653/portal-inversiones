// Registro de accesos: tarjeta para Usuarios y la línea "abrió su enlace" de la ficha del asesor.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { fechaHora } from "../formato.js";
import { obtenerCliente } from "../datos.js";
import { tarjeta } from "../componentes.js";
import { listarAccesos, ultimoAccesoPorEnlace } from "../accesos.js";

const MAX_FILAS = 50;
const dos = (n) => String(n).padStart(2, "0");

/** Milisegundos → "AAAA-MM-DDTHH:MM" en hora local, que es lo que lee fechaHora. */
function local(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

export function tarjetaAccesos() {
  const items = listarAccesos().filter((a) => obtenerCliente(a.cliente)).slice(0, MAX_FILAS);
  return tarjeta({ titulo: t("accesos.titulo"), nota: t("accesos.nota"), id: "usuarios-accesos" },
    items.length
      ? h("ul", { class: "lista-actividad" }, items.map((a) =>
        h("li", {},
          h("span", { class: "agenda-fecha num" }, fechaHora(local(a.ms))),
          h("span", {}, t(a.via === "enlace" ? "accesos.enlace" : "accesos.portal", { quien: a.quien, cliente: obtenerCliente(a.cliente).nombre })))))
      : h("p", { class: "vacio" }, t("accesos.vacio")));
}

export function lineaUltimoEnlace(clienteId) {
  const a = ultimoAccesoPorEnlace(clienteId);
  return h("p", { class: "nota", id: "ficha-ultimo-acceso" },
    a ? t("accesos.ultimo_enlace", { fecha: fechaHora(local(a.ms)) }) : t("accesos.sin_enlace"));
}
