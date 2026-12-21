// Cobros del año, próximo cobro y datos impositivos, con un cliente de prueba (no se toca datos.json).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { instalarDatos, obtenerEventos, obtenerImpositivo, idxDeFechaCercana, obtenerCliente, obtenerMep, registrarCarteraImportada, obtenerCarterasImportadas, quitarCarteraImportada } from "../js/datos.js";
import { cobrosDelAnio, montoEvento, proximoCobro } from "../js/calculos-cobros.js";
import { nombreDeRenta } from "../js/vistas/resumen-contador.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
const datos = JSON.parse(readFileSync(join(AQUI, "..", "datos.json"), "utf8"));
instalarDatos(structuredClone(datos));

const evento = (fecha, tipo, instrumento, moneda_origen, monto_origen, monto_ars) =>
  ({ fecha, tipo, instrumento, nombre: instrumento.toUpperCase(), moneda_origen, monto_origen, monto_ars, origen: "simulado" });

/** El cliente c02 con cobros inventados para la prueba. */
const conCobros = (extra = []) => ({
  ...obtenerCliente("c02"),
  eventos: [
    evento("2026-01-09", "cupon", "gd35", "USD", 100, 150000),
    evento("2026-03-15", "cupon", "on_usd", "USD", 40, 60000),
    evento("2026-04-30", "dividendo", "spy", "ARS", 2000, 2000),
    evento("2026-06-20", "amortizacion", "lecap", "ARS", 5000, 5000),
    evento("2025-12-29", "cupon", "gd35", "USD", 999, 999),
    ...extra,
  ],
});

test("sin los campos nuevos, las funciones devuelven vacío y no fallan", () => {
  const { eventos, impositivo, ...c } = obtenerCliente("c01"); // un cliente de antes de que existieran los campos
  assert.deepEqual(obtenerEventos(c), []);
  const imp = obtenerImpositivo(c);
  assert.equal(imp.anio, null);
  assert.deepEqual([imp.tenencias, imp.rentas, imp.resultados_venta, imp.resultados_futuros], [[], [], [], []]);
  assert.deepEqual(obtenerEventos(null), []);
  assert.deepEqual(cobrosDelAnio(c, "ARS").lista, []);
});

test("cobros del año: solo los de 2026 hasta la fecha de los datos, con su total por tipo", () => {
  const { lista, totales, total } = cobrosDelAnio(conCobros(), "ARS");
  assert.equal(lista.length, 4, "el cobro de 2025 no entra");
  assert.equal(lista[0].fecha, "2026-06-20", "del más nuevo al más viejo");
  assert.deepEqual(totales, { cupon: 210000, amortizacion: 5000, dividendo: 2000 });
  assert.equal(total, 217000);
});

test("en dólares, lo que ya salió en dólares no se reconvierte", () => {
  const c = conCobros();
  const { totales } = cobrosDelAnio(c, "USD");
  assert.equal(totales.cupon, 140, "100 + 40 US$ exactos");
  const mep = obtenerMep()[idxDeFechaCercana("2026-04-30")];
  assert.ok(Math.abs(totales.dividendo - 2000 / mep) < 1e-9, "lo que salió en pesos se pasa al MEP de la fecha");
  assert.equal(montoEvento(c.eventos[0], "ARS"), 150000);
});

test("fecha entre dos viernes: se usa el viernes anterior", () => {
  assert.equal(datos.fechas[idxDeFechaCercana("2026-01-10")], "2026-01-09");
  assert.equal(idxDeFechaCercana("2020-01-01"), 0);
  assert.equal(idxDeFechaCercana("2030-01-01"), datos.fechas.length - 1);
});

test("próximo cobro: el primer cobro futuro de los datos; si no hay, el estimado por el catálogo de bonos", () => {
  const futuro = proximoCobro(conCobros([evento("2027-01-09", "cupon", "gd35", "USD", 50, 80000), evento("2027-07-09", "cupon", "gd35", "USD", 50, 80000)]), "USD");
  assert.deepEqual([futuro.fecha, futuro.monto, futuro.estimado], ["2027-01-09", 50, false]);
  const estimado = proximoCobro(obtenerCliente("c02"), "ARS");
  assert.equal(estimado.estimado, true);
  assert.ok(estimado.fecha > datos.meta.asof && estimado.dias >= 0);
  assert.equal(proximoCobro({ ...obtenerCliente("c01"), tenencias: [] }, "ARS"), null);
});

test("datos impositivos: se respeta lo que llega y se completa lo que falta", () => {
  const imp = obtenerImpositivo({ impositivo: { anio: 2026, fecha_valuacion: "2026-12-18", aviso_es: "a", aviso_en: "b", rentas: [{ tipo: "dividendos_exterior", instrumento: "spy", nombre: "SPY", monto_ars: 10 }], totales: { rentas_ars: 10 } } });
  assert.equal(imp.anio, 2026);
  assert.equal(imp.rentas.length, 1);
  assert.deepEqual(imp.tenencias, []);
  assert.equal(imp.totales.rentas_ars, 10);
});

test("nombres legibles de los tipos de renta, sin decir exento ni gravado", () => {
  for (const tipo of ["intereses_titulos_publicos", "intereses_obligaciones_negociables", "dividendos_exterior", "dividendos_locales", "rendimientos_fci"]) {
    const nombre = nombreDeRenta(tipo);
    assert.doesNotMatch(nombre, /_|exent|gravad/i, tipo);
  }
  assert.equal(nombreDeRenta("renta_rara_nueva"), "Renta rara nueva");
});

test("carteras importadas: se registran con un id válido para la ruta y no tocan la lista de clientes", () => {
  const antes = datos.clientes.length;
  const c = registrarCarteraImportada({ ...obtenerCliente("c03"), id: "c03" }, "ejemplo.xlsx");
  assert.match(c.id, /^imp\d+$/);
  assert.equal(c.importada, true);
  assert.equal(obtenerCliente(c.id).id_origen, "c03");
  assert.equal(obtenerCarterasImportadas().length, 1);
  assert.equal(datos.clientes.length, antes);
  quitarCarteraImportada(c.id);
  assert.equal(obtenerCliente(c.id), null);
});
