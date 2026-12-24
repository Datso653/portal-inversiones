// Carga de Pyodide (Python en el navegador) y del motor del producto. Solo se pide cuando se abre "Importar".
// Versión fija desde jsDelivr, con huella (SRI) de cada archivo, y progreso real: los archivos pesados se bajan
// con fetch contando bytes (el navegador los guarda y Pyodide los toma de ahí sin volver a bajarlos).
import { cargarScript } from "../scripts-externos.js";

export const VERSION_PYODIDE = "0.29.5";
const BASE_PYODIDE = `https://cdn.jsdelivr.net/pyodide/v${VERSION_PYODIDE}/full/`;
const SRI_CARGADOR = "sha384-VR47TfKeAmT7vMej7bwOVg0tHTQLLGMSIpsXtFMCZG5OpKZSIXoSLtGY//qHcxc6";

// Tamaños ya descomprimidos: sirven para medir el avance. Los números son de esta versión de Pyodide.
const DESCARGAS = [
  { nombre: "pyodide.asm.wasm", bytes: 8647684, sri: "sha384-8LoW84uYNGn2avpfQNVvzVXqylKrFwJgbBNJ87g6D5Ud+8bzAJzOV38jQkOpVBq7" },
  { nombre: "python_stdlib.zip", bytes: 2424003, sri: "sha384-qFTVfVvRHvt1V/9yXR9tJ0uAKF7men+qhxh13+YPQPYWYMAq4dKaaL6N+/DIo4gR" },
  { nombre: "pyodide.asm.js", bytes: 1074322, sri: "sha384-8mBRd9rjeP9blbPmWuCum2qq484+GPVFDSaebLOh+ryUrQZz9SJ4v2dh4STKX9Jo" },
  { nombre: "pyodide-lock.json", bytes: 122027, sri: "sha384-xDHcZeNLjl7+brzrlYDRbrxe3I9kROtVuWNljcqvsUtLl47M+jg2UGQ13S7KV5Xc" },
];
const TOTAL_BYTES = DESCARGAS.reduce((suma, d) => suma + d.bytes, 0);

// Tramos de la barra: bajar el motor es lo más largo; el resto es rápido.
export const TRAMOS = { descarga: [0, 70], iniciando: [70, 82], motor: [82, 92], leyendo: [92, 95], calculando: [95, 99], listo: [100, 100] };

/** Base de mercado de la demostración que se copia a /base dentro de Python. */
const CARPETA_BASE = "ejemplos/estandar/";
const ARCHIVOS_BASE = ["instrumentos.csv", "precios.csv", "mep.csv", "clientes.csv", "perfiles_limites.json"];

let motor = null; // promesa del motor ya cargado: { pyodide, puente }

const aPorcentaje = (etapa, fraccion) => {
  const [desde, hasta] = TRAMOS[etapa];
  return Math.round(desde + (hasta - desde) * Math.min(1, Math.max(0, fraccion)));
};

/** Baja un archivo contando los bytes que van llegando. */
async function descargarContando(archivo, alAvanzar) {
  const respuesta = await fetch(BASE_PYODIDE + archivo.nombre, { integrity: archivo.sri });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} en ${archivo.nombre}`);
  const lector = respuesta.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    alAvanzar(value.length);
  }
}

async function descargarRuntime(alProgreso) {
  let bajados = 0;
  const avisar = () => alProgreso({ etapa: "descarga", pct: aPorcentaje("descarga", bajados / TOTAL_BYTES), bajados, total: TOTAL_BYTES });
  avisar();
  // De a dos para no apretar la conexión: el wasm es el grande y los demás terminan mientras tanto.
  const [grande, ...chicos] = DESCARGAS;
  const sumar = (n) => { bajados += n; avisar(); };
  await Promise.all([descargarContando(grande, sumar), (async () => {
    for (const archivo of chicos) await descargarContando(archivo, sumar);
  })()]);
}

const leerTexto = async (ruta) => {
  const respuesta = await fetch(ruta);
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} en ${ruta}`);
  return respuesta.text();
};

