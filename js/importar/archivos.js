// Qué es cada archivo que sube la persona (solo por el nombre; el que decide de verdad es el puente de Python).
// No toca el DOM: se prueba con `node --test`.

export const ARCHIVOS_ESTANDAR = ["clientes", "instrumentos", "tenencias_iniciales", "movimientos", "precios", "mep"];
const ALIAS = { tenencias: "tenencias_iniciales", tenencia_inicial: "tenencias_iniciales" };
export const LIMITE_BYTES = 15 * 1024 * 1024; // lo que se procesa vive en la memoria de la pestaña

const sinTildes = (texto) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** 'Movimientos 2026.CSV' → 'movimientos_2026' */
export const claveDeNombre = (nombre) =>
  sinTildes(nombre.replace(/^.*[\\/]/, "").replace(/\.[^.]*$/, "").toLowerCase()).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

const extensionDe = (nombre) => (nombre.match(/\.([^.]+)$/)?.[1] || "").toLowerCase();

/** A cuál de los seis archivos del formato estándar corresponde un CSV, o null. */
export function archivoEstandar(nombre) {
  const clave = claveDeNombre(nombre);
  const candidatos = [...ARCHIVOS_ESTANDAR, ...Object.keys(ALIAS)].sort((a, b) => b.length - a.length);
  const hallado = candidatos.find((c) => clave === c || clave.startsWith(`${c}_`));
  return hallado ? ALIAS[hallado] || hallado : null;
}

/** { tipo: estandar | excel | zip | limites | desconocido, archivo? } */
export function clasificar(nombre) {
  const extension = extensionDe(nombre);
  if (extension === "xlsx") return { tipo: "excel" };
  if (extension === "zip") return { tipo: "zip" };
  if (extension === "json") return { tipo: claveDeNombre(nombre) === "perfiles_limites" ? "limites" : "desconocido" };
  if (extension === "csv") {
    const archivo = archivoEstandar(nombre);
    return archivo ? { tipo: "estandar", archivo } : { tipo: "desconocido" };
  }
  return { tipo: "desconocido" };
}

/** Problemas que se pueden ver antes de calcular nada: [{ clave, params }] con claves de texto. */
export function revisarSeleccion(archivos) {
  const problemas = [];
  const vistos = new Set();
  for (const a of archivos) {
    const { tipo, archivo } = clasificar(a.name);
    if (a.size > LIMITE_BYTES) problemas.push({ clave: "importar.err_grande", params: { nombre: a.name } });
    if (tipo === "estandar") {
      if (vistos.has(archivo)) problemas.push({ clave: "importar.err_repetido", params: { archivo } });
      vistos.add(archivo);
    }
  }
  const excel = archivos.filter((a) => clasificar(a.name).tipo === "excel").length;
  if (excel && vistos.size) problemas.push({ clave: "importar.err_mezcla", params: {} });
  return problemas;
}

/** ¿Hay exactamente un Excel y nada del formato estándar? Entonces se piden el código de cliente, el perfil, etc. */
export const hayUnSoloExcel = (archivos) => archivos.filter((a) => clasificar(a.name).tipo === "excel").length === 1;
