// Piezas de interfaz reutilizables: íconos, chips, KPIs, tarjetas, segmentados y campos.
import { h, s } from "./dom.js";
import { t, tieneClave } from "./i18n.js";
import { arteSeccion } from "./arte.js";
import { obtenerMarca } from "./marca.js";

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
  diagonal: "M6 14L14 6 M7.5 6H14v6.5",
  menu: "M3 5.5h14M3 10h14M3 14.5h14",
  lado: "M12.5 4.5L7 10l5.5 5.5",
  luna: "M16.5 11.8A7 7 0 018.2 3.5a7 7 0 108.3 8.3z",
  sol: "M10 13.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z M10 1.8v1.7M10 16.5v1.7M1.8 10h1.7M16.5 10h1.7M4.2 4.2l1.2 1.2M14.6 14.6l1.2 1.2M4.2 15.8l1.2-1.2M14.6 5.4l1.2-1.2",
  salir: "M8 4H4.5v12H8 M12 6.5l3.5 3.5-3.5 3.5 M15.5 10H8",
  info: "M10 18a8 8 0 100-16 8 8 0 000 16z M10 9v5 M10 6.5v.01",
  celular: "M6 2.5h8v15H6z M9 15h2",
  subir: "M10 14V4 M6 8l4-4 4 4 M4 16h12",
  descargar: "M10 3v10 M6 9l4 4 4-4 M4 16h12",
  imprimir: "M6 7V3h8v4 M6 14H3.5V8h13v6H14 M6 11h8v6H6z",
  candado: "M5.5 9h9v8h-9z M7.5 9V6.5a2.5 2.5 0 015 0V9",
};

/** Ícono de línea en SVG (hereda el color del texto). */
export function icono(nombre, tam = 18) {
  return s("svg", { class: "icono", width: tam, height: tam, viewBox: "0 0 20 20", fill: "none", "aria-hidden": "true", focusable: "false" },
    s("path", { d: ICONOS[nombre], stroke: "currentColor", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}

/** Etiqueta chica de estado. tono: pos | neg | warn | sky | neutro | amber */
export const chip = (texto, tono = "neutro", extra = {}) => h("span", { class: `chip chip-${tono}`, ...extra }, texto);

/** Nombre de un perfil; si es uno que no está en los diccionarios (lo inventó quien importó), se muestra tal cual. */
export const nombrePerfil = (perfil) => (tieneClave(`perfil.${perfil}`) ? t(`perfil.${perfil}`) : perfil);

export const chipPerfil = (perfil) => chip(nombrePerfil(perfil), "sky");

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

/** Título gigante con el punto ámbar al final (la firma visual de la casa). */
export const conPunto = (texto) => [texto, h("span", { class: "punto-firma", "aria-hidden": "true" }, ".")];

/** Encabezado de vista: banner con el dibujo de la sección, título grande, bajada y acciones. */
export function cabeceraVista({ seccion, titulo, bajada, acciones, antes, extra, idArte }) {
  return h("header", { class: `banner banner-${seccion}` },
    arteSeccion(seccion, idArte),
    h("div", { class: "banner-textos" },
      antes || null,
      h("h1", { class: titulo.length > 16 ? "largo" : null }, conPunto(titulo)),
      bajada ? h("p", { class: "bajada" }, bajada) : null,
      extra || null),
    acciones ? h("div", { class: "vista-acciones" }, acciones) : null);
}

/** Logo de la marca, con su variante para el tema oscuro si la trae. */
function imagenLogo(alto, texto = "") {
  const { logo, logoOscuro } = obtenerMarca();
  const img = (src, clase) => h("img", { class: `isotipo logo-imagen ${clase}`, src, alt: texto, style: alto ? { height: `${alto}px` } : null });
  return logoOscuro ? [img(logo, "logo-claro"), img(logoOscuro, "logo-oscuro")] : img(logo, "");
}

/** Marca de línea punteada: el asesor ve dónde va su logo (el portal es de marca blanca). */
export const isotipo = (tam = 40) => (obtenerMarca().logo ? h("span", { class: "isotipo" }, imagenLogo(tam)) : isotipoNeutro(tam));

const isotipoNeutro = (tam) => s("svg", { class: "isotipo", width: tam, height: tam, viewBox: "0 0 40 40", fill: "none", "aria-hidden": "true", focusable: "false" },
  s("rect", { x: 3, y: 3, width: 34, height: 34, rx: 7, stroke: "currentColor", "stroke-width": 1.6, "stroke-dasharray": "4.2 3.4" }),
  s("path", { d: "M10 26l6.5-7 5.5 4.5L30.5 13", stroke: "var(--amber)", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }),
  s("circle", { cx: 30.5, cy: 13, r: 2.3, fill: "var(--amber)" }));

/** Isotipo + nombre con el punto. */
export const logoMarca = (tam) => {
  const { logo, logoIncluyeNombre, nombre } = obtenerMarca();
  // Si el logo ya trae el nombre escrito, no se repite al lado.
  if (logo && logoIncluyeNombre) return h("span", { class: "logo-marca" }, imagenLogo(Math.round(tam * 1.5), nombre));
  return h("span", { class: "logo-marca" }, isotipo(tam), h("span", { class: "logo-nombre" }, conPunto(t("marca.nombre"))));
};

/** «Powered by La Pizarra», con enlace. La marca lo puede apagar (`powered: false`). */
export const poweredBy = (clase = "") => (obtenerMarca().powered === false ? null
  : h("a", { class: `powered ${clase}`.trim(), href: "https://lapizarra.ar", target: "_blank", rel: "noopener" },
    h("span", {}, "Powered by"), h("strong", { class: "powered-marca" }, "La Pizarra")));

/** Logo grande para el título de la portada (el alto lo pone el CSS). */
export const logoTitulo = () => h("span", { class: "logo-titulo" }, imagenLogo(null, obtenerMarca().nombre));

/** Logo para la hoja del reporte: con el nombre del portal debajo. */
export const logoReporte = () => {
  const { logo, logoIncluyeNombre, nombre } = obtenerMarca();
  const conNombre = logo && logoIncluyeNombre;
  return h("div", { class: "logo-reporte" }, conNombre ? imagenLogo(48, nombre) : isotipo(40),
    h("span", {}, conNombre ? null : h("strong", {}, t("marca.nombre")), h("span", {}, t("marca.portal"))));
};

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
