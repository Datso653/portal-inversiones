// Gráfico principal de la ficha: cartera contra benchmarks elegibles, con selector de período.
import { h, montar } from "../dom.js";
import { estado } from "../estado.js";
import { t, loc } from "../i18n.js";
import { pct, numero, fecha } from "../formato.js";
import { obtenerFechas, obtenerBenchmark, serieCartera, serieBench, inicioPeriodo, rebasear, idxDeFecha } from "../datos.js";
import { segmentado, tarjeta } from "../componentes.js";
import { graficoLineas, leyendaMarcas } from "../graficos.js";
import { montoTxt } from "../calculos.js";

const BENCHMARKS = ["inflacion", "plazo_fijo", "dolar_mep", "sp500", "bonos_usd", "bonos_ars", "acciones_arg"];
const PERIODOS = ["anio", "6m", "3m", "1m"];
// Rayas distintas para no depender solo del color.
const RAYA = { plazo_fijo: "7 4", dolar_mep: "2 4", bonos_ars: "9 3 2 3", acciones_arg: "4 3" };

// Lo que pidió el cliente: inflación, S&P 500 y bonos en dólares. Se recuerda entre fichas.
const ui = { periodo: "anio", bench: new Set(["inflacion", "sp500", "bonos_usd"]) };

export function graficoCliente(c) {
  const host = h("div", { class: "grafico-host", id: "grafico-cliente" });
  const controles = h("div", { class: "controles-grafico" });
  const pie = h("p", { class: "nota", id: "grafico-pie" });
  let grafico = null;

  function armarConfig() {
    const desde = inicioPeriodo(ui.periodo);
    const fechas = obtenerFechas().slice(desde);
    const elegidos = BENCHMARKS.filter((id) => ui.bench.has(id));
    const series = [
      ...elegidos.map((id) => ({
        id, etiqueta: t(`bench.corto.${id}`), valores: rebasear(serieBench(id), desde),
        color: `var(--c-${id})`, ancho: 2, dash: RAYA[id],
      })),
      { id: "cartera", etiqueta: t("graf.cartera"), valores: rebasear(serieCartera(c), desde), color: "var(--c-cartera)", ancho: 3.5, principal: true },
    ];
    const marcas = c.movimientos
      .map((m) => ({ i: idxDeFecha(m.fecha) - desde, tipo: m.tipo, m }))
      .filter((x) => x.i >= 0);
    pie.textContent = t("graf.pie", { desde: fecha(fechas[0]), hasta: fecha(fechas[fechas.length - 1]) });
    return {
      fechas, series, marcas, base: 100,
      formatoEje: (v) => numero(v, 0),
      formatoPunto: (v) => pct(v / 100 - 1, 1, true),
      extraTooltip: (i) => marcas.filter((x) => x.i === i).map((x) =>
        t(x.tipo === "aporte" ? "graf.tip_aporte" : "graf.tip_retiro", { monto: montoTxt(Math.abs(x.m.monto), {}, idxDeFecha(x.m.fecha)) })),
      ariaLabel: t("graf.aria", { nombre: c.nombre }),
    };
  }

  function dibujarControles() {
    montar(controles,
      segmentado({
        etiqueta: t("graf.periodo"), clase: "periodos", activo: ui.periodo,
        opciones: PERIODOS.map((p) => ({ valor: p, texto: t(`periodo.${p}`) })),
        onCambio: (p) => { ui.periodo = p; refrescar(); },
      }),
      h("div", { class: "chips-bench", role: "group", "aria-label": t("graf.comparar") },
        BENCHMARKS.map((id) => h("button", {
          type: "button", class: "chip-toggle", "aria-pressed": String(ui.bench.has(id)), id: `bench-${id}`,
          title: loc(obtenerBenchmark(id)),
          onclick: () => { ui.bench.has(id) ? ui.bench.delete(id) : ui.bench.add(id); refrescar(); },
        }, h("span", { class: "punto", style: { background: `var(--c-${id})` } }), t(`bench.corto.${id}`)))));
  }

  function refrescar() {
    dibujarControles();
    const cfg = armarConfig();
    if (grafico) grafico.actualizar(cfg);
    else grafico = graficoLineas(host, cfg);
  }

  refrescar();
  return tarjeta({ titulo: t("graf.titulo"), nota: t("graf.nota"), id: "cliente-grafico" },
    controles, host, leyendaMarcas(), pie);
}
