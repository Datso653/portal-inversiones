// Avisos (toasts) y ventanas modales propias. Nada de alert/confirm/prompt.
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { icono } from "./componentes.js";

/** Aviso breve abajo de la pantalla. tono: pos | neg | neutro */
export function toast(texto, tono = "neutro") {
  const caja = document.getElementById("toasts");
  if (!caja) return;
  const nodo = h("div", { class: `toast toast-${tono}`, role: "status" }, texto);
  caja.append(nodo);
  setTimeout(() => nodo.remove(), 5200);
}

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Abre una ventana modal. `acciones`: [{ texto, tono, onclick(cerrar) }]. `alCerrar` se llama siempre que se cierra (Esc, fondo, X o botón).
 * Devuelve { cerrar }. Se cierra con Esc, con el fondo o con la X.
 */
export function abrirModal({ titulo, cuerpo, acciones = [], id = "modal", alCerrar }) {
  const previo = document.activeElement;
  const idTitulo = `${id}-titulo`;
  const cerrar = () => {
    fondo.remove();
    document.removeEventListener("keydown", teclas);
    if (previo && previo.focus) previo.focus();
    if (alCerrar) alCerrar();
  };
  const teclas = (ev) => {
    if (ev.key === "Escape") return cerrar();
    if (ev.key !== "Tab") return;
    const lista = [...dialogo.querySelectorAll(ENFOCABLES)];
    if (!lista.length) return;
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    if (ev.shiftKey && document.activeElement === primero) { ev.preventDefault(); ultimo.focus(); }
    else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primero.focus(); }
  };
  const dialogo = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": idTitulo, id },
    h("div", { class: "modal-cab" },
      h("h2", { id: idTitulo }, titulo),
      h("button", { type: "button", class: "btn-icono", "aria-label": t("comun.cerrar"), onclick: cerrar }, icono("cerrar"))),
    h("div", { class: "modal-cuerpo" }, cuerpo),
    h("div", { class: "modal-pie" }, acciones.map((a) =>
      h("button", { type: "button", class: `btn btn-${a.tono || "secundario"}`, onclick: () => a.onclick(cerrar) }, a.texto))));
  const fondo = h("div", { class: "modal-fondo", onmousedown: (ev) => { if (ev.target === fondo) cerrar(); } }, dialogo);
  document.body.append(fondo);
  document.addEventListener("keydown", teclas);
  const primero = dialogo.querySelector("input, select, textarea") || dialogo.querySelector("button");
  if (primero) primero.focus();
  return { cerrar };
}
