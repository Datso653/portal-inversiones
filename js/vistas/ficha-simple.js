// La ficha del cliente con acceso simple (marca con `portada.simple`): el banner con su nombre, la moneda
// (pesos, el dólar de su asesor, oficial y MEP) y el rendimiento en dos solapas, más lo que tenía, puso, sacó
// y ganó en plata. El tramo lo eligen las fechas de la calculadora. Vale para la sesión del cliente y para el
// enlace del trimestre: lo decide `ui.comoCliente`, no quién está adentro.
import { h } from "../dom.js";
import { repintar, setMoneda } from "../estado.js";
import { t } from "../i18n.js";
import { dinero, fecha, numero, pct } from "../formato.js";
import { dolarDeCliente, dolarDelAsesorDe, dolaresDisponibles, obtenerCliente, obtenerHistoria, obtenerHistoriaCliente } from "../datos.js";
import { dolaresParaCliente, elegirDolarCliente } from "../dolar.js";
import { rangoPredefinido } from "../historia.js";
import { accesoSimple } from "../marca.js";
import { boton, segmentado, tarjeta } from "../componentes.js";
import { graficoLineas, leyendaMarcas } from "../graficos.js";
import { base100Mercado, calculadora, patrimonioEntre, tramoEnPlata } from "../ficha.js";
import { bloqueComparar, varaDeFicha } from "./ficha-comparar.js";
import { chipsComparar, colorComparar, lineaCaida, nombreComparar, opcionesComparar, ui } from "./ficha.js";
import { obtenerFondosMarca } from "../datos.js";

/** La ficha se muestra como la ve el cliente con acceso simple (su sesión o el enlace del trimestre). */
export const vistaSimple = () => accesoSimple() && ui.comoCliente;

// Fondo del banner: barras que suben, con el color de la marca.
const BARRAS = [38, 46, 41, 55, 50, 62, 58, 66, 61, 72, 68, 77, 73, 70, 80, 76, 85, 82, 88, 84, 91, 87, 94, 90, 97];
const barrasDeFondo = () => h("div", { class: "banner-barras", "aria-hidden": "true" },
  BARRAS.map((alto, i) => h("span", { style: { height: `${alto}%`, animationDelay: `${i * 28}ms` } })));

// El gráfico es lo principal de la ficha del cliente: va a todo el ancho y tan alto como deje la pantalla, para que
// la tarjeta entera (cifras, pestañas, fechas y gráfico) entre sin hacer scroll. En el celular, el alto de siempre.
const RESERVA = 440; // encabezado fijo, cifras, pestañas, nota y pie de la tarjeta
const altoGrafico = (extra = 0) => {
  if (window.matchMedia?.("(max-width: 720px)").matches) return 300;
  return Math.round(Math.min(640, Math.max(300, window.innerHeight - RESERVA - extra)));
};

const textoDolar = (tipo) => (tipo === "oficial" || tipo === "mep" ? t(`ficha.op_${tipo}`) : t("ficha.op_dolar", { tipo: t(`ficha.dolar.${tipo}`) }));

/**
 * Pesos y los dólares del cliente en un solo control: el que eligió su asesor (aunque sea CCL o blue), el oficial
 * y el MEP. Lo que elige el cliente se guarda aparte y no cambia lo que eligió el asesor.
 */
export function selectorMonedaCliente(ficha, moneda) {
  const c = ficha.origen === "portal" ? obtenerCliente(ficha.id) : null;
  if (!c || !ficha.cuota.USD) return null;
  const dolares = dolaresParaCliente(dolarDelAsesorDe(c), dolaresDisponibles(c));
  const activo = moneda === "ARS" ? "ARS" : dolarDeCliente(c);
  return segmentado({
    etiqueta: t("ficha.c_moneda"), activo, idBase: "ficha-moneda",
    onCambio: (v) => {
      if (v === "ARS") return setMoneda("ARS");
      elegirDolarCliente(c.id, v);
      if (moneda === "USD") repintar(); else setMoneda("USD");
    },
    opciones: [{ valor: "ARS", texto: t("ficha.op_pesos") }, ...dolares.map((d) => ({ valor: d, texto: textoDolar(d) }))],
  });
}

/** Banner con el nombre del cliente sobre las barras, y debajo la moneda y el PDF. `monedas`: el control común, si no hay dólares por cliente. */
export function encabezadoSimple(ficha, moneda, monedas) {
  return [
    h("header", { class: "banner banner-ficha banner-simple" }, barrasDeFondo(),
      h("div", { class: "banner-textos" }, h("h1", { class: ficha.nombre.length > 16 ? "largo" : null }, ficha.nombre))),
    h("div", { class: "ficha-acciones-simple" }, selectorMonedaCliente(ficha, moneda) || monedas,
      boton(t("ficha.pdf"), { id: "ficha-pdf", icon: "imprimir", onclick: () => window.print() })),
  ];
}

/** Tramo elegido con las fechas de la calculadora, si sigue siendo válido para esta ficha; si no, los últimos 12 meses. */
export function tramoSimple(ficha) {
  const n = ficha.fechas.length - 1;
  const [a, b] = ui.tramo?.id === ficha.id ? ui.tramo.rango : rangoPredefinido(ficha.fechas, "anio12");
  return a >= 0 && b <= n && a < b ? [a, b] : [0, n];
}

