// La ficha tipo fondo: grilla año × mes, valores de la cuotaparte, calculadora y la planilla subida.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  agruparRevision, calculadora, comparacion, controlDietz, detalleEnDolar, dietzModificado, fichaDePlanilla, nombreDePlanilla, fichaDePortal, finDeMes, grillaAnual, montosFuera, movimientosDelAnio, valoresCuota,
} from "../js/ficha.js";

const cerca = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);

const fechas = ["2025-11-14", "2025-11-28", "2025-12-12", "2025-12-26", "2026-01-09", "2026-01-30", "2026-02-13"];
const cuota = [100, 102, 101, 104, 105, 106.08, 107.1408];

test("la grilla mide cada mes contra el cierre del anterior y el primero desde el alta", () => {
  const [g25, g26] = grillaAnual(fechas, cuota);
  assert.equal(g25.anio, "2025");
  cerca(g25.meses[10], 0.02);               // noviembre: del alta (100) al 28-nov (102)
  cerca(g25.meses[11], 104 / 102 - 1);
  assert.equal(g25.meses[0], null);
  cerca(g25.ytd, 0.04);
  assert.equal(g25.desdeAlta, true);
  cerca(g26.meses[0], 106.08 / 104 - 1);
  cerca(g26.ytd, 107.1408 / 104 - 1);
  assert.equal(g26.parcial, true);
});

test("valores de la cuotaparte: dato anterior, cierre del mes y del año anterior", () => {
  const v = valoresCuota(fechas, cuota);
  assert.equal(v.hoy.valor, 107.1408);
  // El dato anterior es el mismo cierre del mes: no se repite.
  assert.deepEqual(v.filas.map((f) => [f.clave, f.fecha]), [["mes", "2026-01-30"], ["anio", "2025-12-26"]]);
  cerca(v.filas[1].variacion, 107.1408 / 104 - 1);
});

test("la calculadora lleva cada fecha al último dato que no la pasa", () => {
  const r = calculadora(fechas, cuota, "2025-12-01", "2026-01-31");
  assert.deepEqual([r.desde, r.hasta], ["2025-11-28", "2026-01-30"]);
  cerca(r.rend, 106.08 / 102 - 1);
  assert.equal(calculadora(fechas, cuota, "2026-02-01", "2025-01-01").rend, 0); // hasta antes que desde: cero
});

test("fin de mes, también en febrero bisiesto", () => {
  assert.equal(finDeMes("2026-02"), "2026-02-28");
  assert.equal(finDeMes("2028-02"), "2028-02-29");
  assert.equal(finDeMes("2026-12"), "2026-12-31");
});

// Un informe chico con la forma que devuelve el motor.
const mes = (periodo, rendArs, rendUsd, final) => ({
  periodo, ars: { inicial: 100, ingresos: 10, egresos: 0, final, resultado: 1, rend: rendArs }, usd: { inicial: 1, ingresos: 0.1, egresos: 0, final: final / 1000, resultado: 0.01, rend: rendUsd },
});
const informe = {
  anios: [
    { anio: "2026", titulo: "PORTAFOLIO DE EJEMPLO", meses: [mes("2026-01", 0.01, 0.02, 120), mes("2026-02", 0.5, 0.45, 200)],
      totales: { ars: { rend: 0.515 }, usd: { rend: 0.479 }, var_tc: 0.01 },
      avisos: [{ codigo: "salto", periodo: "2026-02" }],
      revision: [
        { codigo: "planilla_ytd", moneda: "ars", desde: "2026-02", hasta: "2026-02", fuera: ["2026-01"] },
        { codigo: "planilla_inicial", moneda: "ars", toma_periodo: "2026-02" },
        { codigo: "planilla_total", moneda: "ars", campo: "ingresos", fuera: ["2026-01"] },
        { codigo: "planilla_rend_mes", moneda: "usd", periodo: "2026-02", mira_periodo: "2026-01" },
      ] },
    { anio: "2025", titulo: "PORTAFOLIO DE EJEMPLO", meses: [mes("2025-12", 0.03, 0.01, 110)], totales: { ars: { rend: 0.03 }, usd: { rend: 0.01 } },
      avisos: [], revision: [{ codigo: "planilla_rotulos", cantidad: 1 }] },
  ],
};

