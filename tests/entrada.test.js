// La entrada con el logo y el lugar de la tarjeta del tutorial.
import test from "node:test";
import assert from "node:assert/strict";
import { aterrizaje, correspondeEntrada } from "../js/entrada.js";
import { lugarTarjeta } from "../js/tutorial.js";

const base = { simple: true, pedido: null, quieta: false, automatizado: false, yaVista: false };

test("la entrada va una vez por visita, solo con acceso simple y si no pidieron menos movimiento", () => {
  assert.equal(correspondeEntrada(base), true);
  assert.equal(correspondeEntrada({ ...base, simple: false, pedido: "force" }), false);
  assert.equal(correspondeEntrada({ ...base, quieta: true, pedido: "force" }), false);
  assert.equal(correspondeEntrada({ ...base, yaVista: true }), false);
  assert.equal(correspondeEntrada({ ...base, pedido: "skip" }), false);
  assert.equal(correspondeEntrada({ ...base, automatizado: true }), false);
  assert.equal(correspondeEntrada({ ...base, automatizado: true, yaVista: true, pedido: "force" }), true);
});

test("el logo cae sobre su lugar: misma esquina y misma altura", () => {
  assert.deepEqual(aterrizaje({ left: 400, top: 300, height: 200 }, { left: 20, top: 10, height: 40 }), { x: -380, y: -290, escala: 0.2 });
  assert.equal(aterrizaje({ left: 0, top: 0, height: 0 }, { left: 0, top: 0, height: 10 }), null);
});

test("la tarjeta del tutorial va abajo, arriba o al pie, y nunca se sale de la ventana", () => {
  const ventana = { ancho: 390, alto: 800 };
  const tarjeta = { ancho: 358, alto: 200 };
  assert.deepEqual(lugarTarjeta({ left: 20, top: 100, bottom: 200 }, tarjeta, ventana), { izquierda: 16, arriba: 216 });
  assert.deepEqual(lugarTarjeta({ left: 20, top: 500, bottom: 760 }, tarjeta, ventana), { izquierda: 16, arriba: 284 });
  assert.deepEqual(lugarTarjeta({ left: 20, top: 60, bottom: 1500 }, tarjeta, ventana), { izquierda: 16, arriba: 584 });
});
