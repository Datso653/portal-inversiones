// Fondos que trae una marca local para comparar: grilla semanal y moneda.
import test from "node:test";
import assert from "node:assert/strict";
import { fondosEnLaHistoria } from "../js/datos.js";
import { base100Mercado } from "../js/ficha.js";

const historia = () => ({ fechas: ["2026-01-02", "2026-01-09", "2026-01-16", "2026-01-23", "2026-01-30"], mep: [1000, 1000, 1100, 1100, 1200], benchmarks: {} });

test("cada semana toma el último cierre del fondo; antes del primero y mucho después del último, nada", () => {
  const json = { historia: historia() };
  fondosEnLaHistoria(json, [
    { id: "f_usd", nombre: "Fondo D", moneda: "USD", fechas: ["2026-01-05", "2026-01-08", "2026-01-15"], vcp: [10, 10.1, 10.2] },
    { id: "f_ars", nombre: "Fondo P", moneda: "ARS", fechas: ["2026-01-02", "2026-01-30"], vcp: [100, 110] },
    { id: "roto", nombre: "Mal", moneda: "ARS", fechas: ["2026-01-02"], vcp: [] },
  ]);
  assert.deepEqual(json.fondos_marca, ["f_usd", "f_ars"]);
  assert.deepEqual(json.historia.benchmarks.f_usd.usd, [null, 10.1, 10.2, null, null]);
  assert.deepEqual(json.historia.benchmarks.f_ars.ars, [100, 100, null, null, 110]);
  assert.equal(json.historia.benchmarks.f_usd.es, "Fondo D");
});

test("un fondo en dólares va tal cual en dólares y en pesos se pasa con el dólar de la ficha", () => {
  const json = { historia: historia() };
  fondosEnLaHistoria(json, [{ id: "f_usd", nombre: "Fondo D", moneda: "USD", fechas: ["2026-01-02"], vcp: [10] }]);
  // Mismo valor en dólares toda la tira; el dólar sube 20 %.
  json.historia.benchmarks.f_usd.usd = [10, 10, 10, 10, 10];
  const ficha = { fechas: ["2026-01-02", "2026-01-30"], dolar: "mep" };
  assert.deepEqual(base100Mercado(ficha, "USD", 0, 1, json.historia, ["f_usd"]).f_usd, [100, 100]);
  assert.deepEqual(base100Mercado(ficha, "ARS", 0, 1, json.historia, ["f_usd"]).f_usd, [100, 120]);
});
