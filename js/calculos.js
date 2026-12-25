// Cuentas derivadas de lo que ya trae datos.json: conversiones de moneda, alertas, agregados.
// No se recalcula ningún rendimiento neto de aportes (TWR): se usan los del archivo.
import { estado } from "./estado.js";
import { dinero } from "./formato.js";
import { factorVara, varaElegida } from "./vara.js";
import {
  obtenerMep, obtenerTc, obtenerFechas, obtenerMeta, ultimo, aMoneda, idxDeFecha, serieBench, serieCartera,
  clienteEnPantalla, dolarEnPantalla, detalleDeCliente, obtenerHistoriaCliente, BENCH_PERFIL,
} from "./datos.js";
import { rangoDe } from "./historia.js";

/** Monto en pesos → texto en la moneda activa (compacto por defecto). */
export const montoTxt = (valorARS, opciones = {}, i = ultimo(), moneda = estado.moneda) =>
  dinero(aMoneda(valorARS, i, moneda), moneda, opciones);

// ---------- Cartera de un cliente ----------

/**
 * Rendimiento del año con la cuenta mensual de la planilla del asesor, si la cartera la trae:
 * es el mismo número que muestra su ficha (y su Excel). Null si no hay detalle del año en curso.
 */
function rendDePlanilla(c, moneda) {
  const anio = detalleDeCliente(c)[0]; // del más nuevo al más viejo, con el dólar elegido para el cliente
  const fechas = obtenerFechas();
  if (!anio || anio.anio !== fechas[fechas.length - 1].slice(0, 4)) return null;
  // De la historia anclada a la planilla: el mismo número que la ficha y Mi cartera, con lo reclasificado incluido.
  const hc = obtenerHistoriaCliente(c);
  const cuota = hc.cierres ? hc.cuota[moneda === "USD" ? "USD" : "ARS"] : null;
  if (cuota) {
    const [i0, i1] = rangoDe(hc, "ytd");
    return cuota[i1] / cuota[i0] - 1;
  }
  const rend = anio.totales?.[moneda === "USD" ? "usd" : "ars"]?.rend;
  return Number.isFinite(rend) ? rend : null;
}

/** Rendimiento del año neto de aportes y retiros: el de la ficha si hay planilla; si no, el semanal del motor. */
export function rendNeto(c, moneda = estado.moneda) {
  const dePlanilla = rendDePlanilla(c, moneda);
  if (dePlanilla !== null) return dePlanilla;
  if (moneda !== "USD") return c.rend_twr_ars;
  if (c !== clienteEnPantalla() || dolarEnPantalla() === "mep") return c.rend_twr_usd;
  const serie = serieCartera(c, moneda);
  return serie[serie.length - 1] / serie[0] - 1;
}

export const valorActual = (c, moneda = estado.moneda) => aMoneda(c.valor_ars[ultimo()], ultimo(), moneda);
export const capitalInicial = (c, moneda = estado.moneda) => aMoneda(c.capital_inicial, 0, moneda);

/** Aportes menos retiros del año, cada flujo convertido al MEP de su fecha. */
export const aportesNetos = (c, moneda = estado.moneda) =>
  c.movimientos.reduce((acc, m) => acc + aMoneda(m.monto, idxDeFecha(m.fecha), moneda), 0);

export const ganancia = (c, moneda = estado.moneda) =>
  moneda === "USD" ? valorActual(c, moneda) - capitalInicial(c, moneda) - aportesNetos(c, moneda) : c.ganancia_ars;

/**
 * Rendimiento "sin netear" aportes y retiros: valor final contra capital inicial.
 * Se calcula con las series (el campo rend_simple del archivo viene redondeado a 4 decimales).
 */
export const rendSimple = (c, moneda = estado.moneda) => valorActual(c, moneda) / capitalInicial(c, moneda) - 1;

/** Rendimiento de una tenencia en la moneda activa (el dato viene en pesos). */
export function rendTenencia(t, moneda = estado.moneda) {
  if (moneda !== "USD") return t.rend_ars;
  const tc = obtenerTc();
  return ((1 + t.rend_ars) * tc[0]) / tc[ultimo()] - 1;
}

/** Rendimiento de una vara (simple o compuesta) desde `desde` hasta el último dato del año. */
export function rendBench(id, moneda = estado.moneda, desde = 0) {
  const fin = obtenerFechas().length - 1;
  return factorVara(id, (x) => serieBench(x, moneda), desde, fin) - 1;
}

