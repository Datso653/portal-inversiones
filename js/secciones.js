// Identidad de cada sección: ícono y color. La usan el menú lateral, la barra y los encabezados.
import { s } from "./dom.js";

// Trazos sobre una grilla de 24 × 24.
const TRAZOS = {
  panel: ["M4 5h16v11H4z", "M7.5 13l3-3.2 2.6 2 3.6-4.3", "M9 20l1.4-4M15 20l-1.4-4"],
  clientes: ["M8.5 11a3 3 0 100-6 3 3 0 000 6z", "M3 19c.5-3.3 2.6-5 5.5-5s5 1.7 5.5 5", "M15.5 11.2a2.6 2.6 0 10-.9-5", "M16.3 14.2c2.6.2 4.2 1.8 4.7 4.8"],
  cruces: ["M3 7c6 0 8 10 18 10", "M3 17c6 0 8-10 18-10", "M12 12.01v-.01"],
  limites: ["M4 17a8 8 0 1116 0", "M12 17l4.2-5.2", "M4 20h16", "M7 9.7l1.2 1.2"],
  usuarios: ["M10 11a3.2 3.2 0 100-6.4A3.2 3.2 0 0010 11z", "M4 19.5c.5-3.5 2.7-5.3 6-5.3", "M14 16.5l2.3 2.3 4.2-4.8"],
  reportes: ["M6 3.5h8.5L19 8v12.5H6z", "M14.5 3.5V8H19", "M9 17v-3M12.5 17v-5.5M16 17v-2"],
  fuentes: ["M12 8.5c4 0 7-1.1 7-2.5S16 3.5 12 3.5 5 4.6 5 6s3 2.5 7 2.5z", "M5 6v12c0 1.4 3 2.5 7 2.5s7-1.1 7-2.5V6", "M5 12c0 1.4 3 2.5 7 2.5s7-1.1 7-2.5"],
  importar: ["M4.5 15.5v4h15v-4", "M12 3.5v11", "M8 10.8l4 4 4-4"],
  cuenta: ["M12 3.5l7 2.6v5.2c0 4.3-2.9 7.4-7 9.2-4.1-1.8-7-4.9-7-9.2V6.1z", "M9 12l2.2 2.2 3.9-4.2"],
  trimestre: ["M4.5 6h15v13.5h-15z", "M4.5 10.5h15", "M8.5 3.5v4M15.5 3.5v4", "M9 15l2 2 4-4"],
  enlaces: ["M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.3 1.3", "M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.3-1.3"],
  revisar: ["M10.5 4.5a6 6 0 100 12 6 6 0 000-12z", "M15 15l4.5 4.5", "M8 10.5l1.8 1.8 3.4-3.6"],
  pizarra: ["M3.5 4.5h17v11h-17z", "M7 20l2.2-4.5M17 20l-2.2-4.5", "M7 12.5l2.6-3 2.3 1.9 3.6-4.1"],
  ficha: ["M5.5 3.5h13v17h-13z", "M8.5 12l2.5-2.5 2 1.8 3-3.3", "M8.5 15.5h7M8.5 18h4"],
  movimientos: ["M7.5 19V5M4 8.5L7.5 5 11 8.5", "M16.5 5v14M13 15.5l3.5 3.5 3.5-3.5"],
  cartera: ["M4 8h16v11.5H4z", "M8.5 8V5.5h7V8", "M4 12.5h16", "M12 11.5v2.5"],
};

/** Ícono de línea de una sección (toma el color de --tinta). */
export function iconoSeccion(id, tam = 24) {
  return s("svg", { class: "icono-seccion", width: tam, height: tam, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", focusable: "false" },
    TRAZOS[id].map((d) => s("path", { d, stroke: "currentColor", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" })));
}

/** Clase que fija --tinta con el color de la sección. */
export const tintaSeccion = (id) => `tinta-${id}`;

/** Sección a la que pertenece una vista ("cliente" vive dentro de Clientes, o es "Mi cartera"). */
export function seccionDeVista(vista, usuario) {
  if (vista === "fichas") return "clientes"; // el lote de fichas sale de la lista de clientes
  if (vista === "guion") return "trimestre"; // el guion prepara la revisión trimestral
  if (vista !== "cliente" && vista !== "resumen") return vista;
  return usuario && usuario.rol === "cliente" ? "cartera" : "clientes";
}
