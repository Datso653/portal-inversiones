// Ficha de una cartera, simple como la de un fondo: tenencia, rendimiento del año, evolución de la cuotaparte,
// valores al cierre, calculadora, cartera, grilla año × mes y los movimientos de la cuenta (el cuadro de la planilla).
// El asesor además puede subir su planilla «Detalle de resultados» y ver qué revisar antes de mandarla.
import { h } from "../dom.js";
import { estado, repintar, setMoneda } from "../estado.js";
import { localeIntl, t } from "../i18n.js";
import { dinero, fecha, mesAnio, mesCorto, numero, pct } from "../formato.js";
import { detalleDeCliente, dolarDeCliente, dolaresDisponibles, obtenerCliente, obtenerHistoria, obtenerHistoriaCliente, usarDolarDe } from "../datos.js";
import { selectorDolar } from "./selector-dolar.js";
import { mayorCaida, PERIODOS, rangoPredefinido } from "../historia.js";
import { alternarPeriodo, periodosDe } from "../periodos-cliente.js";
import { clientesVisibles, puedeVista } from "../roles.js";
import { irA } from "../ruteo.js";
import { accesoSimple } from "../marca.js";
import { elegirDolar } from "../dolar.js";
import { resumenFinanciamiento } from "../financiamiento.js";
import { boton, cabeceraVista, chip, kpi, logoReporte, nombrePerfil, poweredBy, segmentado, tarjeta } from "../componentes.js";
import { graficoLineas } from "../graficos.js";
import { tabla } from "../tabla.js";
import { base100Mercado, calculadora, fichaDePortal, finDeMes, grillaAnual, movimientosDelAnio, valoresCuota } from "../ficha.js";
import { anillo, claseSector } from "./ficha-graficos.js";
import { bloqueComparar, varaDeFicha } from "./ficha-comparar.js";
import { bloquePreguntas } from "./ficha-preguntas.js";
import { tarjetaDolares } from "./ficha-dolares.js";
import { bloqueSumoResto } from "./ficha-sumo.js";
import { lineaUltimoEnlace } from "./accesos-lista.js";
import {
  abrirDeLaMarca, bandejaPlanillas, elegirPlanilla, planillaCargada, planillasCargadas, tarjetaRevision, tarjetaSubida,
} from "./ficha-planilla.js";