/** Tenías, pusiste, sacaste, ganaste y tenés, en plata; y el rendimiento del tramo. */
function cifrasDelTramo(ficha, moneda, i0, i1, rend) {
  const plata = tramoEnPlata(ficha, moneda, i0, i1);
  const cifra = (etiqueta, valor, clase = null, id = null) => h("div", { class: clase, id }, h("span", {}, etiqueta), h("strong", {}, valor));
  const rendimiento = cifra(t("ficha.plata.rend"), pct(rend, 1, true), rend >= 0 ? "pos" : "neg", "evol-rend");
  if (!plata) return [rendimiento];
  return [
    cifra(t("ficha.plata.tenias", { fecha: fecha(ficha.fechas[i0]) }), dinero(plata.tenias, moneda)),
    plata.pusiste ? cifra(t("ficha.plata.pusiste"), dinero(plata.pusiste, moneda)) : null,
    plata.sacaste ? cifra(t("ficha.plata.sacaste"), dinero(plata.sacaste, moneda)) : null,
    cifra(t(plata.ganancia >= 0 ? "ficha.plata.ganaste" : "ficha.plata.perdiste"), dinero(Math.abs(plata.ganancia), moneda), plata.ganancia >= 0 ? "pos" : "neg", "evol-ganancia"),
    cifra(t("ficha.plata.hoy", { fecha: fecha(ficha.fechas[i1]) }), dinero(plata.hoy, moneda), null, "evol-hoy"),
    rendimiento,
  ].filter(Boolean);
}

/**
 * Gráfico del rendimiento en dos solapas: el de la plata invertida (la cuotaparte, sin contar lo que entró y
 * salió) y la cartera contra el mercado en base 100. Al cambiar las fechas de la calculadora se redibuja solo esto.
 */
