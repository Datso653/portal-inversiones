// Ingreso: se elige con qué rol mirar el portal (demostración, sin contraseñas).
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { setUsuario } from "../estado.js";
import { obtenerCliente, obtenerClientes } from "../datos.js";
import { inicioDe } from "../roles.js";
import { irA } from "../ruteo.js";
import { obtenerUsuario, usuarioDeCliente, registrar } from "../usuarios-store.js";
import { obtenerMarca } from "../marca.js";
import { icono, logoMarca } from "../componentes.js";
import { selectorIdioma } from "../encabezado.js";
import { tieneDobleFactor, verificarSegundoFactor } from "../seguridad/doble-factor.js";
import { pedirCodigo } from "./segundo-factor.js";

/** Convierte un registro del almacén en usuario de sesión. */
const sesionDe = (u) => ({ id: u.id, nombre: u.nombre, rol: u.rol, clientes: u.clientes });

/** Si el usuario activó el doble factor, pide el código; devuelve si puede seguir. */
const superaSegundoFactor = async (u) => !tieneDobleFactor(u.id)
  || Boolean(await pedirCodigo({ verificar: async (codigo) => (await verificarSegundoFactor(u.id, codigo)).ok }));

/** Intenta entrar; si el usuario está suspendido, muestra el motivo; si tiene doble factor, pide el código. */
async function entrar(u, aviso) {
  aviso.textContent = "";
  if (u.estado === "suspendido") {
    aviso.textContent = t("ingreso.suspendido", { nombre: u.nombre });
    return;
  }
  if (!(await superaSegundoFactor(u))) return;
  setUsuario(sesionDe(u));
  registrar("act.ingreso", { nombre: u.nombre });
  irA(inicioDe(sesionDe(u)));
}

// Alturas de las barras del fondo: las del centro quedan detrás del texto, casi borradas.
const BARRAS = [48, 57, 72, 66, 84, 76, 63, 55, 64, 46, 38, 30, 34, 28, 36, 44, 52, 58, 49, 62, 74, 64, 73, 60, 46];

const fondo = () => h("div", { class: "ingreso-fondo", "aria-hidden": "true" },
  BARRAS.map((alto, i) => h("span", { style: { height: `${alto}%`, animationDelay: `${i * 28}ms` } })));

function filaRol({ id, idUsuario, aviso }) {
  const detalle = id === "contable"
    ? t("ingreso.contable.desc", { a: obtenerCliente("c02").nombre, b: obtenerCliente("c06").nombre })
    : t(`ingreso.${id}.desc`);
  return h("button", { type: "button", class: "rol", id: `entrar-${id}`, onclick: () => entrar(obtenerUsuario(idUsuario), aviso) },
    h("span", { class: "rol-textos" }, h("strong", {}, t(`ingreso.${id}.titulo`)), h("span", {}, detalle)),
    icono("diagonal", 18));
}

function filaCliente(aviso) {
  const opciones = obtenerClientes().map((c) => {
    const suspendido = usuarioDeCliente(c.id)?.estado === "suspendido" ? ` (${t("estado.suspendido").toLowerCase()})` : "";
    return h("option", { value: c.id, selected: c.id === "c01" }, `${c.nombre}${suspendido}`);
  });
  const selector = h("select", { id: "ingreso-cliente", class: "control", "aria-label": t("ingreso.cliente.elegir") }, opciones);
  const ingresar = () => {
    const id = selector.value;
    entrar(usuarioDeCliente(id) || { id: `cli-${id}`, nombre: obtenerCliente(id).nombre, rol: "cliente", estado: "activo", clientes: [id] }, aviso);
  };
  return h("div", { class: "rol rol-cliente" },
    h("span", { class: "rol-textos" }, h("strong", {}, t("ingreso.cliente.titulo")), h("span", {}, t("ingreso.cliente.desc"))),
    h("div", { class: "rol-eleccion" }, selector,
      h("button", { type: "button", id: "entrar-cliente", class: "btn-redondo", title: t("ingreso.cliente.boton"), "aria-label": t("ingreso.cliente.boton"), onclick: ingresar }, icono("diagonal", 18))));
}

/**
 * Acceso simple (marca con `portada: { simple: true }`): el logo y un botón para entrar, con el tono
 * sobrio de una ficha de fondo. Demostración sin usuario ni contraseña: entra como un cliente simulado.
 * Cuando haya servidor, acá van el usuario y la contraseña.
 */
/** Demostración: entra como el primer cliente simulado, que ve solo su ficha. */
function entrarComoCliente(aviso) {
  const c = obtenerClientes()[0];
  entrar(usuarioDeCliente(c.id) || { id: `cli-${c.id}`, nombre: c.nombre, rol: "cliente", estado: "activo", clientes: [c.id] }, aviso);
}

export function renderAccesoSimple() {
  const aviso = h("p", { class: "error-campo", role: "alert", id: "acceso-aviso" });
  return h("div", { class: "vista-acceso" },
    h("div", { class: "acceso-centro" },
      h("div", { class: "acceso-logo" }, logoMarca(60)),
      h("div", { class: "acceso-form" },
        h("h1", {}, t("acceso.titulo")),
        aviso,
        h("button", { type: "button", class: "btn-acceso", id: "acceso-entrar", onclick: () => entrarComoCliente(aviso) }, t("acceso.boton")),
        // El asesor entra al portal completo (todas sus carteras, la planilla, los enlaces).
        h("button", { type: "button", class: "acceso-asesor", id: "acceso-asesor", onclick: () => entrar(obtenerUsuario("u01"), aviso) }, t("acceso.asesor")))),
    h("p", { class: "acceso-legal" }, t("acceso.legal")));
}

export function renderIngreso() {
  if (obtenerMarca().portada?.simple) return renderAccesoSimple();
  const aviso = h("p", { class: "error-campo", role: "alert", id: "ingreso-aviso" });
  return h("div", { class: "vista-ingreso" },
    fondo(),
    h("div", { class: "ingreso-barra" },
      h("a", { class: "volver", href: "#inicio" }, icono("atras", 16), t("ingreso.volver")),
      selectorIdioma()),
    h("div", { class: "ingreso-centro" },
      logoMarca(50),
      h("h1", {}, t("ingreso.t1"), " ", h("em", {}, t("ingreso.t2"))),
      h("p", { class: "ingreso-intro" }, t("ingreso.intro")),
      h("button", { type: "button", class: "btn-papel", id: "entrar-asesor", onclick: () => entrar(obtenerUsuario("u01"), aviso) },
        h("span", {}, t("ingreso.asesor.boton")), icono("diagonal", 18)),
      aviso,
      h("p", { class: "ingreso-otros" }, t("ingreso.o_como")),
      h("div", { class: "roles" },
        filaCliente(aviso),
        filaRol({ id: "backoffice", idUsuario: "u02", aviso }),
        filaRol({ id: "contable", idUsuario: "u03", aviso })),
      h("p", { class: "ingreso-final" }, t("ingreso.final"))));
}