test("la ficha de una planilla encadena los meses desde base 100, del más viejo al más nuevo", () => {
  const f = fichaDePlanilla(informe, "detalle.xlsx");
  assert.deepEqual(f.fechas, ["2025-11-30", "2025-12-31", "2026-01-31", "2026-02-28"]);
  cerca(f.cuota.ARS[3], 100 * 1.03 * 1.01 * 1.5);
  cerca(f.cuota.USD[3], 100 * 1.01 * 1.02 * 1.45);
  assert.equal(f.valor.ARS, 200);
  assert.equal(f.nombre, "Portafolio de Ejemplo");
  assert.deepEqual(f.avisos.map((a) => [a.codigo, a.anio]), [["salto", "2026"]]);
  const [g25, g26] = grillaAnual(f.fechas, f.cuota.ARS);
  cerca(g25.meses[11], 0.03);
  cerca(g26.meses[1], 0.5);
});

test("el título de la planilla se vuelve nombre y comitente", () => {
  assert.deepEqual(nombreDePlanilla("PORTAFOLIO DE INVERSIÓN - 0000 CLIENTE DE EJEMPLO"), { nombre: "Cliente de Ejemplo", comitente: "0000" });
  assert.deepEqual(nombreDePlanilla("Cartera Pérez"), { nombre: "Cartera Pérez", comitente: null });
});

test("la revisión junta en un solo aviso el tramo que deja meses afuera", () => {
  const grupos = agruparRevision(fichaDePlanilla(informe, "x.xlsx").revision);
  assert.deepEqual(grupos.map((g) => g.codigo), ["tramo", "planilla_rend_mes", "planilla_rotulos"]);
  assert.deepEqual(grupos[0].fuera, ["2026-01"]);
  const fuera = montosFuera(fichaDePlanilla(informe, "x.xlsx"), "2026", ["2026-01"], "ARS");
  assert.deepEqual(fuera, { ingresos: 10, egresos: 0 });
});

test("movimientos del año en la moneda pedida, o el más nuevo si no está", () => {
  const f = fichaDePlanilla(informe, "x.xlsx");
  assert.equal(movimientosDelAnio(f, "2025", "USD").filas[0].final, 0.11);
  assert.equal(movimientosDelAnio(f, "1999", "ARS").anio, "2026");
});

test("con el dato del portal: cada cliente trae su detalle y la grilla coincide con su cuota", () => {
  const datos = JSON.parse(readFileSync(new URL("../datos.json", import.meta.url), "utf-8"));
  const c = datos.clientes.find((x) => x.id === "c01");
  const desde = c.historia.desde_indice;
  const hc = {
    fechas: datos.historia.fechas.slice(desde), dolar: "oficial", alta: c.alta,
    cuota: { ARS: c.historia.cuota_ars, USD: c.historia.cuota_usd_oficial },
    valor: { ARS: c.historia.valor_ars, USD: c.historia.valor_usd_oficial },
  };
  const f = fichaDePortal(c, hc);
  assert.equal(f.anios[0].anio, "2026");
  assert.equal(f.anios[f.anios.length - 1].anio, c.alta.slice(0, 4)); // el detalle va desde el alta
  const g = grillaAnual(f.fechas, f.cuota.ARS);
  // La grilla usa la fórmula de la planilla: cada mes y cada año son los del detalle del motor.
  for (const anio of f.anios) {
    const fila = g.find((x) => x.anio === anio.anio);
    anio.meses.forEach((m) => cerca(fila.meses[Number(m.periodo.slice(5)) - 1], m.ars.rend, 1e-6));
    cerca(fila.ytd, anio.totales.ars.rend, 1e-6);
  }
  assert.equal(g[0].anio, c.alta.slice(0, 4));
  assert.equal(f.fechas[0], c.alta); // arranca el día del alta
  // Y queda cerca de la cuotaparte semanal (la misma fórmula, con los flujos en su semana).
  const ultimoAnio = f.anios[0].totales.ars;
  assert.ok(Math.abs(ultimoAnio.rend - ultimoAnio.twr) < 0.02, `mensual ${ultimoAnio.rend} vs semanal ${ultimoAnio.twr}`);
});

