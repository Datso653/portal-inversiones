// Registro de quién miró cada cartera y cuándo. En la demo queda en este navegador; en la versión real lo guarda el servidor.
const CLAVE = "portal-asesor:accesos";
export const VENTANA_MS = 10 * 60 * 1000; // la misma persona, cartera y vía no se anota dos veces en este lapso
const MAXIMO = 200;
let memoria = [];

function leer() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE));
    return Array.isArray(guardado) ? guardado : memoria;
  } catch (e) {
    return memoria;
  }
}

/** Accesos, del más nuevo al más viejo. */
export const listarAccesos = () => leer();

/** via: "portal" (con usuario) o "enlace" (el link del trimestre, sin ingresar). Devuelve true si lo anotó. */
export function registrarAcceso({ quien, rol, cliente, via }, ahora = Date.now()) {
  const lista = leer();
  const repetido = lista.some((a) => a.quien === quien && a.cliente === cliente && a.via === via && ahora - a.ms < VENTANA_MS);
  if (repetido) return false;
  memoria = [{ ms: ahora, quien, rol, cliente, via }, ...lista].slice(0, MAXIMO);
  try {
    localStorage.setItem(CLAVE, JSON.stringify(memoria));
  } catch (e) {
    /* queda en memoria */
  }
  return true;
}

export const ultimoAccesoPorEnlace = (cliente) => leer().find((a) => a.cliente === cliente && a.via === "enlace") || null;

const dos = (n) => String(n).padStart(2, "0");
/** Milisegundos → "AAAA-MM-DDTHH:MM" en hora local, que es lo que lee fechaHora. */
export function fechaLocal(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}
