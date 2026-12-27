// Los diccionarios de la interfaz: mismas claves en español e inglés, y que todo texto pedido en el código exista.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ES } from "../js/textos/es.js";
import { EN } from "../js/textos/en.js";
import { PORTADA_ES, PORTADA_EN } from "../js/textos/portada.js";
import { PWA_ES, PWA_EN } from "../js/textos/pwa.js";
import { IMPORTAR_ES, IMPORTAR_EN } from "../js/textos/importar.js";
import { CUENTA_ES, CUENTA_EN } from "../js/textos/cuenta.js";
import { COBROS_ES, COBROS_EN } from "../js/textos/cobros.js";
import { RESUMEN_ES, RESUMEN_EN } from "../js/textos/resumen.js";
import { REVISAR_ES, REVISAR_EN } from "../js/textos/revisar.js";
import { FICHA_ES, FICHA_EN } from "../js/textos/ficha.js";
import { PIZARRA_ES, PIZARRA_EN } from "../js/textos/pizarra.js";
import { GUION_ES, GUION_EN } from "../js/textos/guion.js";
import { LIBRO_ES, LIBRO_EN } from "../js/textos/libro.js";
import { ENLACES_ES, ENLACES_EN } from "../js/textos/enlaces.js";
import { TUTORIAL_ES, TUTORIAL_EN } from "../js/textos/tutorial.js";
import { SIMPLE_ES, SIMPLE_EN } from "../js/textos/simple.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
const es = { ...ES, ...PORTADA_ES, ...PWA_ES, ...IMPORTAR_ES, ...CUENTA_ES, ...COBROS_ES, ...RESUMEN_ES, ...REVISAR_ES, ...FICHA_ES, ...PIZARRA_ES, ...GUION_ES, ...LIBRO_ES, ...ENLACES_ES, ...TUTORIAL_ES, ...SIMPLE_ES };
const en = { ...EN, ...PORTADA_EN, ...PWA_EN, ...IMPORTAR_EN, ...CUENTA_EN, ...COBROS_EN, ...RESUMEN_EN, ...REVISAR_EN, ...FICHA_EN, ...PIZARRA_EN, ...GUION_EN, ...LIBRO_EN, ...ENLACES_EN, ...TUTORIAL_EN, ...SIMPLE_EN };

function archivosJs(carpeta) {
  return readdirSync(carpeta).flatMap((n) => {
    const ruta = join(carpeta, n);
    return statSync(ruta).isDirectory() ? archivosJs(ruta) : ruta.endsWith(".js") && !ruta.includes("textos") ? [ruta] : [];
  });
}

test("español e inglés tienen exactamente las mismas claves", () => {
  const sobranEn = Object.keys(es).filter((k) => !(k in en));
  const sobranEs = Object.keys(en).filter((k) => !(k in es));
  assert.deepEqual(sobranEn, [], "faltan en inglés");
  assert.deepEqual(sobranEs, [], "faltan en español");
});

test("los textos con {parámetros} usan los mismos en los dos idiomas", () => {
  const params = (txt) => [...txt.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  const distintos = Object.keys(es).filter((k) => en[k] !== undefined && params(es[k]) !== params(en[k]));
  assert.deepEqual(distintos, []);
});

test("toda clave pedida con t(\"…\") existe", () => {
  const faltan = [];
  for (const archivo of archivosJs(join(AQUI, "..", "js"))) {
    const codigo = readFileSync(archivo, "utf8");
    for (const m of codigo.matchAll(/\bt\("([a-z0-9_]+(?:\.[a-z0-9_]+)+)"/gi)) {
      if (!(m[1] in es)) faltan.push(`${archivo.split("js")[1]}: ${m[1]}`);
    }
  }
  assert.deepEqual(faltan, []);
});