test("la cartera contra el mercado: mismo tramo, en pesos y pasado a dólares", () => {
  const mercado = {
    fechas: ["2025-12-26", "2026-01-02", "2026-01-30", "2026-02-27"],
    mep: [1000, 1010, 1050, 1100],
    oficial: [900, 905, 930, 990],
    benchmarks: { inflacion: { ars: [100, 101, 103, 106] }, plazo_fijo: { ars: [100, 100.5, 102, 104] }, bonos_usd: { ars: [null, 1000, 1080, 1210] }, sp500: { ars: [1000, 1000, 1100, 1210] } },
  };
  const ficha = { dolar: "oficial", fechas: ["2025-12-31", "2026-01-31", "2026-02-28"], cuota: { ARS: [100, 104, 110], USD: [100, 101, 99] } };
  const ars = comparacion(ficha, "ARS", 0, 2, mercado);
  // 31-dic cae en el último dato que no lo pasa (26-dic); 28-feb en el 27-feb.
  assert.deepEqual([ars.desde, ars.hasta, ars.dolar], ["2025-12-31", "2026-02-28", "oficial"]);
  cerca(ars.cartera, 0.10);
  assert.deepEqual(ars.filas.map((x) => x.id), ["inflacion", "dolar", "plazo_fijo"]);
  cerca(ars.filas[0].rend, 0.06);
  cerca(ars.filas[1].rend, 990 / 900 - 1); // el dólar de la ficha, no el MEP
  const usd = comparacion(ficha, "USD", 0, 2, mercado);
  // Los bonos todavía no existían al empezar: no se comparan. El plazo fijo se pasa con el dólar oficial.
  assert.deepEqual(usd.filas.map((x) => x.id), ["sp500", "plazo_fijo"]);
  cerca(usd.filas[1].rend, (104 / 990) / (100 / 900) - 1);
  // Un tramo que empieza antes de la historia del mercado no se compara.
  assert.equal(comparacion({ ...ficha, fechas: ["2020-12-31", ...ficha.fechas.slice(1)] }, "ARS", 0, 2, mercado), null);
});

test("Dietz con días reales: un aporte el día 3 pesa casi entero; el día 28, casi nada (como la planilla)", () => {
  // Mes de 30 días: arranca con 1.000, entran 1.000 y cierra en 2.100 → ganó 100.
  const mes = { inicial: 1000, final: 2100, desde: "2026-03-31", hasta: "2026-04-30" };
  const planilla = (mes.final - 1000) / mes.inicial - 1; // todo a fin de mes: 10 %
  const temprano = dietzModificado(mes, [{ fecha: "2026-04-03", monto: 1000 }]).rend;
  const tarde = dietzModificado(mes, [{ fecha: "2026-04-28", monto: 1000 }]).rend;
  cerca(temprano, 100 / (1000 + 1000 * 27 / 30));   // ≈ 5,3 %: la plata estuvo casi todo el mes
  cerca(tarde, 100 / (1000 + 1000 * 2 / 30));       // ≈ 9,4 %: casi lo mismo que la planilla
  assert.ok(Math.abs(planilla - temprano) > 0.005 && Math.abs(planilla - tarde) < Math.abs(planilla - temprano));
  // Un retiro resta del denominador por los días que ya no estuvo.
  cerca(dietzModificado({ inicial: 2000, final: 1050, desde: "2026-03-31", hasta: "2026-04-30" }, [{ fecha: "2026-04-16", monto: -1000 }]).rend, 50 / (2000 - 1000 * 14 / 30));
});

