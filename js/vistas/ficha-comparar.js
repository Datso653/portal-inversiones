// Bloque «¿Le ganó a…?» de la ficha: la cartera contra la inflación, el dólar y el plazo fijo
// (o, en dólares, contra los bonos en dólares, el S&P 500 y el plazo fijo pasado a dólares), en el mismo tramo del gráfico.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { fecha, pct, puntosAbs } from "../formato.js";
import { obtenerHistoria } from "../datos.js";
import { tarjeta } from "../componentes.js";
import { comparacion } from "../ficha.js";

/** Barras horizontales con el cero en su lugar (los rendimientos pueden ser negativos). */
function barras(items) {
  const maxPos = Math.max(0, ...items.map((x) => x.valor));
  const maxNeg = Math.max(0, ...items.map((x) => -x.valor));
  const total = maxPos + maxNeg || 1;
  const cero = (maxNeg / total) * 100;
  return h("div", { class: "comp-barras", role: "list" }, items.map((it) => {
    const ancho = (Math.abs(it.valor) / total) * 100;
    return h("div", { class: `comp-fila${it.cartera ? " cartera" : ""}`, role: "listitem" },
      h("span", { class: "comp-etiqueta" }, it.etiqueta),
      h("span", { class: "comp-pista", "aria-hidden": "true" },
        h("span", { class: "comp-cero", style: { left: `${cero}%` } }),
        h("span", { class: `comp-relleno ${it.valor >= 0 ? "pos" : "neg"}`, style: { left: `${it.valor >= 0 ? cero : cero - ancho}%`, width: `${ancho}%` } })),
      h("span", { class: `comp-valor num ${it.valor >= 0 ? "pos" : "neg"}` }, pct(it.valor, 1, true)));
  }));
}

const nombre = (id, dolar) => t(`ficha.comp.${id}`, { dolar: t(`ficha.dolar.${dolar}`) });

/** La tarjeta para el tramo [i0, i1] de la ficha, o nada si el mercado no llega a cubrirlo. */
export function bloqueComparar(ficha, moneda, i0, i1) {
  const comp = comparacion(ficha, moneda, i0, i1, obtenerHistoria());
  if (!comp || !comp.filas.length) return null;
  const items = [
    { etiqueta: t("ficha.comp.cartera"), valor: comp.cartera, cartera: true },
    ...comp.filas.map((x) => ({ etiqueta: nombre(x.id, comp.dolar), valor: x.rend })),
  ];
  const vara = comp.filas[0];
  const dif = comp.cartera - vara.rend;
  const veredicto = t(dif >= 0 ? "ficha.comp_gano" : "ficha.comp_perdio", {
    ref: t(`ficha.comp_ref.${vara.id}`, { dolar: t(`ficha.dolar.${comp.dolar}`) }), pp: puntosAbs(dif),
  });
  return tarjeta({
    titulo: t("ficha.comparar"), id: "ficha-comparar", clase: "ficha-comparar",
    nota: t("ficha.comparar_nota", { desde: fecha(comp.desde), hasta: fecha(comp.hasta) }),
  },
  h("p", { class: `comp-veredicto ${dif >= 0 ? "pos" : "neg"}`, id: "ficha-comp-veredicto" }, veredicto),
  barras(items),
  h("p", { class: "fuente-linea" }, t(moneda === "USD" ? "ficha.comp_fuente_usd" : "ficha.comp_fuente", { dolar: t(`ficha.dolar.${comp.dolar}`) })));
}
