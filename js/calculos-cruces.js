// Cruces: relación entre los rendimientos semanales de una cartera y los de un indicador.
// Se calcula en el navegador desde las series que entrega datos.js (regresión simple por mínimos cuadrados).
import { obtenerBenchmark, obtenerSerieSoja, serieCartera } from "./datos.js";

/** Indicadores que se pueden cruzar con una cartera. */
export const INDICADORES = ["inflacion", "dolar_mep", "sp500", "bonos_usd", "acciones_arg", "soja"];

/** Serie del indicador en su unidad natural (S&P y bonos en dólares; el resto en pesos). */
export function serieIndicador(id) {
  if (id === "soja") return obtenerSerieSoja();
  if (id === "sp500" || id === "bonos_usd") return obtenerBenchmark(id).usd;
  return obtenerBenchmark(id).ars;
}

export const retornosSemanales = (serie) => serie.slice(1).map((v, i) => v / serie[i] - 1);

/** Regresión y = alfa + beta·x con correlación, R², t de la pendiente y n. */
export function regresion(x, y) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
    syy += (y[i] - my) ** 2;
  }
  const beta = sxx ? sxy / sxx : 0;
  const alfa = my - beta * mx;
  const r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  const r2 = r * r;
  const t = Math.abs(r) < 1 ? r * Math.sqrt((n - 2) / (1 - r2)) : Infinity;
  return { n, alfa, beta, r, r2, t, desvioX: Math.sqrt(sxx / (n - 1)), desvioY: Math.sqrt(syy / (n - 1)) };
}

const mediana = (valores) => {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2;
};

/** Marca las semanas atípicas con el puntaje z modificado (mediana y MAD): más de 3,5 es atípica. */
function atipicas(valores) {
  const med = mediana(valores);
  const mad = mediana(valores.map((v) => Math.abs(v - med))) || 1e-12;
  return valores.map((v) => Math.abs((0.6745 * (v - med)) / mad) > 3.5);
}

/**
 * Cruce de una cartera (rendimiento neto en pesos, semanal) con un indicador.
 * Con `sinAtipicos` se sacan las semanas en que el indicador o la cartera dieron un salto fuera de lo común.
 * Devuelve las series completas (x, y), los índices usados (usados) y la regresión sobre esos.
 */
export function cruzar(cliente, idIndicador, { sinAtipicos = false } = {}) {
  const x = retornosSemanales(serieIndicador(idIndicador));
  const y = retornosSemanales(serieCartera(cliente, "ARS"));
  const ax = atipicas(x);
  const ay = atipicas(y);
  const marcadas = x.map((_, i) => ax[i] || ay[i]);
  const usados = x.map((_, i) => i).filter((i) => !(sinAtipicos && marcadas[i]));
  const reg = regresion(usados.map((i) => x[i]), usados.map((i) => y[i]));
  return { id: idIndicador, x, y, usados, nAtipicas: marcadas.filter(Boolean).length, sinAtipicos, ...reg };
}
