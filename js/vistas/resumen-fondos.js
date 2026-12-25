// Fondos en dólares sin historia: tablita de rendimientos por plazo, al lado de la cartera.
// Los datos de los fondos vienen en porcentaje (2.5 = 2,5 %); la cartera se pasa a la misma unidad.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { pct } from "../formato.js";
import { tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";
import { obtenerComparablesFci, obtenerPromedioRentaDolar, obtenerPromediosFci } from "../datos.js";
import { indiceDe, rangoDe, rendimiento } from "../historia.js";
import { esDolar } from "./resumen-series.js";

const PLAZOS = ["unMes", "noventaDias", "cientoOchentaDias", "enElAnio", "doceMeses"];
const MESES = { unMes: 1, noventaDias: 3, cientoOchentaDias: 6, doceMeses: 12 };

/** Rendimiento de la cartera (en dólares) en el mismo plazo; null si la cuenta es más nueva. */
function propioEn(plazo, hc, tope, moneda = "USD") {
  let i0;
  if (plazo === "enElAnio") i0 = rangoDe(hc, "ytd", tope)[0];
  else {
    const corte = new Date(`${hc.fechas[tope]}T00:00:00Z`);
    corte.setUTCMonth(corte.getUTCMonth() - MESES[plazo]);
    const iso = corte.toISOString().slice(0, 10);
    if (hc.fechas[0] > iso) return null;
    i0 = indiceDe(hc.fechas, iso);
  }
  return 100 * rendimiento(hc.cuota[moneda], i0, tope);
}

const celda = (v) => (typeof v === "number" ? h("span", { class: v >= 0 ? "pos" : "neg" }, pct(v / 100, 1, true)) : "—");

export function tablaFondos(hc, tope) {
  const sinHistoria = obtenerComparablesFci().filter((f) => esDolar(f) && !f.historia?.fechas?.length);
  const promedio = obtenerPromedioRentaDolar();
  const { renta_mixta_usd: mixtaUsd, renta_mixta_ars: mixtaArs } = obtenerPromediosFci();
  if (!sinHistoria.length && !promedio && !mixtaUsd && !mixtaArs) return null;
  const propia = (moneda) => Object.fromEntries(PLAZOS.map((p) => [p, propioEn(p, hc, tope, moneda)]));
  const filas = [
    { nombre: t("foto.cartera"), valores: propia("USD") },
    mixtaUsd ? { nombre: t("foto.mixta_usd"), valores: mixtaUsd } : null,
    promedio ? { nombre: t("foto.fondos_promedio"), valores: promedio } : null,
    ...sinHistoria.map((f) => ({ nombre: f.nombre_corto || f.nombre, valores: f.rendimientos || {} })),
    // Los fondos en pesos se comparan contra la cartera medida en pesos.
    mixtaArs ? { nombre: t("foto.cartera_pesos"), valores: propia("ARS") } : null,
    mixtaArs ? { nombre: t("foto.mixta_ars"), valores: mixtaArs } : null,
  ].filter(Boolean);
  const columnas = [
    { id: "n", etiqueta: t("foto.fondo"), principal: true, render: (x) => x.nombre },
    ...PLAZOS.filter((p) => filas.some((f) => typeof f.valores[p] === "number"))
      .map((p) => ({ id: p, etiqueta: t(`foto.${p}`), num: true, render: (x) => celda(x.valores[p]) })),
  ];
  return tarjeta({ titulo: t("foto.fondos"), nota: t("foto.fondos_nota"), id: "foto-fondos" },
    h("div", { class: "tabla-desliza" }, tabla({ columnas, filas, clase: "stack tabla-fondos", caption: t("foto.fondos") })));
}
