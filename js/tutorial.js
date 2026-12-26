// Tutorial del cliente: señala de a uno los bloques de su ficha y explica qué mirar. Se abre solo la
// primera vez y después con el botón «Cómo se lee». Los pasos cuyo bloque no está en la página se saltean.
import { h, montar } from "./dom.js";
import { t } from "./i18n.js";
import { boton, icono } from "./componentes.js";
import { entradaTerminada } from "./entrada.js";
import { sinMovimiento } from "./transiciones.js";

const CLAVE = "portal-asesor:tutorial-visto";
const PASOS = [
  { id: "tenencia", en: "#ficha-tenencia" },
  { id: "rendimiento", en: "#ficha-rend-anio" },
  { id: "deuda", en: "#ficha-financiamiento" },
  { id: "moneda", en: "[id^='ficha-moneda-'], [id^='enlace-ficha-moneda-']", grupo: ".segmentado" },
  { id: "grafico", en: "#ficha-evolucion" },
  { id: "mercado", en: "#ficha-comparar" },
  { id: "movimientos", en: "#ficha-movimientos" },
];
const MARGEN = 10;
let abierto = null;

/** El bloque que señala un paso, o null si no está o no se ve. */
function bloqueDe({ en, grupo }) {
  const el = document.querySelector(en);
  const bloque = el && grupo ? el.closest(grupo) : el;
  return bloque && bloque.getClientRects().length ? bloque : null;
}

/** Dónde va la tarjeta: abajo del bloque si entra, si no arriba, y si tampoco, pegada al pie de la ventana. */
export function lugarTarjeta(bloque, tarjeta, ventana, margen = 16) {
  const izquierda = Math.max(margen, Math.min(bloque.left, ventana.ancho - tarjeta.ancho - margen));
  if (bloque.bottom + margen + tarjeta.alto <= ventana.alto - margen) return { izquierda, arriba: bloque.bottom + margen };
  if (bloque.top - margen - tarjeta.alto >= margen) return { izquierda, arriba: bloque.top - margen - tarjeta.alto };
  return { izquierda, arriba: ventana.alto - tarjeta.alto - margen };
}

function recordar() {
  try { localStorage.setItem(CLAVE, "1"); } catch (e) { /* se vuelve a mostrar la próxima */ }
}
function visto() {
  try { return localStorage.getItem(CLAVE) === "1"; } catch (e) { return true; }
}

export function abrirTutorial() {
  if (abierto) return;
  const pasos = PASOS.filter(bloqueDe);
  if (!pasos.length) return;
  const previo = document.activeElement;
  let actual = 0;
  const foco = h("div", { class: "tutorial-foco", "aria-hidden": "true" });
  const tarjeta = h("div", { class: "tutorial-tarjeta", role: "dialog", "aria-modal": "true", "aria-labelledby": "tutorial-titulo", "aria-describedby": "tutorial-texto" });
  const capa = h("div", { class: "tutorial", id: "tutorial" }, foco, tarjeta);

  function ubicar() {
    const bloque = bloqueDe(pasos[actual]);
    if (!bloque) return;
    const r = bloque.getBoundingClientRect();
    Object.assign(foco.style, { left: `${r.left - MARGEN}px`, top: `${r.top - MARGEN}px`, width: `${r.width + 2 * MARGEN}px`, height: `${r.height + 2 * MARGEN}px` });
    const lugar = lugarTarjeta(r, { ancho: tarjeta.offsetWidth, alto: tarjeta.offsetHeight }, { ancho: document.documentElement.clientWidth, alto: innerHeight });
    Object.assign(tarjeta.style, { left: `${lugar.izquierda}px`, top: `${lugar.arriba}px` });
  }

  function cerrar() {
    recordar();
    window.removeEventListener("scroll", ubicar);
    window.removeEventListener("resize", ubicar);
    window.removeEventListener("hashchange", cerrar);
    document.removeEventListener("keydown", teclas, true);
    capa.remove();
    abierto = null;
    previo?.focus?.({ preventScroll: true });
  }

  function mostrar(n) {
    if (n >= pasos.length) return cerrar();
    actual = Math.max(0, n);
    const { id } = pasos[actual];
    const ultimo = actual === pasos.length - 1;
    montar(tarjeta,
      h("div", { class: "tutorial-puntos", "aria-hidden": "true" }, pasos.map((_, k) => h("i", { class: k === actual ? "activo" : null }))),
      h("p", { class: "sr" }, t("tuto.paso", { n: actual + 1, total: pasos.length })),
      h("h2", { id: "tutorial-titulo" }, t(`tuto.${id}_t`)),
      h("p", { id: "tutorial-texto" }, t(`tuto.${id}`)),
      h("div", { class: "tutorial-pie" },
        ultimo ? h("span", {}) : h("button", { type: "button", class: "tutorial-saltar", id: "tutorial-saltar", onclick: cerrar }, t("tuto.saltar")),
        h("div", { class: "tutorial-botones" },
          actual ? boton(t("tuto.anterior"), { id: "tutorial-anterior", onclick: () => mostrar(actual - 1) }) : null,
          boton(t(ultimo ? "tuto.listo" : "tuto.siguiente"), { id: "tutorial-siguiente", tono: "primario", onclick: () => mostrar(actual + 1) }))));
    const bloque = bloqueDe(pasos[actual]);
    const alto = bloque.getBoundingClientRect().height;
    // Un bloque más alto que la ventana se muestra desde su título; el resto, centrado.
    bloque.scrollIntoView({ block: alto > innerHeight * 0.55 ? "start" : "center", behavior: sinMovimiento() ? "auto" : "smooth" });
    ubicar();
    document.getElementById("tutorial-siguiente").focus({ preventScroll: true });
  }

  function teclas(ev) {
    if (ev.key === "Escape") { ev.preventDefault(); return cerrar(); }
    if (ev.key === "ArrowRight") return mostrar(actual + 1);
    if (ev.key === "ArrowLeft") return mostrar(actual - 1);
    if (ev.key !== "Tab") return;
    const botones = [...tarjeta.querySelectorAll("button")];
    const i = botones.indexOf(document.activeElement);
    ev.preventDefault();
    botones[(i + (ev.shiftKey ? -1 : 1) + botones.length) % botones.length].focus();
  }

  abierto = capa;
  document.body.append(capa);
  window.addEventListener("scroll", ubicar, { passive: true });
  window.addEventListener("resize", ubicar);
  window.addEventListener("hashchange", cerrar);
  document.addEventListener("keydown", teclas, true);
  mostrar(0);
}

/** La primera vez que alguien ve su ficha, cuando terminó la entrada. En navegadores de prueba, solo con ?guia=force. */
export async function ofrecerTutorial() {
  const forzado = new URLSearchParams(location.search).get("guia") === "force";
  if (!forzado && (visto() || navigator.webdriver === true)) return;
  await entradaTerminada;
  setTimeout(() => { if (bloqueDe(PASOS[0])) abrirTutorial(); }, 900);
}

export const botonTutorial = () => h("button", { type: "button", class: "btn-tutorial", id: "abrir-tutorial", onclick: abrirTutorial }, icono("info", 16), h("span", {}, t("tuto.abrir")));
