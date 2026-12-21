// Fuentes y metodología: qué es real, qué es aproximado y qué es simulado.
import { h } from "../dom.js";
import { t, loc } from "../i18n.js";
import { fecha } from "../formato.js";
import { obtenerMeta } from "../datos.js";
import { badgeOrigen, cabeceraVista, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";

/** [id de textos, origen] de cada fuente de mercado. */
const FUENTES = [
  ["bcra", "real"], ["argentinadatos", "real"], ["yahoo", "real"], ["data912", "real"], ["indec", "real"],
];
const APROXIMADOS = ["gd35", "bonos_ars", "tasa_fija"];
const SIMULADOS = ["clientes", "fci", "on", "bonos", "usuarios"];

const lista = (prefijo, ids) => h("ul", { class: "lista-simple" }, ids.map((id) => h("li", {}, t(`${prefijo}.${id}`))));

function tablaFuentes() {
  const asof = fecha(obtenerMeta().asof);
  const columnas = [
    { id: "fuente", etiqueta: t("fuentes.col_fuente"), principal: true, render: ([id]) => h("strong", {}, t(`fuentes.${id}.nombre`)) },
    { id: "aporta", etiqueta: t("fuentes.col_aporta"), render: ([id]) => t(`fuentes.${id}.aporta`) },
    { id: "fecha", etiqueta: t("fuentes.col_fecha"), render: ([id]) => (id === "indec" ? t("fuentes.indec.fecha") : asof) },
    { id: "origen", etiqueta: t("fuentes.col_origen"), render: ([, origen]) => badgeOrigen(origen) },
  ];
  return tabla({ columnas, filas: FUENTES, caption: t("fuentes.tabla") });
}

export function renderFuentes() {
  const meta = obtenerMeta();
  return h("div", { class: "vista-fuentes" },
    cabeceraVista({ seccion: "fuentes", titulo: t("fuentes.titulo"), bajada: t("fuentes.bajada") }),
    tarjeta({ titulo: t("fuentes.real_simulado"), id: "fuentes-nota" },
      h("p", { class: "texto-largo", id: "fuentes-meta" }, loc({ es: meta.nota_es, en: meta.nota_en })),
      h("div", { class: "grid grid-3 tres-origenes" },
        h("div", {}, h("h3", {}, badgeOrigen("real"), t("fuentes.reales")), lista("fuentes.real", ["mercado", "indices", "acciones"])),
        h("div", {}, h("h3", {}, badgeOrigen("aprox."), t("fuentes.aprox")), lista("fuentes.aprox", APROXIMADOS)),
        h("div", {}, h("h3", {}, badgeOrigen("simulado"), t("fuentes.simulados")), lista("fuentes.sim", SIMULADOS)))),
    tarjeta({ titulo: t("fuentes.de_donde"), nota: t("fuentes.de_donde_nota"), id: "fuentes-tabla" }, tablaFuentes()),
    tarjeta({ titulo: t("fuentes.metodologia"), id: "fuentes-metodologia" },
      h("div", { class: "metodo" },
        h("h3", {}, t("fuentes.twr_titulo")),
        h("p", { class: "texto-largo" }, t("fuentes.twr_texto")),
        h("details", { class: "detalle" },
          h("summary", {}, t("fuentes.detalle_tecnico")),
          h("p", {}, t("fuentes.formula_intro")),
          h("pre", { class: "formula" }, t("fuentes.formula")),
          h("p", {}, t("fuentes.formula_nota"))),
        h("h3", {}, t("fuentes.atribucion_titulo")),
        h("p", { class: "texto-largo" }, t("fuentes.atribucion_texto")),
        h("h3", {}, t("fuentes.simple_titulo")),
        h("p", { class: "texto-largo" }, t("fuentes.simple_texto")),
        h("h3", {}, t("fuentes.aprox_titulo")),
        lista("fuentes.aprox_det", ["gd35", "bonos_ars", "fci_on", "soja", "ypf"]))));
}
