// Estado global mínimo: idioma, moneda y usuario en sesión.
// Quien quiera enterarse de los cambios se suscribe con `suscribir`.

const CLAVE_IDIOMA = "portal-asesor:idioma";

export const estado = {
  idioma: "es",
  moneda: "ARS", // "ARS" | "USD" (dólar MEP)
  usuario: null, // { id, nombre, rol, clientes: "todos" | [ids] }
};

const oyentes = new Set();

export function suscribir(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

function emitir(que) {
  oyentes.forEach((fn) => fn(que));
}

/** Lee el idioma guardado (con try/catch: el almacenamiento puede estar bloqueado). */
export function cargarPreferencias() {
  try {
    const guardado = localStorage.getItem(CLAVE_IDIOMA);
    if (guardado === "es" || guardado === "en") estado.idioma = guardado;
  } catch (e) {
    /* sin almacenamiento: se queda en español */
  }
  document.documentElement.lang = estado.idioma;
}

export function setIdioma(idioma) {
  if (idioma === estado.idioma) return;
  estado.idioma = idioma;
  document.documentElement.lang = idioma;
  try {
    localStorage.setItem(CLAVE_IDIOMA, idioma);
  } catch (e) {
    /* se recuerda solo mientras dure la sesión */
  }
  emitir("idioma");
}

export function setMoneda(moneda) {
  if (moneda === estado.moneda) return;
  estado.moneda = moneda;
  emitir("moneda");
}

export function setUsuario(usuario) {
  estado.usuario = usuario;
  emitir("usuario");
}

/** Pide a la aplicación que vuelva a dibujar la vista actual (por ejemplo, tras ordenar una tabla). */
export const repintar = () => emitir("vista");
