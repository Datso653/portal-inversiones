// La ficha de una cartera, como la de un fondo: cuotaparte, valores al cierre, grilla año × mes y movimientos.
// Sin DOM ni datos globales: todo entra por parámetro (se prueba en Node).
//
// Una ficha: { nombre, alta, dolar, origen, fechas, cuota:{ARS,USD}, valor:{ARS,USD}, anios, tenencias }
//   fechas/cuota: la serie de la cuotaparte (semanal en el portal; un punto por cierre de mes en la planilla).
//   anios: el detalle de resultados del motor (inicial, ingresos, egresos y final de cada mes), del más nuevo al más viejo.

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
  return {
    hoy: { fecha: hoy, valor: cuota[n] },
    filas: [fila("anterior", n - 1), fila("mes", ultimoAntesDe(`${hoy.slice(0, 7)}-01`)), fila("anio", ultimoAntesDe(`${hoy.slice(0, 4)}-01-01`))]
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

// ---------- Armado desde el portal o desde la planilla ----------

/** Ficha de un cliente del portal: su historia semanal y el detalle mes a mes que trae el dato. */
export function fichaDePortal(c, hc) {
  const n = hc.fechas.length - 1;
  return {
    origen: "portal", id: c.id, nombre: c.nombre, perfil: c.perfil, alta: hc.alta || hc.fechas[0], dolar: hc.dolar,
    fechas: hc.fechas, cuota: hc.cuota, valor: { ARS: hc.valor.ARS[n], USD: hc.valor.USD[n] },
    anios: c.detalle?.anios || [], tenencias: c.tenencias || [],
    avisos: (c.detalle?.anios || []).flatMap((x) => x.avisos.map((av) => ({ ...av, anio: x.anio }))), revision: [],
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
  const meses = [...anios].reverse().flatMap((a) => a.meses);
  const primero = meses[0];
  const [a, m] = primero.periodo.split("-").map(Number);
  const inicio = new Date(Date.UTC(a, m - 1, 0)).toISOString().slice(0, 10);
  const fechas = [inicio, ...meses.map((x) => finDeMes(x.periodo))];
  const serie = (moneda) => meses.reduce((acc, x) => [...acc, acc[acc.length - 1] * (1 + (x[moneda]?.rend ?? 0))], [100]);
  const ultimo = meses[meses.length - 1];
  const conDolar = meses.every((x) => x.usd);
  const titulo = anios[0]?.titulo ? nombreDePlanilla(anios[0].titulo) : { nombre: archivo, comitente: null };
  return {
    origen: "planilla", id: "planilla", archivo, ...titulo, perfil: null, alta: inicio, dolar: "planilla",
    fechas, cuota: { ARS: serie("ars"), USD: conDolar ? serie("usd") : null },
    valor: { ARS: ultimo.ars.final, USD: conDolar ? ultimo.usd.final : null },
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
