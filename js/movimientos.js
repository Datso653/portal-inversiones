// Movimientos de una cuenta y control de errores (sin DOM ni datos globales: todo entra por parámetro).
// Un movimiento: { fecha, tipo, instrumento, monto_ars, monto_usd, cuenta_externo, clasificacion_original? }.
// Solo los aportes y retiros son plata que entra o sale de afuera: el resto es parte del rendimiento.
import { indiceDe, rendimientosMensuales } from "./historia.js";

export const TIPOS_MOV = ["aporte", "retiro", "transferencia_interna", "resultado_futuros", "renta", "compra", "venta", "caucion"];
export const EXTERNOS = ["aporte", "retiro"];
export const TOPE_SEMANA = 0.08;
export const TOPE_MES = 0.15;
const FUTUROS = /futur|soja|rofex|matba/i;

export const esExterno = (tipo) => EXTERNOS.includes(tipo);

/** Primera semana de la grilla que no es anterior a la fecha (los flujos entran al cierre de esa semana). */
export function semanaDe(fechas, iso) {
  const i = indiceDe(fechas, iso);
  return fechas[i] < iso && i < fechas.length - 1 ? i + 1 : i;
}

/** Da a cada movimiento una clave estable para poder recordarlo reclasificado. */
export function conClaves(movs) {
  const vistas = new Map();
  return movs.map((m) => {
    const base = [m.fecha, m.instrumento || "", m.monto_ars, m.tipo].join("|");
    const n = (vistas.get(base) || 0) + 1;
    vistas.set(base, n);
    return { ...m, clave: `${base}|${n}` };
  });
}

/** Movimientos armados con los aportes y retiros semanales (datos que no traen el detalle). */
export function movimientosDeSeries(fechas, aportes, retiros) {
  return fechas.flatMap((fecha, i) => [
    aportes[i] ? { fecha, tipo: "aporte", instrumento: "", monto_ars: Math.abs(aportes[i]) } : null,
    retiros[i] ? { fecha, tipo: "retiro", instrumento: "", monto_ars: -Math.abs(retiros[i]) } : null,
  ]).filter(Boolean);
}

/** Cuota en base 100 neta de flujos: r = (valor − flujo) / valor anterior − 1, encadenado. */
export function encadenar(valor, aportes, retiros) {
  const cuota = [100];
  for (let i = 1; i < valor.length; i += 1) {
    const flujo = Math.abs(aportes[i] || 0) - Math.abs(retiros[i] || 0);
    const factor = valor[i - 1] > 0 ? (valor[i] - flujo) / valor[i - 1] : 1;
    cuota.push(cuota[i - 1] * factor);
  }
  return cuota;
}

/**
 * Historia con las reclasificaciones aplicadas. `cambios` = { clave: tipoNuevo }.
 * Sin cambios que muevan plata de afuera devuelve la misma historia (la cuota del dato).
 */
export function aplicarReclasificaciones(h, movs, cambios) {
  const afectados = movs.filter((m) => {
    const nuevo = cambios[m.clave];
    return nuevo && nuevo !== m.tipo && (esExterno(nuevo) || esExterno(m.tipo));
  });
  if (!afectados.length) return h;
  const series = { aportes: {}, retiros: {} };
  const cuota = {};
  for (const moneda of ["ARS", "USD"]) {
    const aportes = [...h.aportes[moneda]];
    const retiros = [...h.retiros[moneda]];
    for (const m of afectados) {
      if (m.fecha > h.fechas[h.fechas.length - 1]) continue;
      const i = semanaDe(h.fechas, m.fecha);
      const monto = Math.abs(m.monto_ars) / (moneda === "USD" ? h.tc[i] : 1);
      const sumar = (tipo, signo) => {
        if (!esExterno(tipo)) return;
        const serie = tipo === "aporte" ? aportes : retiros;
        serie[i] = Math.abs(serie[i] || 0) + signo * monto;
        if (Math.abs(serie[i]) < 1) serie[i] = 0;
      };
      sumar(m.tipo, -1);
      sumar(cambios[m.clave], 1);
    }
    series.aportes[moneda] = aportes;
    series.retiros[moneda] = retiros;
    cuota[moneda] = encadenar(h.valor[moneda], aportes, retiros);
  }
  return { ...h, ...series, cuota };
}

const enRango = (fecha, desde, hasta) => fecha > desde && fecha <= hasta;

/** Instrumentos que estuvieron en la cuenta en algún momento del período. */
export const instrumentosDelPeriodo = (instrumentos, desde, hasta) =>
  instrumentos.filter((x) => (!x.desde || x.desde <= hasta) && (!x.hasta || x.hasta >= desde));

/** Avisos de una cuenta en el período [i0, i1] de su historia (en la moneda de valuación). */
export function avisosDe({ h, movs, instrumentos = [], tieneFuturos = false }, i0, i1) {
  const avisos = [];
  const cuota = h.cuota.USD;
  for (let i = i0 + 1; i <= i1; i += 1) {
    const valor = cuota[i] / cuota[i - 1] - 1;
    if (Math.abs(valor) > TOPE_SEMANA) avisos.push({ tipo: "semana", fecha: h.fechas[i], valor });
  }
  for (const mes of rendimientosMensuales(h.fechas, cuota, i0, i1)) {
    if (Math.abs(mes.valor) > TOPE_MES) avisos.push({ tipo: "mes", fecha: mes.fecha, valor: mes.valor });
  }
  const [desde, hasta] = [h.fechas[i0], h.fechas[i1]];
  const delPeriodo = movs.filter((m) => enRango(m.fecha, desde, hasta));
  for (const m of delPeriodo) {
    if (m.clasificacion_original && m.clasificacion_original !== m.tipo) {
      avisos.push({ tipo: "clasificacion", fecha: m.fecha, mov: m });
    }
  }
  const futuros = delPeriodo.some((m) => m.tipo === "resultado_futuros")
    || instrumentosDelPeriodo(instrumentos, desde, hasta).some((x) => FUTUROS.test(`${x.instrumento} ${x.nombre}`))
    || tieneFuturos;
  if (futuros) avisos.push({ tipo: "futuros" });
  return avisos;
}
