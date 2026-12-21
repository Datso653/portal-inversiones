// Pantalla de ingreso: elegir un usuario de demostración (sin contraseñas).
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { setUsuario } from "../estado.js";
import { obtenerCliente, obtenerClientes } from "../datos.js";
import { inicioDe } from "../roles.js";
import { irA } from "../ruteo.js";
import { obtenerUsuario, usuarioDeCliente, registrar } from "../usuarios-store.js";
import { boton, campo, chip, cabeceraVista } from "../componentes.js";

/** Convierte un registro del almacén en usuario de sesión. */
const sesionDe = (u) => ({ id: u.id, nombre: u.nombre, rol: u.rol, clientes: u.clientes });

/** Intenta entrar; si el usuario está suspendido, muestra el motivo en `destinoError`. */
function entrar(u, destinoError) {
  if (u.estado === "suspendido") {
    destinoError.textContent = t("ingreso.suspendido", { nombre: u.nombre });
    return;
  }
  setUsuario(sesionDe(u));
  registrar("act.ingreso", { nombre: u.nombre });
  irA(inicioDe(sesionDe(u)));
}

function tarjetaRol({ id, rol, descripcion, extra, boton: btn, error }) {
  return h("article", { class: "tarjeta tarjeta-rol", id: `tarjeta-ingreso-${id}` },
    h("div", { class: "rol-cab" }, chip(t(`rol.${rol}`), rol === "cliente" ? "sky" : "amber")),
    h("h2", {}, t(`ingreso.${id}.titulo`)),
    h("p", { class: "descripcion" }, descripcion),
    extra || null,
    h("div", { class: "rol-pie" }, btn, error));
}

export function renderIngreso() {
  const clientes = obtenerClientes();

  // Asesor, back office, estudio contable
  const fija = (idUsuario, id, rol, descripcion) => {
    const error = h("p", { class: "error-campo", role: "alert", id: `entrar-${id}-error` });
    return tarjetaRol({
      id, rol, descripcion, error,
      boton: boton(t(`ingreso.${id}.boton`), {
        tono: "primario", id: `entrar-${id}`,
        onclick: () => entrar(obtenerUsuario(idUsuario), error),
      }),
    });
  };

  // Cliente: se elige una de las 12 carteras
  const selector = campo({
    id: "ingreso-cliente", etiqueta: t("ingreso.cliente.elegir"), tipo: "select",
    opciones: clientes.map((c) => {
      const u = usuarioDeCliente(c.id);
      const suspendido = u && u.estado === "suspendido" ? ` (${t("estado.suspendido")})` : "";
      return { valor: c.id, texto: `${c.nombre}${suspendido}` };
    }),
    valor: "c02",
  });
  const errorCliente = h("p", { class: "error-campo", role: "alert", id: "entrar-cliente-error" });
  const tarjetaCliente = tarjetaRol({
    id: "cliente", rol: "cliente", descripcion: t("ingreso.cliente.desc"), extra: selector, error: errorCliente,
    boton: boton(t("ingreso.cliente.boton"), {
      tono: "primario", id: "entrar-cliente",
      onclick: () => {
        const id = selector.querySelector("select").value;
        const u = usuarioDeCliente(id) || { id: `cli-${id}`, nombre: obtenerCliente(id).nombre, rol: "cliente", estado: "activo", clientes: [id] };
        entrar(u, errorCliente);
      },
    }),
  });

  return h("div", { class: "vista-ingreso" },
    cabeceraVista({ titulo: t("ingreso.titulo"), bajada: t("ingreso.bajada") }),
    h("div", { class: "grid grid-roles" },
      fija("u01", "asesor", "admin", t("ingreso.asesor.desc")),
      fija("u02", "backoffice", "operador", t("ingreso.backoffice.desc")),
      fija("u03", "contable", "contador", t("ingreso.contable.desc", {
        a: obtenerCliente("c02").nombre, b: obtenerCliente("c06").nombre,
      })),
      tarjetaCliente),
    h("div", { class: "ingreso-google" },
      boton(t("ingreso.google"), { tono: "secundario", id: "entrar-google", disabled: true }),
      h("p", { class: "nota" }, t("ingreso.google.nota"))));
}
