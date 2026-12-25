// Selector de período: atajos y una barra de dos extremos sobre la historia de la cuenta.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { PERIODOS, rangoPredefinido, periodoDe } from "../historia.js";

/**
 * `permitidos`: los períodos que ve este cliente (los elige el asesor); con todos, además va la barra libre.
 * `rango(id, hasta)`: dónde arranca cada período (por defecto, sobre las mismas fechas; ver rangoDe en historia.js).
 */
export function selectorPeriodo({ fechas, tope, onCambio, permitidos = PERIODOS, rango = (id, hasta) => rangoPredefinido(fechas, id, hasta) }) {
  let actual = [0, tope];
  const libre = permitidos.length === PERIODOS.length;
  const chips = permitidos.map((id) => h("button", {
    type: "button", class: "foto-chip", id: `periodo-${id}`,
    onclick: () => onCambio(...rango(id, tope)),
  }, t(`foto.periodo.${id}`)));
  const extremo = (id, etiqueta) => h("input", { type: "range", id, min: 0, max: tope, step: 1, "aria-label": etiqueta });
  const desde = extremo("barra-desde", t("foto.barra_desde"));
  const hasta = extremo("barra-hasta", t("foto.barra_hasta"));
  // Los dos extremos no se cruzan: siempre queda al menos una semana.
  desde.addEventListener("input", () => onCambio(Math.min(Number(desde.value), actual[1] - 1), actual[1]));
  hasta.addEventListener("input", () => onCambio(actual[0], Math.max(Number(hasta.value), actual[0] + 1)));
  const tramo = h("span", { class: "rango-tramo", "aria-hidden": "true" });
  const textoDesde = h("span", { id: "rango-desde" });
  const textoHasta = h("span", { id: "rango-hasta" });

  const nodo = h("section", { class: "foto-periodo", "aria-label": t("foto.periodo") },
    h("div", { class: "foto-chips", role: "group", "aria-label": t("foto.periodo") }, chips),
    libre ? h("div", { class: "rango" }, h("span", { class: "rango-pista", "aria-hidden": "true" }, tramo), desde, hasta) : null,
    h("div", { class: "rango-fechas num" }, textoDesde, textoHasta));

  function actualizar(i0, i1) {
    actual = [i0, i1];
    [[desde, i0, textoDesde], [hasta, i1, textoHasta]].forEach(([control, i, texto]) => {
      control.value = String(i);
      control.setAttribute("aria-valuetext", fecha(fechas[i]));
      texto.textContent = fecha(fechas[i]);
    });
    tramo.style.left = `${(100 * i0) / tope}%`;
    tramo.style.width = `${(100 * (i1 - i0)) / tope}%`;
    const elegido = periodoDe(fechas.slice(0, tope + 1), i0, i1, rango);
    permitidos.forEach((id, k) => chips[k].setAttribute("aria-pressed", String(id === elegido)));
  }
  return { nodo, actualizar };
}
