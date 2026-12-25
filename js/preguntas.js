// Las cinco preguntas del cliente, con respuestas calculadas (sin IA) con los números de su ficha.
// Sin DOM ni datos globales: todo entra por parámetro (se prueba en Node).
import { indiceDe } from "./historia.js";

/** El índice que representa a cada clase cuando hay que explicar un mes (no hay precios por instrumento). */
export const INDICE_CLASE = { bonos_usd: "bonos_usd", bonos_ars: "bonos_ars", acciones_arg: "acciones_arg", acciones_ext: "sp500", liquidez: "plazo_fijo" };

/** Peso de cada clase en la cartera, de mayor a menor: [{ clase, peso }]. */
export function pesosPorClase(tenencias) {
  const pesos = new Map();
  for (const x of tenencias) pesos.set(x.clase, (pesos.get(x.clase) || 0) + x.peso);
  return [...pesos.entries()].map(([clase, peso]) => ({ clase, peso })).sort((a, b) => b.peso - a.peso);
}

/**
 * Qué movió la cartera entre dos fechas, estimado: lo que hizo el índice de cada clase, por su peso.
 * mercado: { fechas, benchmarks: { id: { ars } }, <dólar>: [...] }. Con `dolar` (oficial, mep…), en dólares de esa serie.
 * Devuelve [{ clase, peso, rend, aporte }] del que más restó al que más sumó.
 */
export function motivosDelTramo(tenencias, mercado, desde, hasta, dolar = null) {
  const f = mercado?.fechas || [];
  if (!f.length || desde < f[0]) return [];
  const j0 = indiceDe(f, desde);
  const j1 = Math.max(j0, indiceDe(f, hasta));
  const tc = dolar ? mercado[dolar] : null;
  return pesosPorClase(tenencias).flatMap(({ clase, peso }) => {
    const s = mercado.benchmarks?.[INDICE_CLASE[clase]]?.ars;
    if (!s?.[j0] || !s?.[j1] || (tc && (!tc[j0] || !tc[j1]))) return [];
    const rend = tc ? (s[j1] / tc[j1]) / (s[j0] / tc[j0]) - 1 : s[j1] / s[j0] - 1;
    return [{ clase, peso, rend, aporte: peso * rend }];
  }).sort((a, b) => a.aporte - b.aporte);
}

/** Los activos que sumaron (del que más al que menos) y los que restaron (del que más restó), con sus puntos del año. */
export function sumoYResto(tenencias, n = 3) {
  const con = tenencias.filter((x) => Number.isFinite(x.contrib));
  return {
    sumaron: con.filter((x) => x.contrib > 0).sort((a, b) => b.contrib - a.contrib).slice(0, n),
    restaron: con.filter((x) => x.contrib < 0).sort((a, b) => a.contrib - b.contrib).slice(0, n),
  };
}

/** Lo que más sumó y lo que más restó en el año (la atribución que trae la cartera: puntos de su rendimiento). */
export function extremosDelAnio(tenencias) {
  const conAporte = tenencias.filter((x) => Number.isFinite(x.contrib)).sort((a, b) => b.contrib - a.contrib);
  if (!conAporte.length) return null;
  return { mas: conAporte[0], menos: conAporte[conAporte.length - 1] };
}
