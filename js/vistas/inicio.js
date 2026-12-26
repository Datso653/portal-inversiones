// Portada pública: nombre gigante sobre las series reales del año, y qué hace el portal.
import { h, s } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { dinero, pct } from "../formato.js";
import { obtenerCliente, obtenerFechas, obtenerMeta, serieBench, serieCartera } from "../datos.js";
import { rendNeto, rendSimple } from "../calculos.js";
import { trazo } from "../arte.js";
import { conPunto, icono, logoMarca, logoTitulo } from "../componentes.js";
import { obtenerMarca } from "../marca.js";
import { selectorIdioma } from "../encabezado.js";
import { graficoLineas } from "../graficos.js";
import { botonInstalar } from "../pwa.js";
import { renderAccesoSimple } from "./ingreso.js";

const EJEMPLO = "c02"; // el caso donde un aporte grande infla la cuenta rápida
const FUENTES = ["BCRA", "INDEC", "ArgentinaDatos", "data912", "Yahoo Finance"];

const bajarA = (id) => () => document.getElementById(id).scrollIntoView({
  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
});

const botonEntrar = (id) => h("a", { class: "btn-entrar", id, href: "#ingreso" },
  h("span", {}, t("portada.entrar")), h("i", {}, icono("diagonal", 16)));

function barra() {
  const seccion = (clave, destino) => h("button", { type: "button", class: "enlace-barra", onclick: bajarA(destino) }, t(clave));
  return h("div", { class: "portada-barra" },
    h("a", { class: "lateral-marca", href: "#inicio", "aria-label": t("marca.portal") }, logoMarca(32)),
    h("div", { class: "portada-nav" },
      seccion("portada.nav_producto", "producto"), seccion("portada.nav_quien", "para-quien"), seccion("portada.nav_fuentes", "fuentes-publicas")),
    h("div", { class: "portada-acciones" }, botonInstalar("en-portada"), selectorIdioma(), botonEntrar("entrar-barra")));
}

/** Fondo de la portada: tres series reales de 2026, en pesos, de punta a punta de la pantalla. */
function lineasDelAnio() {
  const ids = [["dolar_mep", "tenue"], ["sp500", "media"], ["inflacion", "fuerte"]];
  const series = ids.map(([id]) => serieBench(id, "ARS"));
  const min = Math.min(...series.flat());
  const max = Math.max(...series.flat());
  return s("svg", { class: "portada-lineas", viewBox: "0 0 1440 700", preserveAspectRatio: "none", "aria-hidden": "true" },
    series.map((serie, k) => s("path", { class: `arte-linea ${ids[k][1]}`, pathLength: 1, d: trazo(serie, { x0: -10, x1: 1450, y0: 130, y1: 560, min, max }) })));
}

/** El título de la apertura: el nombre escrito o, si la marca lo pide, su logo. */
function titulo() {
  const { logo, portada } = obtenerMarca();
  return logo && portada?.titulo === "logo" ? h("h1", { class: "titulo-logo" }, logoTitulo()) : h("h1", {}, conPunto(t("marca.nombre")));
}

function apertura() {
  const placa = (n) => h("div", { class: `placa-idea placa-${n}` }, h("h2", {}, t(`portada.placa${n}`)), h("p", {}, t(`portada.placa${n}_t`)));
  return h("section", { class: "portada-apertura" },
    lineasDelAnio(),
    h("div", { class: "portada-titulo" },
      h("p", { class: "antetitulo" }, t("portada.antetitulo")),
      titulo(),
      h("p", { class: "promesa" }, t("portada.promesa_1"), h("em", {}, t("portada.promesa_2")))),
    h("div", { class: "placas" }, placa(1), placa(2), placa(3)),
    h("p", { class: "portada-pie" }, t("portada.lineas", { anio: obtenerMeta().asof.slice(0, 4) })));
}

function graficoEjemplo(c) {
  const host = h("div", { class: "grafico-host" });
  const linea = (id, color) => ({ id, etiqueta: t(`bench.corto.${id}`), valores: serieBench(id, "ARS"), color });
  graficoLineas(host, {
    fechas: obtenerFechas(), base: 100, altura: 330,
    series: [linea("inflacion", "var(--c-inflacion)"), linea("sp500", "var(--c-sp500)"),
      { id: "cartera", etiqueta: t("graf.cartera"), valores: serieCartera(c, "ARS"), color: "var(--c-cartera)", ancho: 3, principal: true }],
    formatoEje: (v) => String(v), formatoPunto: (v) => pct(v / 100 - 1, 1, true), ariaLabel: t("graf.titulo"),
  });
  return host;
}

/** El argumento del portal: la cuenta rápida contra el rendimiento neto de aportes. */
function producto() {
  const c = obtenerCliente(EJEMPLO);
  const monto = (tipo) => dinero(Math.abs(c.movimientos.find((m) => m.tipo === tipo).monto), "ARS");
  return h("section", { class: "portada-seccion", id: "producto" },
    h("div", { class: "seccion-textos" },
      h("h2", {}, conPunto(t("portada.neto_titulo"))),
      h("p", {}, t("portada.neto_texto", { aporte: monto("aporte"), retiro: monto("retiro") }))),
    h("div", { class: "neto" },
      h("div", { class: "neto-numeros" },
        h("div", { class: "neto-simple" }, h("span", {}, t("portada.neto_simple")), h("strong", {}, pct(rendSimple(c, "ARS"), 1, true))),
        h("div", { class: "neto-real" }, h("span", {}, t("portada.neto_real")), h("strong", {}, pct(rendNeto(c, "ARS"), 1, true)))),
      graficoEjemplo(c),
      h("p", { class: "sub" }, t("portada.neto_pie", { cliente: c.nombre }))));
}

function paraQuien() {
  const columna = (id) => h("article", {},
    h("h3", {}, t(`portada.quien_${id}`)), h("p", { class: "serif" }, t(`portada.quien_${id}_t`)),
    h("ul", {}, [1, 2, 3, 4].map((n) => h("li", {}, t(`portada.quien_${id}_${n}`)))));
  return h("section", { class: "portada-seccion", id: "para-quien" },
    h("div", { class: "seccion-textos" }, h("h2", {}, conPunto(t("portada.quien_titulo")))),
    h("div", { class: "columnas" }, columna("cliente"), columna("asesor")));
}

const fuentes = () => h("section", { class: "portada-seccion", id: "fuentes-publicas" },
  h("div", { class: "seccion-textos" }, h("h2", {}, conPunto(t("portada.fuentes_titulo"))), h("p", {}, t("portada.fuentes_texto"))),
  h("ul", { class: "lista-fuentes" }, FUENTES.map((f) => h("li", {}, f))));

const cierre = () => h("section", { class: "portada-cierre" },
  h("h2", {}, conPunto(t("portada.cierre"))), h("p", {}, t("portada.cierre_t")), botonEntrar("entrar-cierre"));

export function renderInicio() {
  if (obtenerMarca().portada?.simple) return renderAccesoSimple(); // la marca pidió entrar directo al ingreso
  return h("div", { class: "vista-inicio", lang: estado.idioma },
    barra(), apertura(), producto(), paraQuien(), fuentes(), cierre(),
    h("p", { class: "portada-legal" }, t("portada.legal")));
}
