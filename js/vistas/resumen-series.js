// Series contra las que se puede comparar la cartera: S&P 500, fondos con historia y su promedio.
import { t } from "../i18n.js";
import { obtenerBenchmarkHistoria, obtenerComparablesFci } from "../datos.js";
import { alinear, base100, convertir, promediar } from "../historia.js";

export const MAX_FONDOS = 3;
export const esDolar = (fondo) => /usd|d[oó]lar|u\$s/i.test(fondo.moneda || "");
export const idFondo = (i) => `fci${i}`;

/** Serie del fondo en base 100 sobre el período, en la moneda de la vista (null si no lo cubre). */
function serieFondo(fondo, hc, moneda, i0, i1) {
  const fechas = hc.fechas.slice(i0, i1 + 1);
  const precios = alinear(fechas, fondo.historia?.fechas, fondo.historia?.vcp);
  if (!precios) return null;
  const serie = convertir(precios, hc.mep.slice(i0, i1 + 1), esDolar(fondo) ? "USD" : "ARS", moneda);
  return base100(serie, 0, serie.length - 1);
}

/** Un índice solo se compara si tiene dato en todo el período. */
const completa = (serie, i0, i1) => serie.slice(i0, i1 + 1).every((v) => v !== null);

/** Todas las opciones del período: [{ id, etiqueta, serie (o null), esFondo }]. */
export function opcionesComparacion(hc, moneda, i0, i1) {
  const sp = obtenerBenchmarkHistoria("sp500", moneda, hc);
  const fondos = obtenerComparablesFci()
    .map((f, i) => ({ f, id: idFondo(i) }))
    .filter(({ f }) => f.historia?.fechas?.length)
    .map(({ f, id }) => ({ id, etiqueta: f.nombre_corto || f.nombre, serie: serieFondo(f, hc, moneda, i0, i1), esFondo: true, dolar: esDolar(f) }));
  const promedio = promediar(fondos.filter((o) => o.dolar && o.serie).map((o) => o.serie));
  return [
    sp ? { id: "sp500", etiqueta: t("foto.sp500"), serie: completa(sp, i0, i1) ? base100(sp, i0, i1) : null } : null,
    promedio ? { id: "promedio", etiqueta: t("foto.promedio"), serie: promedio } : null,
    ...fondos,
  ].filter(Boolean);
}