export function bloqueEvolucionSimple(ficha, moneda) {
  // La historia semanal del cliente (solo carteras del portal): da la pestaña del patrimonio con aportes y retiros.
  const c = ficha.origen === "portal" ? obtenerCliente(ficha.id) : null;
  const hc = c ? obtenerHistoriaCliente(c) : null;
  const solapas = ["neto", ...(patrimonioEntre(hc, moneda, ficha.fechas[0], ficha.fechas.at(-1)) ? ["patrimonio"] : []), "mercado"];
  if (!solapas.includes(ui.vistaEvol)) ui.vistaEvol = "neto";
  const vista = ui.vistaEvol;
  const vara = varaDeFicha(ficha);
  const opciones = opcionesComparar(vara);
  // De entrada, la cartera contra el S&P 500 y los fondos que sigue la firma (como en la revisión con el cliente).
  if (vista === "mercado" && !ui.comparar.some((id) => opciones.includes(id))) ui.comparar = ["sp500", ...obtenerFondosMarca()];

  const lienzo = h("div");
  const resumen = h("div", { class: "evol-resumen", id: "evol-resumen" });
  const nota = h("p", { class: "nota evol-nota" });
  const caida = h("div");
  const leyenda = h("div");

  function pintar(i0, i1) {
    const ALTO = altoGrafico(vista === "mercado" ? 50 : 0); // los botones de comparar ocupan una fila más
    ui.tramo = { id: ficha.id, rango: [i0, i1] };
    const fechas = ficha.fechas.slice(i0, i1 + 1);
    const cuota = ficha.cuota[moneda].slice(i0, i1 + 1);
    const host = h("div", { class: "grafico-host" });
    lienzo.replaceChildren(host);
    leyenda.replaceChildren();
    let faltan = []; // fondos sin datos al empezar el tramo: no van al gráfico y la nota dice desde cuándo tienen
    let cortados = []; // fondos que publican al cierre de mes: su línea termina en el último cierre publicado
    if (vista === "patrimonio") {
      const p = patrimonioEntre(hc, moneda, fechas[0], fechas[fechas.length - 1]);
      graficoLineas(host, {
        fechas: p.fechas, altura: ALTO, sinEtiquetasFin: true, ariaLabel: t("ficha.evol.patrimonio_aria"),
        series: [{ id: "patrimonio", etiqueta: t("ficha.evol.patrimonio"), valores: p.valores, color: "var(--c-cartera)", ancho: 3, principal: true }],
        marcas: p.marcas,
        formatoEje: (v) => dinero(v, moneda), formatoPunto: (v) => dinero(v, moneda),
        extraTooltip: (i) => p.marcas.filter((m) => m.i === i).flatMap((m) => [
          m.aporte ? t("graf.tip_aporte", { monto: dinero(m.aporte, moneda) }) : null,
          m.retiro ? t("graf.tip_retiro", { monto: dinero(m.retiro, moneda) }) : null,
        ].filter(Boolean)),
      });
      leyenda.replaceChildren(leyendaMarcas());
    } else if (vista === "mercado") {
      const pedidas = ui.comparar.filter((id) => opciones.includes(id));
      const ids = pedidas.map((id) => (id === "vara" ? vara : id));
      const mercado = base100Mercado(ficha, moneda, i0, i1, obtenerHistoria(), ids) || {};
      const conDatos = pedidas.filter((id, k) => mercado[ids[k]]?.some((v) => v !== null));
      faltan = pedidas.filter((id) => !conDatos.includes(id));
      cortados = conDatos.filter((id) => mercado[ids[pedidas.indexOf(id)]].at(-1) === null);
      graficoLineas(host, {
        fechas, altura: ALTO, ariaLabel: t("ficha.grafico_aria"),
        series: [
          { id: "cuota", etiqueta: t("ficha.comp.cartera"), valores: cuota.map((v) => (100 * v) / cuota[0]), color: "var(--c-cartera)", ancho: 2.5, principal: true },
          ...conDatos.map((id) => ({ id, etiqueta: obtenerHistoria().benchmarks?.[id]?.corto || nombreComparar(id), valores: mercado[ids[pedidas.indexOf(id)]], color: colorComparar(id), ancho: 1.8 })),
        ],
        formatoEje: (v) => numero(v, 0), formatoPunto: (v) => numero(v, 1),
      });
    } else {
      graficoLineas(host, {
        fechas, altura: ALTO, sinEtiquetasFin: true, ariaLabel: t("ficha.grafico_aria"),
        series: [{ id: "neto", etiqueta: t("ficha.evol.neto"), valores: cuota.map((v) => (100 * v) / cuota[0] - 100), color: "var(--c-cartera)", ancho: 2.5, principal: true }],
        formatoEje: (v) => `${numero(v, 0)} %`, formatoPunto: (v) => `${numero(v, 1)} %`,
      });
    }
    resumen.replaceChildren(...cifrasDelTramo(ficha, moneda, i0, i1, cuota[cuota.length - 1] / cuota[0] - 1));
    const desdeCuando = (id) => {
      const h = obtenerHistoria();
      const serie = h.benchmarks?.[id]?.usd || h.benchmarks?.[id]?.ars || [];
      const k = serie.findIndex((v) => v !== null);
      return k >= 0 ? t("ficha.evol.falta", { fondo: nombreComparar(id), desde: fecha(h.fechas[k]) }) : "";
    };
    const hastaCuando = (id) => t("ficha.evol.hasta", { fondo: nombreComparar(id), hasta: fecha(obtenerHistoria().benchmarks[id].hasta) });
    nota.textContent = [t(`ficha.evol.nota_${vista}`, { desde: fecha(fechas[0]) }), ...faltan.map(desdeCuando), ...cortados.map(hastaCuando)].filter(Boolean).join(" ");
    caida.replaceChildren(lineaCaida(ficha, ficha.cuota[moneda], i0, i1));
    // «La cartera contra el mercado» mide el mismo tramo: se rehace con él (la primera vez todavía no está montado).
    const comparar = document.getElementById("ficha-comparar");
    const nuevo = comparar ? bloqueComparar(ficha, moneda, [i0, i1]) : null;
    if (nuevo) comparar.replaceWith(nuevo);
  }
  // Las fechas del tramo, al lado de las pestañas: se cambian mirando el gráfico. Se ajustan a los cierres de la ficha.
  const [j0, j1] = tramoSimple(ficha);
  const fechaInput = (id, valor) => h("input", {
    type: "date", id, class: "control", value: valor, min: ficha.fechas[0], max: ficha.fechas[ficha.fechas.length - 1], onchange: cambiarFechas,
  });
  const desde = fechaInput("ficha-calc-desde", ficha.fechas[j0]);
  const hasta = fechaInput("ficha-calc-hasta", ficha.fechas[j1]);
  function cambiarFechas() {
    if (!desde.value || !hasta.value) return;
    const r = calculadora(ficha.fechas, ficha.cuota[moneda], desde.value, hasta.value);
    const i0 = ficha.fechas.indexOf(r.desde);
    const i1 = ficha.fechas.indexOf(r.hasta);
    if (i1 > i0) pintar(i0, i1);
  }
  const pestanas = segmentado({
    etiqueta: t("ficha.evolucion"), activo: vista, idBase: "ficha-evol", onCambio: (v) => { ui.vistaEvol = v; repintar(); },
    opciones: solapas.map((v) => ({ valor: v, texto: t(`ficha.evol.${v}`) })),
  });
  pintar(...tramoSimple(ficha));
  const fechas = h("div", { class: "evol-fechas", role: "group", "aria-label": t("ficha.periodo") },
    h("label", {}, h("span", {}, t("ficha.desde")), desde),
    h("label", {}, h("span", {}, t("ficha.hasta")), hasta));
  return tarjeta({ titulo: t("ficha.evol.titulo"), id: "ficha-evolucion", clase: "ficha-evolucion ficha-evolucion-simple" },
    resumen, h("div", { class: "evol-barra" }, h("div", { class: "evol-solapas" }, pestanas), fechas), nota,
    vista === "mercado" ? chipsComparar(opciones) : null, lienzo, leyenda, vista === "patrimonio" ? null : caida);
}
