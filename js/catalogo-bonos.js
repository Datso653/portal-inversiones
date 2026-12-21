// Ficha de los instrumentos de renta fija de las carteras: cupones, fechas y reglas de pago.
// Solo se usa a través de datos.js (obtenerCatalogoBonos). Qué es público y qué es simulado:
//  - GD35: pagos de cupón el 9 de enero y el 9 de julio (público); el cupón de 4,125 % es aproximado.
//  - LECAP, Boncer y ON: fechas y tasas SIMULADAS, para que el prototipo tenga qué mostrar.
export const CATALOGO_BONOS = {
  gd35: {
    moneda: "USD", tipo: "cupon_usd", cuponAnual: 0.04125, ultimoPago: "2026-07-09",
    proximoPago: "2027-01-09", vencimiento: "2035-07-09", origenFicha: "aprox.",
  },
  lecap: {
    moneda: "ARS", tipo: "tasa_fija", spreadSobreBadlar: 2, proximoPago: "2026-12-30", vencimiento: "2026-12-30",
    origenFicha: "simulado",
  },
  boncer: {
    moneda: "ARS", tipo: "cer", spreadRealAnual: 0.025, proximoPago: "2027-06-30", vencimiento: "2027-06-30",
    origenFicha: "simulado",
  },
  on_usd: {
    moneda: "USD", tipo: "cupon_usd", cuponAnual: 0.072, ultimoPago: "2026-07-15",
    proximoPago: "2027-01-15", vencimiento: "2031-07-15", origenFicha: "simulado",
  },
};
