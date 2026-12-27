// Series contra las que se puede comparar la cartera: S&P 500, fondos con historia y sus promedios (renta dólar y mixta).
import { t } from "../i18n.js";
import { obtenerBenchmarkHistoria, obtenerComparablesFci } from "../datos.js";
import { alinear, base100, convertir, promediar } from "../historia.js";
import { mayormenteDolar } from "../composicion.js";

export const MAX_FONDOS = 3;
export const esDolar = (fondo) => /usd|d[oó]lar|u\$s/i.test(fondo.moneda || "");
export const idFondo = (i) => `fci${i}`;
export const esMixta = (fondo) => /mix/i.test(fondo.tipo_renta || "");
/** El promedio de renta mixta que le corresponde a un cliente según en qué moneda está. */
export const mixtaDe = (c) => (mayormenteDolar(c) ? "mixta_usd" : "mixta_ars");

/** Con qué se arranca comparando: S&P 500 y su renta mixta. Si los datos no traen mixtos, nada (como antes). */
export function comparacionInicial(c) {
  const id = mixtaDe(c);
  const hay = obtenerComparablesFci().some((f) => f.historia?.fechas?.length && esMixta(f) && esDolar(f) === (id === "mixta_usd"));
  return new Set(hay ? ["sp500", id] : []);
}

const MIN_PUNTOS = 4; // un fondo que nació hace menos de un mes no alcanza para comparar

/**
 * Serie del fondo en base 100 sobre el período, en la moneda de la vista.
 * Si el fondo nació después del comienzo, arranca el día de su primer dato a la altura de la cartera
 * (así se compara desde ahí) y antes queda vacía: { serie, desde }. null si no hay con qué comparar.
 */
function serieFondo(fondo, hc, moneda, i0, i1, propio) {
  const fechas = hc.fechas.slice(i0, i1 + 1);
  const pasar = (precios, desde) => convertir(precios, hc.tc.slice(i0 + desde, i1 + 1), esDolar(fondo) ? "USD" : "ARS", moneda);
  const completos = alinear(fechas, fondo.historia?.fechas, fondo.historia?.vcp);
  if (completos) return { serie: base100(pasar(completos, 0), 0, fechas.length - 1), desde: null };
  const primero = fondo.historia?.fechas?.[0];
  const k = primero ? fechas.findIndex((f) => f >= primero) : -1;
  if (k < 1 || fechas.length - k < MIN_PUNTOS) return null;
  const precios = alinear(fechas.slice(k), fondo.historia.fechas, fondo.historia.vcp);
  if (!precios) return null;
  const tramo = pasar(precios, k);
  return { serie: [...Array(k).fill(null), ...tramo.map((v) => (propio[k] * v) / tramo[0])], desde: fechas[k] };
}

/** Rendimiento de una serie desde su primer dato hasta el último. */
export const rendSerie = (serie) => serie[serie.length - 1] / serie.find((v) => v !== null) - 1;

/** Un índice solo se compara si tiene dato en todo el período. */
const completa = (serie, i0, i1) => serie.slice(i0, i1 + 1).every((v) => v !== null);

/**
 * Los fondos reales del período y sus promedios: [{ id, etiqueta, serie (o null), esFondo, dolar, mixta, desde }].
 * hc: { fechas, tc, cuota } (la historia del portal, o las fechas de cierre de una ficha).
 */
export function opcionesFondos(hc, moneda, i0, i1) {
  const propio = base100(hc.cuota[moneda], i0, i1);
  const fondos = obtenerComparablesFci()
    .map((f, i) => ({ f, id: idFondo(i) }))
    .filter(({ f }) => f.historia?.fechas?.length)
    .map(({ f, id }) => ({ id, etiqueta: f.nombre_corto || f.nombre, ...(serieFondo(f, hc, moneda, i0, i1, propio) || { serie: null }), esFondo: true, dolar: esDolar(f), mixta: esMixta(f) }));
  const promedioDe = (id, etiqueta, filtro) => {
    // Los promedios solo con fondos que cubren todo el período (si no, el promedio salta cuando entra uno).
    const serie = promediar(fondos.filter((o) => filtro(o) && o.serie && !o.desde).map((o) => o.serie));
    return serie ? { id, etiqueta: t(etiqueta), serie } : null;
  };
  return [
    promedioDe("mixta_usd", "foto.mixta_usd", (o) => o.mixta && o.dolar),
    promedioDe("mixta_ars", "foto.mixta_ars", (o) => o.mixta && !o.dolar),
    promedioDe("promedio", "foto.promedio", (o) => o.dolar && !o.mixta),
    ...fondos,
  ].filter(Boolean);
}

/** Todas las opciones del período: el S&P 500, los promedios y cada fondo. */
export function opcionesComparacion(hc, moneda, i0, i1) {
  const sp = obtenerBenchmarkHistoria("sp500", moneda, hc);
  return [
    ...(sp ? [{ id: "sp500", etiqueta: t("foto.sp500"), serie: completa(sp, i0, i1) ? base100(sp, i0, i1) : null }] : []),
    ...opcionesFondos(hc, moneda, i0, i1),
  ];
}
