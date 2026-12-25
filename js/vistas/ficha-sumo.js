// Para el asesor: qué sumó y qué restó. Por activo, en el año (la atribución que trae la cartera); por tipo de activo,
// en el tramo del gráfico (estimado con el índice de cada clase, porque no hay precios por activo). Sin IA, no se imprime.
import { h } from "../dom.js";
import { loc, t } from "../i18n.js";
import { fecha, pct, puntos } from "../formato.js";
import { obtenerClases, obtenerHistoria } from "../datos.js";
import { tarjeta } from "../componentes.js";
import { motivosDelTramo, sumoYResto } from "../preguntas.js";

const nombreClase = (id) => loc(obtenerClases()[id] || { es: id, en: id });
const tono = (v) => (v < 0 ? "neg" : "pos");

/** Con qué serie de dólar se pasan los índices: la de la ficha (la planilla de Nico está al oficial). */
export const dolarDeLaFicha = (ficha) => (ficha.dolar === "planilla" ? "oficial" : ficha.dolar || "mep");

function fila(nombre, valor, detalle = null) {
  return h("li", { class: "sumo-fila" },
    h("span", { class: "sumo-nombre" }, nombre, detalle ? h("span", { class: "sub" }, ` · ${detalle}`) : null),
    h("span", { class: `num ${tono(valor)}` }, t("sumo.puntos", { pp: puntos(valor) })));
}

/** Los datos del bloque (los usa también el guion): { anio, sumaron, restaron, clases, desde, hasta }. */
export function sumoRestoDe(ficha, moneda, [i0, i1]) {
  const { sumaron, restaron } = sumoYResto(ficha.tenencias || []);
  const desde = ficha.fechas[i0];
  const hasta = ficha.fechas[i1];
  const dolar = moneda === "USD" ? dolarDeLaFicha(ficha) : null;
  const clases = motivosDelTramo(ficha.tenencias || [], obtenerHistoria(), desde, hasta, dolar).slice().reverse();
  return { anio: ficha.anios?.[0]?.anio || hasta.slice(0, 4), sumaron, restaron, clases, desde, hasta };
}

export function bloqueSumoResto(ficha, moneda, tramo) {
  const d = sumoRestoDe(ficha, moneda, tramo);
  if (!d.sumaron.length && !d.restaron.length && !d.clases.length) return null;
  const porActivo = h("div", { class: "sumo-parte" },
    h("h3", {}, t("sumo.anio", { anio: d.anio })),
    h("ul", { class: "sumo-lista", id: "sumo-activos" },
      d.sumaron.map((x) => fila(x.nombre, x.contrib, t("sumo.rindio", { rend: pct(x.rend_ars, 1, true) }))),
      d.restaron.map((x) => fila(x.nombre, x.contrib, t("sumo.rindio", { rend: pct(x.rend_ars, 1, true) })))),
    d.restaron.length ? null : h("p", { class: "nota" }, t("sumo.nada_resto")));
  const porClase = d.clases.length ? h("div", { class: "sumo-parte" },
    h("h3", {}, t("sumo.tramo", { desde: fecha(d.desde), hasta: fecha(d.hasta) })),
    h("ul", { class: "sumo-lista", id: "sumo-clases" },
      d.clases.map((x) => fila(nombreClase(x.clase), x.aporte, t("sumo.clase_r", { peso: pct(x.peso, 0), rend: pct(x.rend, 1, true) }))))) : null;
  return tarjeta({ titulo: t("sumo.titulo"), nota: t("sumo.nota"), id: "ficha-sumo", clase: "ficha-sumo" },
    h("div", { class: "sumo-partes" }, porActivo, porClase));
}
