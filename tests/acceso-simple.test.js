// Acceso simple (marca con portada.simple): a dónde entra el cliente, qué dólares ve y el tramo en plata.
import test from "node:test";
import assert from "node:assert/strict";
import { inicioDe } from "../js/roles.js";
import { dolarDe, dolarDelAsesor, dolaresParaCliente, elegirDolar, elegirDolarCliente, usarVistaCliente } from "../js/dolar.js";
import { patrimonioEntre, tramoEnPlata } from "../js/ficha.js";

test("con acceso simple el cliente entra directo a su ficha; el asesor, a su panel", () => {
  const cliente = { rol: "cliente", clientes: ["c01"] };
  assert.equal(inicioDe(cliente, true), "ficha-c01");
  assert.equal(inicioDe(cliente, false), "resumen-c01");
  assert.equal(inicioDe({ rol: "admin", clientes: [] }, true), "panel");
});

test("el cliente ve el dólar de su asesor, el oficial y el MEP, sin repetir y solo los que tienen serie", () => {
  assert.deepEqual(dolaresParaCliente("ccl", ["oficial", "mep", "ccl"]), ["ccl", "oficial", "mep"]);
  assert.deepEqual(dolaresParaCliente("mep", ["oficial", "mep"]), ["mep", "oficial"]);
  assert.deepEqual(dolaresParaCliente("blue", ["mep", "blue"]), ["blue", "mep"]);
});

test("lo que elige el cliente vale solo en su vista y no pisa lo que eligió el asesor", () => {
  const c = { id: "t-dolar", dolar_valuacion: "mep" };
  const disponibles = ["oficial", "mep", "ccl"];
  elegirDolar(c.id, "ccl");
  elegirDolarCliente(c.id, "oficial");
  try {
    usarVistaCliente(true);
    assert.equal(dolarDe(c, disponibles), "oficial");
    assert.equal(dolarDelAsesor(c, disponibles), "ccl");
    usarVistaCliente(false);
    assert.equal(dolarDe(c, disponibles), "ccl");
    // Si lo que eligió el cliente ya no tiene serie, vuelve al del asesor.
    usarVistaCliente(true);
    assert.equal(dolarDe(c, ["mep", "ccl"]), "ccl");
  } finally {
    usarVistaCliente(false);
    elegirDolar(c.id, null);
    elegirDolarCliente(c.id, null);
  }
});

test("el tramo en plata: tenías, pusiste, sacaste, ganaste y tenés", () => {
  const mes = (ingresos, egresos) => ({ ars: { ingresos, egresos }, usd: null });
  const ficha = {
    fechas: ["2025-12-31", "2026-01-31", "2026-02-28", "2026-03-31"],
    tenencia: { ARS: [1000, 1100, 1500, 1450], USD: null },
    anios: [{ anio: "2026", meses: [mes(0, 0), mes(300, 0), mes(0, 100)] }, { anio: "2025", meses: [] }],
  };
  assert.deepEqual(tramoEnPlata(ficha, "ARS", 0, 3), { tenias: 1000, pusiste: 300, sacaste: 100, ganancia: 250, hoy: 1450 });
  assert.deepEqual(tramoEnPlata(ficha, "ARS", 1, 2), { tenias: 1100, pusiste: 300, sacaste: 0, ganancia: 100, hoy: 1500 });
  assert.equal(tramoEnPlata(ficha, "USD", 0, 3), null);  // sin tenencia en dólares
  assert.equal(tramoEnPlata(ficha, "ARS", 2, 2), null);  // tramo vacío
  assert.equal(tramoEnPlata({ ...ficha, anios: [] }, "ARS", 0, 3), null); // sin movimientos por mes
});

test("el patrimonio entre dos fechas marca las semanas con aportes y retiros", () => {
  const hc = {
    fechas: ["2026-01-02", "2026-01-09", "2026-01-16", "2026-01-23"],
    valor: { ARS: [100, 150, 140, 145], USD: null },
    aportes: { ARS: [100, 50, 0, 10] }, retiros: { ARS: [0, 0, 20, 30] },
  };
  const p = patrimonioEntre(hc, "ARS", "2026-01-02", "2026-01-23");
  assert.deepEqual(p.valores, [100, 150, 140, 145]);
  // La primera semana es el punto de partida: no se marca.
  assert.deepEqual(p.marcas, [
    { i: 1, tipo: "aporte", aporte: 50, retiro: 0 },
    { i: 2, tipo: "retiro", aporte: 0, retiro: 20 },
    { i: 3, tipo: "retiro", aporte: 10, retiro: 30 },
  ]);
  assert.deepEqual(patrimonioEntre(hc, "ARS", "2026-01-09", "2026-01-16").fechas, ["2026-01-09", "2026-01-16"]);
  assert.equal(patrimonioEntre(hc, "USD", "2026-01-02", "2026-01-23"), null);
  assert.equal(patrimonioEntre(hc, "ARS", "2026-01-09", "2026-01-09"), null);
});