/** La vara del cliente: la que eligió el asesor o la de su perfil (un perfil inventado compara contra la inflación). */
export const benchDe = (c) => varaElegida(c.id) || BENCH_PERFIL[c.perfil] || "inflacion";

/** Diferencia (en fracción) entre el rendimiento neto y el del benchmark de su perfil. */
export const difVsBench = (c, moneda = estado.moneda) => rendNeto(c, moneda) - rendBench(benchDe(c), moneda);

export const limitesExcedidos = (c) => c.limites.filter((l) => !l.ok);

/** Estado resumido de un cliente para chips y filtros. */
export function estadoCliente(c, moneda = estado.moneda) {
  if (limitesExcedidos(c).length) return "limite";
  return difVsBench(c, moneda) < 0 ? "bajo" : "ok";
}

// ---------- Agregados del estudio ----------

/** Evolución del patrimonio de un conjunto de clientes en la moneda activa. */
export function serieAUM(clientes, moneda = estado.moneda) {
  const mep = obtenerMep();
  return obtenerFechas().map((f, i) =>
    clientes.reduce((acc, c) => acc + c.valor_ars[i], 0) / (moneda === "USD" ? mep[i] : 1));
}

export const aumActual = (clientes, moneda = estado.moneda) => {
  const s = serieAUM(clientes, moneda);
  return s[s.length - 1];
};

/** Flujos netos por fecha de la grilla (aportes menos retiros de todos los clientes). */
export function flujosAgregados(clientes, moneda = estado.moneda) {
  const porIdx = new Map();
  for (const c of clientes) {
    for (const m of c.movimientos) {
      const i = idxDeFecha(m.fecha);
      porIdx.set(i, (porIdx.get(i) || 0) + aMoneda(m.monto, i, moneda));
    }
  }
  return [...porIdx.entries()].sort((a, b) => a[0] - b[0])
    .map(([i, monto]) => ({ i, monto, tipo: monto >= 0 ? "aporte" : "retiro" }));
}

/** Últimos movimientos de varios clientes, del más nuevo al más viejo. */
export function ultimosMovimientos(clientes, cuantos = 6) {
  return clientes
    .flatMap((c) => c.movimientos.map((m) => ({ ...m, cliente: c })))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .slice(0, cuantos);
}

/** Alertas activas: límites excedidos y clientes por debajo del benchmark de su perfil. */
export function alertas(clientes, moneda = estado.moneda) {
  const lista = [];
  for (const c of clientes) {
    for (const l of limitesExcedidos(c)) lista.push({ tipo: "limite", cliente: c, limite: l });
  }
  const bajo = clientes
    .map((c) => ({ c, dif: difVsBench(c, moneda) }))
    .filter((x) => x.dif < 0)
    .sort((a, b) => a.dif - b.dif);
  for (const { c, dif } of bajo) {
    const bench = benchDe(c);
    lista.push({ tipo: "bajo", cliente: c, dif, bench, rend: rendNeto(c, moneda), refRend: rendBench(bench, moneda) });
  }
  return lista;
}

/** Exposición agregada por clase y por moneda (en pesos al último día; luego se convierte). */
export function exposicion(clientes) {
  const porClase = {};
  const porMoneda = {};
  let total = 0;
  for (const c of clientes) {
    for (const t of c.tenencias) {
      porClase[t.clase] = (porClase[t.clase] || 0) + t.valor_ars;
      porMoneda[t.moneda] = (porMoneda[t.moneda] || 0) + t.valor_ars;
      total += t.valor_ars;
    }
  }
  return { total, porClase, porMoneda };
}

/** Reglas de límites que aparecen en algún perfil, en orden de presentación. */
export const REGLAS = ["renta_variable", "bonos_usd", "liquidez", "pesos", "futuros_nocional"];

/** Días que faltan desde la fecha de los datos hasta `iso` (negativo si ya pasó). */
export const diasHasta = (iso) =>
  Math.round((new Date(`${iso}T00:00:00Z`) - new Date(`${obtenerMeta().asof}T00:00:00Z`)) / 864e5);

/** Variación entre las dos últimas fechas de una serie (la "semana" de la grilla). */
export const variacionSemanal = (serie) => serie[serie.length - 1] / serie[serie.length - 2] - 1;
