// Estado global mínimo: idioma, moneda y usuario en sesión.
// Quien quiera enterarse de los cambios se suscribe con `suscribir`.

const CLAVE_IDIOMA = "portal-asesor:idioma";
let claveTema = "portal-asesor:tema";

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
export function cargarPreferencias(marcaLocal = null) {
  if (marcaLocal) claveTema = `${claveTema}:${marcaLocal}`; // cada marca de prueba recuerda su propio tema
  try {
    const guardado = localStorage.getItem(CLAVE_IDIOMA);
    if (guardado === "es" || guardado === "en") estado.idioma = guardado;
  } catch (e) {
    /* sin almacenamiento: se queda en español */
  }
  document.documentElement.lang = estado.idioma;
  const raiz = document.documentElement;
  let tema = null;
  try {
    tema = localStorage.getItem(claveTema);
  } catch (e) {
    /* sin almacenamiento: queda el tema por defecto */
  }
  if (tema === "dark" || tema === "light") raiz.dataset.theme = tema;
  else if (!raiz.dataset.theme) raiz.dataset.theme = "dark"; // oscuro por defecto, salvo que el visor pida otro
}

export const temaActual = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

export function setTema(tema) {
  document.documentElement.dataset.theme = tema;
  try {
    localStorage.setItem(claveTema, tema);
  } catch (e) {
    /* se recuerda solo mientras dure la sesión */
  }
  emitir("tema");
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
