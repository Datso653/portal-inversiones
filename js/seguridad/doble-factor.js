// Doble factor de demostración: guarda en este navegador el secreto TOTP de cada usuario y las huellas de sus
// códigos de recuperación. En la versión final todo esto vive cifrado en el servidor (este módulo es lo que se cambia).
import {
  generarSecreto, uriOtpauth, verificarTotp, generarCodigosRecuperacion, normalizarRecuperacion, huella, pasoDe,
} from "./totp.js";

const CLAVE = "portal-asesor:2fa:v1";
const CANTIDAD_CODIGOS = 10;

let memoria = {}; // respaldo cuando el almacenamiento está bloqueado (iframe con sandbox, modo privado)

function leer() {
  try {
    const crudo = globalThis.localStorage?.getItem(CLAVE);
    if (crudo) return JSON.parse(crudo);
  } catch (e) {
    /* almacenamiento bloqueado o JSON dañado: se sigue con la memoria */
  }
  return memoria;
}

function escribir(todo) {
  memoria = todo;
  try {
    globalThis.localStorage?.setItem(CLAVE, JSON.stringify(todo));
  } catch (e) {
    /* sin almacenamiento: dura mientras esté abierta la página */
  }
}

const registroDe = (id) => leer()[id] || null;
const guardarRegistro = (id, registro) => escribir({ ...leer(), [id]: registro });

const esCodigoTotp = (texto) => /^\d{6}$/.test(String(texto).replace(/\s/g, ""));

export const tieneDobleFactor = (id) => !!registroDe(id)?.activo;
export const codigosDisponibles = (id) => registroDe(id)?.codigos?.length ?? 0;
export const activadoEn = (id) => registroDe(id)?.activadoEn ?? null;

/** Arma el secreto y la dirección del QR. Todavía no se guarda nada: falta confirmar con un código. */
export function prepararActivacion({ cuenta, emisor }) {
  const secreto = generarSecreto();
  return { secreto, uri: uriOtpauth({ secreto, cuenta, emisor }) };
}

async function nuevosCodigos() {
  const claros = generarCodigosRecuperacion(CANTIDAD_CODIGOS);
  return { claros, huellas: await Promise.all(claros.map(huella)) };
}

/** Activa el doble factor si el código de la app coincide. Devuelve los códigos de recuperación (se ven una sola vez). */
export async function activar(id, secreto, codigo, { ms = Date.now() } = {}) {
  const paso = await verificarTotp(secreto, codigo, { ms });
  if (paso === null) return { ok: false };
  const { claros, huellas } = await nuevosCodigos();
  guardarRegistro(id, { activo: true, secreto, ultimoPaso: paso, codigos: huellas, activadoEn: new Date(ms).toISOString() });
  return { ok: true, codigos: claros };
}

async function usarRecuperacion(id, registro, entrada) {
  const buscada = await huella(normalizarRecuperacion(entrada));
  if (!registro.codigos.includes(buscada)) return false;
  guardarRegistro(id, { ...registro, codigos: registro.codigos.filter((x) => x !== buscada) });
  return true;
}

/**
 * Comprueba lo que escribió la persona al ingresar: el código de 6 dígitos de la app o uno de recuperación
 * (que se gasta). Un código de la app no se acepta dos veces.
 */
export async function verificarSegundoFactor(id, entrada, { ms = Date.now() } = {}) {
  const registro = registroDe(id);
  if (!registro?.activo) return { ok: false };
  if (esCodigoTotp(entrada)) {
    const paso = await verificarTotp(registro.secreto, entrada, { ms, despuesDe: registro.ultimoPaso ?? -1 });
    if (paso === null) return { ok: false };
    guardarRegistro(id, { ...registro, ultimoPaso: paso });
    return { ok: true, via: "totp" };
  }
  return (await usarRecuperacion(id, registro, entrada)) ? { ok: true, via: "recuperacion" } : { ok: false };
}

/** Apaga el doble factor; pide un código válido para que no lo pueda hacer cualquiera con la sesión abierta. */
export async function desactivar(id, entrada, opciones) {
  if (!(await verificarSegundoFactor(id, entrada, opciones)).ok) return false;
  const { [id]: _quitado, ...resto } = leer();
  escribir(resto);
  return true;
}

/** Cambia los diez códigos de recuperación por otros (pide un código válido). Devuelve los nuevos o null. */
export async function regenerarCodigos(id, entrada, opciones) {
  if (!(await verificarSegundoFactor(id, entrada, opciones)).ok) return null;
  const { claros, huellas } = await nuevosCodigos();
  guardarRegistro(id, { ...registroDe(id), codigos: huellas });
  return claros;
}

/** Borra el doble factor de todos (lo usa "Restablecer demo"). */
export function olvidarTodos() {
  escribir({});
  try {
    globalThis.localStorage?.removeItem(CLAVE);
  } catch (e) {
    /* nada que borrar */
  }
}

export { pasoDe };
