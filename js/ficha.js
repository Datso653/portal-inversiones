// La ficha de una cartera, como la de un fondo: cuotaparte, valores al cierre, grilla año × mes y movimientos.
// Sin DOM ni datos globales: todo entra por parámetro (se prueba en Node).
//
// Una ficha: { nombre, alta, dolar, origen, fechas, cuota:{ARS,USD}, valor:{ARS,USD}, anios, tenencias }
//   anios: el detalle de resultados del motor (inicial, ingresos, egresos y final de cada mes), del más nuevo al más viejo.
//   fechas/cuota: la cuotaparte armada con la fórmula de la planilla del asesor, mes a mes:
//     rendimiento del mes = (final − ingresos + egresos) ÷ inicial − 1, encadenado desde 100.
//   Así la ficha da exactamente lo mismo que el Excel (el motor lo verifica contra la planilla).

import { indiceDe } from "./historia.js";
import { esExterno } from "./movimientos.js";
import { componentesDe, factorVara } from "./vara.js";

const MONEDAS = { ARS: "ars", USD: "usd" };

/** Último día del mes "AAAA-MM". */
export function finDeMes(periodo) {
  const [a, m] = periodo.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

/** Índice del último dato de cada mes: Map "AAAA-MM" → índice. */
function cierresPorMes(fechas) {
  const cierres = new Map();
  fechas.forEach((f, i) => cierres.set(f.slice(0, 7), i));
  return cierres;
}

/**
 * Grilla de rendimientos: un renglón por año, con los 12 meses (null donde la cuenta no existía)
 * y el del año. El primer mes va desde el alta; el año en curso, hasta el último dato.
 */
export function grillaAnual(fechas, cuota) {
  const filas = new Map();
  let previo = 0;
  for (const [mes, i] of cierresPorMes(fechas)) {
    if (i === 0) continue; // el alta: todavía no hay un mes que medir
    const anio = mes.slice(0, 4);
    if (!filas.has(anio)) filas.set(anio, { anio, meses: Array(12).fill(null), base: previo, fin: i });
    const fila = filas.get(anio);
    fila.meses[Number(mes.slice(5, 7)) - 1] = cuota[i] / cuota[previo] - 1;
    fila.fin = i;
    previo = i;
  }
  const ultimo = fechas[fechas.length - 1];
  return [...filas.values()].map(({ anio, meses, base, fin }) => ({
    anio, meses, ytd: cuota[fin] / cuota[base] - 1,
    parcial: fin === fechas.length - 1 && ultimo < `${anio}-12-28`,
    desdeAlta: base === 0 && fechas[0].slice(0, 4) === anio,
  }));
}

/** Valor de la cuotaparte hoy y contra el dato anterior, el cierre del mes anterior y el del año anterior. */
export function valoresCuota(fechas, cuota) {
  const n = fechas.length - 1;
  const hoy = fechas[n];
  const ultimoAntesDe = (iso) => {
    let k = -1;
    fechas.forEach((f, i) => { if (f < iso) k = i; });
    return k;
  };
  const fila = (clave, i) => (i < 0 || i === n ? null : { clave, fecha: fechas[i], valor: cuota[i], variacion: cuota[n] / cuota[i] - 1 });
  const mes = ultimoAntesDe(`${hoy.slice(0, 7)}-01`);
  return {
    hoy: { fecha: hoy, valor: cuota[n] },
    // Con datos mensuales el dato anterior es el cierre del mes: no se repite.
    filas: [n - 1 === mes ? null : fila("anterior", n - 1), fila("mes", mes), fila("anio", ultimoAntesDe(`${hoy.slice(0, 4)}-01-01`))]
      .filter(Boolean),
  };
}

/** Rendimiento entre dos fechas (cada una se lleva al último dato que no la pasa). */
export function calculadora(fechas, cuota, desde, hasta) {
  const indice = (iso) => {
    let i = 0;
    while (i < fechas.length - 1 && fechas[i + 1] <= iso) i += 1;
    return i;
  };
  const i0 = indice(desde);
  const i1 = Math.max(i0, indice(hasta));
  return { desde: fechas[i0], hasta: fechas[i1], inicio: cuota[i0], fin: cuota[i1], rend: cuota[i1] / cuota[i0] - 1 };
}

// ---------- Control de la fórmula mensual: Dietz modificado con días reales ----------

const dias = (a, b) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5;
/** Diferencia (en fracción) a partir de la cual un mes se marca para revisar: medio punto. */
export const UMBRAL_DIETZ = 0.005;

/**
 * Rendimiento de un mes con Dietz modificado: cada aporte o retiro pesa por los días que estuvo en la cuenta.
 * mes: { inicial, final, desde, hasta } (desde = cierre anterior, hasta = cierre del mes); flujos: [{ fecha, monto }] (+ entra, − sale).
 * La fórmula de la planilla es el caso en que todo entra el último día (peso 0).
 */
export function dietzModificado({ inicial, final, desde, hasta }, flujos) {
  const largo = dias(desde, hasta);
  const delMes = flujos.filter((f) => f.fecha > desde && f.fecha <= hasta);
  const neto = delMes.reduce((acc, f) => acc + f.monto, 0);
  const pesado = delMes.reduce((acc, f) => acc + f.monto * (largo > 0 ? dias(f.fecha, hasta) / largo : 0), 0);
  return { rend: (final - inicial - neto) / (inicial + pesado), flujos: delMes };
}

/** Aportes y retiros de un cliente del portal, con su fecha (en pesos). */
export function flujosDe(c) {
  const todos = c.detalle_movimientos || c.movimientos || [];
  return todos.filter((m) => esExterno(m.tipo))
    .map((m) => ({ fecha: m.fecha, monto: (m.tipo === "retiro" ? -1 : 1) * Math.abs(m.monto_ars ?? m.monto) }));
}

/**
 * Meses con movimientos donde la fórmula de la planilla (todo a fin de mes) y Dietz con días reales
 * difieren más que `umbral`. La de la planilla sigue siendo la oficial: esto es un control.
 */
export function controlDietz(anios, flujos, umbral = UMBRAL_DIETZ) {
  const meses = [...anios].reverse().flatMap((a) => a.meses);
  const marcados = [];
  meses.forEach((m, k) => {
    if (!m.ars.ingresos && !m.ars.egresos) return; // sin movimientos dan lo mismo
    const [a, mm] = m.periodo.split("-").map(Number);
    const anterior = meses[k - 1];
    const desde = k === 0 ? (m.fecha_inicio || new Date(Date.UTC(a, mm - 1, 0)).toISOString().slice(0, 10))
      : (anterior.fecha_fin || finDeMes(anterior.periodo));
    const hasta = m.fecha_fin || finDeMes(m.periodo);
    const dietz = dietzModificado({ inicial: m.ars.inicial, final: m.ars.final, desde, hasta }, flujos);
    const dif = m.ars.rend - dietz.rend;
    if (Math.abs(dif) > umbral) marcados.push({ periodo: m.periodo, planilla: m.ars.rend, dietz: dietz.rend, dif, flujos: dietz.flujos });
  });
  return marcados;
}

// ---------- Los dólares con otro tipo de cambio ----------

/** Fecha del tipo de cambio de la tenencia inicial del primer mes: su fecha de inicio o el cierre del mes anterior. */
function inicioDelPrimerMes(m) {
  const [a, mm] = m.periodo.split("-").map(Number);
  return m.fecha_inicio || new Date(Date.UTC(a, mm - 1, 0)).toISOString().slice(0, 10);
}

/** La primera fecha en la que el detalle necesita tipo de cambio (null si no tiene meses). */
export function primeraFechaDelDetalle(anios) {
  const m = anios.at(-1)?.meses?.[0];
  return m ? inicioDelPrimerMes(m) : null;
}

/**
 * El detalle mes a mes pasado a dólares con otra serie de tipo de cambio, con la convención de la planilla:
 * la tenencia al empezar va al dólar del cierre anterior; ingresos, egresos y tenencia al cierre, al del cierre del mes.
 * tcDe(fecha) → tipo de cambio del último dato que no pasa esa fecha. Los pesos no cambian.
 */
export function detalleEnDolar(anios, tcDe) {
  const meses = [...anios].reverse().flatMap((a) => a.meses);
  const desdeDe = new Map(meses.map((m, k) => {
    const anterior = meses[k - 1];
    return [m.periodo, k === 0 ? inicioDelPrimerMes(m) : (anterior.fecha_fin || finDeMes(anterior.periodo))];
  }));
  const mesEnDolar = (m) => {
    const tcIni = tcDe(desdeDe.get(m.periodo));
    const tcFin = tcDe(m.fecha_fin || finDeMes(m.periodo));
    const u = { inicial: m.ars.inicial / tcIni, ingresos: m.ars.ingresos / tcFin, egresos: m.ars.egresos / tcFin, final: m.ars.final / tcFin };
    u.resultado = u.final - u.inicial - u.ingresos + u.egresos;
    u.rend = (u.final - u.ingresos + u.egresos) / u.inicial - 1;
    return { ...m, tc_inicio: tcIni, tc_fin: tcFin, var_tc: tcFin / tcIni - 1, usd: u };
  };
  return anios.map((anio) => {
    const ms = anio.meses.map(mesEnDolar);
    const suma = (campo) => ms.reduce((acc, m) => acc + m.usd[campo], 0);
    const inicial = ms[0].usd.inicial;
    const final = ms[ms.length - 1].usd.final;
    const usd = {
      ...anio.totales?.usd, inicial, final, ingresos: suma("ingresos"), egresos: suma("egresos"), resultado: suma("resultado"),
      rend: ms.reduce((acc, m) => acc * (1 + m.usd.rend), 1) - 1,
    };
    usd.rend_simple = usd.resultado / inicial;
    return { ...anio, meses: ms, totales: { ...anio.totales, usd } };
  });
}

// ---------- La cartera contra el mercado ----------

/** Contra qué se compara en cada moneda (el primero es la vara del veredicto). */
export const COMPARAR = { ARS: ["inflacion", "dolar", "plazo_fijo"], USD: ["bonos_usd", "sp500", "plazo_fijo"] };

/** La planilla del asesor pasa los pesos a dólares con el oficial: contra el mercado se compara con el mismo. */
const DOLAR_DE_PLANILLA = "oficial";

/** Cómo leer el mercado en la moneda y el dólar de la ficha: serieDe(id) da la serie alineada a la historia. */
function lectorMercado(ficha, moneda, mercado) {
  const pedido = ficha.dolar === "planilla" ? DOLAR_DE_PLANILLA : ficha.dolar;
  const dolar = pedido !== "mep" && Array.isArray(mercado[pedido]) ? pedido : "mep";
  const tc = mercado[dolar];
  const enMoneda = (ars) => (moneda === "USD" && ars ? ars.map((v, k) => (v === null || !tc[k] ? null : v / tc[k])) : ars);
  const cache = new Map();
  const serieDe = (id) => {
    if (id === "dolar" || id === "dolar_mep") return id === "dolar" ? tc : mercado.mep;
    if (!cache.has(id)) {
      // Un fondo en dólares: en dólares va tal cual y en pesos se pasa con el mismo dólar de la ficha.
      const b = mercado.benchmarks?.[id];
      const enDolares = b?.moneda === "USD" && b.usd;
      cache.set(id, enDolares ? (moneda === "USD" ? b.usd : b.usd.map((v, k) => (v === null || !tc[k] ? null : v * tc[k]))) : enMoneda(b?.ars));
    }
    return cache.get(id);
  };
  return { serieDe, dolar };
}

/**
 * La cartera contra el mercado en el mismo tramo de la ficha [i0, i1].
 * mercado: { fechas, mep, oficial?, blue?, …, benchmarks: { id: { ars } } } (la historia semanal del portal).
 * vara: contra qué se juzga (simple o compuesta, ver vara.js); va primera y el veredicto la usa.
 * En dólares todo se pasa con el dólar de la ficha (oficial, MEP, blue…), así se compara con la misma vara.
 * Null si el tramo empieza antes de la historia del mercado.
 */
export function comparacion(ficha, moneda, i0, i1, mercado, vara = null) {
  const f = mercado?.fechas || [];
  const desde = ficha.fechas[i0];
  const hasta = ficha.fechas[i1];
  if (!f.length || desde < f[0] || i1 <= i0) return null;
  const j0 = indiceDe(f, desde);
  const j1 = Math.max(j0, indiceDe(f, hasta));
  const { serieDe, dolar } = lectorMercado(ficha, moneda, mercado);
  const primera = vara === "dolar_mep" && dolar === "mep" ? "dolar" : vara;
  const ids = [...new Set([primera || COMPARAR[moneda][0], ...COMPARAR[moneda]])];
  const filas = ids.map((id) => {
    const factor = factorVara(id, serieDe, j0, j1);
    return { id, rend: factor === null ? null : factor - 1, compuesta: componentesDe(id).length > 1 };
  }).filter((x) => x.rend !== null);
  const cuota = ficha.cuota[moneda];
  return { desde, hasta, dolar, cartera: cuota[i1] / cuota[i0] - 1, filas };
}

/**
 * Índices y vara en base 100 desde el comienzo del tramo, en las fechas de la ficha (para el gráfico).
 * Devuelve { id: [valores] } (null donde el índice todavía no existía) o null si el mercado no cubre el tramo.
 */
export function base100Mercado(ficha, moneda, i0, i1, mercado, ids) {
  const f = mercado?.fechas || [];
  if (!f.length || ficha.fechas[i0] < f[0]) return null;
  const { serieDe } = lectorMercado(ficha, moneda, mercado);
  const js = ficha.fechas.slice(i0, i1 + 1).map((iso) => indiceDe(f, iso));
  return Object.fromEntries(ids.map((id) => [id, js.map((j) => {
    const factor = factorVara(id, serieDe, js[0], j);
    return factor === null ? null : 100 * factor;
  })]));
}

/**
 * El tramo [i0, i1] de la ficha en plata, para el cliente: cuánto tenía, cuánto puso y sacó, cuánto ganó y cuánto
 * tiene. La ganancia descuenta lo que entró y salió (no es un rendimiento: son pesos o dólares).
 * Null si la ficha no trae los movimientos de cada mes (cada punto después del primero es un cierre de mes).
 */
export function tramoEnPlata(ficha, moneda, i0, i1) {
  const tenencia = ficha.tenencia?.[moneda];
  const meses = [...(ficha.anios || [])].reverse().flatMap((a) => a.meses);
  const clave = moneda === "USD" ? "usd" : "ars";
  if (!tenencia || meses.length !== ficha.fechas.length - 1 || !(i1 > i0)) return null;
  const tramo = meses.slice(i0, i1);
  if (tramo.some((m) => !m[clave])) return null;
  const suma = (campo) => tramo.reduce((acc, m) => acc + (m[clave][campo] || 0), 0);
  const tenias = tenencia[i0];
  const hoy = tenencia[i1];
  const pusiste = suma("ingresos");
  const sacaste = suma("egresos");
  return { tenias, pusiste, sacaste, ganancia: hoy - tenias - pusiste + sacaste, hoy };
}

/**
 * El patrimonio semana a semana entre dos fechas (inclusive), con los aportes y retiros marcados, para el gráfico
 * «Evolución del patrimonio» del cliente. hc: la historia del cliente ({ fechas, valor, aportes, retiros } por moneda).
 * Cada semana con plata que entró o salió lleva una marca: aporte si entró más de lo que salió, retiro si no.
 * Null si la historia no trae el valor en esa moneda o el tramo tiene menos de dos semanas.
 */
export function patrimonioEntre(hc, moneda, desde, hasta) {
  const valor = hc?.valor?.[moneda];
  if (!valor || !hc.fechas?.length) return null;
  const idx = hc.fechas.map((f, i) => (f >= desde && f <= hasta ? i : -1)).filter((i) => i >= 0);
  if (idx.length < 2) return null;
  const entra = hc.aportes?.[moneda] || [];
  const sale = hc.retiros?.[moneda] || [];
  const marcas = [];
  idx.forEach((i, k) => {
    const aporte = Math.abs(entra[i] || 0);
    const retiro = Math.abs(sale[i] || 0);
    if (k > 0 && (aporte || retiro)) marcas.push({ i: k, tipo: aporte >= retiro ? "aporte" : "retiro", aporte, retiro });
  });
  return { fechas: idx.map((i) => hc.fechas[i]), valores: idx.map((i) => valor[i]), marcas };
}

// ---------- Armado desde el portal o desde la planilla ----------

/**
 * La cuotaparte mes a mes con la fórmula de la planilla: un punto al empezar (el alta o el cierre anterior
 * al primer mes) y uno en cada cierre de mes. También la tenencia del último cierre.
 */
export function serieMensual(anios) {
  const meses = [...anios].reverse().flatMap((a) => a.meses);
  const primero = meses[0];
  const [a, m] = primero.periodo.split("-").map(Number);
  const inicio = primero.fecha_inicio || new Date(Date.UTC(a, m - 1, 0)).toISOString().slice(0, 10);
  const conDolar = meses.every((x) => x.usd);
  const encadenar = (clave) => meses.reduce((acc, x) => [...acc, acc[acc.length - 1] * (1 + (x[clave]?.rend ?? 0))], [100]);
  const ultimo = meses[meses.length - 1];
  return {
    alta: inicio, fechas: [inicio, ...meses.map((x) => x.fecha_fin || finDeMes(x.periodo))],
    cuota: { ARS: encadenar("ars"), USD: conDolar ? encadenar("usd") : null },
    valor: { ARS: ultimo.ars.final, USD: conDolar ? ultimo.usd.final : null },
    // Lo que valió la cuenta en cada punto, con lo que entró y salió (para ver el rendimiento bruto).
    tenencia: {
      ARS: [primero.ars.inicial, ...meses.map((x) => x.ars.final)],
      USD: conDolar ? [primero.usd.inicial, ...meses.map((x) => x.usd.final)] : null,
    },
  };
}

/**
 * Si la historia semanal viene anclada a esta misma planilla (datos.js), la cuota de cada cierre se lee de ella: es la
 * de la planilla y, si el asesor reclasificó un movimiento en Revisar, ya trae ese efecto. Así el número es uno solo.
 */
function conCuotaDeLaHistoria(mensual, hc) {
  const mismos = hc?.cierres?.length === mensual.fechas.length && hc.cierres.every((f, j) => f === mensual.fechas[j]);
  if (!mismos) return mensual;
  const leer = (moneda) => {
    if (!mensual.cuota[moneda] || !hc.cuota[moneda]) return mensual.cuota[moneda];
    const serie = mensual.fechas.map((f) => hc.cuota[moneda][indiceDe(hc.fechas, f)]);
    return serie.map((v) => (100 * v) / serie[0]);
  };
  return { ...mensual, cuota: { ARS: leer("ARS"), USD: leer("USD") } };
}

/** Ficha de un cliente del portal: el detalle mes a mes que trae el dato (o, si no lo trae, su historia semanal). */
export function fichaDePortal(c, hc, anios = c.detalle?.anios || []) {
  const n = hc.fechas.length - 1;
  const mensual = anios.length ? conCuotaDeLaHistoria(serieMensual(anios), hc) : null;
  return {
    origen: "portal", id: c.id, nombre: c.nombre, perfil: c.perfil, alta: hc.alta || hc.fechas[0], dolar: hc.dolar,
    ...(mensual || { fechas: hc.fechas, cuota: hc.cuota, valor: { ARS: hc.valor.ARS[n], USD: hc.valor.USD[n] }, tenencia: hc.valor }),
    anios, tenencias: c.tenencias || [], financiamiento: c.financiamiento || null,
    avisos: anios.flatMap((x) => x.avisos.map((av) => ({ ...av, anio: x.anio }))), revision: [],
    dietz: anios.length ? controlDietz(anios, flujosDe(c)) : [],
  };
}

/** Totales de un año armados con sus meses (para un año cortado a mitad de camino). Null si falta la moneda. */
function totalesDeMeses(meses, clave) {
  const ms = meses.map((m) => m[clave]);
  if (!ms.length || ms.some((x) => !x)) return null;
  const suma = (campo) => ms.reduce((acc, x) => acc + (x[campo] || 0), 0);
  const inicial = ms[0].inicial;
  const resultado = suma("resultado");
  return {
    inicial, final: ms[ms.length - 1].final, ingresos: suma("ingresos"), egresos: suma("egresos"), resultado,
    rend: ms.reduce((acc, x) => acc * (1 + x.rend), 1) - 1, rend_simple: inicial ? resultado / inicial : null,
  };
}

/**
 * La ficha cortada en una fecha: nada posterior (para el enlace del trimestre). El año cortado se vuelve a sumar con
 * sus meses; la cartera de hoy queda como está (los datos no traen la composición de cada cierre).
 */
export function fichaHasta(ficha, iso) {
  const k = indiceDe(ficha.fechas, iso);
  if (k >= ficha.fechas.length - 1) return ficha;
  const periodo = ficha.fechas[k].slice(0, 7);
  const anios = ficha.anios.map((a) => {
    const meses = a.meses.filter((m) => m.periodo <= periodo);
    if (meses.length === a.meses.length) return a;
    return { ...a, meses, totales: { ars: totalesDeMeses(meses, "ars"), usd: totalesDeMeses(meses, "usd") } };
  }).filter((a) => a.meses.length);
  const ultimo = anios[0]?.meses?.at(-1);
  return {
    ...ficha, anios, fechas: ficha.fechas.slice(0, k + 1),
    cuota: { ARS: ficha.cuota.ARS.slice(0, k + 1), USD: ficha.cuota.USD ? ficha.cuota.USD.slice(0, k + 1) : null },
    tenencia: ficha.tenencia ? { ARS: ficha.tenencia.ARS?.slice(0, k + 1) || null, USD: ficha.tenencia.USD?.slice(0, k + 1) || null } : null,
    valor: ultimo ? { ARS: ultimo.ars.final, USD: ultimo.usd ? ultimo.usd.final : null } : ficha.valor,
    avisos: ficha.avisos.filter((av) => !av.periodo || av.periodo <= periodo),
    dietz: (ficha.dietz || []).filter((d) => d.periodo <= periodo),
  };
}

const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/** "PORTAFOLIO DE INVERSIÓN - 0000 CLIENTE DE EJEMPLO" → { nombre: "Cliente de Ejemplo", comitente: "0000" }. */
export function nombreDePlanilla(titulo) {
  const limpio = (titulo || "").replace(/^portafolio de inversi[oó]n\s*-?\s*/i, "").trim();
  const m = limpio.match(/^(\d+)\s+(.+)$/);
  const texto = m ? m[2] : limpio;
  const nombre = texto.toLowerCase().split(/\s+/)
    .map((p, k) => (k && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");
  return { nombre, comitente: m ? m[1] : null };
}

/** Ficha de una planilla subida: la cuotaparte se arma encadenando los rendimientos de cada mes (base 100). */
export function fichaDePlanilla(informe, archivo) {
  const anios = informe.anios || [];
  const titulo = anios[0]?.titulo ? nombreDePlanilla(anios[0].titulo) : { nombre: archivo, comitente: null };
  // En la planilla, cada mes cierra el último día del mes (no se usa el día de cierre que trae el motor).
  const sinCierre = anios.map((x) => ({ ...x, meses: x.meses.map((m) => ({ ...m, fecha_fin: null })) }));
  return {
    origen: "planilla", id: "planilla", archivo, ...titulo, perfil: null, dolar: "planilla", ...serieMensual(sinCierre),
    anios, tenencias: [],
    avisos: anios.flatMap((x) => x.avisos.map((av) => ({ ...av, anio: x.anio }))),
    revision: anios.flatMap((x) => (x.revision || []).map((r) => ({ ...r, anio: x.anio }))),
  };
}

// ---------- Movimientos del año (el cuadro de la planilla) ----------

/** El año pedido del detalle (o el más nuevo) en una moneda: filas por mes y totales. */
export function movimientosDelAnio(ficha, anio, moneda) {
  const clave = MONEDAS[moneda];
  const elegido = ficha.anios.find((x) => x.anio === anio) || ficha.anios[0];
  if (!elegido || !elegido.totales[clave]) return null;
  return {
    anio: elegido.anio,
    filas: elegido.meses.map((m) => ({ periodo: m.periodo, fechaFin: m.fecha_fin, ajuste: m.ajuste || 0, ...m[clave] })),
    total: elegido.totales[clave], varTc: elegido.totales.var_tc,
  };
}

// ---------- Revisión de la planilla, agrupada para leerla de un vistazo ----------

/**
 * Junta los avisos que tienen la misma causa: cuando el «YTD», el inicial y los totales arrancan en el mismo mes,
 * es un solo tropiezo (la planilla mide un tramo, no el año). El resto queda como viene.
 */
export function agruparRevision(revision) {
  const porAnio = new Map();
  revision.forEach((r) => { if (!porAnio.has(r.anio)) porAnio.set(r.anio, []); porAnio.get(r.anio).push(r); });
  const grupos = [];
  for (const [anio, lista] of porAnio) {
    const ytd = lista.find((r) => r.codigo === "planilla_ytd" && r.desde);
    const usados = new Set();
    if (ytd) {
      const delTramo = lista.filter((r) => r.codigo === "planilla_ytd" || (r.codigo === "planilla_inicial" && r.toma_periodo === ytd.desde)
        || (r.codigo === "planilla_total" && r.fuera.every((p) => p < ytd.desde)));
      delTramo.forEach((r) => usados.add(r));
      grupos.push({ codigo: "tramo", anio, desde: ytd.desde, hasta: ytd.hasta, fuera: ytd.fuera });
    }
    lista.filter((r) => !usados.has(r)).forEach((r) => grupos.push(r));
  }
  return grupos;
}

/** Ingresos y egresos de los meses que quedaron afuera de un tramo. */
export function montosFuera(ficha, anio, fuera, moneda) {
  const clave = MONEDAS[moneda];
  const elegido = ficha.anios.find((x) => x.anio === anio);
  const meses = (elegido?.meses || []).filter((m) => fuera.includes(m.periodo));
  return {
    ingresos: meses.reduce((t, m) => t + (m[clave]?.ingresos || 0), 0),
    egresos: meses.reduce((t, m) => t + (m[clave]?.egresos || 0), 0),
  };
}
