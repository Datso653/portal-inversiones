// Dibujos de los encabezados. No son decorado suelto: cada uno usa las series reales o simuladas
// que ya tiene el portal, dibujadas con trazo de tiza sobre fondo oscuro.
import { s } from "./dom.js";
import { estado } from "./estado.js";
import { t } from "./i18n.js";
import { obtenerCliente, obtenerClientes, serieBench } from "./datos.js";

const W = 760;
const H = 300;

const extremos = (series) => {
  const todos = series.flat();
  return [Math.min(...todos), Math.max(...todos)];
};

/** Trazo SVG de una serie dentro de una caja. */
export function trazo(valores, { x0, x1, y0, y1, min, max }) {
  const paso = (x1 - x0) / (valores.length - 1);
  return valores.map((v, i) =>
    `${i ? "L" : "M"}${(x0 + i * paso).toFixed(1)},${(y1 - ((v - min) / (max - min || 1)) * (y1 - y0)).toFixed(1)}`).join(" ");
}

const lienzo = (...hijos) => s("svg", { class: "banner-arte", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMaxYMid meet", "aria-hidden": "true", focusable: "false" }, ...hijos);
const tiza = (x, y, texto, giro = 0, tam = 27) =>
  s("text", { class: "tiza", x, y, "font-size": tam, transform: `rotate(${giro} ${x} ${y})` }, texto);

/** Líneas con su punta; `dy` ubica el nombre de la serie respecto de esa punta. */
function lineas(series, caja) {
  const [min, max] = extremos(series.map((x) => x.valores));
  return series.map(({ valores, clase, nombre, dy }) => {
    const d = trazo(valores, { ...caja, min, max });
    const [xf, yf] = d.split(/[ML]/).pop().trim().split(",").map(Number);
    return [
      s("path", { class: `arte-linea ${clase}`, d }),
      s("circle", { class: `arte-punta ${clase}`, cx: xf, cy: yf, r: clase === "fuerte" ? 7 : 4.5 }),
      nombre ? tiza(xf + 15, yf + dy, nombre, -4, 26) : null,
    ];
  });
}

const variaciones = (serie) => serie.slice(1).map((v, i) => 100 * (v / serie[i] - 1));

const DIBUJOS = {
  // Tres referencias reales del año, en pesos.
  panel: () => lienzo(lineas([
    { valores: serieBench("dolar_mep", "ARS"), clase: "tenue", nombre: t("bench.corto.dolar_mep"), dy: 24 },
    { valores: serieBench("sp500", "ARS"), clase: "media", nombre: "S&P 500", dy: -2 },
    { valores: serieBench("inflacion", "ARS"), clase: "fuerte", nombre: t("bench.corto.inflacion"), dy: 8 },
  ], { x0: 40, x1: 628, y0: 58, y1: 240 })),

  // Una placa por cartera, con su propia curva del año.
  clientes: () => lienzo(["c02", "c04", "c03", "c09"].map((id, k) => {
    const serie = obtenerCliente(id).twr_ars;
    const x = 100 + k * 138;
    const y = 104 - k * 16;
    return s("g", { transform: `translate(${x} ${y}) skewY(-9)` },
      s("rect", { class: "placa", width: 196, height: 132, rx: 5 }),
      s("path", { class: `arte-linea ${k === 3 ? "fuerte" : "media"}`, d: trazo(serie, { x0: 16, x1: 180, y0: 28, y1: 108, min: 90, max: 138 }) }));
  })),

  // La cartera elegida arriba de su inflación.
  cliente: (id) => lienzo(lineas([
    { valores: serieBench("inflacion", estado.moneda), clase: "media" },
    { valores: obtenerCliente(id)[estado.moneda === "USD" ? "twr_usd" : "twr_ars"], clase: "fuerte" },
  ], { x0: 40, x1: 690, y0: 60, y1: 238 })),

  // Semanas reales: S&P 500 contra bonos en dólares.
  cruces: () => {
    const a = variaciones(serieBench("sp500", "USD"));
    const b = variaciones(serieBench("bonos_usd", "USD"));
    const media = (v) => v.reduce((x, y) => x + y, 0) / v.length;
    const [ma, mb] = [media(a), media(b)];
    const beta = a.reduce((x, v, i) => x + (v - ma) * (b[i] - mb), 0) / a.reduce((x, v) => x + (v - ma) ** 2, 0);
    const recta = (v) => mb + beta * (v - ma);
    const X = (v) => 420 + v * 62;
    const Y = (v) => 150 - v * 24;
    return lienzo(
      s("path", { class: "arte-eje", d: `M150 150H700 M420 30V270` }),
      s("path", { class: "arte-linea fuerte", d: `M${X(-3.7)} ${Y(recta(-3.7))}L${X(4)} ${Y(recta(4))}` }),
      a.map((v, i) => (Math.abs(v) < 4.3 && Math.abs(b[i]) < 4.9 ? s("circle", { class: "arte-semana", cx: X(v).toFixed(1), cy: Y(b[i]).toFixed(1), r: 5 }) : null)),
      tiza(560, 60, "S&P 500", -5), tiza(178, 92, t("bench.corto.bonos_usd"), -4, 25));
  },

  // Uso del límite de renta variable, bonos o futuros en cada cartera.
  limites: () => {
    const usos = obtenerClientes().map((c) => Math.max(...c.limites.filter((l) => l.tipo === "max").map((l) => l.actual / l.limite)));
    return lienzo(
      usos.map((u, i) => {
        const alto = Math.min(u, 1.25) * 165;
        return s("rect", { class: u > 1 ? "barra-arte pasada" : "barra-arte", x: 266 + i * 38, y: 262 - alto, width: 24, height: alto, rx: 2 });
      }),
      s("path", { class: "arte-limite", d: "M250 97H722" }), tiza(604, 84, t("nav.limites").toLowerCase(), -3));
  },

  // Personas alrededor de una misma información.
  usuarios: () => {
    const nodos = [[250, 92], [330, 232], [560, 62], [668, 166], [556, 244], [196, 196]];
    return lienzo(
      nodos.map(([x, y]) => s("path", { class: "arte-hilo", d: `M440 154Q${(x + 440) / 2} ${y} ${x} ${y}` })),
      s("circle", { class: "nodo-halo", cx: 440, cy: 154, r: 62 }), s("circle", { class: "nodo-halo", cx: 440, cy: 154, r: 40 }),
      s("circle", { class: "nodo-centro", cx: 440, cy: 154, r: 17 }),
      nodos.map(([x, y], k) => [s("circle", { class: "nodo", cx: x, cy: y, r: 17 }), s("circle", { class: k % 2 ? "nodo-punto" : "nodo-punto claro", cx: x, cy: y, r: 5 })]));
  },

  // Tres hojas sobre la mesa; la última trae la curva del cliente.
  reportes: () => lienzo([[-13, 190, 74], [-4, 330, 46], [7, 486, 34]].map(([giro, x, y], k) =>
    s("g", { transform: `translate(${x} ${y}) rotate(${giro} 85 115)` },
      s("rect", { class: "hoja-arte", width: 170, height: 232, rx: 3 }),
      s("path", { class: "renglon fuerte", d: "M20 32H96" }), s("path", { class: "renglon", d: "M20 50H150M20 64H134" }),
      s("path", { class: `arte-linea ${k === 2 ? "fuerte" : "media"}`, d: trazo(obtenerCliente(["c04", "c03", "c02"][k]).twr_ars, { x0: 20, x1: 150, y0: 88, y1: 150, min: 95, max: 132 }) }),
      s("path", { class: "renglon", d: "M20 176H150M20 190H150M20 204H110" })))),

  // Dos hojas con renglones que se vuelven la curva de una cartera.
  importar: () => lienzo(
    [[-8, 70, 56], [5, 214, 92]].map(([giro, x, y]) => s("g", { transform: `translate(${x} ${y}) rotate(${giro} 70 90)` },
      s("rect", { class: "hoja-arte", width: 140, height: 182, rx: 3 }),
      s("path", { class: "renglon fuerte", d: "M16 28H76" }),
      s("path", { class: "renglon", d: "M16 50H124M16 66H110M16 82H124M16 98H96M16 114H124M16 130H104" }))),
    s("path", { class: "arte-hilo", d: "M372 178Q420 178 470 150" }),
    lineas([{ valores: obtenerCliente("c03").twr_ars, clase: "fuerte" }], { x0: 480, x1: 730, y0: 72, y1: 226 }),
    tiza(380, 150, "Python", -5, 28)),

  // Seis dígitos y la vuelta de 30 segundos del código de la app autenticadora.
  cuenta: () => lienzo(
    [4, 8, 2, 9, 1, 6].map((digito, k) => s("g", { transform: `translate(${200 + k * 80} ${72 + (k % 2) * 14})` },
      s("rect", { class: "placa", width: 64, height: 86, rx: 7 }), tiza(14, 62, String(digito), 0, 52))),
    s("path", { class: "arte-linea fuerte", d: "M214 214A120 120 0 0 0 646 214" }),
    s("circle", { class: "arte-punta fuerte", cx: 646, cy: 214, r: 7 }),
    tiza(430, 258, "30 s", -3, 30)),

  // Los cuatro trimestres; el último lleva la curva que se le manda al cliente.
  trimestre: () => lienzo([1, 2, 3, 4].map((q, k) => s("g", { transform: `translate(${190 + k * 140} ${96 - k * 14})` },
    s("rect", { class: "placa", width: 122, height: 148, rx: 7 }), tiza(16, 42, `T${q}`, -3, 34),
    s("path", { class: `arte-linea ${k === 3 ? "fuerte" : "media"}`, d: trazo(obtenerCliente(["c04", "c03", "c02", "c09"][k]).twr_ars, { x0: 16, x1: 106, y0: 66, y1: 122, min: 90, max: 138 }) })))),

  // Un enlace por cliente: de la mesa del asesor salen hilos, y cada uno llega a su propia curva.
  enlaces: () => lienzo(
    s("circle", { class: "nodo-halo", cx: 250, cy: 150, r: 44 }), s("circle", { class: "nodo-centro", cx: 250, cy: 150, r: 14 }),
    ["c04", "c03", "c02"].map((id, k) => [
      s("path", { class: "arte-hilo", d: `M266 150Q400 ${150 + (k - 1) * 20} 520 ${66 + k * 84}` }),
      s("g", { transform: `translate(520 ${30 + k * 84})` }, s("rect", { class: "placa", width: 150, height: 72, rx: 7 }),
        s("path", { class: `arte-linea ${k === 1 ? "fuerte" : "media"}`, d: trazo(obtenerCliente(id).twr_ars, { x0: 14, x1: 136, y0: 14, y1: 58, min: 90, max: 138 }) }))])),

  // La ficha: la curva de la cuotaparte sobre una hoja y la fila de los doce meses.
  ficha: () => lienzo(
    s("rect", { class: "hoja-arte", x: 196, y: 34, width: 500, height: 236, rx: 4 }),
    s("path", { class: "renglon fuerte", d: "M222 62H330" }),
    s("path", { class: "arte-linea fuerte", d: trazo(obtenerCliente("c02").twr_ars, { x0: 222, x1: 670, y0: 82, y1: 172, min: 96, max: 126 }) }),
    Array.from({ length: 12 }, (_, k) => s("rect", { class: "placa", x: 222 + k * 37.5, y: 196, width: 30, height: 20, rx: 3 }))),

  // Una curva con el salto que hay que mirar, bajo la lupa.
  revisar: () => lienzo(
    s("path", { class: "arte-linea media", d: "M60 220L150 200L240 208L330 176L420 182L470 92L520 172L610 140L700 128" }),
    s("circle", { class: "nodo-halo", cx: 470, cy: 92, r: 58 }),
    s("path", { class: "arte-hilo", d: "M512 134L560 196" }), tiza(540, 72, "?", 6, 52)),

  // Las fuentes, y todas llegan al mismo punto.
  fuentes: () => {
    const lista = [["BCRA", 392, 58], ["INDEC", 556, 50], ["ArgentinaDatos", 452, 112], ["data912", 470, 214], ["Yahoo Finance", 500, 270]];
    return lienzo(
      lista.map(([, x, y]) => s("path", { class: "arte-hilo", d: `M${x + 50} ${y + 6}Q${x + 130} ${(y + 160) / 2} 690 160` })),
      s("circle", { class: "nodo-halo", cx: 696, cy: 160, r: 40 }), s("circle", { class: "nodo-centro", cx: 696, cy: 160, r: 14 }),
      lista.map(([texto, x, y], k) => tiza(x - 40, y, texto, k % 2 ? 3 : -4, 30)));
  },
};

export const arteSeccion = (seccion, id) => (DIBUJOS[seccion] ? DIBUJOS[seccion](id) : null);