const ui = { id: null, periodo: "anio12", anioMov: null, comparar: [], comoCliente: false, vistaEvol: "neto" };
const capital = (txt) => txt.charAt(0).toUpperCase() + txt.slice(1);
/** Fecha corta con números (14/03/26): entra en la columna angosta de los valores. */
const fechaNum = (iso) => new Intl.DateTimeFormat(localeIntl(), { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const MESES = Array.from({ length: 12 }, (_, k) => `2026-${String(k + 1).padStart(2, "0")}-15`);

// ---------- Qué ficha se muestra ----------

function fichaElegida(ruta, usuario) {
  if (ruta.id) ui.id = ruta.id;
  if (ui.id === "planilla" && planillaCargada() && usuario.rol !== "cliente") return planillaCargada();
  const visibles = clientesVisibles(usuario);
  const c = visibles.find((x) => x.id === ui.id) || visibles[0];
  if (!c) return null;
  ui.id = c.id;
  usarDolarDe(c);
  return fichaDePortal(c, obtenerHistoriaCliente(c), detalleDeCliente(c));
}

const monedaDe = (ficha) => (estado.moneda === "USD" && ficha.cuota.USD ? "USD" : "ARS");

// ---------- Encabezado ----------

/** Abre la ficha de una de las planillas subidas. */
function verPlanilla(id) {
  elegirPlanilla(id);
  Object.assign(ui, { id: "planilla", anioMov: null });
  irA("ficha");
}

function selectorCartera(ficha, usuario) {
  const visibles = clientesVisibles(usuario);
  const planillas = planillasCargadas();
  if (visibles.length < 2 && !planillas.length) return null;
  return h("label", { class: "ficha-selector" },
    h("span", { class: "solo-lectores" }, t("ficha.cartera_de")),
    h("select", {
      class: "control", id: "ficha-cartera",
      onchange: (ev) => {
        const valor = ev.target.value;
        if (valor.startsWith("planilla:")) verPlanilla(valor.slice(9)); else irA(`ficha-${valor}`);
      },
    },
    visibles.map((c) => h("option", { value: c.id, selected: c.id === ficha.id }, c.nombre)),
    planillas.map((p) => h("option", { value: `planilla:${p.id}`, selected: ficha.origen === "planilla" && ficha.idPlanilla === p.id },
      t("ficha.planilla_opcion", { archivo: p.ficha.archivo })))));
}

// Fondo del banner del acceso simple: barras que suben, con el color de la marca.
const BARRAS = [38, 46, 41, 55, 50, 62, 58, 66, 61, 72, 68, 77, 73, 70, 80, 76, 85, 82, 88, 84, 91, 87, 94, 90, 97];
const barrasDeFondo = () => h("div", { class: "banner-barras", "aria-hidden": "true" },
  BARRAS.map((alto, i) => h("span", { style: { height: `${alto}%`, animationDelay: `${i * 28}ms` } })));

/** Pesos, dólar oficial o dólar MEP en un solo control (ficha del cliente con acceso simple). */
function selectorMonedaCliente(ficha, moneda) {
  const c = ficha.origen === "portal" ? obtenerCliente(ficha.id) : null;
  const disponibles = c ? dolaresDisponibles(c) : [];
  if (!c || !ficha.cuota.USD) return null;
  const dolares = ["oficial", "mep"].filter((d) => disponibles.includes(d));
  const activo = moneda === "ARS" ? "ARS" : dolarDeCliente(c);
  return segmentado({
    etiqueta: t("ficha.c_moneda"), activo, idBase: "ficha-moneda",
    onCambio: (v) => {
      if (v === "ARS") return setMoneda("ARS");
      elegirDolar(c.id, v);
      if (moneda === "USD") repintar(); else setMoneda("USD");
    },
    opciones: [{ valor: "ARS", texto: t("ficha.op_pesos") }, ...dolares.map((d) => ({ valor: d, texto: t(`ficha.op_${d}`) }))],
  });
}

function encabezado(ficha, moneda, usuario) {
  const bajada = ficha.origen === "planilla"
    ? t("ficha.bajada_planilla", { archivo: ficha.archivo, comitente: ficha.comitente || "—" })
    : t("ficha.bajada", { perfil: nombrePerfil(ficha.perfil).toLowerCase(), alta: fecha(ficha.alta), dolar: t(`ficha.dolar.${ficha.dolar}`) });
  const monedas = segmentado({
    etiqueta: t("ficha.c_moneda"), activo: moneda, idBase: "ficha-moneda", onCambio: (m) => setMoneda(m),
    opciones: [{ valor: "ARS", texto: t("ficha.moneda.ARS") }, ...(ficha.cuota.USD ? [{ valor: "USD", texto: t("ficha.moneda.USD") }] : [])],
  });
  const asesor = usuario.rol !== "cliente";
  if (accesoSimple() && !asesor) {
    return [
      h("header", { class: "banner banner-ficha banner-simple" }, barrasDeFondo(),
        h("div", { class: "banner-textos" }, h("h1", { class: ficha.nombre.length > 16 ? "largo" : null }, ficha.nombre))),
      h("div", { class: "ficha-acciones-simple" }, selectorMonedaCliente(ficha, moneda) || monedas, boton(t("ficha.pdf"), { id: "ficha-pdf", icon: "imprimir", onclick: () => window.print() })),
    ];
  }
  return cabeceraVista({
    seccion: "ficha", titulo: ficha.nombre, bajada,
    acciones: [
      asesor ? selectorCartera(ficha, usuario) : null, monedas,
      asesor && ficha.origen === "portal" ? selectorDolar(obtenerCliente(ficha.id), repintar, "ficha-dolar") : null,
      asesor && ficha.origen === "portal" && puedeVista(usuario, "guion")
        ? h("a", { class: "btn btn-fantasma", id: "ficha-guion", href: `#guion-${ficha.id}` }, t("ficha.guion")) : null,
      asesor ? boton(t("ficha.subir"), { id: "ficha-ir-subir", icon: "subir", onclick: () => document.getElementById("ficha-subida")?.scrollIntoView({ behavior: "smooth" }) }) : null,
      boton(t("ficha.pdf"), { id: "ficha-pdf", icon: "imprimir", onclick: () => window.print() }),
    ],
  });
}

// ---------- Números de arriba ----------

/** «Al 18-dic-2026»; en dólares, además, qué dólar y a cuánto (el del último cierre de la ficha). */
function notaTenencia(ficha, moneda) {
  const al = fecha(ficha.fechas[ficha.fechas.length - 1]);
  const tc = ficha.anios[0]?.meses?.at(-1)?.tc_fin;
  if (moneda !== "USD" || !tc) return t("ficha.tenencia_nota", { fecha: al });
  return t("ficha.tenencia_nota_usd", { fecha: al, dolar: t(`ficha.dolar.${ficha.dolar}`), tc: numero(tc, 2) });
}

function numerosPrincipales(ficha, moneda, actual) {
  const conSalto = ficha.avisos.some((av) => av.codigo === "salto" && av.anio === actual.anio);
  const tenencia = kpi({ etiqueta: t("ficha.tenencia"), valor: dinero(ficha.valor[moneda], moneda), nota: notaTenencia(ficha, moneda), id: "ficha-tenencia" });
  // Una cuenta empresa que se financia: lo que debe y a qué tasa, en lugar del rendimiento.
  const fin = resumenFinanciamiento(ficha.financiamiento, ficha.fechas[ficha.fechas.length - 1]);
  if (fin) {
    return h("div", { class: "ficha-numeros" }, tenencia, kpi({
      etiqueta: t("fin.kpi"), valor: dinero(fin.saldo, "ARS"), id: "ficha-financiamiento",
      nota: fin.saldo ? t("fin.kpi_nota", { tna: pct(fin.tna, 1), anio: actual.anio, costo: dinero(fin.costo, "ARS") }) : t("fin.kpi_sin", { anio: actual.anio, costo: dinero(fin.costo, "ARS") }),
    }));
  }
  return h("div", { class: "ficha-numeros" }, tenencia,
    kpi({
      etiqueta: t("ficha.rend_anio", { anio: actual.anio }), valor: pct(actual.ytd, 1, true), id: "ficha-rend-anio",
      tono: conSalto ? "revisar" : actual.ytd >= 0 ? "pos" : "neg", nota: t(conSalto ? "ficha.rend_revisar" : "ficha.rend_nota"),
    }));
}

// ---------- Evolución, valores y calculadora ----------

/** Los períodos del gráfico que ve quien mira: el cliente, solo los que le eligió su asesor. */
function periodosFicha(ficha) {
  const todos = ["anio12", "inicio"];
  if (estado.usuario?.rol !== "cliente" && !ui.comoCliente) return todos;
  const ve = todos.filter((p) => periodosDe(ficha.id).includes(p));
  return ve.length ? ve : ["anio12"];
}

/** Para el asesor: qué períodos ve este cliente en Mi cartera y en su ficha. */
function tarjetaLoQueVe(ficha) {
  const ve = periodosDe(ficha.id);
  return tarjeta({ titulo: t("ficha.ve_titulo", { nombre: ficha.nombre }), nota: t("ficha.ve_nota"), id: "ficha-lo-que-ve", clase: "ficha-lo-que-ve" },
    h("div", { class: "ficha-chips", role: "group", "aria-label": t("ficha.ve_titulo", { nombre: ficha.nombre }) },
      h("span", {}, t("ficha.ve_periodos")),
      PERIODOS.map((id) => h("button", {
        type: "button", class: "chip-alternar", id: `ficha-ve-${id}`, "aria-pressed": ve.includes(id) ? "true" : "false",
        onclick: () => { alternarPeriodo(ficha.id, id); repintar(); },
      }, t(`foto.periodo.${id}`)))),
    lineaUltimoEnlace(ficha.id));
}

/** Tramo del gráfico (y del bloque contra el mercado): los últimos 12 meses o desde el alta. */
const tramoGrafico = (ficha) => (accesoSimple() && estado.usuario?.rol === "cliente" ? tramoSimple(ficha) : ui.periodo === "inicio" ? [0, ficha.fechas.length - 1] : rangoPredefinido(ficha.fechas, "anio12"));

const COLOR_COMPARAR = { sp500: "var(--c-sp500)", nasdaq: "var(--c-bonos_ars)", vara: "var(--c-inflacion)" };

/** Botones para sumar al gráfico, en base 100, el S&P 500, el Nasdaq-100 y la vara del cliente. */
function chipsComparar(opciones) {
  return h("div", { class: "ficha-chips", role: "group", "aria-label": t("ficha.comparar_con") },
    h("span", {}, t("ficha.comparar_con")),
    opciones.map((id) => {
      const activo = ui.comparar.includes(id);
      return h("button", {
        type: "button", class: "chip-alternar", id: `ficha-comp-${id}`, "aria-pressed": activo ? "true" : "false",
        onclick: () => { ui.comparar = activo ? ui.comparar.filter((x) => x !== id) : [...ui.comparar, id]; repintar(); },
      }, h("span", { class: "punto-serie", style: { background: COLOR_COMPARAR[id] } }), id === "vara" ? t("ficha.vara_corta") : t(`ficha.comp.${id}`));
    }));
}

/** Tramo elegido con la barra en el acceso simple, si sigue siendo válido para esta ficha. */
function tramoSimple(ficha) {
  const n = ficha.fechas.length - 1;
  const [a, b] = ui.tramo?.id === ficha.id ? ui.tramo.rango : rangoPredefinido(ficha.fechas, "anio12");
  return a >= 0 && b <= n && a < b ? [a, b] : [0, n];
}

/**
 * Gráfico del acceso simple, en tres solapas: el rendimiento bruto (con lo que entró y salió), el neto de
 * ingresos y egresos (la cuotaparte) y la cartera comparada con el mercado en base 100. El tramo lo eligen
 * las fechas de la calculadora de rendimiento: al cambiarlas se redibuja solo el gráfico.
 */
function bloqueEvolucionSimple(ficha, moneda) {
  const tenTodo = ficha.tenencia?.[moneda];
  const conBruto = Boolean(tenTodo?.length === ficha.fechas.length && tenTodo.every((v) => Number.isFinite(v) && v > 0));
  const solapas = [...(conBruto ? ["bruto"] : []), "neto", "mercado"];
  if (!solapas.includes(ui.vistaEvol)) ui.vistaEvol = "neto";
  const vista = ui.vistaEvol;
  const vara = varaDeFicha(ficha);
  const opciones = ["sp500", "nasdaq", ...(vara && vara !== "sp500" ? ["vara"] : [])];
  if (vista === "mercado" && !ui.comparar.some((id) => opciones.includes(id))) ui.comparar = ["sp500"];

  const lienzo = h("div");
  const resumen = h("div", { class: "evol-resumen" });
  const nota = h("p", { class: "nota evol-nota" });
  const caida = h("div");
  const acumulado = (serie) => serie.map((v) => (100 * v) / serie[0] - 100);
  const cifra = (clave, valor, activo) => h("div", { class: activo ? "activo" : null }, h("span", {}, t(`ficha.evol.${clave}`)), h("strong", {}, pct(valor, 1, true)));

  function pintar(i0, i1) {
    ui.tramo = { id: ficha.id, rango: [i0, i1] };
    const fechas = ficha.fechas.slice(i0, i1 + 1);
    const cuota = ficha.cuota[moneda].slice(i0, i1 + 1);
    const tenencia = conBruto ? tenTodo.slice(i0, i1 + 1) : null;
    const host = h("div", { class: "grafico-host" });
    lienzo.replaceChildren(host);
    if (vista === "mercado") {
      const pedidas = ui.comparar.filter((id) => opciones.includes(id));
      const ids = pedidas.map((id) => (id === "vara" ? vara : id));
      const mercado = base100Mercado(ficha, moneda, i0, i1, obtenerHistoria(), ids);
      graficoLineas(host, {
        fechas, altura: 300, ariaLabel: t("ficha.grafico_aria"),
        series: [
          { id: "cuota", etiqueta: t("ficha.comp.cartera"), valores: cuota.map((v) => (100 * v) / cuota[0]), color: "var(--c-cartera)", ancho: 2.5, principal: true },
          ...pedidas.map((id, k) => ({ id, etiqueta: id === "vara" ? t("ficha.vara_corta") : t(`ficha.comp.${id}`), valores: mercado[ids[k]], color: COLOR_COMPARAR[id], ancho: 1.8 })),
        ],
        formatoEje: (v) => numero(v, 0), formatoPunto: (v) => numero(v, 1),
      });
    } else {
      graficoLineas(host, {
        fechas, altura: 300, sinEtiquetasFin: true, ariaLabel: t("ficha.grafico_aria"),
        series: [{ id: vista, etiqueta: t(`ficha.evol.${vista}`), valores: acumulado(vista === "bruto" ? tenencia : cuota), color: "var(--c-cartera)", ancho: 2.5, principal: true }],
        formatoEje: (v) => `${numero(v, 0)} %`, formatoPunto: (v) => `${numero(v, 1)} %`,
      });
    }
    resumen.replaceChildren(
      conBruto ? cifra("bruto", tenencia[tenencia.length - 1] / tenencia[0] - 1, vista === "bruto") : null,
      cifra("neto", cuota[cuota.length - 1] / cuota[0] - 1, vista !== "bruto"));
    nota.textContent = t(`ficha.evol.nota_${vista}`, { desde: fecha(fechas[0]) });
    caida.replaceChildren(lineaCaida(ficha, ficha.cuota[moneda], i0, i1));
  }
  ui.pintarEvol = pintar; // la calculadora lo llama al cambiar sus fechas
  const pestanas = segmentado({
    etiqueta: t("ficha.evolucion"), activo: vista, idBase: "ficha-evol", onCambio: (v) => { ui.vistaEvol = v; repintar(); },
    opciones: solapas.map((v) => ({ valor: v, texto: t(`ficha.evol.${v}`) })),
  });
  pintar(...tramoSimple(ficha));
  return tarjeta({ titulo: t("ficha.evol.titulo"), id: "ficha-evolucion", clase: "ficha-evolucion ficha-evolucion-simple" },
    h("div", { class: "evol-solapas" }, pestanas), nota, resumen,
    vista === "mercado" ? chipsComparar(opciones) : null, lienzo, caida);
}

function bloqueEvolucion(ficha, moneda, [i0, i1], lote) {
  if (accesoSimple() && (ui.comoCliente || estado.usuario?.rol === "cliente") && !lote) return bloqueEvolucionSimple(ficha, moneda);
  const serie = ficha.cuota[moneda];
  const vara = varaDeFicha(ficha);
  const opciones = ["sp500", "nasdaq", ...(vara && vara !== "sp500" ? ["vara"] : [])];
  const pedidas = ui.comparar.filter((id) => opciones.includes(id));
  const ids = pedidas.map((id) => (id === "vara" ? vara : id));
  const mercado = ids.length ? base100Mercado(ficha, moneda, i0, i1, obtenerHistoria(), ids) : null;
  const cuota = serie.slice(i0, i1 + 1);
  const host = h("div", { class: "grafico-host" });
  graficoLineas(host, {
    fechas: ficha.fechas.slice(i0, i1 + 1), altura: 300, sinEtiquetasFin: !mercado, ariaLabel: t("ficha.grafico_aria"),
    series: [
      { id: "cuota", etiqueta: mercado ? t("ficha.comp.cartera") : t("ficha.cuota"), valores: mercado ? cuota.map((v) => (100 * v) / cuota[0]) : cuota, color: "var(--c-cartera)", ancho: 2.5, principal: true },
      ...(mercado ? pedidas.map((id, k) => ({
        id, etiqueta: id === "vara" ? t("ficha.vara_corta") : t(`ficha.comp.${id}`), valores: mercado[ids[k]], color: COLOR_COMPARAR[id], ancho: 1.8,
      })) : []),
    ],
    formatoEje: (v) => numero(v, v >= 1000 ? 0 : 1), formatoPunto: (v) => numero(v, 2),
  });
  const periodos = segmentado({
    etiqueta: t("ficha.evolucion"), activo: ui.periodo, idBase: "ficha-periodo", onCambio: (p) => { ui.periodo = p; repintar(); },
    opciones: periodosFicha(ficha).map((p) => ({ valor: p, texto: t(p === "inicio" ? "ficha.palta" : "ficha.p12") })),
  });
  const nota = mercado ? t("ficha.evolucion_nota_base100", { desde: fecha(ficha.fechas[i0]) })
    : t(ficha.origen === "planilla" ? "ficha.evolucion_nota_planilla" : "ficha.evolucion_nota");
  return tarjeta({ titulo: t("ficha.evolucion"), acciones: lote ? null : periodos, id: "ficha-evolucion", clase: "ficha-evolucion", nota },
    lote ? null : chipsComparar(opciones), host, lineaCaida(ficha, serie, i0, i1));
}

/** La peor caída del tramo, de pico a piso, con sus fechas (medida con los cierres de mes de la ficha). */
function lineaCaida(ficha, serie, i0, i1) {
  const caida = mayorCaida(serie, i0, i1);
  if (caida.valor > -0.0005) return h("p", { class: "ficha-caida", id: "ficha-caida" }, t("ficha.caida_no"));
  return h("p", { class: "ficha-caida", id: "ficha-caida" },
    h("span", {}, t("ficha.caida")), " ", h("strong", { class: "neg" }, pct(caida.valor, 1, true)), " ",
    h("span", {}, t("ficha.caida_fechas", { pico: fecha(ficha.fechas[caida.pico]), piso: fecha(ficha.fechas[caida.valle]) })));
}

function bloqueValores(ficha, moneda) {
  const { hoy, filas } = valoresCuota(ficha.fechas, ficha.cuota[moneda]);
  const fila = (etiqueta, f, valor, variacion) => h("tr", { title: fechaNum(f) },
    h("th", { scope: "row" }, etiqueta, h("small", {}, fechaNum(f))), h("td", { class: "num" }, numero(valor, 2)),
    h("td", { class: "num" }, variacion === null ? "" : h("span", { class: `chip-var ${variacion >= 0 ? "pos" : "neg"}` }, pct(variacion, 2, true))));
  return tarjeta({ titulo: t("ficha.valores"), id: "ficha-valores" },
    h("table", { class: "ficha-valores" },
      h("thead", {}, h("tr", {}, h("th", {}, h("span", { class: "solo-lectores" }, t("ficha.v_fecha"))),
        h("th", { scope: "col", class: "num" }, t("ficha.v_valor")), h("th", { scope: "col", class: "num" }, "%"))),
      h("tbody", {}, fila(t("ficha.v_hoy"), hoy.fecha, hoy.valor, null),
        filas.map((f) => fila(t(`ficha.v_${f.clave}`), f.fecha, f.valor, f.variacion)))));
}

function bloqueCalculadora(ficha, moneda) {
  const { fechas } = ficha;
  const serie = ficha.cuota[moneda];
  const resultado = h("output", { class: "calc-resultado", id: "ficha-calc-resultado", "aria-live": "polite" });
  const detalle = h("span", { class: "calc-detalle", id: "ficha-calc-detalle" });
  const fechaInput = (id, valor) => h("input", { type: "date", id, class: "control", value: valor, min: fechas[0], max: fechas[fechas.length - 1], onchange: calcular, oninput: calcular });
  // En el acceso simple, las fechas de la calculadora son también el período del gráfico de rendimiento.
  const enlazada = accesoSimple() && estado.usuario?.rol === "cliente";
  const [j0, j1] = enlazada ? tramoSimple(ficha) : [0, fechas.length - 1];
  const desde = fechaInput("ficha-calc-desde", fechas[j0]);
  const hasta = fechaInput("ficha-calc-hasta", fechas[j1]);
  let primera = true;
  function calcular() {
    if (!desde.value || !hasta.value) return;
    const r = calculadora(fechas, serie, desde.value, hasta.value);
    if (enlazada && !primera) {
      const i0 = fechas.indexOf(r.desde);
      const i1 = fechas.indexOf(r.hasta);
      if (i1 > i0) ui.pintarEvol?.(i0, i1);
    }
    primera = false;
    resultado.textContent = pct(r.rend, 2, true);
    resultado.className = `calc-resultado ${r.rend >= 0 ? "pos" : "neg"}`;
    detalle.textContent = `${numero(r.inicio, 2)} → ${numero(r.fin, 2)}`;
  }
  calcular();
  return tarjeta({ titulo: t("ficha.calculadora"), id: "ficha-calculadora", nota: t("ficha.calc_nota") },
    h("div", { class: "calc-fechas" },
      h("label", {}, h("span", {}, t("ficha.desde")), desde),
      h("label", {}, h("span", {}, t("ficha.hasta")), hasta)),
    h("div", { class: "calc-salida" }, resultado, detalle));
}

// ---------- Financiamiento (cuentas empresa) ----------

function bloqueFinanciamiento(ficha) {
  const hoy = ficha.fechas[ficha.fechas.length - 1];
  const fin = resumenFinanciamiento(ficha.financiamiento, hoy);
  if (!fin) return null;
  const columnas = [
    { id: "inicio", etiqueta: t("fin.c_inicio"), principal: true, render: (x) => [fecha(x.inicio), x.vencimiento > hoy && x.inicio <= hoy ? [" ", chip(t("fin.vigente"), "warn")] : null] },
    { id: "vence", etiqueta: t("fin.c_vence"), render: (x) => fecha(x.vencimiento) },
    { id: "monto", etiqueta: t("fin.c_monto"), num: true, render: (x) => dinero(x.monto, "ARS") },
    { id: "tna", etiqueta: t("fin.c_tna"), num: true, render: (x) => pct(x.tna, 1) },
    { id: "interes", etiqueta: t("fin.c_interes"), num: true, render: (x) => dinero(x.interes ?? x.monto * x.tna * x.plazo / 365, "ARS") },
  ];
  const ultimas = [...fin.delAnio].reverse().slice(0, 6);
  return tarjeta({ titulo: t("fin.titulo"), nota: t("fin.nota"), id: "ficha-cauciones", clase: "ficha-cauciones" },
    h("p", { class: "fin-resumen" }, t("fin.resumen", { anio: hoy.slice(0, 4), n: fin.delAnio.length, maximo: dinero(fin.maximo, "ARS"), saldo: dinero(fin.saldo, "ARS"), tna: pct(fin.tnaAnio, 1), costo: dinero(fin.costo, "ARS") })),
    tabla({ columnas, filas: ultimas, clase: "ficha-fin" }));
}

// ---------- Cartera ----------

function bloqueCartera(ficha) {
  if (!ficha.tenencias.length) return null;
  const items = [...ficha.tenencias].sort((a, b) => b.peso - a.peso).map((x) => ({ etiqueta: x.nombre, peso: x.peso, moneda: x.moneda }));
  return tarjeta({ titulo: t("ficha.composicion"), id: "ficha-cartera-bloque", clase: "ficha-composicion" },
    h("div", { class: "composicion" },
      anillo(items, { etiqueta: t("ficha.composicion_aria") }),
      h("table", { class: "ficha-tenencias" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("ficha.c_tenencia")), h("th", { scope: "col" }, t("ficha.c_moneda")), h("th", { scope: "col", class: "num" }, t("ficha.c_peso")))),
        h("tbody", {}, items.map((it, k) => h("tr", {},
          h("td", {}, h("span", { class: `punto-sector ${claseSector(k)}`, "aria-hidden": "true" }), it.etiqueta),
          h("td", {}, it.moneda), h("td", { class: "num" }, pct(it.peso, 1))))))));
}

