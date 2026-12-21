// Constructores de nodos DOM.
// Todo texto entra como nodo de texto (nunca innerHTML): lo que venga de los datos
// o del usuario queda siempre escapado.

const NS_SVG = "http://www.w3.org/2000/svg";

/** Aplica atributos, clases y eventos a un nodo. `onclick: fn` agrega un listener. */
function aplicar(el, attrs) {
  for (const [clave, valor] of Object.entries(attrs || {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave.startsWith("on") && typeof valor === "function") {
      el.addEventListener(clave.slice(2).toLowerCase(), valor);
    } else if (clave === "style" && typeof valor === "object") {
      for (const [prop, v] of Object.entries(valor)) {
        if (prop.startsWith("--")) el.style.setProperty(prop, v);
        else el.style[prop] = v;
      }
    } else if ((clave === "value" || clave === "checked" || clave === "selected") && el instanceof HTMLElement) {
      el[clave] = valor;
    } else {
      el.setAttribute(clave, valor === true ? "" : String(valor));
    }
  }
}

function agregar(el, hijos) {
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

/** h("div", {class: "x"}, "texto", otroNodo) → elemento HTML. */
export const h = (tag, attrs, ...hijos) => agregar((() => {
  const el = document.createElement(tag);
  aplicar(el, attrs);
  return el;
})(), hijos);

/** s("path", {d: "..."}) → elemento SVG. */
export const s = (tag, attrs, ...hijos) => agregar((() => {
  const el = document.createElementNS(NS_SVG, tag);
  aplicar(el, attrs);
  return el;
})(), hijos);

/** Vacía un nodo. */
export function vaciar(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Reemplaza el contenido de un nodo por los hijos indicados. */
export function montar(el, ...hijos) {
  vaciar(el);
  return agregar(el, hijos);
}
