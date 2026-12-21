// Ventana modal para invitar a un usuario nuevo. No envía nada: deja la invitación lista.
import { h, montar } from "../dom.js";
import { t } from "../i18n.js";
import { repintar } from "../estado.js";
import { obtenerClientes } from "../datos.js";
import { ROLES } from "../roles.js";
import { campo } from "../componentes.js";
import { abrirModal, toast } from "../overlay.js";
import { invitar, emailValido, emailExiste } from "../usuarios-store.js";

const ver = (id) => document.getElementById(id);
const poner = (id, texto) => { const el = ver(`${id}-error`); if (el) el.textContent = texto || ""; };

/** Zona de clientes: depende del rol elegido. */
function zonaClientes(rol) {
  if (rol === "admin" || rol === "operador") {
    return h("p", { class: "nota", id: "inv-clientes" }, t("invitar.todos"));
  }
  if (rol === "cliente") {
    return campo({
      id: "inv-cliente", etiqueta: t("invitar.cartera"), tipo: "select",
      opciones: obtenerClientes().map((c) => ({ valor: c.id, texto: c.nombre })),
    });
  }
  return h("fieldset", { class: "grupo-checks", id: "inv-clientes" },
    h("legend", {}, t("invitar.clientes")),
    obtenerClientes().map((c) => h("label", { class: "check", for: `inv-cli-${c.id}` },
      h("input", { type: "checkbox", id: `inv-cli-${c.id}`, value: c.id }), c.nombre)),
    h("span", { class: "error-campo", id: "inv-clientes-error", role: "alert" }));
}

function leerClientes(rol) {
  if (rol === "cliente") return [ver("inv-cliente").value];
  return [...document.querySelectorAll('#inv-clientes input[type="checkbox"]:checked')].map((x) => x.value);
}

export function abrirInvitacion() {
  const zona = h("div", { id: "inv-zona-clientes" });
  const selRol = campo({
    id: "inv-rol", etiqueta: t("invitar.rol"), tipo: "select", valor: "contador",
    opciones: ROLES.map((r) => ({ valor: r, texto: t(`rol.${r}`) })),
  });
  selRol.querySelector("select").addEventListener("change", (ev) => montar(zona, zonaClientes(ev.target.value)));
  montar(zona, zonaClientes("contador"));

  const cuerpo = h("form", { class: "form-modal", novalidate: true, onsubmit: (ev) => ev.preventDefault() },
    h("p", { class: "nota" }, t("invitar.nota")),
    campo({ id: "inv-nombre", etiqueta: t("invitar.nombre"), maxlength: 80 }),
    campo({ id: "inv-email", etiqueta: t("invitar.email"), tipo: "email", inputmode: "email", maxlength: 120 }),
    selRol, zona);

  abrirModal({
    id: "modal-invitar", titulo: t("invitar.titulo"), cuerpo: cuerpo,
    acciones: [
      { texto: t("comun.cancelar"), tono: "fantasma", onclick: (cerrar) => cerrar() },
      {
        texto: t("invitar.crear"), tono: "primario",
        onclick: (cerrar) => {
          const nombre = ver("inv-nombre").value;
          const email = ver("inv-email").value;
          const rol = ver("inv-rol").value;
          const clientes = rol === "admin" || rol === "operador" ? "todos" : leerClientes(rol);
          ["inv-nombre", "inv-email", "inv-clientes"].forEach((id) => poner(id, ""));
          let ok = true;
          if (!nombre.trim()) { poner("inv-nombre", t("invitar.err_nombre")); ok = false; }
          if (!emailValido(email)) { poner("inv-email", t("invitar.err_email")); ok = false; }
          else if (emailExiste(email)) { poner("inv-email", t("invitar.err_duplicado")); ok = false; }
          if (clientes !== "todos" && clientes.length === 0) { poner("inv-clientes", t("invitar.err_clientes")); ok = false; }
          if (!ok) return;
          invitar({ nombre, email, rol, clientes });
          cerrar();
          repintar();
          toast(t("toast.invitacion"), "pos");
        },
      },
    ],
  });
}