// ---------- Rendimientos: año × mes ----------

function bloqueRendimientos(ficha, moneda, grilla) {
  const revisar = new Set(ficha.avisos.filter((av) => av.codigo === "salto").map((av) => av.periodo));
  const celda = (v, periodo) => {
    if (v === null) return h("td", { class: "num vacia" }, "");
    const marcada = revisar.has(periodo);
    return h("td", { class: `num ${v >= 0 ? "pos" : "neg"}${marcada ? " revisar" : ""}`, title: marcada ? t("ficha.rend_revisar") : null },
      pct(v, 2), marcada ? h("sup", { "aria-hidden": "true" }, "!") : null);
  };
  const n = ficha.fechas.length - 1;
  const actual = grilla[grilla.length - 1];
  return tarjeta({
    titulo: t("ficha.rendimientos"), id: "ficha-rendimientos",
    nota: t("ficha.rendimientos_nota", { moneda: t(`ficha.moneda.${moneda}`), anio: actual.anio, fecha: fecha(ficha.fechas[n]) }),
  },
  h("div", { class: "tabla-wrap grilla-wrap" },
    h("table", { class: "grilla-rend" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("ficha.r_anio")),
        MESES.map((m) => h("th", { scope: "col", class: "num" }, capital(mesCorto(m)))),
        h("th", { scope: "col", class: "num ytd" }, t("ficha.r_ytd")))),
      h("tbody", {}, grilla.map((fila) => h("tr", {},
        h("th", { scope: "row" }, fila.anio),
        fila.meses.map((v, k) => celda(v, `${fila.anio}-${String(k + 1).padStart(2, "0")}`)),
        h("td", { class: `num ytd ${fila.ytd >= 0 ? "pos" : "neg"}` }, pct(fila.ytd, 2),
          fila.desdeAlta ? h("small", {}, t("ficha.r_desde_alta")) : null)))))));
}

