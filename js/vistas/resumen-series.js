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

/** Serie del fondo en base 100 sobre el período, en la moneda de la vista (null si no lo cubre). */
function serieFondo(fondo, hc, moneda, i0, i1) {
  const fechas = hc.fechas.slice(i0, i1 + 1);
  const precios = alinear(fechas, fondo.historia?.fechas, fondo.historia?.vcp);
  if (!precios) return null;
  const serie = convertir(precios, hc.tc.slice(i0, i1 + 1), esDolar(fondo) ? "USD" : "ARS", moneda);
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
    .map(({ f, id }) => ({ id, etiqueta: f.nombre_corto || f.nombre, serie: serieFondo(f, hc, moneda, i0, i1), esFondo: true, dolar: esDolar(f), mixta: esMixta(f) }));
  const promedioDe = (id, etiqueta, filtro) => {
    const serie = promediar(fondos.filter((o) => filtro(o) && o.serie).map((o) => o.serie));
    return serie ? { id, etiqueta: t(etiqueta), serie } : null;
  };
  return [
    sp ? { id: "sp500", etiqueta: t("foto.sp500"), serie: completa(sp, i0, i1) ? base100(sp, i0, i1) : null } : null,
    promedioDe("mixta_usd", "foto.mixta_usd", (o) => o.mixta && o.dolar),
    promedioDe("mixta_ars", "foto.mixta_ars", (o) => o.mixta && !o.dolar),
    promedioDe("promedio", "foto.promedio", (o) => o.dolar && !o.mixta),
    ...fondos,
  ].filter(Boolean);
}
