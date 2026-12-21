// Cromo de la aplicación: encabezado (marca, idioma, moneda, usuario), menú y pie.
import { h, montar } from "./dom.js";
import { estado, setIdioma, setMoneda } from "./estado.js";
import { t } from "./i18n.js";
import { fecha } from "./formato.js";
import { obtenerMeta } from "./datos.js";
import { itemsMenu, inicioDe } from "./roles.js";
import { irA } from "./ruteo.js";
import { boton, logoMarca, segmentado } from "./componentes.js";

function chipUsuario(usuario) {
  const inicial = usuario.nombre.trim().charAt(0).toUpperCase();
  return h("div", { class: "usuario" },
    h("span", { class: "avatar", "aria-hidden": "true" }, inicial),
    h("span", { class: "usuario-textos" },
      h("strong", { id: "usuario-nombre" }, usuario.nombre),
      h("span", { id: "usuario-rol" }, t(`rol.${usuario.rol}`))),
    boton(t("encabezado.cambiar"), { tono: "fantasma", id: "cambiar-usuario", onclick: () => irA("ingreso") }));
}

/** Dibuja el encabezado y devuelve el id del control que tenía el foco, para restituirlo. */
export function dibujarEncabezado(raiz) {
  const enfocado = document.activeElement && raiz.contains(document.activeElement) ? document.activeElement.id : null;
  montar(raiz, h("div", { class: "encab-fila" },
    h("a", { class: "logo-enlace", href: estado.usuario ? `#${inicioDe(estado.usuario)}` : "#ingreso", "aria-label": t("marca.portal") }, logoMarca()),
    h("div", { class: "encab-herramientas" },
      segmentado({
        etiqueta: t("encabezado.idioma"), idBase: "idioma", activo: estado.idioma, onCambio: setIdioma,
        opciones: [{ valor: "es", texto: "ES", titulo: "Español" }, { valor: "en", texto: "EN", titulo: "English" }],
      }),
      segmentado({
        etiqueta: t("encabezado.moneda"), idBase: "moneda", activo: estado.moneda, onCambio: setMoneda,
        opciones: [{ valor: "ARS", texto: "ARS", titulo: t("moneda.pesos") }, { valor: "USD", texto: "USD MEP", titulo: t("moneda.dolares") }],
      }),
      estado.usuario ? chipUsuario(estado.usuario) : null)));
  if (enfocado) document.getElementById(enfocado)?.focus();
}

/** Menú de secciones según el rol. `vistaActual` es la vista que se está mostrando. */
export function dibujarMenu(raiz, vistaActual) {
  if (!estado.usuario) {
    raiz.hidden = true;
    return;
  }
  raiz.hidden = false;
  montar(raiz, h("ul", { class: "menu" }, itemsMenu(estado.usuario).map((it) => {
    const activo = vistaActual === it.activo || (it.activo === "clientes" && vistaActual === "cliente");
    return h("li", {}, h("a", { href: `#${it.ruta}`, id: `nav-${it.id}`, "aria-current": activo ? "page" : null }, t(it.clave)));
  })));
}

export function dibujarPie(raiz) {
  montar(raiz, h("p", {}, t("pie.linea", { fecha: fecha(obtenerMeta().asof) })));
}
