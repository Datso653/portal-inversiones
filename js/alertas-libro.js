// "Para mirar esta semana": quién cobra pronto, quién tiene caja parada y quién depende mucho de una sola especie.
// Funciones puras: reciben las carteras y la función que da el próximo cobro de cada una.

export const DIAS_COBRO = 7;
export const UMBRAL_CAJA = 0.1; // peso en liquidez, a la fecha de los datos
export const UMBRAL_CONCENTRACION = 0.25; // peso de una sola especie

/** Los fondos dedicados, los FCI y la liquidez son canastas o efectivo: no cuentan como "una especie". */
export const esUnaEspecie = (x) => x.clase !== "liquidez" && !/^(fondo|fci)_/.test(x.id);

const tenencias = (c) => c.tenencias || [];

export const pesoEnCaja = (c) => tenencias(c).filter((x) => x.clase === "liquidez").reduce((s, x) => s + x.peso, 0);

/** La especie que más pesa, o null. */
export function especieMayor(c) {
  return tenencias(c).filter(esUnaEspecie).reduce((a, x) => (!a || x.peso > a.peso ? x : a), null);
}

export function alertasLibro(clientes, proximoCobroDe) {
  const cobran = clientes
    .map((cliente) => ({ cliente, cobro: proximoCobroDe(cliente) }))
    .filter((x) => x.cobro && x.cobro.dias >= 0 && x.cobro.dias <= DIAS_COBRO)
    .sort((a, b) => a.cobro.dias - b.cobro.dias);
  const caja = clientes
    .map((cliente) => ({ cliente, peso: pesoEnCaja(cliente) }))
    .filter((x) => x.peso >= UMBRAL_CAJA - 1e-9)
    .sort((a, b) => b.peso - a.peso);
  const concentracion = clientes
    .map((cliente) => ({ cliente, especie: especieMayor(cliente) }))
    .filter((x) => x.especie && x.especie.peso > UMBRAL_CONCENTRACION + 1e-9)
    .sort((a, b) => b.especie.peso - a.especie.peso);
  return { cobran, caja, concentracion };
}