test("el control marca solo los meses con movimientos que se alejan más de medio punto", () => {
  const mes = (periodo, inicial, ingresos, final, fecha_fin) => ({ periodo, fecha_fin, ars: { inicial, ingresos, egresos: 0, final, rend: (final - ingresos) / inicial - 1 } });
  const anios = [{ anio: "2026", meses: [
    mes("2026-03", 1000, 0, 1010, "2026-03-31"),
    mes("2026-04", 1010, 1000, 2110, "2026-04-30"),   // aporte el 3 → se marca
    mes("2026-05", 2110, 1000, 3160, "2026-05-29"),   // aporte el 28 → casi igual, no se marca
  ] }];
  const marcados = controlDietz(anios, [{ fecha: "2026-04-03", monto: 1000 }, { fecha: "2026-05-28", monto: 1000 }]);
  assert.deepEqual(marcados.map((m) => m.periodo), ["2026-04"]);
  assert.equal(marcados[0].flujos[0].fecha, "2026-04-03");
});

test("con otro dólar cambia el rendimiento en dólares (y en pesos no)", () => {
  const ars = (inicial, ingresos, final) => ({ inicial, ingresos, egresos: 0, final, resultado: final - inicial - ingresos, rend: (final - ingresos) / inicial - 1 });
  const anios = [{ anio: "2026", totales: {}, meses: [
    { periodo: "2026-01", fecha_inicio: "2025-12-31", fecha_fin: "2026-01-30", ars: ars(1000, 0, 1100) },
    { periodo: "2026-02", fecha_fin: "2026-02-27", ars: ars(1100, 500, 1650) },
  ] }];
  const oficial = { "2025-12-31": 1000, "2026-01-30": 1050, "2026-02-27": 1100 };
  const mep = { "2025-12-31": 1200, "2026-01-30": 1200, "2026-02-27": 1380 }; // el MEP sube 15 % en el año; el oficial, 10 %
  const [a] = detalleEnDolar(anios, (f) => oficial[f]);
  const [b] = detalleEnDolar(anios, (f) => mep[f]);
  // Enero: la tenencia al empezar va al dólar del cierre anterior; la del cierre, al del cierre.
  cerca(a.meses[0].usd.rend, (1100 / 1050) / (1000 / 1000) - 1);
  cerca(b.meses[0].usd.rend, (1100 / 1200) / (1000 / 1200) - 1);
  // Febrero: el ingreso se pasa al dólar del cierre del mes, como la planilla.
  cerca(a.meses[1].usd.rend, (1650 / 1100 - 500 / 1100) / (1100 / 1050) - 1);
  assert.ok(Math.abs(a.totales.usd.rend - b.totales.usd.rend) > 0.01, "el año en dólares depende del dólar elegido");
  cerca(a.meses[1].ars.rend, b.meses[1].ars.rend);
  cerca(a.totales.usd.rend, (1 + a.meses[0].usd.rend) * (1 + a.meses[1].usd.rend) - 1);
});

test("vara compuesta (50 % bonos en dólares + 50 % S&P 500): va primera, el veredicto la usa, y la base 100 arranca en 100", async () => {
  const { base100Mercado } = await import("../js/ficha.js");
  const mercado = {
    fechas: ["2025-12-26", "2026-01-30", "2026-02-27"], mep: [1000, 1000, 1000], oficial: [1000, 1000, 1000],
    benchmarks: { inflacion: { ars: [100, 103, 106] }, plazo_fijo: { ars: [100, 102, 104] }, bonos_usd: { ars: [100, 104, 110] }, sp500: { ars: [100, 90, 120] }, nasdaq: { ars: [100, 95, 130] } },
  };
  const ficha = { dolar: "mep", fechas: ["2025-12-31", "2026-01-31", "2026-02-28"], cuota: { ARS: [100, 101, 112], USD: [100, 101, 112] } };
  const comp = comparacion(ficha, "USD", 0, 2, mercado, "mixto_usd");
  assert.equal(comp.filas[0].id, "mixto_usd");
  cerca(comp.filas[0].rend, 0.5 * 1.10 + 0.5 * 1.20 - 1); // comprado al empezar y quieto: 15 %
  assert.deepEqual(comp.filas.slice(1).map((x) => x.id), ["bonos_usd", "sp500", "plazo_fijo"]);
  const b = base100Mercado(ficha, "USD", 0, 2, mercado, ["sp500", "nasdaq", "mixto_usd"]);
  [100, 90, 120].forEach((v, k) => cerca(b.sp500[k], v));
  cerca(b.mixto_usd[1], 100 * (0.5 * 1.04 + 0.5 * 0.9));
  cerca(b.nasdaq[2], 130);
});

