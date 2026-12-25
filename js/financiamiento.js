// Financiamiento tomado con cauciones (cuentas empresa): saldo vigente, tasa promedio y costo, al día de los datos.
// Sin DOM ni datos globales (se prueba en Node).

const dias = (a, b) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5;
/** Tasa promedio ponderada por monto y plazo (lo que pesa de verdad en el costo). */
const tnaPromedio = (lista) => {
  const peso = lista.reduce((acc, x) => acc + x.monto * x.plazo, 0);
  return peso ? lista.reduce((acc, x) => acc + x.monto * x.plazo * x.tna, 0) / peso : null;
};

/**
 * fin: { cauciones: [{ inicio, vencimiento, plazo, monto, tna, interes }] }; hoy: "AAAA-MM-DD".
 * Devuelve { saldo, tna (de las vigentes), tnaAnio, costo (intereses del año: los vencidos y lo devengado), maximo, vigentes, delAnio } o null.
 */
export function resumenFinanciamiento(fin, hoy) {
  const cauciones = fin?.cauciones || [];
  if (!cauciones.length) return null;
  const vigentes = cauciones.filter((x) => x.inicio <= hoy && hoy < x.vencimiento);
  const anio = hoy.slice(0, 4);
  const delAnio = cauciones.filter((x) => x.inicio <= hoy && x.vencimiento.slice(0, 4) >= anio && x.inicio.slice(0, 4) <= anio);
  const costo = delAnio.reduce((acc, x) => {
    const desde = x.inicio < `${anio}-01-01` ? `${Number(anio) - 1}-12-31` : x.inicio;
    const hasta = x.vencimiento <= hoy ? x.vencimiento : hoy;
    return acc + x.monto * x.tna * Math.max(0, dias(desde, hasta)) / 365;
  }, 0);
  return {
    saldo: vigentes.reduce((acc, x) => acc + x.monto, 0), tna: tnaPromedio(vigentes), tnaAnio: tnaPromedio(delAnio),
    costo, vigentes, delAnio,
    // Lo máximo que llegó a deber a la vez (cada renovación no suma: reemplaza a la anterior).
    maximo: Math.max(0, ...delAnio.map((x) => delAnio.filter((y) => y.inicio <= x.inicio && x.inicio < y.vencimiento).reduce((acc, y) => acc + y.monto, 0))),
  };
}
