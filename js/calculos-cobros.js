// Cobros del cliente (cupones, amortizaciones y dividendos): totales del año y próximo cobro.
// Los cobros vienen en pesos (a la fecha del pago) y en su moneda de origen; acá se muestran en la moneda elegida.
// Para el próximo cobro, si no hay cobros futuros en los datos, se estima con el catálogo de bonos (como en Renta fija).
import { aMoneda, idxDeFechaCercana, obtenerEventos, obtenerMeta, obtenerTc, ultimo } from "./datos.js";
import { fichasRentaFija } from "./calculos-rf.js";

export const TIPOS_COBRO = ["cupon", "amortizacion", "dividendo"];

/** Monto de un cobro en la moneda indicada. En dólares, un cobro que ya salió en dólares no se reconvierte. */
export function montoEvento(evento, moneda) {
  if (moneda !== "USD") return evento.monto_ars;
  if (evento.moneda_origen === "USD" && Number.isFinite(evento.monto_origen)) return evento.monto_origen;
  return aMoneda(evento.monto_ars, idxDeFechaCercana(evento.fecha), "USD");
}

/** Cobros del año de los datos, del más nuevo al más viejo, con el total de cada tipo. */
export function cobrosDelAnio(cliente, moneda) {
  const asof = obtenerMeta().asof;
  const lista = obtenerEventos(cliente)
    .filter((e) => e.fecha.slice(0, 4) === asof.slice(0, 4) && e.fecha <= asof)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const totales = Object.fromEntries(TIPOS_COBRO.map((tipo) => [tipo, 0]));
  for (const e of lista) totales[e.tipo] = (totales[e.tipo] || 0) + montoEvento(e, moneda);
  return { lista, totales, total: Object.values(totales).reduce((a, b) => a + b, 0) };
}

/** Pasa un monto de una moneda a otra con el dólar de valuación de la última fecha. */
function convertir(monto, desde, hacia) {
  if (monto === null || desde === hacia) return monto;
  return hacia === "USD" ? monto / obtenerTc()[ultimo()] : monto * obtenerTc()[ultimo()];
}

const diasEntre = (iso) => Math.round((new Date(`${iso}T00:00:00Z`) - new Date(`${obtenerMeta().asof}T00:00:00Z`)) / 864e5);

/**
 * El próximo cobro: el primero con fecha posterior a la de los datos. Sale de los cobros futuros si los hay; si no, de las
 * fichas de renta fija (estimado, y sin monto cuando depende del CER). null si no hay ninguno.
 */
export function proximoCobro(cliente, moneda) {
  const asof = obtenerMeta().asof;
  const futuro = obtenerEventos(cliente).filter((e) => e.fecha > asof).sort((a, b) => (a.fecha < b.fecha ? -1 : 1))[0];
  if (futuro) {
    return { fecha: futuro.fecha, dias: diasEntre(futuro.fecha), tipo: futuro.tipo, nombre: futuro.nombre, monto: montoEvento(futuro, moneda), estimado: false };
  }
  const pagos = fichasRentaFija(cliente)
    .filter((f) => f.pago.dias >= 0)
    .sort((a, b) => a.pago.dias - b.pago.dias);
  const primero = pagos[0];
  if (!primero) return null;
  const { pago } = primero;
  return {
    fecha: pago.fecha, dias: pago.dias, tipo: pago.tipo === "vencimiento" ? "amortizacion" : "cupon", nombre: primero.nombre,
    monto: convertir(pago.monto, pago.moneda, moneda), estimado: true,
  };
}
