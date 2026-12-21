// Piezas de interfaz reutilizables: íconos, chips, KPIs, tarjetas, segmentados y campos.
import { h, s } from "./dom.js";
import { t } from "./i18n.js";

const ICONOS = {
  check: "M4 10.5l4 4 8-9",
  cerrar: "M5 5l10 10M15 5L5 15",
  alerta: "M10 3l8 14H2L10 3z M10 8v4 M10 14.5v.01",
  flecha: "M4 10h12 M11 5l5 5-5 5",
  atras: "M16 10H4 M9 5l-5 5 5 5",
  usuario: "M10 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7z M3.5 17c.6-3.4 3.3-5 6.5-5s5.9 1.6 6.5 5",
  buscar: "M9 15a6 6 0 100-12 6 6 0 000 12z M14 14l4 4",
  copiar: "M7 7h9v10H7z M4 13V3h9",
  mas: "M10 4v12M4 10h12",
  orden: "M6 8l4-4 4 4M6 12l4 4 4-4",
  info: "M10 18a8 8 0 100-16 8 8 0 000 16z M10 9v5 M10 6.5v.01",
};

/** Ícono de línea en SVG (hereda el color del texto). */
export function icono(nombre, tam = 18) {
  return s("svg", { class: "icono", width: tam, height: tam, viewBox: "0 0 20 20", fill: "none", "aria-hidden": "true", focusable: "false" },
    s("path", { d: ICONOS[nombre], stroke: "currentColor", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}

/** Etiqueta chica de estado. tono: pos | neg | warn | sky | neutro | amber */
export const chip = (texto, tono = "neutro", extra = {}) => h("span", { class: `chip chip-${tono}`, ...extra }, texto);

export const chipPerfil = (perfil) => chip(t(`perfil.${perfil}`), "sky");

const TONO_ESTADO = { activo: "pos", invitado: "warn", suspendido: "neg" };
export const chipEstadoUsuario = (estadoUsuario) => chip(t(`estado.${estadoUsuario}`), TONO_ESTADO[estadoUsuario]);

/** Insignia de origen del dato: real / aprox. / simulado. */
export function badgeOrigen(origen) {
  const clave = origen === "aprox." ? "aprox" : origen;
  return h("span", { class: `badge badge-${clave}`, title: t(`origen.desc.${clave}`) }, t(`origen.${clave}`));
}

/** Tarjeta con número grande. */
export function kpi({ etiqueta, valor, nota, tono, id }) {
  return h("div", { class: "kpi", id },
    h("span", { class: "kpi-etiqueta" }, etiqueta),
    h("span", { class: `kpi-valor num${tono ? ` ${tono}` : ""}` }, valor),
    nota ? h("span", { class: "kpi-nota" }, nota) : null);
}

/** Contenedor con título. `acciones` es un nodo opcional a la derecha del título. */
export function tarjeta({ titulo, nota, acciones, id, clase = "" }, ...contenido) {
  return h("section", { class: `tarjeta ${clase}`.trim(), id },
    titulo || acciones
      ? h("div", { class: "tarjeta-cab" },
        h("div", {}, titulo ? h("h2", {}, titulo) : null, nota ? h("p", { class: "nota" }, nota) : null),
        acciones || null)
      : null,
    ...contenido);
}

/** Selector segmentado accesible (ES|EN, ARS|USD, períodos). */
export function segmentado({ opciones, activo, onCambio, etiqueta, clase = "", idBase }) {
  return h("div", { class: `segmentado ${clase}`.trim(), role: "group", "aria-label": etiqueta },
    opciones.map((o) => h("button", {
      type: "button", class: "seg-btn", "aria-pressed": String(o.valor === activo), title: o.titulo || null,
      id: idBase ? `${idBase}-${o.valor}` : null,
      onclick: () => onCambio(o.valor),
    }, o.texto)));
}

/** Campo de formulario con etiqueta y lugar para el error. */
export function campo({ id, etiqueta, tipo = "text", valor = "", opciones, ayuda, ...resto }) {
  const control = tipo === "select"
    ? h("select", { id, class: "control", ...resto }, opciones.map((o) => h("option", { value: o.valor, selected: o.valor === valor }, o.texto)))
    : h("input", { id, class: "control", type: tipo, value: valor, autocomplete: "off", ...resto });
  return h("div", { class: "campo" },
    h("label", { for: id }, etiqueta),
    control,
    ayuda ? h("span", { class: "ayuda" }, ayuda) : null,
    h("span", { class: "error-campo", id: `${id}-error`, role: "alert" }));
}

/** Botón. tono: primario | secundario | fantasma | peligro */
export function boton(texto, { tono = "secundario", onclick, id, icon, disabled, type = "button", titulo } = {}) {
  return h("button", { type, id, class: `btn btn-${tono}`, onclick, disabled, title: titulo || null },
    icon ? icono(icon, 16) : null, texto);
}

/** Enlace estilo botón hacia otra vista. */
export const enlace = (texto, ruta, extra = {}) => h("a", { href: `#${ruta}`, ...extra }, texto);

/** Encabezado de vista: título grande, bajada y acciones. */
export function cabeceraVista({ titulo, bajada, acciones }) {
  return h("div", { class: "vista-cab" },
    h("div", {}, h("h1", {}, titulo), bajada ? h("p", { class: "bajada" }, bajada) : null),
    acciones ? h("div", { class: "vista-acciones" }, acciones) : null);
}

/** Espacio de logo punteado: el asesor ve dónde va su marca (el portal es de marca blanca). */
export function logoMarca() {
  return h("div", { class: "logo-marca" },
    h("span", { class: "logo-caja", "aria-hidden": "true" }, "TM"),
    h("span", { class: "logo-textos" },
      h("strong", {}, t("marca.nombre")),
      h("span", {}, t("marca.portal"))));
}

/**
 * Fila de "qué hacer" al estilo del tablero de seguimiento: un punto de color, el título,
 * el detalle y, si hay destino, un enlace. tipo: alerta | accion | fecha | ok
 */
export function tareaFila({ tipo, titulo, detalle, destino }) {
  const cuerpo = [
    h("span", { class: "punto", "aria-hidden": "true" }),
    h("div", { class: "tarea-texto" }, h("strong", {}, titulo), detalle ? h("span", { class: "sub" }, detalle) : null),
    destino ? icono("flecha", 16) : null,
  ];
  return destino
    ? h("a", { class: `tarea tarea-${tipo}`, href: `#${destino}` }, ...cuerpo)
    : h("div", { class: `tarea tarea-${tipo}` }, ...cuerpo);
}
