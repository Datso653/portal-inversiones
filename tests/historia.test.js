// Cuentas de la foto simple y firma del enlace del trimestre.
import test from "node:test";
import assert from "node:assert/strict";
import { flujos, mayorCaida, rangoPredefinido, resumenPeriodo, alinear, trimestresCerrados, rangoTrimestre, idTrimestre } from "../js/historia.js";
import { crearToken, leerToken, vencimiento } from "../js/enlaces.js";

const fechas = ["2025-12-26", "2026-01-30", "2026-02-27", "2026-03-27", "2026-04-24"];
const cuota = [100, 110, 99, 104.5, 121];
const h = {
  fechas,
  valor: { USD: [1000, 1600, 1440, 1320, 1528] },
  cuota: { USD: cuota },
  aportes: { USD: [1000, 500, 0, 0, 0] },
  retiros: { USD: [0, 0, 0, 200, 0] },
};

test("desde el inicio, la ganancia descuenta también el primer depósito", () => {
  const f = flujos(h, "USD", 0, 4);
  assert.deepEqual([f.ingresado, f.retirado, f.ganancia], [1500, 200, 228]);
});

test("en un tramo, se parte del valor inicial y los flujos de esa semana no cuentan de nuevo", () => {
  const f = flujos(h, "USD", 1, 4);
  assert.deepEqual([f.ingresado, f.retirado, f.ganancia], [0, 200, 128]);
});

test("mayor caída de pico a valle y mejor y peor mes", () => {
  const caida = mayorCaida(cuota, 0, 4);
  assert.equal(caida.pico, 1);
  assert.equal(caida.valle, 2);
  assert.ok(Math.abs(caida.valor + 0.1) < 1e-9);
  const r = resumenPeriodo(h, "USD", 0, 4);
  assert.ok(Math.abs(r.rend - 0.21) < 1e-9);
  assert.equal(r.peor.fecha, "2026-02-27");
  assert.equal(r.mejor.fecha, "2026-04-24");
});

test("períodos predefinidos y trimestres", () => {
  assert.deepEqual(rangoPredefinido(fechas, "ytd"), [0, 4]);
  assert.deepEqual(rangoPredefinido(fechas, "trim"), [0, 4]);
  assert.deepEqual(rangoPredefinido([...fechas, "2026-05-29"], "trim"), [2, 5]);
  assert.deepEqual(rangoPredefinido(fechas, "inicio", 2), [0, 2]);
  const ultimoCerrado = trimestresCerrados(["2025-06-06", "2026-12-18"])[0];
  assert.equal(idTrimestre(ultimoCerrado), "2026q4");
  assert.deepEqual(rangoTrimestre(fechas, { anio: 2026, q: 1 }), [0, 3]);
  assert.equal(rangoTrimestre(fechas, { anio: 2025, q: 3 }), null);
});

test("una serie que no cubre el comienzo no se compara", () => {
  assert.equal(alinear(["2025-01-03", "2025-01-10"], ["2025-06-01"], [1]), null);
  assert.deepEqual(alinear(["2025-01-03", "2025-01-10"], ["2025-01-02", "2025-01-09"], [1, 2]), [1, 2]);
});

test("el enlace válido se lee; alterado o vencido, no", async () => {
  const hoy = new Date("2026-12-24T12:00:00Z");
  const token = await crearToken("c02", "2026q4", vencimiento(hoy));
  assert.deepEqual(await leerToken(token, hoy), { ok: true, cliente: "c02", trimestre: "2026q4", vence: "2027-01-23" });
  assert.equal((await leerToken(token.replace("c02", "c03"), hoy)).motivo, "alterado");
  assert.equal((await leerToken(token.slice(0, -1), hoy)).motivo, "alterado");
  assert.equal((await leerToken(token, new Date("2027-02-01T00:00:00Z"))).motivo, "vencido");
});