// ---------- Movimientos de la cuenta (el cuadro de la planilla) ----------

function etiquetaMes(f) {
  const nombre = capital(mesAnio(`${f.periodo}-01`).replace(/ de \d{4}$| \d{4}$/, ""));
  // El cierre semanal cae hasta 6 días antes de fin de mes; si falta más, el mes todavía no terminó.
  const parcial = f.fechaFin && (new Date(finDeMes(f.periodo)) - new Date(f.fechaFin)) / 864e5 > 7;
  return parcial ? t("ficha.al_dia", { mes: nombre, dia: Number(f.fechaFin.slice(8)) }) : nombre;
}

function bloqueMovimientos(ficha, moneda, lote) {
  const mov = movimientosDelAnio(ficha, lote ? null : ui.anioMov, moneda);
  if (!mov) return null;
  const monto = (v) => (v ? dinero(v, moneda) : "—");
  const columnas = [
    { id: "mes", etiqueta: t("ficha.col_mes"), principal: true, render: (f) => (f.total ? t("ficha.total") : [etiquetaMes(f), f.ajuste ? h("sup", { title: t("ficha.ajustado") }, "*") : null]) },
    { id: "inicial", etiqueta: t("ficha.col_inicial"), num: true, render: (f) => dinero(f.inicial, moneda) },
    { id: "ingresos", etiqueta: t("ficha.col_ingresos"), num: true, ocultaVacia: true, render: (f) => monto(f.ingresos) },
    { id: "egresos", etiqueta: t("ficha.col_egresos"), num: true, ocultaVacia: true, render: (f) => monto(f.egresos) },
    { id: "final", etiqueta: t("ficha.col_final"), num: true, render: (f) => dinero(f.final, moneda) },
    { id: "resultado", etiqueta: t("ficha.col_resultado"), num: true, render: (f) => h("span", { class: f.resultado >= 0 ? "pos" : "neg" }, dinero(f.resultado, moneda, { signo: true })) },
  ];
  const anios = segmentado({
    etiqueta: t("ficha.r_anio"), activo: mov.anio, idBase: "ficha-anio", onCambio: (a) => { ui.anioMov = a; repintar(); },
    opciones: ficha.anios.map((a) => ({ valor: a.anio, texto: a.anio })),
  });
  return tarjeta({
    titulo: t("ficha.movimientos"), acciones: lote ? null : anios, id: "ficha-movimientos",
    nota: t(ficha.origen === "planilla" ? "ficha.movimientos_nota_planilla" : "ficha.movimientos_nota", { moneda: t(`ficha.moneda.${moneda}`) }),
  }, tabla({ columnas, filas: [...mov.filas, { ...mov.total, total: true }], clase: "ficha-mov" }));
}

