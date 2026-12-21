import test from "node:test";
import assert from "node:assert/strict";
import { clasificar, archivoEstandar, revisarSeleccion, hayUnSoloExcel, claveDeNombre } from "../js/importar/archivos.js";

const archivo = (name, size = 100) => ({ name, size });

test("el nombre dice qué archivo del formato es", () => {
  assert.equal(archivoEstandar("movimientos.csv"), "movimientos");
  assert.equal(archivoEstandar("Movimientos 2026.CSV"), "movimientos");
  assert.equal(archivoEstandar("tenencias.csv"), "tenencias_iniciales");
  assert.equal(archivoEstandar("tenencias_iniciales_c03.csv"), "tenencias_iniciales");
  assert.equal(archivoEstandar("mep-2026.csv"), "mep");
  assert.equal(archivoEstandar("precios_cierre.csv"), "precios");
  assert.equal(archivoEstandar("ventas.csv"), null);
  assert.equal(claveDeNombre("C:\\carpeta\\Posición Inicial.csv"), "posicion_inicial");
});

test("clasificar por extensión", () => {
  assert.deepEqual(clasificar("estado_de_cuenta.XLSX"), { tipo: "excel" });
  assert.deepEqual(clasificar("formato_estandar.zip"), { tipo: "zip" });
  assert.deepEqual(clasificar("perfiles_limites.json"), { tipo: "limites" });
  assert.deepEqual(clasificar("clientes.csv"), { tipo: "estandar", archivo: "clientes" });
  assert.equal(clasificar("foto.png").tipo, "desconocido");
  assert.equal(clasificar("ventas.csv").tipo, "desconocido");
});

test("revisión previa: repetidos, mezcla y tamaño", () => {
  assert.deepEqual(revisarSeleccion([archivo("clientes.csv"), archivo("movimientos.csv")]), []);
  assert.equal(revisarSeleccion([archivo("clientes.csv"), archivo("Clientes 2.csv")])[0].clave, "importar.err_repetido");
  assert.equal(revisarSeleccion([archivo("a.xlsx"), archivo("movimientos.csv")])[0].clave, "importar.err_mezcla");
  assert.equal(revisarSeleccion([archivo("enorme.xlsx", 99 * 1024 * 1024)])[0].clave, "importar.err_grande");
  assert.equal(hayUnSoloExcel([archivo("a.xlsx")]), true);
  assert.equal(hayUnSoloExcel([archivo("a.xlsx"), archivo("b.xlsx")]), false);
});
