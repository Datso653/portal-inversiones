// Hoja del reporte mensual (vista previa tipo A4) y su versión en texto para copiar.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { pct, dinero, numero, mesAnio, fecha } from "../formato.js";
import { obtenerMeta, obtenerFechas, serieCartera, serieBench, rebasear } from "../datos.js";
import { chipPerfil, kpi, logoReporte } from "../componentes.js";
import { accesoSimple } from "../marca.js";
import { tabla } from "../tabla.js";
import { graficoLineas } from "../graficos.js";
import { hallazgo, hallazgoMes } from "../hallazgo.js";
import { lineaDolar } from "./selector-dolar.js";
import { rendNeto, rendSimple, ganancia, aportesNetos, montoTxt, rendTenencia } from "../calculos.js";

const BENCH_REPORTE = ["inflacion", "sp500", "bonos_usd"];
// Con acceso simple el cliente no ve el rendimiento sin netear: cuenta lo que puso como si fuera ganancia.
const sinNetear = () => !(accesoSimple() && estado.usuario?.rol === "cliente");
const signoClase = (v) => (v >= 0 ? "pos" : "neg");

function miniGrafico(c) {
  const host = h("div", { class: "grafico-host grafico-hoja" });
  graficoLineas(host, {
    fechas: obtenerFechas(), base: 100, altura: 230,
    series: [
      ...BENCH_REPORTE.map((id) => ({
        id, etiqueta: t(`bench.corto.${id}`), valores: rebasear(serieBench(id), 0), color: `var(--c-${id})`, ancho: 1.8,
      })),
      { id: "cartera", etiqueta: t("graf.cartera"), valores: rebasear(serieCartera(c), 0), color: "var(--c-cartera)", ancho: 3, principal: true },
    ],
    formatoEje: (v) => numero(v, 0),
    formatoPunto: (v) => pct(v / 100 - 1, 1, true),
    ariaLabel: t("graf.aria", { nombre: c.nombre }),
  });
  return host;
}

export function hojaReporte(c) {
  const moneda = estado.moneda;
  const columnas = [
    { id: "n", etiqueta: t("col.instrumento"), principal: true, render: (x) => x.nombre },
    { id: "v", etiqueta: t("col.valor"), num: true, render: (x) => montoTxt(x.valor_ars) },
    { id: "p", etiqueta: t("col.peso"), num: true, render: (x) => pct(x.peso) },
    {
      id: "r", etiqueta: t("col.rend_anio"), num: true,
      render: (x) => h("span", { class: signoClase(rendTenencia(x)) }, pct(rendTenencia(x), 1, true)),
    },
  ];
  return h("article", { class: "hoja", id: "hoja-reporte", "aria-label": t("reportes.hoja_aria", { nombre: c.nombre }) },
    h("header", { class: "hoja-cab" },
      logoReporte(),
      h("div", { class: "hoja-titulo" },
        h("strong", {}, t("reportes.reporte_mensual")),
        h("span", {}, mesAnio(obtenerMeta().asof)))),
    h("div", { class: "hoja-cliente" }, h("h2", {}, c.nombre), chipPerfil(c.perfil)),
    lineaDolar(c),
    h("p", { class: "hoja-resumen" }, `${hallazgo(c)} ${hallazgoMes(c)}`),
    h("div", { class: "hoja-kpis" },
      kpi({ etiqueta: t("cliente.kpi_twr"), valor: pct(rendNeto(c), 1, true), tono: signoClase(rendNeto(c)) }),
      sinNetear() ? kpi({ etiqueta: t("cliente.kpi_simple"), valor: pct(rendSimple(c), 1, true), tono: signoClase(rendSimple(c)) }) : null,
      kpi({ etiqueta: t("cliente.kpi_ganancia"), valor: dinero(ganancia(c), moneda, { signo: true }), tono: signoClase(ganancia(c)) }),
      kpi({ etiqueta: t("cliente.kpi_aportes"), valor: dinero(aportesNetos(c, moneda), moneda, { signo: true }) })),
    h("h3", {}, t("reportes.vs_ref")),
    miniGrafico(c),
    h("h3", {}, t("reportes.principales")),
    tabla({ columnas, filas: c.tenencias.slice(0, 5), clase: "tabla-compacta", caption: t("reportes.principales") }),
    h("footer", { class: "hoja-legal" }, t("reportes.aviso")));
}

/** Resumen en texto plano para pegar en un mail o en WhatsApp. */
export function textoResumen(c) {
  const moneda = estado.moneda;
  const asof = obtenerMeta().asof;
  return [
    `${t("reportes.reporte_mensual")} · ${c.nombre} · ${mesAnio(asof)}`,
    "",
    hallazgo(c),
    hallazgoMes(c),
    "",
    `${t("cliente.kpi_twr")}: ${pct(rendNeto(c), 1, true)}`,
    ...(sinNetear() ? [`${t("cliente.kpi_simple")}: ${pct(rendSimple(c), 1, true)}`] : []),
    `${t("cliente.kpi_ganancia")}: ${dinero(ganancia(c), moneda, { signo: true })}`,
    `${t("cliente.kpi_aportes")}: ${dinero(aportesNetos(c, moneda), moneda, { signo: true })}`,
    "",
    `${t("reportes.aviso")} (${fecha(asof)})`,
  ].join("\n");
}
