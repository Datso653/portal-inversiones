// El enlace propio de cada cliente: firma, vencimiento, reemplazo y baja.
import test from "node:test";
import assert from "node:assert/strict";
import { crearToken, crearTokenCliente, leerToken, leerTokenCliente, vencimiento } from "../js/enlaces.js";
import { anularEnlace, enlaceDe, estadoEnlace, fueAnulado, nuevoEnlace } from "../js/enlaces-clientes.js";
import { parsearHash } from "../js/ruteo.js";

const HOY = new Date("2026-12-26T12:00:00Z");

test("el enlace del cliente se lee; alterado, vencido o de otro tipo, no", async () => {
  const token = await crearTokenCliente("c02", 1, vencimiento(HOY, 90));
  assert.deepEqual(await leerTokenCliente(token, HOY), { ok: true, cliente: "c02", n: 1, vence: "2027-03-26" });
  assert.equal((await leerTokenCliente(token.replace("c02", "c03"), HOY)).motivo, "alterado");
  assert.equal((await leerTokenCliente(token.replace("-1-", "-2-"), HOY)).motivo, "alterado");
  assert.equal((await leerTokenCliente(token, new Date("2027-03-27T12:00:00Z"))).motivo, "vencido");
  assert.equal((await leerTokenCliente(await crearToken("c02", "2026q4"), HOY)).motivo, "alterado");
  assert.equal((await leerToken(token, HOY)).motivo, "alterado");
});

test("hacer uno nuevo o anular deja sin efecto el anterior, y solo el de ese cliente", () => {
  assert.equal(estadoEnlace("c05", HOY), "sin");
  assert.equal(nuevoEnlace("c05", 30, HOY).n, 1);
  nuevoEnlace("c06", 30, HOY);
  assert.equal(estadoEnlace("c05", HOY), "vigente");
  assert.equal(fueAnulado("c05", 1), false);
  assert.equal(nuevoEnlace("c05", 30, HOY).n, 2);
  assert.equal(fueAnulado("c05", 1), true);
  assert.equal(fueAnulado("c05", 2), false);
  anularEnlace("c05");
  assert.equal(fueAnulado("c05", 2), true);
  assert.equal(estadoEnlace("c05", HOY), "anulado");
  assert.equal(estadoEnlace("c06", HOY), "vigente");
  assert.equal(estadoEnlace("c06", new Date("2027-06-01T00:00:00Z")), "vencido");
  assert.equal(enlaceDe("c06").venceIso, "2027-01-25");
});

test("las direcciones no se pisan: enlace de cliente, de trimestre, cliente y cuenta", () => {
  assert.deepEqual(parsearHash("#c-c02-1-20270326-ab"), { vista: "enlace", tipo: "cliente", id: "c02-1-20270326-ab" });
  assert.deepEqual(parsearHash("#t-abc"), { vista: "enlace", id: "abc" });
  assert.deepEqual(parsearHash("#cliente-c02"), { vista: "cliente", id: "c02" });
  assert.equal(parsearHash("#cuenta").vista, "cuenta");
  assert.equal(parsearHash("#enlaces").vista, "enlaces");
});
