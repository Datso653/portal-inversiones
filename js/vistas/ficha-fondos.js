// Contra qué se compara la ficha del cliente (acceso simple): los índices, los fondos reales que compiten con
// los del asesor y sus promedios. Una sola elección por cliente, para el gráfico y para las barras.
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { t } from "../i18n.js";
import { mesCorto, pct } from "../formato.js";
import { obtenerCliente, obtenerHistoria } from "../datos.js";
import { base100Mercado, cambioDeFicha } from "../ficha.js";
import { varaDeFicha } from "./ficha-comparar.js";
import { MAX_FONDOS, mixtaDe, opcionesFondos, rendSerie } from "./resumen-series.js";

/** El mismo color para la misma referencia en el gráfico, los botones y las barras. */
export const COLORES = {
  cuota: "var(--c-cartera)", sp500: "var(--c-sp500)", nasdaq: "var(--c-bonos_ars)", inflacion: "var(--c-inflacion)",
  dolar: "var(--c-dolar_mep)", dolar_mep: "var(--c-dolar_mep)", plazo_fijo: "var(--c-plazo_fijo)", bonos_usd: "var(--c-bonos_usd)",
  mixto_usd: "var(--c-acciones_arg)", promedio: "var(--c-promedio)", mixta_usd: "var(--c-mixta-usd)", mixta_ars: "var(--c-mixta-ars)",
};
const elecciones = new Map(); // por ficha: Set de ids elegidos

/** Con qué arranca: el S&P 500, el promedio de renta dólares y el de renta mixta que le corresponde. */
function eleccionDe(ficha) {
  if (!elecciones.has(ficha.id)) {
    const c = ficha.origen === "portal" ? obtenerCliente(ficha.id) : null;
    elecciones.set(ficha.id, new Set(["sp500", "promedio", c ? mixtaDe(c) : "mixta_usd"]));
  }
  return elecciones.get(ficha.id);
}

const grupoDe = (o) => (o.mixta || o.id.startsWith("mixta") ? "mixtos" : "dolares");
const sinClase = (nombre) => nombre.replace(/ - Clase \w+$/, "");

/** Todas las referencias del tramo: [{ id, etiqueta, grupo, serie en base 100 (o null), desde, color }]. */
export function referenciasDe(ficha, moneda, i0, i1) {
  const mercado = obtenerHistoria();
  const vara = varaDeFicha(ficha);
  const indices = [...new Set(["sp500", "nasdaq", vara].filter(Boolean))];
  const series = base100Mercado(ficha, moneda, i0, i1, mercado, indices) || {};
  const tc = cambioDeFicha(ficha, mercado);
  const fondos = tc && tc[i0] ? opcionesFondos({ fechas: ficha.fechas, tc, cuota: ficha.cuota }, moneda, i0, i1) : [];
  const elegidos = eleccionDe(ficha);
  let turno = 0;
  return [
    ...indices.map((id) => ({ id, etiqueta: t(`ficha.comp.${id}`, { dolar: "MEP" }), grupo: "mercado", serie: series[id]?.every((v) => v !== null) ? series[id] : null, color: COLORES[id] })),
    ...fondos.map((o) => ({
      ...o, etiqueta: sinClase(o.etiqueta), grupo: grupoDe(o),
      color: COLORES[o.id] || (elegidos.has(o.id) && o.serie ? `var(--c-fondo${(turno++ % MAX_FONDOS) + 1})` : "var(--text-mute)"),
    })),
  ];
}

/** Las elegidas que tienen datos en el tramo. */
export const elegidasDe = (ficha, refs) => refs.filter((o) => o.serie && eleccionDe(ficha).has(o.id));

/** Las elegidas para las barras: solo las que cubren todo el tramo (si no, se compararían períodos distintos). */
export const paraLasBarras = (ficha, refs) => elegidasDe(ficha, refs).filter((o) => !o.desde)
  .map((o) => ({ id: o.id, etiqueta: o.etiqueta, valor: rendSerie(o.serie), color: o.color }));

const contenido = (o, valores) => [
  h("span", { class: "punto", "aria-hidden": "true" }), o.etiqueta,
  valores ? h("strong", { class: "num" }, pct(rendSerie(valores), 1, true)) : null,
  valores && o.desde ? h("small", { class: "chip-desde" }, t("foto.desde_fondo", { fecha: `${mesCorto(o.desde)} ${o.desde.slice(2, 4)}` })) : null,
];

/** Qué es cada línea del gráfico y cuánto rindió. `propio`: la cartera en base 100. */
export function leyendaReferencias(ficha, refs, propio) {
  const linea = (o, valores) => h("span", { class: "foto-chip con-color", style: { "--color": o.color } }, contenido(o, valores));
  const elegidas = elegidasDe(ficha, refs);
  return h("div", { class: "refs-chips", id: "ficha-leyenda" },
    linea({ etiqueta: t("ficha.comp.cartera"), color: COLORES.cuota }, propio), elegidas.map((o) => linea(o, o.serie)),
    elegidas.some((o) => o.desde) ? h("p", { class: "nota" }, t("foto.fondos_cortos")) : null);
}

/** Los botones para elegir contra qué comparar, por grupo. */
export function selectorReferencias(ficha, refs) {
  const elegidos = eleccionDe(ficha);
  const lleno = elegidasDe(ficha, refs).filter((o) => o.esFondo).length >= MAX_FONDOS;
  const chip = (o) => {
    const marcada = Boolean(o.serie) && elegidos.has(o.id);
    const tope = o.esFondo && lleno && !marcada;
    return h("button", {
      type: "button", class: "foto-chip con-color", id: `ref-${o.id}`, style: { "--color": o.color }, "aria-pressed": String(marcada), disabled: !o.serie || tope,
      title: !o.serie ? t("foto.sin_datos_periodo") : tope ? t("foto.max_fondos") : null,
      onclick: () => {
        if (marcada) elegidos.delete(o.id); else elegidos.add(o.id);
        repintar();
        document.getElementById(`ref-${o.id}`)?.focus({ preventScroll: true });
      },
    }, contenido(o, null));
  };
  return h("div", { class: "refs", id: "ficha-referencias" },
    h("h3", {}, t("simple.refs_titulo")),
    ["mercado", "dolares", "mixtos"].map((grupo) => {
      const suyas = refs.filter((o) => o.grupo === grupo);
      return suyas.length ? h("div", { class: "refs-grupo", role: "group", "aria-label": t(`simple.refs_${grupo}`) },
        h("span", { class: "refs-titulo" }, t(`simple.refs_${grupo}`)), h("div", { class: "refs-chips" }, suyas.map(chip))) : null;
    }),
    h("p", { class: "nota" }, t("simple.refs_nota")));
}
