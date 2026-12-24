// Gráficos propios en SVG (sin librerías): líneas con tooltip y marcas, y barras en HTML.
import { s, h, vaciar } from "./dom.js";
import { fecha, fechaCorta, mesCorto, pct } from "./formato.js";
import { t } from "./i18n.js";

const observadores = new Set();

/** Desconecta los ResizeObserver de los gráficos de la vista anterior. */
export function liberarGraficos() {
  observadores.forEach((o) => o.disconnect());
  observadores.clear();
}

/** Redibuja `dibujar` cada vez que cambia el ancho de `host` (y una vez al empezar). */
export function observarAncho(host, dibujar) {
  const observador = new ResizeObserver(() => dibujar());
  observador.observe(host);
  observadores.add(observador);
  dibujar();
}

// ---------- Escalas ----------

/** Marcas "lindas" para el eje Y (pasos de 1, 2, 5 × 10^n). */
export function ticksBonitos(min, max, objetivo = 5) {
  const rango = max - min || 1;
  const crudo = rango / objetivo;
  const mag = 10 ** Math.floor(Math.log10(crudo));
  const f = crudo / mag;
  const paso = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const ini = Math.floor(min / paso) * paso;
  const fin = Math.ceil(max / paso) * paso;
  const lista = [];
  for (let v = ini; v <= fin + paso / 2; v += paso) lista.push(Math.round(v / paso) * paso);
  return lista;
}

/** Marcas del eje X: un mes de por medio si el rango es largo, o días repartidos si es corto. */
function ticksX(fechas, ancho) {
  const maxTicks = Math.max(2, Math.floor(ancho / 76));
  const dias = (new Date(fechas[fechas.length - 1]) - new Date(fechas[0])) / 864e5;
  if (dias > 120) {
    const inicios = [];
    let previo = "";
    fechas.forEach((f, i) => {
      if (f.slice(0, 7) !== previo) {
        previo = f.slice(0, 7);
        inicios.push(i);
      }
    });
    const lista = inicios.filter((i) => i >= 2);
    const paso = Math.ceil(lista.length / maxTicks);
    // Si son varios años, el mes solo no alcanza: se agrega el año.
    const conAnio = (f) => (dias > 400 ? `${mesCorto(f)} ${f.slice(2, 4)}` : mesCorto(f));
    return lista.filter((_, k) => k % paso === 0).map((i) => ({ i, texto: conAnio(fechas[i]) }));
  }
  const k = Math.min(maxTicks, fechas.length);
  return Array.from({ length: k }, (_, j) => {
    const i = Math.round((j * (fechas.length - 1)) / (k - 1 || 1));
    return { i, texto: fechaCorta(fechas[i]) };
  });
}

/** Separa etiquetas que se pisan en el borde derecho (mínimo `hueco` px entre ellas). */
function separarEtiquetas(items, hueco, minY, maxY) {
  const orden = [...items].sort((a, b) => a.y - b.y);
  orden.forEach((it, k) => {
    it.ly = k === 0 ? Math.max(it.y, minY) : Math.max(it.y, orden[k - 1].ly + hueco);
  });
  if (orden.length && orden[orden.length - 1].ly > maxY) {
    orden[orden.length - 1].ly = maxY;
    for (let k = orden.length - 2; k >= 0; k--) orden[k].ly = Math.min(orden[k].ly, orden[k + 1].ly - hueco);
  }
  return orden;
}

// ---------- Gráfico de líneas ----------

/**
 * Dibuja un gráfico de líneas en `host` y lo redibuja cuando cambia el ancho.
 * cfg: { fechas, series:[{id, etiqueta, valores, color, ancho, dash, principal}], marcas:[{i, tipo}],
 *        base, altura, formatoEje(v), formatoPunto(v, serie), extraTooltip(i), ariaLabel, sinEtiquetasFin }
 */
