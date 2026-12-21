// Gráfico de dispersión (puntos + recta de tendencia) para los cruces de datos.
import { s, h, vaciar } from "./dom.js";
import { ticksBonitos, observarAncho } from "./graficos.js";
import { numero } from "./formato.js";

/**
 * cfg: { x:[], y:[] (fracciones), etiquetas:[texto por punto], recta:{alfa, beta},
 *        tituloX, tituloY, ariaLabel }
 * Los ejes se muestran en % (la fracción por 100).
 */
export function graficoDispersion(host, cfg) {
  host.classList.add("grafico");

  function dibujar() {
    const W = host.clientWidth;
    if (W < 240) return; // todavía sin lugar: se dibuja cuando el contenedor toma su ancho
    const angosto = W < 560;
    const H = angosto ? 300 : 400;
    const px = cfg.x.map((v) => v * 100);
    const py = cfg.y.map((v) => v * 100);
    const relleno = (min, max) => (max - min || 1) * 0.08;
    const rx = [Math.min(...px, 0), Math.max(...px, 0)];
    const ry = [Math.min(...py, 0), Math.max(...py, 0)];
    const ticksXs = ticksBonitos(rx[0] - relleno(...rx), rx[1] + relleno(...rx), angosto ? 4 : 6);
    const ticksYs = ticksBonitos(ry[0] - relleno(...ry), ry[1] + relleno(...ry), 5);
    const [x0, x1] = [ticksXs[0], ticksXs[ticksXs.length - 1]];
    const [y0, y1] = [ticksYs[0], ticksYs[ticksYs.length - 1]];
    const decimales = (ticks) => (Math.abs(ticks[1] - ticks[0]) < 1 ? 1 : 0);
    const m = { t: 12, r: 16, b: 52, l: 56 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * pw;
    const Y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * ph;

    host.style.height = `${H}px`;
    const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": cfg.ariaLabel || "" });
    ticksYs.forEach((v) => svg.append(
      s("line", { class: "grilla", x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v) }),
      s("text", { class: "eje-txt", x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }, numero(v, decimales(ticksYs))),
    ));
    ticksXs.forEach((v) => svg.append(
      s("line", { class: "grilla grilla-v", x1: X(v), x2: X(v), y1: m.t, y2: m.t + ph }),
      s("text", { class: "eje-txt", x: X(v), y: m.t + ph + 18, "text-anchor": "middle" }, numero(v, decimales(ticksXs))),
    ));
    // Ejes en cero
    svg.append(
      s("line", { class: "linea-base", x1: X(0), x2: X(0), y1: m.t, y2: m.t + ph }),
      s("line", { class: "linea-base", x1: m.l, x2: m.l + pw, y1: Y(0), y2: Y(0) }),
      s("text", { class: "eje-titulo", x: m.l + pw / 2, y: H - 8, "text-anchor": "middle" }, cfg.tituloX),
      s("text", { class: "eje-titulo", transform: `translate(14 ${m.t + ph / 2}) rotate(-90)`, "text-anchor": "middle" }, cfg.tituloY),
    );

    // Puntos y recta de tendencia
    const puntos = px.map((vx, i) => s("circle", { class: "punto-disp", cx: X(vx), cy: Y(py[i]), r: 4.5 }));
    svg.append(...puntos);
    const yRecta = (vx) => cfg.recta.alfa * 100 + cfg.recta.beta * vx;
    svg.append(s("line", { class: "recta", x1: X(x0), y1: Y(yRecta(x0)), x2: X(x1), y2: Y(yRecta(x1)) }));

    const tip = h("div", { class: "tooltip", hidden: true });
    vaciar(host).append(svg, tip);

    // Tooltip del punto más cercano (a menos de 30 px)
    const capa = s("rect", { class: "capa", x: m.l, y: m.t, width: pw, height: ph });
    svg.append(capa);
    let activo = null;
    const mostrar = (ev) => {
      const r = svg.getBoundingClientRect();
      const mx = ev.clientX - r.left;
      const my = ev.clientY - r.top;
      let mejor = -1;
      let dMin = 30 * 30;
      px.forEach((vx, i) => {
        const d = (X(vx) - mx) ** 2 + (Y(py[i]) - my) ** 2;
        if (d < dMin) { dMin = d; mejor = i; }
      });
      if (activo !== null) puntos[activo].classList.remove("activo");
      activo = mejor >= 0 ? mejor : null;
      if (activo === null) { tip.hidden = true; return; }
      puntos[activo].classList.add("activo");
      vaciar(tip).append(
        h("div", { class: "tip-fecha" }, cfg.etiquetas[activo]),
        h("div", { class: "tip-fila" }, h("span", { class: "tip-nombre" }, cfg.tituloX), h("span", { class: "num" }, `${numero(px[activo], 2)} %`)),
        h("div", { class: "tip-fila" }, h("span", { class: "tip-nombre" }, cfg.tituloY), h("span", { class: "num" }, `${numero(py[activo], 2)} %`)));
      tip.hidden = false;
      const derecha = X(px[activo]) < W * 0.55;
      tip.style.left = `${X(px[activo]) + (derecha ? 14 : -14)}px`;
      tip.style.transform = derecha ? "none" : "translateX(-100%)";
      tip.style.top = `${m.t + 6}px`;
    };
    capa.addEventListener("pointermove", mostrar);
    capa.addEventListener("pointerdown", mostrar);
    capa.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse") { tip.hidden = true; } });
  }

  observarAncho(host, dibujar);
  return { actualizar(nuevo) { Object.assign(cfg, nuevo); dibujar(); } };
}
