// "Cómo fue": pestañas Rendimiento (base 100, con comparadores) y Cuánto vale (con ingresos y retiros).
import { h, montar } from "../dom.js";
import { t } from "../i18n.js";
import { pct, dinero, numero, mesCorto } from "../formato.js";
import { segmentado, tarjeta } from "../componentes.js";
import { graficoLineas, leyendaMarcas } from "../graficos.js";
import { base100 } from "../historia.js";
import { opcionesComparacion, rendSerie, MAX_FONDOS } from "./resumen-series.js";

const MAX_MARCAS = 30;
const COLOR_FIJO = { sp500: "var(--c-sp500)", promedio: "var(--c-promedio)", mixta_usd: "var(--c-mixta-usd)", mixta_ars: "var(--c-mixta-ars)" };
const variacion = (v) => pct(v / 100 - 1, 1, true);

/** Las series elegidas que cubren el período, cada fondo con su color. */
function elegidas(opciones, comparar) {
  let fondo = 0;
  return opciones.filter((o) => comparar.has(o.id) && o.serie)
    .map((o) => ({ ...o, color: o.esFondo ? `var(--c-fondo${(fondo++ % MAX_FONDOS) + 1})` : COLOR_FIJO[o.id] }));
}

function marcasDeFlujos(hc, moneda, i0, i1) {
  const marcas = [];
  for (let i = i0; i <= i1; i += 1) {
    if (hc.aportes[moneda][i]) marcas.push({ i: i - i0, tipo: "aporte", monto: Math.abs(hc.aportes[moneda][i]) });
    if (hc.retiros[moneda][i]) marcas.push({ i: i - i0, tipo: "retiro", monto: Math.abs(hc.retiros[moneda][i]) });
  }
  return marcas.sort((a, b) => b.monto - a.monto);
}

function configCuota({ hc, moneda, i0, i1 }, series) {
  return {
    base: 100, marcas: [], extraTooltip: null,
    series: [
      ...series.map((o) => ({
        id: o.id, etiqueta: o.etiqueta, valores: o.serie, color: o.color, ancho: 1.8,
        // El fondo que nació después muestra en el gráfico dónde empieza.
        etiquetaInicio: o.desde ? t("foto.inicio_fondo", { fondo: o.etiqueta.replace(/ - Clase \w+$/, ""), fecha: `${mesCorto(o.desde)} ${o.desde.slice(2, 4)}` }) : null,
      })),
      { id: "cartera", etiqueta: t("foto.cartera"), valores: base100(hc.cuota[moneda], i0, i1), color: "var(--c-cartera)", ancho: 3, principal: true },
    ],
    formatoEje: (v) => numero(v, 0),
    formatoPunto: variacion,
  };
}

function configValor({ hc, moneda, i0, i1 }) {
  const marcas = marcasDeFlujos(hc, moneda, i0, i1);
  return {
    base: undefined, marcas: marcas.slice(0, MAX_MARCAS),
    extraTooltip: (i) => marcas.filter((m) => m.i === i).map((m) => `${t(`graf.${m.tipo}`)}: ${dinero(m.monto, moneda, { completo: true })}`),
    series: [{ id: "cartera", etiqueta: t("foto.cartera"), valores: hc.valor[moneda].slice(i0, i1 + 1), color: "var(--c-cartera)", ancho: 2.6, principal: true }],
    formatoEje: (v) => dinero(v, moneda),
    formatoPunto: (v) => dinero(v, moneda, { completo: true }),
  };
}

