// Usuarios (admin gestiona; operador solo mira): tabla, acciones, matriz de permisos y actividad.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { fecha, fechaHora } from "../formato.js";
import { obtenerCliente } from "../datos.js";
import { ROLES, PERMISOS, MATRIZ, puede } from "../roles.js";
import { boton, cabeceraVista, chip, chipEstadoUsuario, icono, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";
import { toast } from "../overlay.js";
import {
  listarUsuarios, listarActividad, cambiarRol, alternarSuspension, reenviarInvitacion, restablecerUsuarios,
} from "../usuarios-store.js";
import { abrirInvitacion } from "./usuarios-invitar.js";
import { tarjetaAccesos } from "./accesos-lista.js";

/** Texto de los clientes asignados a un usuario. */
function clientesTxt(u) {
  if (u.clientes === "todos") return t("usuarios.todos");
  const nombres = u.clientes.map((id) => obtenerCliente(id)?.nombre).filter(Boolean);
  if (!nombres.length) return t("usuarios.sin_asignar");
  return nombres.length > 2 ? t("usuarios.n_clientes", { n: nombres.length }) : nombres.join(", ");
}

function columnasUsuarios(admin) {
  const columnas = [
    { id: "nombre", etiqueta: t("col.nombre"), principal: true, render: (u) => u.nombre },
    { id: "email", etiqueta: t("col.email"), render: (u) => h("span", { class: "email" }, u.email) },
    {
      id: "rol", etiqueta: t("col.rol"),
      render: (u) => {
        if (!admin) return t(`rol.${u.rol}`);
        const select = h("select", {
          class: "control control-tabla", id: `rol-${u.id}`, "aria-label": `${t("col.rol")}: ${u.nombre}`,
          disabled: u.id === estado.usuario.id,
          onchange: (ev) => {
            cambiarRol(u.id, ev.target.value);
            toast(t("toast.rol", { nombre: u.nombre, rol: t(`rol.${ev.target.value}`) }), "pos");
            repintar();
          },
        }, ROLES.map((r) => h("option", { value: r, selected: r === u.rol }, t(`rol.${r}`))));
        return select;
      },
    },
    { id: "clientes", etiqueta: t("col.clientes_asignados"), render: (u) => clientesTxt(u) },
    { id: "estado", etiqueta: t("col.estado"), render: (u) => chipEstadoUsuario(u.estado) },
    { id: "ultimo", etiqueta: t("col.ultimo_acceso"), render: (u) => (u.ultimo ? fecha(u.ultimo) : t("usuarios.nunca")) },
  ];
  if (admin) {
    columnas.push({
      id: "acciones", etiqueta: t("col.acciones"),
      render: (u) => h("div", { class: "acciones-fila" },
        boton(t(u.estado === "suspendido" ? "usuarios.reactivar" : "usuarios.suspender"), {
          id: `susp-${u.id}`, tono: "fantasma", disabled: u.id === estado.usuario.id,
          titulo: u.id === estado.usuario.id ? t("usuarios.no_propio") : null,
          onclick: () => {
            const actualizado = alternarSuspension(u.id);
            toast(t(actualizado.estado === "suspendido" ? "toast.suspendido" : "toast.reactivado", { nombre: u.nombre }));
            repintar();
          },
        }),
        u.estado === "invitado"
          ? boton(t("usuarios.reenviar"), {
            id: `reenv-${u.id}`, tono: "fantasma",
            onclick: () => { reenviarInvitacion(u.id); toast(t("toast.invitacion"), "pos"); repintar(); },
          })
          : null),
    });
  }
  return columnas;
}

function matrizPermisos() {
  const columnas = [
    { id: "permiso", etiqueta: t("usuarios.permiso"), principal: true, render: (p) => t(`permiso.${p}`) },
    ...ROLES.map((r) => ({
      id: r, etiqueta: t(`rol.${r}`),
      render: (p) => (MATRIZ[r][p]
        ? h("span", { class: "tiene" }, icono("check"), h("span", { class: "solo-lectores" }, t("comun.si")))
        : h("span", { class: "no-tiene" }, "—", h("span", { class: "solo-lectores" }, t("comun.no")))),
    })),
  ];
  return tarjeta({ titulo: t("usuarios.matriz"), nota: t("usuarios.matriz_nota"), id: "usuarios-matriz" },
    tabla({ columnas, filas: PERMISOS, clase: "tabla-matriz", caption: t("usuarios.matriz") }));
}

function registroActividad() {
  const items = listarActividad();
  return tarjeta({ titulo: t("usuarios.actividad"), nota: t("usuarios.actividad_nota"), id: "usuarios-actividad" },
    h("ul", { class: "lista-actividad" }, items.map((a) =>
      h("li", {},
        h("span", { class: "agenda-fecha num" }, fechaHora(a.ts)),
        h("span", {}, h("strong", {}, a.quien), " ",
          t(a.clave, { ...a.params, rol: a.params.rol ? t(`rol.${a.params.rol}`) : "" }))))));
}

export function renderUsuarios() {
  const admin = puede(estado.usuario, "gestionarUsuarios");
  const usuarios = listarUsuarios();
  return h("div", { class: "vista-usuarios" },
    cabeceraVista({
      seccion: "usuarios",
      titulo: t("usuarios.titulo"),
      bajada: t(admin ? "usuarios.bajada" : "usuarios.bajada_lectura"),
      acciones: admin
        ? [
          boton(t("usuarios.invitar"), { tono: "primario", id: "btn-invitar", icon: "mas", onclick: abrirInvitacion }),
          boton(t("usuarios.restablecer"), {
            tono: "secundario", id: "btn-restablecer",
            onclick: () => { restablecerUsuarios(); toast(t("toast.restablecido")); repintar(); },
          }),
        ]
        : chip(t("comun.solo_lectura"), "neutro"),
    }),
    tarjeta({ titulo: t("usuarios.lista"), nota: t("usuarios.cuenta", { n: usuarios.length }), id: "usuarios-lista" },
      tabla({ columnas: columnasUsuarios(admin), filas: usuarios, clase: "tabla-usuarios", caption: t("usuarios.lista") })),
    matrizPermisos(),
    tarjetaAccesos(),
    registroActividad());
}