test("preguntas: qué movió el mes (estimado por clase) y qué sumó más en el año", async () => {
  const { motivosDelTramo, extremosDelAnio, pesosPorClase } = await import("../js/preguntas.js");
  const tenencias = [
    { nombre: "GGAL", clase: "acciones_arg", peso: 0.2, contrib: -0.02 },
    { nombre: "YPFD", clase: "acciones_arg", peso: 0.1, contrib: 0.01 },
    { nombre: "GD35", clase: "bonos_usd", peso: 0.5, contrib: 0.03 },
    { nombre: "FCI", clase: "liquidez", peso: 0.2, contrib: 0.005 },
  ];
  assert.deepEqual(pesosPorClase(tenencias).map((x) => x.clase), ["bonos_usd", "acciones_arg", "liquidez"]);
  const mercado = { fechas: ["2026-10-30", "2026-11-27"], benchmarks: { acciones_arg: { ars: [100, 88] }, bonos_usd: { ars: [100, 102] }, plazo_fijo: { ars: [100, 101.5] } } };
  const m = motivosDelTramo(tenencias, mercado, "2026-10-31", "2026-11-30");
  assert.equal(m[0].clase, "acciones_arg");           // lo que más restó: 30 % de la cartera en acciones que cayeron 12 %
  cerca(m[0].aporte, 0.3 * -0.12);
  assert.equal(m[m.length - 1].clase, "bonos_usd");   // lo que más sumó
  const e = extremosDelAnio(tenencias);
  assert.equal(e.mas.nombre, "GD35");
  assert.equal(e.menos.nombre, "GGAL");
});

test("financiamiento con cauciones: saldo vigente, tasa promedio ponderada y costo del año", async () => {
  const { resumenFinanciamiento } = await import("../js/financiamiento.js");
  const fin = { cauciones: [
    { inicio: "2026-03-02", vencimiento: "2026-03-16", plazo: 14, monto: 100, tna: 0.30 },
    { inicio: "2026-12-07", vencimiento: "2026-12-21", plazo: 14, monto: 300, tna: 0.25 },
    { inicio: "2026-12-14", vencimiento: "2026-12-28", plazo: 14, monto: 100, tna: 0.29 },
  ] };
  const r = resumenFinanciamiento(fin, "2026-12-18");
  assert.equal(r.saldo, 400);                         // las dos de diciembre siguen vigentes
  cerca(r.tna, (300 * 0.25 + 100 * 0.29) / 400);
  cerca(r.tnaAnio, (100 * 0.30 + 300 * 0.25 + 100 * 0.29) / 500);
  // marzo entero (14 días) + lo devengado hasta hoy de las dos vigentes (11 y 4 días)
  cerca(r.costo, (100 * 0.30 * 14 + 300 * 0.25 * 11 + 100 * 0.29 * 4) / 365);
  assert.equal(r.maximo, 400);                        // las dos de diciembre a la vez
  assert.equal(resumenFinanciamiento({ cauciones: [] }, "2026-12-18"), null);
});

