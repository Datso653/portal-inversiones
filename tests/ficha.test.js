// La ficha tipo fondo: grilla año × mes, valores de la cuotaparte, calculadora y la planilla subida.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  agruparRevision, calculadora, comparacion, fichaDePlanilla, nombreDePlanilla, fichaDePortal, finDeMes, grillaAnual, montosFuera, movimientosDelAnio, valoresCuota,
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
