// Gráficos chicos de la ficha: la torta de la cartera (anillo, en SVG, sin librerías).
import { s } from "../dom.js";

const SECTORES = 8; // colores definidos en ficha.css (.sector-0 … .sector-7)

/** Anillo con un sector por tenencia. items: [{ etiqueta, peso }] (los pesos suman 1). */
export function anillo(items, { tam = 188, grosor = 34, etiqueta = "" } = {}) {
  const r = tam / 2 - 2;
  const ri = r - grosor;
  const c = tam / 2;
  const punto = (radio, angulo) => [c + radio * Math.sin(angulo), c - radio * Math.cos(angulo)];
  let acumulado = 0;
  const total = items.reduce((t, x) => t + x.peso, 0) || 1;
  const sectores = items.map((it, k) => {
    const desde = (acumulado / total) * 2 * Math.PI;
    acumulado += it.peso;
    const hasta = Math.min((acumulado / total) * 2 * Math.PI, 2 * Math.PI - 1e-4);
    const grande = hasta - desde > Math.PI ? 1 : 0;
    const [x0, y0] = punto(r, desde);
    const [x1, y1] = punto(r, hasta);
    const [x2, y2] = punto(ri, hasta);
    const [x3, y3] = punto(ri, desde);
    const d = `M${x0} ${y0}A${r} ${r} 0 ${grande} 1 ${x1} ${y1}L${x2} ${y2}A${ri} ${ri} 0 ${grande} 0 ${x3} ${y3}Z`;
    return s("path", { class: `sector sector-${k % SECTORES}`, d }, s("title", {}, it.etiqueta));
  });
  return s("svg", { class: "anillo", width: tam, height: tam, viewBox: `0 0 ${tam} ${tam}`, role: "img", "aria-label": etiqueta }, sectores);
}

export const claseSector = (k) => `sector-${k % SECTORES}`;
