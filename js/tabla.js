// Constructor de tablas: ordenables, con el patrón "stack" en pantallas angostas
// (cada fila se vuelve una tarjeta con la etiqueta de cada columna).
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { icono } from "./componentes.js";

const INTERACTIVOS = "a, button, select, input, textarea, label";

/**
 * columnas: [{ id, etiqueta, render(fila), num, ordenable, principal, ocultaVacia }]
 * orden: { col, dir }  ·  onOrden(colId)  ·  filaHref(fila) → "#cliente-c02"
 */
export function tabla({ columnas, filas, orden, onOrden, vacio, filaHref, clase = "", caption }) {
  const cabecera = h("tr", {}, columnas.map((col) => {
    const activa = orden && orden.col === col.id;
    const th = h("th", {
      scope: "col", class: col.num ? "num" : "",
      "aria-sort": activa ? (orden.dir > 0 ? "ascending" : "descending") : null,
    });
    if (col.ordenable && onOrden) {
      th.append(h("button", { type: "button", class: `th-orden${activa ? " activa" : ""}`, onclick: () => onOrden(col.id) },
        col.etiqueta, icono("orden", 14)));
    } else {
      th.append(col.etiqueta);
    }
    return th;
  }));

  const cuerpo = h("tbody", {}, filas.map((fila) => {
    const tr = h("tr", { class: filaHref ? "fila-link" : "" }, columnas.map((col) => {
      const contenido = col.render(fila);
      const vacia = contenido === null || contenido === undefined || contenido === "" || contenido === "—";
      return h("td", {
        "data-label": col.etiqueta,
        class: `${col.num ? "num" : ""}${col.principal ? " principal" : ""}${col.ocultaVacia && vacia ? " vacia" : ""}`.trim(),
      }, contenido);
    }));
    if (filaHref) {
      tr.addEventListener("click", (ev) => {
        if (ev.target.closest(INTERACTIVOS)) return;
        location.hash = filaHref(fila);
      });
    }
    return tr;
  }));

  if (!filas.length) {
    cuerpo.append(h("tr", {}, h("td", { colspan: columnas.length, class: "tabla-vacia" }, vacio || t("tabla.vacia"))));
  }

  return h("div", { class: "tabla-wrap" },
    h("table", { class: `tabla stack ${clase}`.trim() },
      caption ? h("caption", { class: "solo-lectores" }, caption) : null,
      h("thead", {}, cabecera), cuerpo));
}

/** Ordena una lista según la columna y dirección actuales (usa `col.valor(fila)`). */
export function ordenar(filas, columnas, orden) {
  const col = columnas.find((c) => c.id === orden.col);
  if (!col || !col.valor) return filas;
  return [...filas].sort((a, b) => {
    const va = col.valor(a);
    const vb = col.valor(b);
    const r = typeof va === "string" ? va.localeCompare(vb) : va - vb;
    return r * orden.dir;
  });
}
