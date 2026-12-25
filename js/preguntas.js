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
 * mercado: { fechas, benchmarks: { id: { ars } } }. Devuelve [{ clase, peso, rend, aporte }] del que más restó al que más sumó.
 */
export function motivosDelTramo(tenencias, mercado, desde, hasta) {
  const f = mercado?.fechas || [];
  if (!f.length || desde < f[0]) return [];
  const j0 = indiceDe(f, desde);
  const j1 = Math.max(j0, indiceDe(f, hasta));
  return pesosPorClase(tenencias).flatMap(({ clase, peso }) => {
    const s = mercado.benchmarks?.[INDICE_CLASE[clase]]?.ars;
    if (!s?.[j0] || !s?.[j1]) return [];
    const rend = s[j1] / s[j0] - 1;
    return [{ clase, peso, rend, aporte: peso * rend }];
  }).sort((a, b) => a.aporte - b.aporte);
}

/** Lo que más sumó y lo que más restó en el año (la atribución que trae la cartera: puntos de su rendimiento). */
export function extremosDelAnio(tenencias) {
  const conAporte = tenencias.filter((x) => Number.isFinite(x.contrib)).sort((a, b) => b.contrib - a.contrib);
  if (!conAporte.length) return null;
  return { mas: conAporte[0], menos: conAporte[conAporte.length - 1] };
}