export function graficoLineas(host, cfg) {
  host.classList.add("grafico");

  function dibujar() {
    const W = host.clientWidth;
    if (W < 240) return; // todavía sin lugar: se dibuja cuando el contenedor toma su ancho
    const angosto = W < 560;
    const H = cfg.altura || (angosto ? 270 : 360);
    const n = cfg.fechas.length;
    const series = cfg.series.filter((sr) => sr.valores.length === n);

    let min = Infinity;
    let max = -Infinity;
    for (const sr of series) for (const v of sr.valores) { if (v === null) continue; min = Math.min(min, v); max = Math.max(max, v); }
    if (cfg.base !== undefined) { min = Math.min(min, cfg.base); max = Math.max(max, cfg.base); }
    const relleno = (max - min || 1) * 0.06;
    const ticks = ticksBonitos(min - relleno, max + relleno, angosto ? 4 : 5);
    const y0 = ticks[0];
    const y1 = ticks[ticks.length - 1];
    const etiquetasY = ticks.map(cfg.formatoEje);
    const margen = {
      t: 14,
      b: 30,
      l: Math.max(34, Math.max(...etiquetasY.map((x) => x.length)) * 7.8 + 14),
      r: cfg.sinEtiquetasFin ? 16 : angosto ? 72 : 156,
    };
    const pw = W - margen.l - margen.r;
    const ph = H - margen.t - margen.b;
    const X = (i) => margen.l + (n > 1 ? (i / (n - 1)) * pw : 0);
    const Y = (v) => margen.t + (1 - (v - y0) / (y1 - y0)) * ph;

    host.style.height = `${H}px`;
    const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": cfg.ariaLabel || "" });

    // Grilla y eje Y
    ticks.forEach((v, k) => {
      svg.append(
        s("line", { class: "grilla", x1: margen.l, x2: margen.l + pw, y1: Y(v), y2: Y(v) }),
        s("text", { class: "eje-txt", x: margen.l - 8, y: Y(v) + 4, "text-anchor": "end" }, etiquetasY[k]),
      );
    });
    if (cfg.base !== undefined) svg.append(s("line", { class: "linea-base", x1: margen.l, x2: margen.l + pw, y1: Y(cfg.base), y2: Y(cfg.base) }));
    // Eje X
    ticksX(cfg.fechas, pw).forEach(({ i, texto }) => {
      svg.append(s("text", { class: "eje-txt", x: X(i), y: H - 8, "text-anchor": "middle" }, texto));
    });

    // Líneas: primero los benchmarks, la cartera al final (queda encima)
    const orden = [...series].sort((a, b) => Number(!!a.principal) - Number(!!b.principal));
    for (const sr of orden) {
      // Una serie puede arrancar más tarde (null antes de su primer dato): la línea empieza ahí.
      let pluma = "M";
      const d = sr.valores.map((v, i) => {
        if (v === null) { pluma = "M"; return ""; }
        const tramo = `${pluma}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
        pluma = "L";
        return tramo;
      }).filter(Boolean).join(" ");
      svg.append(s("path", {
        class: "serie", d, fill: "none", "stroke-width": sr.ancho || 2, "stroke-dasharray": sr.dash || null,
        style: { stroke: sr.color },
      }));
    }

    // Una serie que arranca más tarde (un fondo que nació después) marca su fecha: línea punteada, punto
    // donde empieza y el nombre arriba. Si dos nombres caen cerca, el segundo baja un renglón.
    const renglones = [];
    for (const sr of orden) {
      const k = sr.valores.findIndex((v) => v !== null);
      if (k <= 0 || sr.principal) continue;
      const x = X(k);
      svg.append(s("line", { class: "inicio-guia", x1: x, x2: x, y1: margen.t, y2: margen.t + ph, style: { stroke: sr.color } }));
      svg.append(s("circle", { class: "inicio-serie", cx: x, cy: Y(sr.valores[k]), r: 4.5, style: { fill: sr.color } }));
      if (!sr.etiquetaInicio) continue;
      const largo = sr.etiquetaInicio.length * 6.6;
      const izquierda = x + 6 + largo > margen.l + pw;
      const desde = izquierda ? x - 6 - largo : x + 6;
      let renglon = 0;
      while (renglones.some((r) => r.renglon === renglon && desde < r.hasta + 12 && desde + largo > r.desde - 12)) renglon += 1;
      renglones.push({ renglon, desde, hasta: desde + largo });
      svg.append(s("text", {
        class: "inicio-serie-txt", x: izquierda ? x - 6 : x + 6, y: margen.t + 12 + renglon * 16,
        "text-anchor": izquierda ? "end" : "start", style: { fill: sr.color },
      }, sr.etiquetaInicio));
    }

    // Marcas de aportes (triángulo lleno) y retiros (triángulo hueco) sobre la línea principal
    const principal = series.find((sr) => sr.principal) || series[series.length - 1];
    for (const m of cfg.marcas || []) {
      if (!principal || m.i < 0 || m.i >= n) continue;
      const x = X(m.i);
      const y = Y(principal.valores[m.i]);
      const aporte = m.tipo === "aporte";
      const d = aporte
        ? `M${x},${y - 9} L${x + 6.5},${y + 3} L${x - 6.5},${y + 3} Z`
        : `M${x},${y + 9} L${x + 6.5},${y - 3} L${x - 6.5},${y - 3} Z`;
      svg.append(s("path", { class: aporte ? "marca marca-aporte" : "marca marca-retiro", d, style: { stroke: principal.color, fill: aporte ? principal.color : "var(--bg-elev)" } }));
    }

    // Etiquetas al final de cada línea, en el espacio libre de la derecha
    if (!cfg.sinEtiquetasFin) {
      const items = series.filter((sr) => sr.valores[n - 1] !== null).map((sr) => {
        const v = sr.valores[n - 1];
        const valor = cfg.formatoPunto(v, sr);
        return { sr, y: Y(v), texto: angosto || !sr.etiqueta ? valor : `${sr.etiqueta} ${valor}` };
      });
      for (const it of separarEtiquetas(items, 16, margen.t + 6, margen.t + ph)) {
        svg.append(
          s("circle", { cx: X(n - 1), cy: it.y, r: it.sr.principal ? 4 : 3, style: { fill: it.sr.color } }),
          s("text", {
            class: `etiqueta-fin${it.sr.principal ? " principal" : ""}`, x: X(n - 1) + 9, y: it.ly + 4,
            style: { fill: it.sr.color },
          }, it.texto),
        );
      }
    }

    // Capa interactiva: guía vertical, puntos y tooltip
    const guia = s("line", { class: "guia", y1: margen.t, y2: margen.t + ph });
    const puntos = series.map((sr) => s("circle", { r: 4.5, class: "punto-hover", style: { stroke: sr.color } }));
    const grupo = s("g", { class: "hover", style: { display: "none" } }, guia, ...puntos);
    const capa = s("rect", { class: "capa", x: margen.l, y: margen.t, width: pw, height: ph });
    svg.append(grupo, capa);

    const tip = h("div", { class: "tooltip", hidden: true });
    vaciar(host).append(svg, tip);

    const mostrar = (ev) => {
      const r = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - r.left - margen.l) / pw) * (n - 1))));
      const px = X(i);
      guia.setAttribute("x1", px);
      guia.setAttribute("x2", px);
      series.forEach((sr, k) => {
        const v = sr.valores[i];
        puntos[k].style.display = v === null ? "none" : "";
        if (v === null) return;
        puntos[k].setAttribute("cx", px);
        puntos[k].setAttribute("cy", Y(v));
      });
      grupo.style.display = "";
      const filas = series
        .map((sr) => ({ sr, v: sr.valores[i] }))
        .filter(({ v }) => v !== null)
        .sort((a, b) => b.v - a.v)
        .map(({ sr, v }) => h("div", { class: "tip-fila" },
          h("span", { class: "punto", style: { background: sr.color } }),
          h("span", { class: "tip-nombre" }, sr.etiqueta || ""),
          h("span", { class: "num" }, cfg.formatoPunto(v, sr))));
      const extras = (cfg.extraTooltip ? cfg.extraTooltip(i) : []).map((txt) => h("div", { class: "tip-extra" }, txt));
      vaciar(tip).append(h("div", { class: "tip-fecha" }, fecha(cfg.fechas[i])), ...filas, ...extras);
      tip.hidden = false;
      const derecha = px < W * 0.55;
      tip.style.left = `${px + (derecha ? 14 : -14)}px`;
      tip.style.transform = derecha ? "none" : "translateX(-100%)";
      tip.style.top = `${margen.t + 6}px`;
    };
    const ocultar = () => {
      grupo.style.display = "none";
      tip.hidden = true;
    };
    capa.addEventListener("pointermove", mostrar);
    capa.addEventListener("pointerdown", mostrar);
    capa.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse") ocultar(); });
  }

  observarAncho(host, dibujar);

  return {
    actualizar(nuevo) {
      Object.assign(cfg, nuevo);
      dibujar();
    },
  };
}

// ---------- Barras en HTML ----------

/** Ancho común de la columna de valores (en caracteres de la fuente mono), para que todas las barras midan igual. */
const anchoValor = (items) => `${Math.max(...items.map((x) => (x.texto || "").length)) + 1}ch`;

/** Barras divergentes (positivas a la derecha, negativas a la izquierda) con el cero alineado. */
export function barrasDivergentes(items) {
  const maxPos = Math.max(0, ...items.map((x) => x.valor));
  const maxNeg = Math.max(0, ...items.map((x) => -x.valor));
  const total = maxPos + maxNeg || 1;
  const cero = (maxNeg / total) * 100;
  return h("div", { class: "barras-div", style: { "--w-valor": anchoValor(items) } }, items.map((it) => {
    const ancho = (Math.abs(it.valor) / total) * 100;
    const izq = it.valor >= 0 ? cero : cero - ancho;
    return h("div", { class: "fila-barra" },
      h("span", { class: "fila-etiqueta" }, it.etiqueta),
      h("span", { class: "pista" },
        h("span", { class: "eje-cero", style: { left: `${cero}%` } }),
        h("span", { class: `relleno ${it.valor >= 0 ? "pos" : "neg"}`, style: { left: `${izq}%`, width: `${ancho}%` } })),
      h("span", { class: `fila-valor num ${it.valor >= 0 ? "pos" : "neg"}` }, it.texto));
  }));
}

/** Barras de peso (0 a 100 %) para composición por clase o moneda. */
export function barrasPeso(items) {
  const maxVal = Math.max(...items.map((x) => x.valor), 0.0001);
  return h("div", { class: "barras-peso", style: { "--w-valor": anchoValor(items.map((x) => ({ texto: x.texto || pct(x.valor) }))) } }, items.map((it) =>
    h("div", { class: "fila-barra" },
      h("span", { class: "fila-etiqueta" }, it.etiqueta),
      h("span", { class: "pista" }, h("span", { class: "relleno acento", style: { width: `${(it.valor / maxVal) * 100}%` } })),
      h("span", { class: "fila-valor num" }, it.texto || pct(it.valor)))));
}

/** Barra de uso de un límite: lo actual contra la marca del límite. */
export function barraLimite({ actual, limite, ok }) {
  const escala = Math.max(actual, limite) * 1.18 || 1;
  return h("span", { class: "pista pista-limite", role: "img" },
    h("span", { class: `relleno ${ok ? "pos" : "neg"}`, style: { left: "0%", width: `${(actual / escala) * 100}%` } }),
    h("span", { class: "marca-limite", style: { left: `${(limite / escala) * 100}%` } }));
}

/** Referencia de las marcas del gráfico: triángulo lleno = aporte, hueco = retiro. */
export function leyendaMarcas() {
  const triangulo = (aporte) => s("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true", class: "ley-marca" },
    s("path", { d: aporte ? "M7 2L12.5 11.5H1.5Z" : "M7 12L12.5 2.5H1.5Z", class: aporte ? "ley-aporte" : "ley-retiro" }));
  return h("p", { class: "leyenda-marcas" },
    h("span", {}, triangulo(true), t("graf.aporte")),
    h("span", {}, triangulo(false), t("graf.retiro")));
}
