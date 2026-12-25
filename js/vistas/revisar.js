// Vista del asesor: control de errores antes de que las cifras le lleguen al cliente.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { pct, fecha, mesAnio, dinero } from "../formato.js";
import { obtenerCliente, obtenerHistoriaCliente, obtenerMovimientos, usarDolarDe } from "../datos.js";
import { rangoDe, rendimiento, PERIODOS } from "../historia.js";
import { avisosDe, TOPE_SEMANA, TOPE_MES } from "../movimientos.js";
import { cambiosDe, reclasificar } from "../reclasificaciones.js";
import { carterasAccesibles } from "../roles.js";
import { boton, campo, cabeceraVista, kpi, tarjeta, icono } from "../componentes.js";
import { lineaDolar, selectorDolar, notaCepo, conCepo } from "./selector-dolar.js";
import { tablaMovimientos, tablaInstrumentos } from "./revisar-tablas.js";

const ui = { cliente: null, periodo: "ytd", filtro: "todos", cuantos: 40 };
const MAX_AVISOS = 4; // por cliente en el resumen; el resto se ve al entrar

/** Lo que hace falta para revisar una cuenta en el período elegido. */
function analizar(c) {
  const hc = obtenerHistoriaCliente(c);
  const [i0, i1] = rangoDe(hc, ui.periodo);
  const movs = obtenerMovimientos(c);
  const instrumentos = c.instrumentos_periodo || [];
  const avisos = avisosDe({ h: hc, movs, instrumentos, tieneFuturos: Boolean(c.soja), cambios: cambiosDe(c.id) }, i0, i1);
  return { c, h: hc, i0, i1, movs, instrumentos, avisos };
}

const como = (tipo) => t(`revisar.como.${tipo}`);

function textoAviso(a) {
  if (a.tipo === "semana") return t("revisar.aviso.semana", { fecha: fecha(a.fecha), valor: pct(a.valor, 1, true) });
  if (a.tipo === "mes") return t("revisar.aviso.mes", { mes: mesAnio(a.fecha), valor: pct(a.valor, 1, true) });
  if (a.tipo === "futuros") {
    return a.resultado === null ? t("revisar.aviso.futuros") : t("revisar.aviso.futuros_resultado", { monto: dinero(a.resultado, "ARS", { signo: true }) });
  }
  if (a.tipo === "ida_vuelta") return textoIdaVuelta(a.par);
  return t("revisar.aviso.clasificacion", { fecha: fecha(a.fecha), original: como(a.mov.clasificacion_original), sugerido: como(a.mov.tipo) });
}

/** «Salieron $ X el … y volvieron $ Y el … (N días)» (o al revés: entraron y volvieron a salir). */
function textoIdaVuelta({ primero, segundo, dias }) {
  const clave = primero.tipo === "retiro" || primero.monto_ars < 0 ? "revisar.aviso.ida_vuelta" : "revisar.aviso.vuelta_ida";
  return t(clave, {
    monto: dinero(Math.abs(primero.monto_ars), "ARS"), desde: fecha(primero.fecha),
    monto2: dinero(Math.abs(segundo.monto_ars), "ARS"), hasta: fecha(segundo.fecha), dias,
  });
}

/** Para la cuenta elegida: cada ida y vuelta con el botón para marcar los dos movimientos como transferencia interna. */
function tarjetaIdasYVueltas({ c, avisos }) {
  const pares = avisos.filter((a) => a.tipo === "ida_vuelta").map((a) => a.par);
  if (!pares.length) return null;
  const marcar = (par) => {
    [par.primero, par.segundo].forEach((m) => reclasificar(c.id, m.clave, "transferencia_interna", m.tipo));
    repintar();
  };
  return tarjeta({ titulo: t("revisar.idas_t"), nota: t("revisar.idas_nota"), id: "revisar-idas" },
    h("ul", { class: "lista-avisos" }, pares.map((par, k) => h("li", { id: `ida-vuelta-${k}` },
      h("span", {}, textoIdaVuelta(par)), " ",
      boton(t("revisar.idas_marcar"), { id: `ida-vuelta-marcar-${k}`, tono: "primario", onclick: () => marcar(par) })))));
}

function elegir(id) {
  ui.cliente = id;
  ui.cuantos = 40;
  repintar();
  document.getElementById("revisar-detalle")?.scrollIntoView({ behavior: "smooth" });
}

