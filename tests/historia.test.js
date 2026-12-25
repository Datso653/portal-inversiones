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

test("cuota anclada a la planilla: en cada cierre vale lo mismo que la mensual y entre cierres sigue a la semanal", async () => {
  const { anclarCuota } = await import("../js/historia.js");
  const fechas = ["2026-01-02", "2026-01-09", "2026-01-16", "2026-01-30", "2026-02-06", "2026-02-27", "2026-03-06"];
  const semanal = [100, 101, 99, 102, 103, 104, 105];
  const cierres = ["2026-01-02", "2026-01-30", "2026-02-27"];   // el inicio y dos cierres de mes
  const mensual = [100, 101.5, 104.2];                           // la planilla (flujos a fin de mes): otro número
  const a = anclarCuota(fechas, semanal, cierres, mensual);
  const cerca = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} ≠ ${y}`);
  cerca(a[0], 100); cerca(a[3], 101.5); cerca(a[5], 104.2);       // los cierres, exactos
  assert.ok(a[2] < a[1]);                                        // la semana que bajó sigue bajando
  cerca(a[6] / a[5], 105 / 104);                                 // después del último cierre, la semanal tal cual
});

test("los períodos de una historia con planilla arrancan en un cierre de mes; el trimestre se compara con el del año anterior", async () => {
  const { rangoDe, rendimientosDelTrimestre } = await import("../js/historia.js");
  const fechas = ["2025-03-28", "2025-06-27", "2025-09-26", "2025-11-28", "2025-12-12", "2025-12-30", "2026-03-27", "2026-06-26", "2026-09-25", "2026-11-27", "2026-12-18"];
  const cuota = [100, 102, 104, 105, 104, 106, 108, 110, 109, 112, 113];
  const h = { fechas, cuota: { USD: cuota }, cierres: ["2025-03-28", "2025-06-27", "2025-09-26", "2025-11-28", "2025-12-30", "2026-03-27", "2026-06-26", "2026-09-25", "2026-11-27", "2026-12-18"] };
  assert.deepEqual(rangoDe(h, "anio12"), [3, 10]);               // desde el cierre de noviembre, como la ficha
  assert.deepEqual(rangoDe({ ...h, cierres: null }, "anio12"), [4, 10]); // sin planilla: la semana del 18-dic (12-dic acá)
  assert.deepEqual(rangoDe(h, "ytd"), [5, 10]);
  const r = rendimientosDelTrimestre(h, { anio: 2026, q: 3 }, "USD");
  assert.ok(Math.abs(r.trim - (109 / 110 - 1)) < 1e-12);
  assert.ok(Math.abs(r.previo - (104 / 102 - 1)) < 1e-12);      // tercer trimestre de 2025
  assert.equal(rendimientosDelTrimestre(h, { anio: 2025, q: 2 }, "USD").previo, null); // en 2024 la cuenta no existía
});
