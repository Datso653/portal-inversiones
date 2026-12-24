// Control de errores: la cuota calculada en el navegador tiene que ser la del dato, y reclasificar la corrige.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  encadenar, aplicarReclasificaciones, avisosDe, conClaves, movimientosDeSeries, semanaDe, instrumentosDelPeriodo, esExterno,
} from "../js/movimientos.js";

const datos = JSON.parse(readFileSync(new URL("../datos.json", import.meta.url), "utf8"));
const cerca = (a, b, tolerancia) => Math.abs(a / b - 1) < tolerancia;

test("sin reclasificar, la cuota propia es la del dato (todos los clientes, todas las monedas)", () => {
  for (const c of datos.clientes) {
    const h = c.historia;
    const juegos = [["ars", ""], ["usd", ""]];
    if (h.cuota_usd_oficial) juegos.push(["usd", "_oficial"]);
    for (const [moneda, sufijo] of juegos) {
      const cuota = encadenar(h[`valor_${moneda}${sufijo}`], h[`aportes_${moneda}${sufijo}`], h[`retiros_${moneda}${sufijo}`]);
      const dato = h[`cuota_${moneda}${sufijo}`];
      const peor = Math.max(...cuota.map((v, i) => Math.abs(v / dato[i] - 1)));
      assert.ok(peor < 2e-3, `${c.id} ${moneda}${sufijo}: se aparta ${peor}`);
    }
  }
});

test("si el dato trae el detalle, sus aportes y retiros suman los de cada semana", () => {
  const { fechas } = datos.historia;
  for (const c of datos.clientes) {
    const movs = c.historia.movimientos || c.movimientos || [];
    if (!movs.some((m) => m.monto_ars !== undefined)) continue;
    const h = c.historia;
    const propias = fechas.slice(h.desde_indice, h.desde_indice + h.valor_ars.length);
    const neto = propias.map(() => 0);
    movs.filter((m) => esExterno(m.tipo)).forEach((m) => {
      neto[semanaDe(propias, m.fecha)] += (m.tipo === "retiro" ? -1 : 1) * Math.abs(m.monto_ars);
    });
    neto.forEach((v, i) => assert.ok(Math.abs(v - (h.aportes_ars[i] - h.retiros_ars[i])) <= 5, `${c.id} ${propias[i]}: ${v}`));
  }
});

// Cuenta de juguete: en la segunda semana un resultado de futuros (−30) entró como aporte.
const fechas = ["2026-01-02", "2026-01-09", "2026-01-16"];
const historia = {
  fechas, tc: [1000, 1000, 1000],
  valor: { ARS: [1000, 970, 980], USD: [1, 0.97, 0.98] },
  aportes: { ARS: [1000, 30, 0], USD: [1, 0.03, 0] },
  retiros: { ARS: [0, 0, 0], USD: [0, 0, 0] },
};
historia.cuota = { ARS: encadenar(historia.valor.ARS, historia.aportes.ARS, historia.retiros.ARS) };
historia.cuota.USD = encadenar(historia.valor.USD, historia.aportes.USD, historia.retiros.USD);
const movs = conClaves([
  { fecha: "2026-01-09", tipo: "aporte", instrumento: "soja", monto_ars: 30, clasificacion_original: "resultado_futuros" },
]);

test("reclasificar un aporte mal cargado cambia el rendimiento; deshacer lo devuelve", () => {
  assert.ok(cerca(historia.cuota.ARS[1], 94, 1e-9));
  const nueva = aplicarReclasificaciones(historia, movs, { [movs[0].clave]: "resultado_futuros" });
  assert.ok(cerca(nueva.cuota.ARS[1], 97, 1e-9));
  assert.ok(cerca(nueva.cuota.USD[1], 97, 1e-9));
  assert.equal(nueva.aportes.ARS[1], 0);
  assert.equal(aplicarReclasificaciones(historia, movs, {}), historia);
  assert.equal(aplicarReclasificaciones(historia, movs, { [movs[0].clave]: "aporte" }), historia);
});

test("entre tipos que no son de afuera, la cuota queda igual", () => {
  const otros = conClaves([{ fecha: "2026-01-09", tipo: "compra", monto_ars: -10 }]);
  assert.equal(aplicarReclasificaciones(historia, otros, { [otros[0].clave]: "venta" }), historia);
});

test("la semana de un movimiento es el primer viernes que no es anterior", () => {
  assert.equal(semanaDe(fechas, "2026-01-05"), 1);
  assert.equal(semanaDe(fechas, "2026-01-09"), 1);
  assert.equal(semanaDe(fechas, "2025-12-30"), 0);
  assert.equal(semanaDe(fechas, "2027-01-01"), 2);
});

test("avisos: salto semanal, mala clasificación y futuros", () => {
  const h = { fechas, cuota: { USD: [100, 90, 91] } };
  const tipos = avisosDe({ h, movs, tieneFuturos: false }, 0, 2).map((a) => a.tipo);
  assert.deepEqual(tipos, ["semana", "clasificacion"]);
  const conFuturos = avisosDe({ h, movs: [], instrumentos: [{ instrumento: "fut_soja", nombre: "Soja", desde: "2026-01-02" }] }, 0, 2);
  assert.ok(conFuturos.some((a) => a.tipo === "futuros"));
});

test("claves estables y movimientos armados desde las series", () => {
  const dos = conClaves([{ fecha: "2026-01-09", tipo: "aporte", monto_ars: 1 }, { fecha: "2026-01-09", tipo: "aporte", monto_ars: 1 }]);
  assert.notEqual(dos[0].clave, dos[1].clave);
  assert.deepEqual(movimientosDeSeries(fechas, [10, 0, 0], [0, 5, 0]).map((m) => [m.tipo, m.monto_ars]), [["aporte", 10], ["retiro", -5]]);
  assert.equal(instrumentosDelPeriodo([{ desde: "2025-01-01", hasta: "2025-06-01" }, { desde: "2026-01-09" }], fechas[0], fechas[2]).length, 1);
});
