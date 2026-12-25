// Cuentas sobre la historia de una cartera (sin DOM ni datos globales: todo entra por parámetro).
// Una historia de cliente: { fechas, mep, valor:{ARS,USD}, cuota:{ARS,USD}, aportes:{ARS,USD}, retiros:{ARS,USD} }.
// Los aportes y retiros son los de CADA semana (no acumulados). La cuota es el rendimiento neto de esos flujos.

export const PERIODOS = ["inicio", "anio12", "ytd", "trim"];

/** Índice de la última fecha que no es posterior a `iso` (0 si todas son posteriores). */
export function indiceDe(fechas, iso) {
  let i = 0;
  while (i < fechas.length - 1 && fechas[i + 1] <= iso) i += 1;
  return i;
}

function restarMeses(iso, meses) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - meses);
  return d.toISOString().slice(0, 10);
}

/** [desde, hasta] de un período predefinido, terminando en `hasta`. */
export function rangoPredefinido(fechas, id, hasta = fechas.length - 1) {
  if (id === "inicio") return [0, hasta];
  const fin = fechas[hasta];
  const corte = id === "ytd" ? `${Number(fin.slice(0, 4)) - 1}-12-31` : restarMeses(fin, id === "trim" ? 3 : 12);
  return [Math.min(indiceDe(fechas, corte), Math.max(0, hasta - 1)), hasta];
}

/**
 * [desde, hasta] de un período predefinido en una historia semanal. Si la historia trae los cierres de mes de la
 * planilla (`h.cierres`), el período arranca en un cierre de mes, igual que en la ficha: así el número es el mismo.
 */
export function rangoDe(h, id, hasta = h.fechas.length - 1) {
  if (!h.cierres?.length || id === "inicio") return rangoPredefinido(h.fechas, id, hasta);
  const [j0] = rangoPredefinido(h.cierres, id, indiceDe(h.cierres, h.fechas[hasta]));
  return [Math.min(indiceDe(h.fechas, h.cierres[j0]), Math.max(0, hasta - 1)), hasta];
}

/** Qué período predefinido coincide con el rango elegido (o null si se movió la barra). */
export const periodoDe = (fechas, i0, i1, rango = (id, hasta) => rangoPredefinido(fechas, id, hasta)) =>
  PERIODOS.find((id) => { const [a, b] = rango(id, i1); return a === i0 && b === i1; }) || null;

/**
 * La cuota semanal llevada a la mensual de la planilla (la fórmula de Nico): en cada cierre de mes vale lo mismo
 * que la mensual y, entre dos cierres, conserva el recorrido de la semanal repartiendo la diferencia en partes iguales.
 * `cierres`: fechas de la mensual (la primera es el inicio); `mensual`: su cuota. Queda en la escala de la mensual.
 */
export function anclarCuota(fechas, cuota, cierres, mensual) {
  const out = new Array(cuota.length);
  let k0 = indiceDe(fechas, cierres[0]);
  let m0 = mensual[0];
  for (let i = 0; i <= k0; i += 1) out[i] = (m0 * cuota[i]) / cuota[k0];
  for (let j = 1; j < cierres.length; j += 1) {
    const k1 = indiceDe(fechas, cierres[j]);
    if (k1 <= k0) continue; // dos cierres en la misma semana: queda el primero
    const ajuste = mensual[j] / m0 / (cuota[k1] / cuota[k0]);
    for (let i = k0 + 1; i <= k1; i += 1) out[i] = m0 * (cuota[i] / cuota[k0]) * ajuste ** ((i - k0) / (k1 - k0));
    [k0, m0] = [k1, mensual[j]];
  }
  for (let i = k0 + 1; i < cuota.length; i += 1) out[i] = (m0 * cuota[i]) / cuota[k0];
  return out;
}

export const base100 = (serie, i0, i1) => serie.slice(i0, i1 + 1).map((v) => (100 * v) / serie[i0]);
export const rendimiento = (serie, i0, i1) => serie[i1] / serie[i0] - 1;

const sumar = (arr, desde, hasta) => {
  let total = 0;
  for (let i = desde; i <= hasta; i += 1) total += Math.abs(arr[i] || 0);
  return total;
};

/** Plata puesta, sacada y ganada en el período. Desde el inicio se cuenta también el primer depósito. */
export function flujos(h, moneda, i0, i1) {
  const desde = i0 === 0 ? 0 : i0 + 1;
  const ingresado = sumar(h.aportes[moneda], desde, i1);
  const retirado = sumar(h.retiros[moneda], desde, i1);
  const valorInicial = i0 === 0 ? 0 : h.valor[moneda][i0];
  const valorFinal = h.valor[moneda][i1];
  return { valorInicial, valorFinal, ingresado, retirado, ganancia: valorFinal - valorInicial - ingresado + retirado };
}

/** Mayor caída de pico a valle: { valor (negativo o 0), pico, valle } con índices. */
export function mayorCaida(serie, i0, i1) {
  let pico = i0;
  const peor = { valor: 0, pico: i0, valle: i0 };
  for (let i = i0; i <= i1; i += 1) {
    if (serie[i] > serie[pico]) pico = i;
    const caida = serie[i] / serie[pico] - 1;
    if (caida < peor.valor) Object.assign(peor, { valor: caida, pico, valle: i });
  }
  return peor;
}

