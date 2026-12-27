// Marco del portal: menú lateral (marca, secciones, usuario), barra superior y pie.
import { botonTutorial } from "./tutorial.js";
import { h, montar } from "./dom.js";
import { estado, setIdioma, setMoneda, setTema, temaActual } from "./estado.js";
import { t } from "./i18n.js";
import { fecha } from "./formato.js";
import { obtenerMeta } from "./datos.js";
import { itemsMenu, inicioDe } from "./roles.js";
import { irA } from "./ruteo.js";
import { icono, logoMarca, poweredBy, segmentado } from "./componentes.js";
import { iconoSeccion, seccionDeVista, tintaSeccion } from "./secciones.js";
import { botonInstalar } from "./pwa.js";

const PANTALLA_ANGOSTA = matchMedia("(max-width: 900px)");
const CLAVE_MENU = "portal-asesor:menu";
const recordarMenu = (abierto) => { try { localStorage.setItem(CLAVE_MENU, abierto ? "1" : "0"); } catch (e) { /* vuelve a abrirse */ } };
const menuGuardado = () => { try { return localStorage.getItem(CLAVE_MENU) !== "0"; } catch (e) { return true; } };
let menuAbierto = !PANTALLA_ANGOSTA.matches && menuGuardado();

/** Abre o cierra el menú lateral (en el celular es un cajón que tapa la página). */
function ponerMenu(abierto) {
  menuAbierto = abierto;
  if (!PANTALLA_ANGOSTA.matches) recordarMenu(abierto);
  document.body.dataset.menu = abierto ? "abierto" : "cerrado";
  const control = document.getElementById("alternar-menu");
  if (!control) return;
  control.setAttribute("aria-expanded", String(abierto));
  control.setAttribute("aria-label", t(abierto ? "marco.menu_ocultar" : "marco.menu_mostrar"));
}

/** Prepara los eventos del menú que se escuchan una sola vez. */
export function iniciarMarco() {
  PANTALLA_ANGOSTA.addEventListener("change", (ev) => ponerMenu(!ev.matches && menuGuardado()));
  document.getElementById("velo").addEventListener("click", () => ponerMenu(false));
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && PANTALLA_ANGOSTA.matches && menuAbierto) ponerMenu(false);
  });
}

/** Al navegar en pantalla angosta, el cajón se cierra solo. */
export const cerrarCajon = () => { if (PANTALLA_ANGOSTA.matches) ponerMenu(false); };

// ---------- Controles compartidos con la portada y el ingreso ----------

export const selectorIdioma = () => segmentado({
  etiqueta: t("encabezado.idioma"), idBase: "idioma", activo: estado.idioma, onCambio: setIdioma,
  opciones: [{ valor: "es", texto: "ES", titulo: "Español" }, { valor: "en", texto: "EN", titulo: "English" }],
});

export const selectorTema = () => segmentado({
  etiqueta: t("marco.tema"), idBase: "tema", activo: temaActual(), onCambio: setTema, clase: "redondo",
  opciones: [
    { valor: "dark", texto: icono("luna", 15), titulo: t("marco.tema_dark") },
    { valor: "light", texto: icono("sol", 15), titulo: t("marco.tema_light") },
  ],
});

/** Vuelve a dibujar `raiz` sin perder el foco del control que se acaba de usar. */
function conservarFoco(raiz, dibujar) {
  const enfocado = raiz.contains(document.activeElement) ? document.activeElement.id : null;
  dibujar();
  if (enfocado) document.getElementById(enfocado)?.focus();
}

// ---------- Menú lateral ----------

function itemMenu(it, seccionActiva) {
  const activo = it.id === seccionActiva;
  return h("li", {}, h("a", {
    href: `#${it.ruta}`, id: `nav-${it.id}`, class: `item ${tintaSeccion(it.id)}`, "aria-current": activo ? "page" : null, onclick: cerrarCajon,
  },
  iconoSeccion(it.id),
  h("span", { class: "item-textos" }, h("strong", {}, t(it.clave)), h("span", {}, t(`nav.sub.${it.id}`)))));
}

export function dibujarMenu(raiz, vista) {
  const usuario = estado.usuario;
  if (!usuario) return montar(raiz);
  const activa = seccionDeVista(vista, usuario);
  conservarFoco(raiz, () => montar(raiz,
    h("a", { class: "lateral-marca", href: `#${inicioDe(usuario)}`, "aria-label": t("marca.portal") }, logoMarca(34)),
    h("nav", { "aria-label": t("marca.portal") }, h("ul", { class: "menu" }, itemsMenu(usuario).map((it) => itemMenu(it, activa)))),
    botonInstalar("en-menu"),
    poweredBy("en-lateral"),
    h("div", { class: "lateral-pie" },
      h("span", { class: "en-linea", "aria-hidden": "true" }),
      h("span", { class: "item-textos" },
        h("strong", { id: "usuario-nombre" }, usuario.nombre),
        h("span", { id: "usuario-rol" }, t(`rol.${usuario.rol}`))),
      h("button", { type: "button", id: "cambiar-usuario", class: "btn-icono", title: t("encabezado.cambiar"), "aria-label": t("encabezado.cambiar"), onclick: () => irA("ingreso") }, icono("salir", 18)))));
}

// ---------- Barra superior ----------

const botonMenu = () => h("button", { type: "button", id: "alternar-menu", class: "btn-menu", "aria-controls": "lateral", onclick: () => ponerMenu(!menuAbierto) }, icono("lado", 17), icono("menu", 17));

export function dibujarEncabezado(raiz, vista) {
  const usuario = estado.usuario;
  if (!usuario) return montar(raiz);
  const seccion = seccionDeVista(vista, usuario);
  conservarFoco(raiz, () => montar(raiz,
    botonMenu(),
    h("span", { class: `barra-seccion ${tintaSeccion(seccion)}` }, iconoSeccion(seccion, 20), h("strong", {}, t(seccion === "cartera" ? "nav.micartera" : `nav.${seccion}`))),
    h("div", { class: "barra-controles" },
      selectorIdioma(),
      // La foto simple y el trimestre tienen su propio selector (arrancan en dólares).
      vista === "resumen" || vista === "trimestre" ? null : segmentado({
        etiqueta: t("encabezado.moneda"), idBase: "moneda", activo: estado.moneda, onCambio: setMoneda,
        opciones: [{ valor: "ARS", texto: "ARS", titulo: t("moneda.pesos") }, { valor: "USD", texto: "USD", titulo: t("moneda.dolares") }],
      }),
      selectorTema())));
  ponerMenu(menuAbierto);
}

/** Barra del acceso simple: abrir o achicar el menú, el logo, claro/oscuro y salir. */
export function dibujarEncabezadoSimple(raiz, vista) {
  conservarFoco(raiz, () => montar(raiz,
    botonMenu(),
    h("span", { class: "barra-logo" }, logoMarca(26)),
    h("div", { class: "barra-controles" },
      vista === "ficha" ? botonTutorial() : null, // explica los bloques de la ficha
      selectorTema(),
      h("button", { type: "button", id: "salir-simple", class: "btn-icono", title: t("encabezado.cambiar"), "aria-label": t("encabezado.cambiar"), onclick: () => irA("ingreso") }, icono("salir", 18)))));
  ponerMenu(menuAbierto);
}

export function dibujarPie(raiz) {
  montar(raiz, h("p", {}, t("pie.linea", { fecha: fecha(obtenerMeta().asof) })), poweredBy());
}