// ---------- Pie ----------

function pie(ficha, moneda) {
  const clave = moneda === "USD" ? "usd" : "ars";
  const anio = ficha.anios[0];
  const simple = anio?.planilla?.[`rend_simple_${clave}`];
  return h("footer", { class: "ficha-pie" },
    h("details", { class: "ficha-como", id: "ficha-como" },
      h("summary", {}, t("ficha.como")),
      h("p", {}, t(ficha.origen === "planilla" ? "ficha.como_planilla" : "ficha.como_cuota")),
      ficha.origen === "planilla" && simple !== null && simple !== undefined
        ? h("p", {}, t("ficha.como_simple", { anio: anio.anio, simple: pct(simple, 1, true), rend: pct(anio.totales[clave].rend, 1, true) }))
        : null),
    h("p", { class: "ficha-legal" }, t("ficha.legal")), poweredBy("en-ficha"));
}

// ---------- Cuerpo de la ficha (la vista y el lote de fichas) ----------

/** Logo de la marca y fecha de la ficha: arriba de la hoja impresa. */
export const membrete = (ficha) => h("div", { class: "ficha-membrete" }, logoReporte(),
  h("span", { class: "ficha-membrete-fecha" }, t("ficha.membrete", { fecha: fecha(ficha.fechas[ficha.fechas.length - 1]) })));

