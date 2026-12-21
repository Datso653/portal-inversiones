// Mi cuenta (todos los roles): datos de la persona, verificación en dos pasos y su actividad.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { fecha, fechaHora } from "../formato.js";
import { obtenerCliente } from "../datos.js";
import { cabeceraVista, tarjeta } from "../componentes.js";
import { obtenerUsuario, listarActividadDe } from "../usuarios-store.js";
import { tarjetaDobleFactor } from "./cuenta-doble-factor.js";

function carterasTxt(usuario) {
  if (usuario.clientes === "todos") return t("usuarios.todos");
  const nombres = usuario.clientes.map((id) => obtenerCliente(id)?.nombre).filter(Boolean);
  return nombres.length ? nombres.join(", ") : t("usuarios.sin_asignar");
}

function tarjetaDatos() {
  const usuario = estado.usuario;
  const registro = obtenerUsuario(usuario.id);
  const fila = (etiqueta, valor, id) => [h("dt", {}, etiqueta), h("dd", { id }, valor)];
  return tarjeta({ titulo: t("cuenta.datos"), id: "cuenta-datos" },
    h("dl", { class: "lista-datos" },
      ...fila(t("cuenta.nombre"), usuario.nombre, "cuenta-nombre"),
      ...fila(t("cuenta.rol"), t(`rol.${usuario.rol}`), "cuenta-rol"),
      ...fila(t("cuenta.email"), registro?.email || t("cuenta.sin_email"), "cuenta-email"),
      ...fila(t("cuenta.carteras"), carterasTxt(usuario), "cuenta-carteras"),
      ...fila(t("cuenta.ultimo"), registro?.ultimo ? fecha(registro.ultimo) : t("usuarios.nunca"), "cuenta-ultimo")));
}

function tarjetaActividad() {
  const items = listarActividadDe(estado.usuario.nombre);
  return tarjeta({ titulo: t("cuenta.actividad"), nota: t("cuenta.actividad_nota"), id: "cuenta-actividad" },
    items.length
      ? h("ul", { class: "lista-actividad" }, items.map((a) => h("li", {},
        h("span", { class: "agenda-fecha num" }, fechaHora(a.ts)),
        h("span", {}, t(a.clave, { ...a.params, rol: a.params.rol ? t(`rol.${a.params.rol}`) : "" })))))
      : h("p", { class: "vacio" }, t("cuenta.sin_actividad")));
}

export function renderCuenta() {
  return h("div", { class: "vista-cuenta" },
    cabeceraVista({ seccion: "cuenta", titulo: t("cuenta.titulo"), bajada: t("cuenta.bajada") }),
    h("div", { class: "grid grid-2" }, tarjetaDatos(), tarjetaDobleFactor()),
    tarjetaActividad());
}
