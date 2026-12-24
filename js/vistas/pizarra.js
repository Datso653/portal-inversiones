// Mi Pizarra: La Pizarra (lapizarra.ar) adentro del portal, con acceso directo a la pizarra propia del asesor.
// Adentro de otra página el navegador no comparte la sesión ni lo guardado de La Pizarra (y el ingreso con Google
// no funciona incrustado): por eso la pizarra guardada se abre aparte, con la cuenta, desde el botón de arriba.
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { t } from "../i18n.js";
import { conPunto, icono, segmentado } from "../componentes.js";

const BASE = "https://www.lapizarra.ar/";
export const SECCIONES_PIZARRA = ["canvas", "library", "cruces", "informes", "calendar", "noticias"];
const ui = { seccion: "canvas" };

/** Dirección de una sección de La Pizarra (las mismas que usa su menú). */
export const direccionPizarra = (seccion) => `${BASE}?section=${seccion}`;

export function renderPizarra() {
  const marco = h("iframe", {
    class: "pizarra-marco", id: "pizarra-marco", src: direccionPizarra(ui.seccion),
    title: t("pizarra.marco", { seccion: t(`pizarra.s.${ui.seccion}`) }),
    referrerpolicy: "strict-origin-when-cross-origin", allow: "clipboard-write; fullscreen",
  });
  return h("div", { class: "vista vista-pizarra" },
    h("header", { class: "pizarra-cab" },
      h("div", {}, h("h1", {}, conPunto(t("pizarra.titulo"))), h("p", { class: "nota" }, t("pizarra.bajada"))),
      h("a", { class: "btn btn-primario", id: "pizarra-abrir", href: direccionPizarra("canvas"), target: "_blank", rel: "noopener" },
        icono("diagonal", 16), t("pizarra.abrir"))),
    segmentado({
      etiqueta: t("pizarra.secciones"), activo: ui.seccion, idBase: "pizarra", clase: "pizarra-secciones",
      onCambio: (s) => { ui.seccion = s; repintar(); },
      opciones: SECCIONES_PIZARRA.map((s) => ({ valor: s, texto: t(`pizarra.s.${s}`) })),
    }),
    marco,
    h("p", { class: "nota pizarra-nota" }, icono("info", 14), h("span", {}, t("pizarra.nota"))));
}
