import test from "node:test";
import assert from "node:assert/strict";
import { alertasLibro, especieMayor, pesoEnCaja } from "../js/alertas-libro.js";
import { registrarAcceso, listarAccesos, ultimoAccesoPorEnlace, VENTANA_MS } from "../js/accesos.js";
import { envioDe, fijarEnvio, proximoEnvio } from "../js/envios-programados.js";

const ten = (id, clase, peso) => ({ id, clase, peso, nombre: id });
const cliente = (id, tenencias) => ({ id, tenencias });

test("concentración: los fondos, los FCI y la caja no cuentan como una especie", () => {
  const c = cliente("a", [ten("fondo_usd", "bonos_usd", 0.8), ten("fci_usd", "liquidez", 0.1), ten("gd35", "bonos_usd", 0.1)]);
  assert.equal(especieMayor(c).id, "gd35");
  assert.equal(pesoEnCaja(c), 0.1);
});

test("los bordes: cobro a 7 días entra, 8 no; 10 % de caja entra; 25 % justo no es concentración", () => {
  const cartera = (id, caja, especie) => cliente(id, [ten("usd_mep", "liquidez", caja), ten("ggal", "acciones_arg", especie)]);
  const lista = [cartera("justo", 0.1, 0.25), cartera("pasado", 0.09, 0.2501)];
  const cobros = { justo: { dias: 7 }, pasado: { dias: 8 } };
  const r = alertasLibro(lista, (c) => cobros[c.id]);
  assert.deepEqual(r.cobran.map((x) => x.cliente.id), ["justo"]);
  assert.deepEqual(r.caja.map((x) => x.cliente.id), ["justo"]);
  assert.deepEqual(r.concentracion.map((x) => x.cliente.id), ["pasado"]);
});

test("accesos: no repite dentro de la ventana y sí después", () => {
  const a = { quien: "Ana", rol: "admin", cliente: "c01", via: "portal" };
  assert.equal(registrarAcceso(a, 1000), true);
  assert.equal(registrarAcceso(a, 1000 + VENTANA_MS - 1), false);
  assert.equal(registrarAcceso(a, 1000 + VENTANA_MS), true);
  assert.equal(registrarAcceso({ ...a, via: "enlace" }, 1001), true);
  assert.equal(listarAccesos().length, 3);
  assert.equal(ultimoAccesoPorEnlace("c01").ms, 1001);
  assert.equal(ultimoAccesoPorEnlace("c02"), null);
});

test("envío mensual: sale el día elegido del mes que sigue al que informa", () => {
  const m = { frecuencia: "mensual", dia: 5 };
  assert.deepEqual(proximoEnvio(m, "2026-12-18"), { fecha: "2027-01-05", anio: 2026, mes: 12 });
  assert.deepEqual(proximoEnvio(m, "2026-12-05"), { fecha: "2026-12-05", anio: 2026, mes: 11 });
});

test("envío trimestral: solo enero, abril, julio y octubre, también cruzando el año", () => {
  const q = { frecuencia: "trimestral", dia: 10 };
  assert.deepEqual(proximoEnvio(q, "2026-12-18"), { fecha: "2027-01-10", anio: 2026, q: 4 });
  assert.deepEqual(proximoEnvio(q, "2027-01-11"), { fecha: "2027-04-10", anio: 2027, q: 1 });
  assert.deepEqual(proximoEnvio(q, "2026-10-01"), { fecha: "2026-10-10", anio: 2026, q: 3 });
  assert.equal(proximoEnvio({ frecuencia: "no", dia: 5 }, "2026-12-18"), null);
});

test("el día se acota a 1–28 para que exista en todos los meses", () => {
  assert.equal(envioDe("c01").frecuencia, "no");
  assert.equal(fijarEnvio("c01", { dia: 31 }).dia, 28);
  assert.equal(fijarEnvio("c01", { dia: 0 }).dia, 5);
});
