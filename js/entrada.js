// La entrada del portal, como la de La Pizarra: el logo de la firma aparece en grande, se dibuja una línea
// y el logo viaja a su lugar en la página. Solo con el acceso simple. Se saltea con un toque o una tecla.
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { accesoSimple } from "./marca.js";
import { logoMarca } from "./componentes.js";
import { sinMovimiento } from "./transiciones.js";

const MINIMO_MS = 1700;
const TOPE_MS = 4000; // si la página no llegó a mostrar su logo, la entrada se va igual
const VIAJE_MS = 780;
const CLAVE = "portal-asesor:entrada-vista";
const DESTINOS = [".acceso-logo .logo-marca", ".barra-logo .logo-marca", ".enlace-marca .logo-marca"];

let terminar;
/** Se cumple cuando la entrada terminó (o si no correspondía mostrarla). */
export const entradaTerminada = new Promise((listo) => { terminar = listo; });

/** ¿Corresponde? Una vez por visita; ?intro=force la muestra siempre y ?intro=skip nunca. */
export function correspondeEntrada({ simple, pedido, quieta, automatizado, yaVista }) {
  if (!simple || quieta || pedido === "skip") return false;
  return pedido === "force" || (!automatizado && !yaVista);
}

/** Cuánto mover y escalar un rectángulo para que caiga sobre otro (misma esquina y misma altura). */
export function aterrizaje(desde, hasta) {
  if (!(desde.height > 0) || !(hasta.height > 0)) return null;
  return { x: hasta.left - desde.left, y: hasta.top - desde.top, escala: hasta.height / desde.height };
}

function yaVista() {
  try {
    const antes = sessionStorage.getItem(CLAVE) === "1";
    sessionStorage.setItem(CLAVE, "1");
    return antes;
  } catch (e) {
    return false;
  }
}

const destinoVisible = () => DESTINOS.map((q) => document.querySelector(q)).find((el) => el && el.getBoundingClientRect().height > 0) || null;
const imagenesListas = (nodo) => Promise.race([
  Promise.all([...nodo.querySelectorAll("img")].map((img) => img.decode().catch(() => {}))),
  new Promise((listo) => setTimeout(listo, 900)),
]);

export async function mostrarEntrada() {
  const pedido = new URLSearchParams(location.search).get("intro");
  if (!correspondeEntrada({ simple: accesoSimple(), pedido, quieta: sinMovimiento(), automatizado: navigator.webdriver === true, yaVista: accesoSimple() && yaVista() })) return terminar();

  const raiz = document.documentElement;
  const fondo = h("div", { class: "entrada-fondo" });
  const marca = h("div", { class: "entrada-marca" }, h("div", { class: "entrada-logo" }, logoMarca(40)));
  const linea = h("span", { class: "entrada-linea" });
  const capa = h("div", { class: "entrada", id: "entrada", role: "status", "aria-label": t("app.cargando") },
    fondo, h("div", { class: "entrada-centro", "aria-hidden": "true" }, marca, linea));
  raiz.dataset.entrada = "en-curso"; // la página espera quieta abajo
  document.body.append(capa);

  let saltear;
  const pidenSalir = new Promise((listo) => { saltear = listo; });
  capa.addEventListener("click", saltear);
  window.addEventListener("keydown", saltear);
  try {
    await imagenesListas(marca);
    capa.dataset.lista = ""; // recién acá arrancan las animaciones del logo
    const inicio = performance.now();
    await Promise.race([pidenSalir, new Promise((listo) => {
      const reloj = setInterval(() => {
        const pasado = performance.now() - inicio;
        if (pasado > TOPE_MS || (pasado > MINIMO_MS && destinoVisible())) { clearInterval(reloj); listo(); }
      }, 60);
    })]);
    const animar = (nodo, cuadros, opciones) => nodo.animate(cuadros, { fill: "forwards", ...opciones }).finished;
    const destino = destinoVisible();
    const viaje = destino && aterrizaje(marca.getBoundingClientRect(), destino.getBoundingClientRect());
    animar(linea, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 });
    if (viaje) {
      await animar(marca, [{ transform: "none" }, { transform: `translate(${viaje.x}px, ${viaje.y}px) scale(${viaje.escala})` }],
        { duration: VIAJE_MS, easing: "cubic-bezier(.76, 0, .24, 1)" });
    }
    delete raiz.dataset.entrada; // la página empieza a aparecer mientras se va el fondo
    await animar(capa, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-out" });
  } catch (error) {
    console.warn("entrada:", error); // nunca deja la página tapada
  } finally {
    window.removeEventListener("keydown", saltear);
    delete raiz.dataset.entrada;
    capa.remove();
    terminar();
  }
}