/** Rendimiento de cada mes calendario del período: [{ fecha, valor }]. */
export function rendimientosMensuales(fechas, serie, i0, i1) {
  const meses = [];
  let base = serie[i0];
  for (let i = i0 + 1; i <= i1; i += 1) {
    if (i < i1 && fechas[i + 1].slice(0, 7) === fechas[i].slice(0, 7)) continue;
    meses.push({ fecha: fechas[i], valor: serie[i] / base - 1 });
    base = serie[i];
  }
  return meses;
}

/** Todo lo que muestra la foto simple para un período y una moneda. */
export function resumenPeriodo(h, moneda, i0, i1) {
  const cuota = h.cuota[moneda];
  const meses = rendimientosMensuales(h.fechas, cuota, i0, i1);
  const orden = [...meses].sort((a, b) => a.valor - b.valor);
  return {
    ...flujos(h, moneda, i0, i1),
    rend: rendimiento(cuota, i0, i1),
    caida: mayorCaida(cuota, i0, i1),
    mejor: orden[orden.length - 1] || null,
    peor: orden[0] || null,
  };
}

const DIAS_TOLERANCIA = 10;
const dias = (a, b) => (new Date(b) - new Date(a)) / 864e5;

/**
 * Lleva una serie con sus propias fechas a las fechas pedidas (último dato conocido).
 * Devuelve null si la serie no cubre el comienzo o quedó vieja al final.
 */
export function alinear(destino, fechas, valores) {
  if (!fechas?.length || dias(destino[0], fechas[0]) > DIAS_TOLERANCIA) return null;
  if (dias(fechas[fechas.length - 1], destino[destino.length - 1]) > DIAS_TOLERANCIA * 2) return null;
  let j = 0;
  return destino.map((f) => {
    while (j < fechas.length - 1 && fechas[j + 1] <= f) j += 1;
    return valores[j];
  });
}

/** Pasa una serie de precios de una moneda a otra con el MEP de cada fecha. */
export const convertir = (serie, mep, desde, hacia) =>
  desde === hacia ? serie : serie.map((v, i) => (hacia === "USD" ? v / mep[i] : v * mep[i]));

/** Promedio simple de varias series ya en base 100 (null si no hay ninguna). */
export const promediar = (series) =>
  series.length ? series[0].map((_, i) => series.reduce((t, s) => t + s[i], 0) / series.length) : null;

// ---------- Trimestres ----------

const CIERRES = ["03-31", "06-30", "09-30", "12-31"];
export const finDeTrimestre = ({ anio, q }) => `${anio}-${CIERRES[q - 1]}`;
export const idTrimestre = ({ anio, q }) => `${anio}q${q}`;
export function parsearTrimestre(id) {
  const m = /^(\d{4})q([1-4])$/.exec(id || "");
  return m ? { anio: Number(m[1]), q: Number(m[2]) } : null;
}
const anterior = ({ anio, q }) => (q === 1 ? { anio: anio - 1, q: 4 } : { anio, q: q - 1 });

/** Últimos trimestres para elegir, del más nuevo al más viejo. Cuenta como cerrado si faltan hasta 14 días de datos. */
export function trimestresCerrados(fechas, cuantos = 8) {
  const ultima = fechas[fechas.length - 1];
  let t = { anio: Number(ultima.slice(0, 4)), q: Math.floor((Number(ultima.slice(5, 7)) - 1) / 3) + 1 };
  if (dias(ultima, finDeTrimestre(t)) > 14) t = anterior(t);
  const lista = [];
  while (lista.length < cuantos && finDeTrimestre(t) > fechas[0]) {
    lista.push(t);
    t = anterior(t);
  }
  return lista;
}

/** El mismo trimestre del año anterior. */
export const mismoDelAnioAnterior = ({ anio, q }) => ({ anio: anio - 1, q });

/**
 * Lo que se cuenta de un trimestre (tabla del trimestre, enlace y guion): el trimestre, el mismo del año anterior
 * (null si la cuenta no lo tuvo entero), lo que va del año y desde el inicio. Null si la cuenta todavía no existía.
 */
export function rendimientosDelTrimestre(h, trimestre, moneda) {
  const rango = rangoTrimestre(h.fechas, trimestre);
  if (!rango) return null;
  const [i0, i1] = rango;
  const cuota = h.cuota[moneda];
  const previo = mismoDelAnioAnterior(trimestre);
  const rangoPrevio = h.fechas[0] <= finDeTrimestre(anterior(previo)) ? rangoTrimestre(h.fechas, previo) : null;
  const [a0] = rangoDe(h, "ytd", i1);
  return {
    i0, i1, trim: rendimiento(cuota, i0, i1), previo: rangoPrevio ? rendimiento(cuota, ...rangoPrevio) : null,
    anio: rendimiento(cuota, a0, i1), inicio: rendimiento(cuota, 0, i1),
  };
}

/** [desde, hasta] del trimestre dentro de una historia; null si la cuenta todavía no existía. */
export function rangoTrimestre(fechas, t) {
  const fin = finDeTrimestre(t);
  if (fechas[0] > fin) return null;
  const i1 = indiceDe(fechas, fin);
  const i0 = indiceDe(fechas, finDeTrimestre(anterior(t)));
  return i1 > i0 ? [i0, i1] : null;
}