export function graficoResumen({ estadoVista, onCambio }) {
  const host = h("div", { class: "grafico-host" });
  const chips = h("div", { class: "foto-chips foto-comparar", role: "group", "aria-label": t("foto.comparar") });
  const pestanas = h("div", {});
  const nota = h("p", { class: "nota" });
  const marcas = leyendaMarcas();
  const faltan = h("p", { class: "nota", id: "foto-fondos-cortos" }, t("foto.fondos_cortos"));
  const nodo = tarjeta({ titulo: t("foto.evolucion"), id: "foto-grafico", clase: "foto-grafico", acciones: pestanas }, nota, chips, faltan, host, marcas);
  let grafico = null;

  function alternar(opcion, opciones) {
    const { comparar } = estadoVista;
    if (comparar.has(opcion.id)) comparar.delete(opcion.id);
    else if (opcion.esFondo && opciones.filter((o) => o.esFondo && comparar.has(o.id)).length >= MAX_FONDOS) return;
    else comparar.add(opcion.id);
    onCambio();
    document.getElementById(`comparar-${opcion.id}`)?.focus();
  }

  function dibujarChips(modelo, opciones, series) {
    const propio = base100(modelo.hc.cuota[modelo.moneda], modelo.i0, modelo.i1);
    const lleno = opciones.filter((o) => o.esFondo && estadoVista.comparar.has(o.id)).length >= MAX_FONDOS;
    const referencia = (color, texto, valores, extra, desde = null) => h(extra ? "button" : "span", { class: "foto-chip con-color", style: { "--color": color }, ...extra },
      h("span", { class: "punto", "aria-hidden": "true" }), texto,
      valores ? h("strong", { class: "num" }, pct(rendSerie(valores), 1, true)) : null,
      valores && desde ? h("small", { class: "chip-desde" }, t("foto.desde_fondo", { fecha: `${mesCorto(desde)} ${desde.slice(2, 4)}` })) : null);
    // Las referencias y los fondos elegidos, a la vista; el resto de los fondos, detrás de «Más fondos».
    const ocultables = opciones.filter((o) => o.esFondo && !estadoVista.comparar.has(o.id));
    const visibles = estadoVista.verFondos ? opciones : opciones.filter((o) => !ocultables.includes(o));
    const mas = ocultables.length ? h("button", {
      type: "button", class: "foto-chip foto-chip-mas", id: "foto-mas-fondos", "aria-expanded": String(Boolean(estadoVista.verFondos)),
      onclick: () => { estadoVista.verFondos = !estadoVista.verFondos; onCambio(); document.getElementById("foto-mas-fondos")?.focus(); },
    }, t(estadoVista.verFondos ? "foto.menos_fondos" : "foto.mas_fondos", { n: ocultables.length })) : null;
    montar(chips,
      referencia("var(--c-cartera)", t("foto.cartera"), propio, null),
      visibles.map((o) => {
        const marcada = estadoVista.comparar.has(o.id) && !!o.serie;
        const color = series.find((x) => x.id === o.id)?.color || "var(--text-mute)";
        return referencia(color, o.etiqueta, marcada ? o.serie : null, {
          type: "button", id: `comparar-${o.id}`, "aria-pressed": String(marcada),
          disabled: !o.serie || (o.esFondo && lleno && !marcada),
          title: !o.serie ? t("foto.sin_datos_periodo") : o.esFondo && lleno && !marcada ? t("foto.max_fondos") : null,
          onclick: () => alternar(o, opciones),
        }, o.desde);
      }),
      mas);
    faltan.hidden = !opciones.some((o) => o.desde && estadoVista.comparar.has(o.id));
  }

  function actualizar(modelo) {
    const esCuota = estadoVista.pestana === "cuota";
    montar(pestanas, segmentado({
      etiqueta: t("foto.evolucion"), idBase: "pestana", activo: estadoVista.pestana,
      onCambio: (v) => { estadoVista.pestana = v; onCambio(); document.getElementById(`pestana-${v}`)?.focus(); },
      opciones: [{ valor: "cuota", texto: t("foto.tab_cuota") }, { valor: "valor", texto: t("foto.tab_valor") }],
    }));
    nota.textContent = t(esCuota ? "foto.cuota_nota" : "foto.valor_nota");
    const opciones = esCuota ? opcionesComparacion(modelo.hc, modelo.moneda, modelo.i0, modelo.i1) : [];
    const series = elegidas(opciones, estadoVista.comparar);
    chips.hidden = !esCuota;
    faltan.hidden = true;
    marcas.hidden = esCuota;
    if (esCuota) dibujarChips(modelo, opciones, series);
    const cfg = {
      ...(esCuota ? configCuota(modelo, series) : configValor(modelo)),
      fechas: modelo.hc.fechas.slice(modelo.i0, modelo.i1 + 1), sinEtiquetasFin: true, ariaLabel: t("foto.graf_aria"),
    };
    if (grafico) grafico.actualizar(cfg);
    else grafico = graficoLineas(host, cfg);
  }
  return { nodo, actualizar };
}