test("cualquier dólar de la historia: la ficha al blue compara con el blue; la planilla, con el oficial; sin serie, MEP", () => {
  const mercado = {
    fechas: ["2025-12-26", "2026-01-30", "2026-02-27"],
    mep: [1000, 1050, 1100], oficial: [900, 950, 990], blue: [1200, 1260, 1380],
    benchmarks: { inflacion: { ars: [100, 103, 106] }, plazo_fijo: { ars: [100, 102, 104] }, sp500: { ars: [1000, 1000, 1100] } },
  };
  const ficha = { dolar: "blue", fechas: ["2025-12-31", "2026-01-31", "2026-02-28"], cuota: { ARS: [100, 104, 110], USD: [100, 101, 99] } };
  const blue = comparacion(ficha, "ARS", 0, 2, mercado);
  assert.equal(blue.dolar, "blue");
  cerca(blue.filas.find((x) => x.id === "dolar").rend, 1380 / 1200 - 1);
  cerca(comparacion(ficha, "USD", 0, 2, mercado).filas.find((x) => x.id === "plazo_fijo").rend, (104 / 1380) / (100 / 1200) - 1);
  assert.equal(comparacion({ ...ficha, dolar: "planilla" }, "ARS", 0, 2, mercado).dolar, "oficial");
  assert.equal(comparacion({ ...ficha, dolar: "cripto" }, "ARS", 0, 2, mercado).dolar, "mep");
});

test("primera fecha del detalle: el inicio del primer mes o, si no lo trae, el cierre del mes anterior", async () => {
  const { primeraFechaDelDetalle } = await import("../js/ficha.js");
  const anios = (inicio) => [{ anio: "2026", meses: [{ periodo: "2026-01" }] }, { anio: "2025", meses: [{ periodo: "2025-03", fecha_inicio: inicio }, { periodo: "2025-04" }] }];
  assert.equal(primeraFechaDelDetalle(anios("2025-03-07")), "2025-03-07");
  assert.equal(primeraFechaDelDetalle(anios(undefined)), "2025-02-28");
  assert.equal(primeraFechaDelDetalle([]), null);
});

test("el dólar del cliente: el elegido si hay serie para todo su período; si no, el del dato; si tampoco, MEP", async () => {
  const { dolarDe, elegirDolar, TIPOS_DOLAR } = await import("../js/dolar.js");
  assert.deepEqual(TIPOS_DOLAR, ["oficial", "mayorista", "mep", "ccl", "blue", "cripto", "tarjeta"]);
  const c = { id: "test-dolar", dolar_valuacion: "oficial" };
  assert.equal(dolarDe(c, ["mep", "oficial", "blue"]), "oficial");
  elegirDolar(c.id, "blue");
  assert.equal(dolarDe(c, ["mep", "oficial", "blue"]), "blue");
  elegirDolar(c.id, "cripto");                       // el cripto arranca en 2023: para una cuenta de 2021 no hay serie
  assert.equal(dolarDe(c, ["mep", "oficial", "blue"]), "oficial");
  assert.equal(dolarDe(c, ["mep"]), "mep");
  elegirDolar(c.id, null);
});

test("la ficha cortada al cierre del trimestre no muestra nada posterior y vuelve a sumar el año", async () => {
  const { fichaHasta } = await import("../js/ficha.js");
  const mes = (periodo, rend, ingresos = 0) => ({ periodo, ars: { inicial: 100, final: 100 * (1 + rend) + ingresos, ingresos, egresos: 0, resultado: 100 * rend, rend } });
  const anios = [{ anio: "2026", meses: [mes("2026-08", 0.01), mes("2026-09", 0.02, 50), mes("2026-10", -0.03)], totales: { ars: { rend: 9 } } }];
  const ficha = { fechas: ["2026-07-31", "2026-08-28", "2026-09-25", "2026-10-30"], cuota: { ARS: [100, 101, 103.02, 99.93], USD: null },
    valor: { ARS: 1, USD: null }, anios, avisos: [{ codigo: "salto", periodo: "2026-10" }], dietz: [] };
  const q3 = fichaHasta(ficha, "2026-09-30");
  assert.deepEqual(q3.fechas, ["2026-07-31", "2026-08-28", "2026-09-25"]);
  assert.equal(q3.anios[0].meses.length, 2);
  assert.ok(Math.abs(q3.anios[0].totales.ars.rend - (1.01 * 1.02 - 1)) < 1e-12);
  assert.equal(q3.anios[0].totales.ars.ingresos, 50);
  assert.equal(q3.valor.ARS, 152);
  assert.equal(q3.avisos.length, 0);
  assert.equal(fichaHasta(ficha, "2026-12-31"), ficha); // sin nada que cortar, la misma
});
