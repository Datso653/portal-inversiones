// Menú lateral del cliente con acceso simple: salta a cada bloque de su ficha y abre sus otras páginas.
// Abierto muestra los nombres; achicado, solo los íconos. En el celular es un cajón (ver encabezado.js).
import { h, montar } from "./dom.js";
import { estado } from "./estado.js";
import { t } from "./i18n.js";
import { inicioDe } from "./roles.js";
import { irA } from "./ruteo.js";
import { logoMarca, poweredBy } from "./componentes.js";
import { iconoSeccion } from "./secciones.js";
import { cerrarCajon } from "./encabezado.js";
import { sinMovimiento } from "./transiciones.js";

/** Los bloques de la ficha, en el orden en que aparecen. */
const BLOQUES = [
  { id: "resumen", icono: "ficha", en: null },
  { id: "rendimiento", icono: "panel", en: "ficha-evolucion" },
  { id: "mercado", icono: "cruces", en: "ficha-comparar" },
  { id: "cartera", icono: "cartera", en: "ficha-cartera-bloque" },
  { id: "meses", icono: "trimestre", en: "ficha-rendimientos" },
  { id: "movimientos", icono: "movimientos", en: "ficha-movimientos" },
];
const PAGINAS = [{ id: "reportes", icono: "reportes", clave: "nav.reportes" }, { id: "cuenta", icono: "cuenta", clave: "nav.cuenta" }];
const LINEA = 150; // alto (px) desde el que un bloque cuenta como «el que se está leyendo»

/** El último bloque cuyo comienzo ya pasó la línea; abajo de todo, el último. tops: [{ id, top }]. */
export function bloqueActual(tops, linea, alFinal) {
  if (alFinal) return tops[tops.length - 1].id;
  return tops.filter((b) => b.top <= linea).pop()?.id || tops[0].id;
}

function marcarActual() {
  if (!document.getElementById("menu-simple")?.dataset.ficha) return;
  const tops = BLOQUES.map(({ id, en }) => ({ id, top: en ? document.getElementById(en)?.getBoundingClientRect().top : -Infinity })).filter((b) => b.top !== undefined);
  const raiz = document.documentElement;
  const actual = bloqueActual(tops, LINEA, raiz.scrollHeight > innerHeight + 40 && innerHeight + scrollY >= raiz.scrollHeight - 4);
  for (const { id } of BLOQUES) {
    const boton = document.getElementById(`ir-${id}`);
    if (id === actual) boton?.setAttribute("aria-current", "true"); else boton?.removeAttribute("aria-current");
  }
}

let pedido = 0;
window.addEventListener("scroll", () => { cancelAnimationFrame(pedido); pedido = requestAnimationFrame(marcarActual); }, { passive: true });

function saltar(en) {
  const comportamiento = { behavior: sinMovimiento() ? "auto" : "smooth" };
  const bloque = en && document.getElementById(en);
  if (bloque) bloque.scrollIntoView({ ...comportamiento, block: "start" }); else window.scrollTo({ top: 0, ...comportamiento });
}

function irABloque(en, enFicha) {
  cerrarCajon();
  if (enFicha) return saltar(en);
  // Desde otra página: primero la ficha y, cuando está dibujada, el bloque.
  irA(inicioDe(estado.usuario));
  const esperar = (intentos) => {
    if (document.getElementById(en || "ficha-tenencia")) return saltar(en);
    if (intentos) setTimeout(() => esperar(intentos - 1), 60);
  };
  esperar(30);
}

export function dibujarMenuSimple(raiz, vista) {
  const enFicha = vista === "ficha";
  const item = (it, texto, atributos, etiqueta = "button") => h("li", {},
    h(etiqueta, { class: "item", title: texto, ...atributos }, iconoSeccion(it.icono), h("span", { class: "item-textos" }, h("strong", {}, texto))));
  montar(raiz,
    h("div", { class: "lateral-marca" }, logoMarca(30)),
    h("nav", { id: "menu-simple", "data-ficha": enFicha ? "1" : null, "aria-label": t("simple.menu") },
      h("ul", { class: "menu" }, BLOQUES.map((b) => item(b, t(`simple.ir_${b.id}`), { type: "button", id: `ir-${b.id}`, onclick: () => irABloque(b.en, enFicha) }))),
      h("ul", { class: "menu menu-paginas" }, PAGINAS.map((p) => item(p, t(p.clave), { href: `#${p.id}`, id: `nav-${p.id}`, "aria-current": vista === p.id ? "page" : null, onclick: cerrarCajon }, "a")))),
    poweredBy("en-lateral"));
  requestAnimationFrame(marcarActual);
}