/**
 * Todo lo que va debajo del encabezado. En el lote no van los controles (período, año, calculadora)
 * ni lo que solo ve el asesor.
 */
/** `comoCliente`: se ve como la ve el cliente aunque no haya nadie adentro (el enlace del trimestre). */
export function cuerpoFicha(ficha, moneda, { asesor = false, lote = false, comoCliente = false } = {}) {
  ui.comoCliente = comoCliente;
  const grilla = grillaAnual(ficha.fechas, ficha.cuota[moneda]);
  if (!grilla.length) return [h("p", { class: "vacio" }, t("ficha.sin_datos"))];
  if (!periodosFicha(ficha).includes(ui.periodo)) [ui.periodo] = periodosFicha(ficha);
  const tramo = tramoGrafico(ficha);
  return [
    asesor && !lote && ficha.origen === "portal" ? tarjetaLoQueVe(ficha) : null,
    asesor && !lote ? tarjetaRevision(ficha) : null,
    asesor && !lote && ficha.origen === "portal" ? tarjetaDolares(ficha) : null,
    numerosPrincipales(ficha, moneda, grilla[grilla.length - 1]),
    lote || (accesoSimple() && !asesor) ? null : bloquePreguntas(ficha, moneda, grilla[grilla.length - 1]),
    bloqueFinanciamiento(ficha),
    h("div", { class: "ficha-fila" },
      h("div", { class: "ficha-izquierda" }, bloqueEvolucion(ficha, moneda, tramo, lote), bloqueComparar(ficha, moneda, tramo, { lote })),
      h("div", { class: "ficha-columna" }, bloqueValores(ficha, moneda), lote ? null : bloqueCalculadora(ficha, moneda))),
    asesor && !lote ? bloqueSumoResto(ficha, moneda, tramo) : null,
    bloqueCartera(ficha),
    bloqueRendimientos(ficha, moneda, grilla),
    bloqueMovimientos(ficha, moneda, lote),
    pie(ficha, moneda),
  ];
}

// ---------- Vista ----------

export function renderFicha(ruta) {
  const usuario = estado.usuario;
  const asesor = usuario.rol !== "cliente";
  const alCargar = () => { ui.id = "planilla"; ui.anioMov = null; irA("ficha"); };
  // Con una marca local que trae su planilla, la ficha del asesor arranca por ahí (una sola vez).
  if (asesor && !ruta.id && ui.id === null) abrirDeLaMarca(alCargar);
  const ficha = fichaElegida(ruta, usuario);
  if (!ficha) return h("div", { class: "vista vista-ficha" }, h("p", { class: "vacio" }, t("ficha.sin_datos")));
  const moneda = monedaDe(ficha);
  return h("div", { class: "vista vista-ficha" },
    membrete(ficha),
    ...[encabezado(ficha, moneda, usuario)].flat(),
    asesor ? bandejaPlanillas(ficha, { alElegir: verPlanilla, alLote: puedeVista(usuario, "fichas") ? () => irA("fichas") : null }) : null,
    ...cuerpoFicha(ficha, moneda, { asesor }),
    asesor ? tarjeta({ id: "ficha-subida-bloque", clase: "ficha-subida-tarjeta" }, tarjetaSubida(alCargar)) : null);
}
