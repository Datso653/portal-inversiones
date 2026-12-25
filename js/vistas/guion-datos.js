// Los números del guion de un cliente para un trimestre, con los mismos cálculos que la ficha y Mi cartera (sin IA).
import { obtenerHistoria, obtenerHistoriaCliente, obtenerMovimientos, detalleDeCliente, usarDolarDe } from "../datos.js";
import { comparacion, fichaDePortal, grillaAnual } from "../ficha.js";
import { finDeTrimestre, flujos, indiceDe, mayorCaida, rendimientosDelTrimestre } from "../historia.js";
import { idasYVueltas } from "../movimientos.js";
import { cambiosDe } from "../reclasificaciones.js";
import { resumenFinanciamiento } from "../financiamiento.js";
import { CON_CEPO } from "../dolar.js";
import { varaDeFicha } from "./ficha-comparar.js";
import { respuestasDelCliente } from "./ficha-preguntas.js";
import { sumoRestoDe } from "./ficha-sumo.js";

const FIN_CEPO = "2025-04-14";
const MONEDA = "USD"; // los clientes de Nico miran en dólares (con el dólar de cada uno)
/** Las varas en pesos se comparan en pesos (como la respuesta «contra el dólar y la inflación»); las de afuera, en dólares. */
const VARAS_EN_PESOS = ["inflacion", "plazo_fijo", "dolar", "dolar_mep"];

/** Rendimiento de cada mes del tramo de la ficha: [{ fecha, rend }]. */
const mesesDelTramo = (ficha, k0, k1) =>
  ficha.fechas.slice(k0 + 1, k1 + 1).map((f, k) => ({ fecha: f, rend: ficha.cuota[MONEDA][k0 + k + 1] / ficha.cuota[MONEDA][k0 + k] - 1 }));

/** Lo que conviene mirar antes de la reunión: [{ clave, datos }] (la vista arma el texto). */
function paraRevisar(c, hc, ficha, trimestre, [desde, hasta]) {
  const anio = String(trimestre.anio);
  const items = [];
  ficha.dietz.filter((d) => d.periodo.startsWith(anio)).forEach((d) => items.push({ clave: "dietz", datos: d }));
  ficha.avisos.filter((a) => a.codigo === "salto" && a.anio === anio).forEach((a) => items.push({ clave: "salto", datos: a }));
  const cambios = cambiosDe(c.id);
  idasYVueltas(obtenerMovimientos(c), (m) => cambios[m.clave] || m.tipo)
    .filter((p) => p.segundo.fecha.startsWith(anio) || p.primero.fecha.startsWith(anio))
    .forEach((p) => items.push({ clave: "ida", datos: p }));
  if (CON_CEPO.includes(hc.dolar) && hc.alta < FIN_CEPO) items.push({ clave: "cepo", datos: {} });
  const futuros = c.soja || obtenerMovimientos(c).some((m) => m.tipo === "resultado_futuros" && m.fecha > desde && m.fecha <= hasta);
  if (futuros) items.push({ clave: "futuros", datos: {} });
  const fin = resumenFinanciamiento(c.financiamiento, hasta);
  if (fin) items.push({ clave: "caucion", datos: fin });
  return items;
}

/** Todo lo del guion, o null si la cuenta todavía no existía ese trimestre. */
export function guionDe(c, trimestre) {
  usarDolarDe(c);
  const hc = obtenerHistoriaCliente(c);
  const r = rendimientosDelTrimestre(hc, trimestre, MONEDA);
  if (!r) return null;
  const [desde, hasta] = [hc.fechas[r.i0], hc.fechas[r.i1]];
  const ficha = fichaDePortal(c, hc, detalleDeCliente(c));
  const k0 = indiceDe(ficha.fechas, desde);
  const k1 = Math.max(k0, indiceDe(ficha.fechas, finDeTrimestre(trimestre)));
  const kAnio = indiceDe(ficha.fechas, `${trimestre.anio - 1}-12-31`);
  const vara = varaDeFicha(ficha);
  const monedaVara = VARAS_EN_PESOS.includes(vara) || !ficha.cuota.USD ? "ARS" : "USD";
  const comp = comparacion(ficha, monedaVara, kAnio, k1, obtenerHistoria(), vara);
  const grilla = ficha.cuota[MONEDA] ? grillaAnual(ficha.fechas, ficha.cuota[MONEDA]) : [];
  const caida = mayorCaida(hc.cuota[MONEDA], r.i0, r.i1);
  return {
    c, hc, ficha, trimestre, moneda: MONEDA, desde, hasta, rend: r, flujos: flujos(hc, MONEDA, r.i0, r.i1),
    valor: hc.valor[MONEDA][r.i1],
    vara: comp?.filas?.[0] ? { ...comp.filas[0], cartera: comp.cartera, dolar: comp.dolar, moneda: monedaVara } : null,
    meses: ficha.cuota[MONEDA] ? mesesDelTramo(ficha, k0, k1) : [],
    caida: { ...caida, pico: hc.fechas[caida.pico], valle: hc.fechas[caida.valle], recupero: hc.cuota[MONEDA][r.i1] >= hc.cuota[MONEDA][caida.pico] },
    sumo: sumoRestoDe(ficha, MONEDA, [k0, k1]),
    respuestas: grilla.length ? respuestasDelCliente(ficha, MONEDA, grilla[grilla.length - 1]) : {},
    revisar: paraRevisar(c, hc, ficha, trimestre, [desde, hasta]),
  };
}