/** Copia al sistema de archivos de Python el motor (según py/manifest.json) y la base de mercado. */
async function instalarArchivos(pyodide) {
  const manifiesto = JSON.parse(await leerTexto("py/manifest.json"));
  const motorPy = manifiesto.archivos.map(async ({ ruta, sha }) => [`/app_py/${ruta}`, await leerTexto(`py/${ruta}?v=${sha}`)]);
  const base = ARCHIVOS_BASE.map(async (nombre) => [`/base/${nombre}`, await leerTexto(CARPETA_BASE + nombre)]);
  for (const carpeta of ["/app_py/motor", "/base", "/entrada"]) pyodide.FS.mkdirTree(carpeta);
  for (const [ruta, contenido] of await Promise.all([...motorPy, ...base])) pyodide.FS.writeFile(ruta, contenido);
  pyodide.runPython("import sys\nif '/app_py' not in sys.path:\n    sys.path.insert(0, '/app_py')");
  return manifiesto.version_motor;
}

async function iniciar(alProgreso) {
  await descargarRuntime(alProgreso);
  alProgreso({ etapa: "iniciando", pct: aPorcentaje("iniciando", 0) });
  await cargarScript(`${BASE_PYODIDE}pyodide.js`, SRI_CARGADOR);
  const pyodide = await globalThis.loadPyodide({ indexURL: BASE_PYODIDE });
  alProgreso({ etapa: "motor", pct: aPorcentaje("motor", 0) });
  const versionMotor = await instalarArchivos(pyodide);
  const puente = pyodide.pyimport("puente");
  alProgreso({ etapa: "motor", pct: aPorcentaje("motor", 1) });
  return { pyodide, puente, versionMotor };
}

/** Carga el motor una sola vez; las demás veces devuelve el que ya está. `alProgreso({ etapa, pct, … })` informa el avance. */
export function prepararMotor(alProgreso = () => {}) {
  if (!motor) {
    motor = iniciar(alProgreso).catch((error) => { motor = null; throw error; });
  } else {
    alProgreso({ etapa: "motor", pct: aPorcentaje("motor", 1) });
  }
  return motor;
}

/** Respeta el nombre del archivo (de él depende qué es) y solo agrega «(2)» si hay dos con el mismo nombre. */
function nombreSinRepetir(nombre, usados) {
  let candidato = nombre;
  for (let n = 2; usados.has(candidato); n += 1) candidato = nombre.replace(/(\.[^.]*)?$/, ` (${n})$1`);
  usados.add(candidato);
  return candidato;
}

/**
 * Deja los archivos de la persona en /entrada (sustituyendo lo anterior) y corre el puente.
 * `plan` lleva las fechas de la grilla de la demostración y, si es un Excel, los datos que completó la persona.
 */
export async function calcularEnPython(archivos, plan, alProgreso = () => {}) {
  const { pyodide, puente } = await prepararMotor(alProgreso);
  alProgreso({ etapa: "leyendo", pct: aPorcentaje("leyendo", 0) });
  for (const previo of pyodide.FS.readdir("/entrada").filter((n) => n !== "." && n !== "..")) pyodide.FS.unlink(`/entrada/${previo}`);
  const usados = new Set();
  for (const archivo of archivos) {
    const contenido = new Uint8Array(await archivo.arrayBuffer());
    pyodide.FS.writeFile(`/entrada/${nombreSinRepetir(archivo.name, usados)}`, contenido);
  }
  alProgreso({ etapa: "calculando", pct: aPorcentaje("calculando", 0) });
  await new Promise((seguir) => setTimeout(seguir, 40)); // deja que la pantalla muestre el avance antes de trabajar
  return JSON.parse(puente.calcular(JSON.stringify(plan)));
}

/**
 * Lee una planilla «Detalle de resultados» con el motor (en el navegador: el archivo no sale de la computadora).
 * `ajustes`: { "AAAA-MM": monto en pesos } para anotar un ingreso (o egreso, negativo) de títulos que faltaba.
 */
export async function detalleEnPython(archivo, ajustes = {}, alProgreso = () => {}) {
  const { pyodide, puente } = await prepararMotor(alProgreso);
  const ruta = "/entrada/detalle-planilla.xlsx";
  pyodide.FS.writeFile(ruta, new Uint8Array(await archivo.arrayBuffer()));
  alProgreso({ etapa: "calculando", pct: aPorcentaje("calculando", 0) });
  await new Promise((seguir) => setTimeout(seguir, 40));
  return JSON.parse(puente.detalle(JSON.stringify({ archivo: ruta, ajustes })));
}
