// Renta fija de las carteras: tasa, resultado, contra la inflación, próximo pago y paridad.
// Los valores de cada bono se derivan de la tenencia (real) y de la ficha del catálogo
// (parte pública, parte simulada). Son estimaciones del prototipo, no cálculos de un libro contable.
import {
  obtenerCatalogoBonos, obtenerMercadoHoy, obtenerMeta, obtenerMep, ultimo,
} from "./datos.js";
import { rendBench, diasHasta } from "./calculos.js";

/** Cuántos días de intereses corridos tiene un cupón desde el último pago. */
const diasDesde = (iso) => -diasHasta(iso);

/** Tasa del bono como dato numérico (la vista arma el texto). */
function tasaDe(ficha, tenencia, hoy) {
  if (ficha.tipo === "tasa_fija") return { tipo: "tasa_fija", tna: (hoy.badlar + ficha.spreadSobreBadlar) / 100 };
  if (ficha.tipo === "cer") return { tipo: "cer", spread: ficha.spreadRealAnual };
  // Cupón en dólares: para el GD35 se usa el precio real (rendimiento corriente = cupón / precio).
  const corriente = tenencia.id === "gd35" ? (ficha.cuponAnual * 100) / hoy.gd35 : ficha.cuponAnual;
  return { tipo: "cupon_usd", cupon: ficha.cuponAnual, corriente };
}

/** Próximo pago estimado: fecha, qué es y monto (null si depende del CER). */
function proximoPago(ficha, tenencia, hoy, valorUSD) {
  const dias = diasHasta(ficha.proximoPago);
  const alVencimiento = ficha.proximoPago === ficha.vencimiento;
  let monto = null;
  let moneda = ficha.moneda;
  if (ficha.tipo === "tasa_fija") {
    monto = tenencia.valor_ars * (1 + ((hoy.badlar + ficha.spreadSobreBadlar) / 100) * (dias / 365));
  } else if (ficha.tipo === "cupon_usd") {
    // Valor nominal estimado: el GD35 cotiza por cada 100; la ON se supone a la par.
    const vn = tenencia.id === "gd35" ? valorUSD / (hoy.gd35 / 100) : valorUSD;
    monto = vn * (ficha.cuponAnual / 2);
  }
  return { fecha: ficha.proximoPago, dias, tipo: alVencimiento ? "vencimiento" : "cupon", moneda, monto };
}

/** Una ficha por cada bono que tiene el cliente. */
export function fichasRentaFija(c) {
  const catalogo = obtenerCatalogoBonos();
  const hoy = obtenerMercadoHoy();
  const mep = obtenerMep();
  const inflacionAnio = rendBench("inflacion", "ARS");
  return c.tenencias.filter((t) => catalogo[t.id]).map((t) => {
    const ficha = catalogo[t.id];
    const costoARS = t.valor_ars / (1 + t.rend_ars); // lo que valía al inicio del año, aproximado
    const valorUSD = t.valor_ars / mep[ultimo()];
    return {
      id: t.id, nombre: t.nombre, origen: t.origen, origenFicha: ficha.origenFicha, moneda: ficha.moneda,
      valorARS: t.valor_ars, valorUSD,
      resultadoARS: t.valor_ars - costoARS,
      resultadoUSD: valorUSD - costoARS / mep[0],
      contraInflacion: (1 + t.rend_ars) / (1 + inflacionAnio) - 1,
      tasa: tasaDe(ficha, t, hoy),
      pago: proximoPago(ficha, t, hoy, valorUSD),
      vencimiento: ficha.vencimiento,
      // Paridad solo para el GD35: precio contra valor técnico (100 + intereses corridos).
      paridad: t.id === "gd35"
        ? hoy.gd35 / (100 + ficha.cuponAnual * 100 * (diasDesde(ficha.ultimoPago) / 365))
        : null,
    };
  });
}

/**
 * Inflación mensual que empata un Boncer (CER + spread) con una LECAP a tasa fija.
 * Si la inflación está por encima, conviene el CER; si está por debajo, la tasa fija.
 */
export function equilibrioCerTasaFija() {
  const catalogo = obtenerCatalogoBonos();
  const hoy = obtenerMercadoHoy();
  const tna = (hoy.badlar + catalogo.lecap.spreadSobreBadlar) / 100;
  const temFija = (1 + tna / 365) ** 30 - 1;
  const realMensual = (1 + catalogo.boncer.spreadRealAnual) ** (1 / 12) - 1;
  const equilibrio = (1 + temFija) / (1 + realMensual) - 1;
  const inflacion = hoy.ipc.mensual / 100;
  return { equilibrio, inflacion, ganaCer: inflacion > equilibrio, mes: obtenerMeta().asof.slice(0, 7) };
}
