// Estado de la pantalla "Importar" mientras se navega: qué archivos hay elegidos, cómo va el cálculo y qué salió.
// Vive en memoria (se pierde al recargar, como las carteras importadas).
import { estado } from "../estado.js";
import { obtenerFechas, obtenerCarterasImportadas, registrarCarteraImportada, quitarCarteraImportada } from "../datos.js";
import { registrar } from "../usuarios-store.js";
import { calcularEnPython } from "./pyodide.js";
import { revisarSeleccion, hayUnSoloExcel } from "./archivos.js";

export const sesion = {
  archivos: [],
  excel: { cliente_id: "", nombre: "", perfil: "", inicio: "" },
  fase: "libre", // libre | ejecutando | listo
  progreso: null, // { etapa, pct, bajados?, total? }
  resultado: null, // lo que devolvió el puente: { ok, errores, avisos, carteras, … }
  errorCarga: null, // el motor no se pudo bajar o falló de forma inesperada
  versionMotor: "",
};

let alCambiar = () => {};
let alAvanzar = () => {};

/** La vista se anota acá para dibujarse de nuevo (`alCambiar`) o solo mover la barra (`alAvanzar`). */
export function escuchar({ cambio, avance }) {
  alCambiar = cambio;
  alAvanzar = avance;
}

export function agregarArchivos(lista) {
  const nuevos = [...lista].filter((a) => !sesion.archivos.some((x) => x.name === a.name && x.size === a.size));
  sesion.archivos = [...sesion.archivos, ...nuevos];
  sesion.resultado = null;
  alCambiar();
}

export function quitarArchivo(indice) {
  sesion.archivos = sesion.archivos.filter((_, k) => k !== indice);
  sesion.resultado = null;
  alCambiar();
}

export function vaciarLista() {
  sesion.archivos = [];
  sesion.resultado = null;
  sesion.errorCarga = null;
  alCambiar();
}

export const problemasDeSeleccion = () => revisarSeleccion(sesion.archivos);

const avanzar = (progreso) => {
  sesion.progreso = progreso;
  alAvanzar(progreso);
};

function plan() {
  const excel = hayUnSoloExcel(sesion.archivos)
    ? Object.fromEntries(Object.entries(sesion.excel).map(([k, v]) => [k, v.trim()]))
    : {};
  return { idioma: estado.idioma, fechas_demo: obtenerFechas(), excel };
}

/** Deja la cartera calculada disponible para la ficha y los reportes (reemplaza lo importado antes). */
function registrarResultado(resultado) {
  obtenerCarterasImportadas().map((c) => c.id).forEach(quitarCarteraImportada);
  const nombre = sesion.archivos.map((a) => a.name).join(", ");
  resultado.carteras.forEach((c) => registrarCarteraImportada(c, nombre));
  registrar("act.importo", { n: resultado.carteras.length });
}

/** Corre el motor sobre los archivos elegidos. */
export async function calcular() {
  sesion.fase = "ejecutando";
  sesion.resultado = null;
  sesion.errorCarga = null;
  sesion.progreso = { etapa: "descarga", pct: 0 };
  alCambiar();
  try {
    const resultado = await calcularEnPython(sesion.archivos, plan(), avanzar);
    if (resultado.ok) registrarResultado(resultado);
    sesion.versionMotor = resultado.version_motor || "";
    sesion.resultado = resultado;
    sesion.progreso = { etapa: "listo", pct: 100 };
  } catch (error) {
    console.error(error);
    sesion.errorCarga = error.message || String(error);
  }
  sesion.fase = "libre";
  alCambiar();
  return sesion.resultado;
}

/** Trae el Excel de ejemplo y lo calcula, sin que la persona tenga que subir nada. */
export async function probarEjemplo() {
  const respuesta = await fetch("ejemplos/ejemplo_estado_de_cuenta.xlsx");
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  const archivo = new File([await respuesta.blob()], "ejemplo_estado_de_cuenta.xlsx");
  sesion.archivos = [archivo];
  return calcular();
}

export function quitarImportadas() {
  obtenerCarterasImportadas().map((c) => c.id).forEach(quitarCarteraImportada);
  sesion.resultado = null;
  alCambiar();
}