function listaAvisos(cuentas) {
  const con = cuentas.filter((x) => x.avisos.length);
  return tarjeta({
    titulo: t("revisar.avisos"), id: "revisar-avisos",
    nota: t("revisar.avisos_nota", { semana: pct(TOPE_SEMANA, 0), mes: pct(TOPE_MES, 0) }),
  },
  con.length
    ? h("ul", { class: "lista-avisos" }, con.map((x) => h("li", { id: `avisos-${x.c.id}` },
      h("div", { class: "aviso-cab" },
        h("strong", {}, x.c.nombre),
        h("button", { type: "button", class: "btn btn-fantasma", id: `revisar-${x.c.id}`, onclick: () => elegir(x.c.id) },
          t("revisar.ver"), icono("flecha", 16))),
      h("ul", {}, x.avisos.slice(0, MAX_AVISOS).map((a) => h("li", { class: `aviso-${a.tipo}` }, icono("alerta", 14), h("span", {}, textoAviso(a)))),
        x.avisos.length > MAX_AVISOS ? h("li", { class: "sub" }, `+${x.avisos.length - MAX_AVISOS}`) : null))))
    : h("p", { class: "vacio" }, t("revisar.sin_avisos")));
}

function antesDespues({ c, h: hc, i0, i1 }) {
  const original = obtenerHistoriaCliente(c, { original: true });
  const dato = (cuando, moneda, hist) => {
    const v = rendimiento(hist.cuota[moneda], i0, i1);
    return kpi({
      id: `revisar-${cuando}-${moneda}`, etiqueta: t(`revisar.${cuando}`, { moneda }), valor: pct(v, 1, true), tono: v < 0 ? "neg" : "pos",
      nota: `${fecha(hist.fechas[i0])} – ${fecha(hist.fechas[i1])}`,
    });
  };
  return tarjeta({ titulo: t("revisar.rend"), nota: t("revisar.rend_nota"), id: "revisar-rend" },
    h("div", { class: "grid grid-revisar" },
      dato("antes", "USD", original), dato("despues", "USD", hc), dato("antes", "ARS", original), dato("despues", "ARS", hc)),
    lineaDolar(c),
    conCepo(hc, "USD", i0) ? notaCepo(hc.fechas[i0]) : null);
}

export function renderRevisar({ id }) {
  const visibles = carterasAccesibles(estado.usuario).filter((c) => !c.importada);
  if (id && id !== ui.ultimoPedido) ui.cliente = id;
  ui.ultimoPedido = id;
  const cuentas = visibles.map(analizar);
  const actual = cuentas.find((x) => x.c.id === ui.cliente) || cuentas.find((x) => x.avisos.length) || cuentas[0];
  ui.cliente = actual.c.id;
  usarDolarDe(actual.c);

  const periodo = campo({
    id: "revisar-periodo", etiqueta: t("revisar.periodo"), tipo: "select", valor: ui.periodo,
    opciones: PERIODOS.map((p) => ({ valor: p, texto: t(`foto.periodo.${p}`) })),
  });
  periodo.querySelector("select").addEventListener("change", (ev) => { ui.periodo = ev.target.value; repintar(); });
  const cliente = campo({
    id: "revisar-cliente", etiqueta: t("revisar.cliente"), tipo: "select", valor: actual.c.id,
    opciones: visibles.map((c) => ({ valor: c.id, texto: c.nombre })),
  });
  cliente.querySelector("select").addEventListener("change", (ev) => { ui.cliente = ev.target.value; ui.cuantos = 40; repintar(); });

  return h("div", { class: "vista-revisar" },
    cabeceraVista({ seccion: "revisar", titulo: t("revisar.titulo"), bajada: t("revisar.bajada") }),
    h("div", { class: "barra-revisar" }, periodo),
    listaAvisos(cuentas),
    h("div", { class: "barra-revisar", id: "revisar-detalle" }, cliente,
      selectorDolar(actual.c, repintar, "revisar-dolar"),
      h("a", { class: "btn btn-fantasma", href: `#cliente-${actual.c.id}` }, actual.c.nombre, icono("flecha", 16))),
    antesDespues(actual),
    tarjetaIdasYVueltas(actual),
    tablaMovimientos(actual, ui, cambiosDe(actual.c.id)),
    tablaInstrumentos(actual));
}
