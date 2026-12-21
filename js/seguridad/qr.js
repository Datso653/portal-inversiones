// Código QR para el alta del doble factor. Usa qrcode-generator (MIT) desde cdnjs, con versión fija y huella (SRI),
// y dibuja el SVG nodo por nodo (nunca con innerHTML). Si la librería no se puede bajar, el alta sigue con la clave escrita.
import { s } from "../dom.js";
import { cargarScript } from "../scripts-externos.js";

const URL_LIBRERIA = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
const SRI_LIBRERIA = "sha384-mZT2gIty7ZDdOGkxfP6joZcYdMW1Jvj9dRlfpTmaJAKKXTqzygtB22k7FLe+KZC1";
const MARGEN = 4; // módulos en blanco alrededor, como pide la norma

/** Trazo SVG con un cuadradito por cada módulo oscuro. */
function trazoDe(qr, cantidad) {
  const partes = [];
  for (let fila = 0; fila < cantidad; fila += 1) {
    for (let col = 0; col < cantidad; col += 1) {
      if (qr.isDark(fila, col)) partes.push(`M${col + MARGEN} ${fila + MARGEN}h1v1h-1z`);
    }
  }
  return partes.join("");
}

/** Devuelve un <svg> con el QR del texto. Siempre negro sobre blanco, también en el tema oscuro, para que se pueda escanear. */
export async function dibujarQr(texto, etiqueta) {
  await cargarScript(URL_LIBRERIA, SRI_LIBRERIA);
  const qr = globalThis.qrcode(0, "M");
  qr.addData(texto);
  qr.make();
  const cantidad = qr.getModuleCount();
  const lado = cantidad + MARGEN * 2;
  return s("svg", { class: "qr", viewBox: `0 0 ${lado} ${lado}`, role: "img", "aria-label": etiqueta, "shape-rendering": "crispEdges" },
    s("rect", { width: lado, height: lado, fill: "#fff" }),
    s("path", { d: trazoDe(qr, cantidad), fill: "#000" }));
}
