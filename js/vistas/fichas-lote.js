// Fichas del mes: la ficha de cada cliente, una detrás de otra, para guardarlas juntas en un PDF
// (una hoja nueva por cliente). Se llega desde Clientes; se puede filtrar por perfil y elegir la moneda.
import { h } from "../dom.js";
import { estado, repintar, setMoneda } from "../estado.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { detalleDeCliente, obtenerHistoriaCliente, obtenerMeta, usarDolarDe } from "../datos.js";
import { obtenerMarca } from "../marca.js";
import { clientesVisibles } from "../roles.js";
import { filtrarClientes } from "../tablaClientes.js";
import { boton, cabeceraVista, campo, nombrePerfil, segmentado } from "../componentes.js";
import { imprimirComoPdf } from "../imprimir.js";
import { fichaDePortal } from "../ficha.js";
import { cuerpoFicha, membrete } from "./ficha.js";
import { planillasCargadas } from "./ficha-planilla.js";

const ui = { perfil: "todos", buscar: "" };

/** Desde Clientes: el lote arranca con los mismos filtros que la lista. */
export function prepararLote({ perfil = "todos", buscar = "" } = {}) {
  Object.assign(ui, { perfil, buscar });
}

/** En una página con muchas fichas, cada id lleva el del cliente para no repetirse (los del SVG no se tocan). */
function sufijarIds(nodo, sufijo) {
  const ATRIBUTOS = ["id", "for", "aria-labelledby", "aria-describedby", "aria-controls"];
  for (const el of [nodo, ...nodo.querySelectorAll("*")]) {
    if (el instanceof SVGElement) continue;
    for (const a of ATRIBUTOS) {
      const v = el.getAttribute(a);
      if (v) el.setAttribute(a, v.split(/\s+/).map((x) => `${x}--${sufijo}`).join(" "));
    }
  }
  return nodo;
}

/** Hoja de una planilla subida: se arma con la cuenta de la planilla (sin perfil ni cartera). */
function hojaDePlanilla(p, monedaPedida) {
  const { ficha } = p;
  const moneda = monedaPedida === "USD" && ficha.cuota.USD ? "USD" : "ARS";
  return sufijarIds(h("section", { class: "ficha-hoja vista-ficha", "aria-label": ficha.nombre },
    membrete(ficha),
    h("header", { class: "ficha-hoja-cab" }, h("h2", {}, ficha.nombre), h("p", { class: "bajada" }, t("lote.bajada_planilla", { comitente: ficha.comitente || "—", archivo: ficha.archivo }))),
    ...cuerpoFicha(ficha, moneda, { lote: true })), p.id);
}

function hojaDe(c, monedaPedida) {
  usarDolarDe(c);
  const ficha = fichaDePortal(c, obtenerHistoriaCliente(c), detalleDeCliente(c));
  const moneda = monedaPedida === "USD" && ficha.cuota.USD ? "USD" : "ARS";
  const bajada = t("ficha.bajada", { perfil: nombrePerfil(ficha.perfil).toLowerCase(), alta: fecha(ficha.alta), dolar: t(`ficha.dolar.${ficha.dolar}`) });
  return sufijarIds(h("section", { class: "ficha-hoja vista-ficha", "aria-label": c.nombre },
    membrete(ficha),
    h("header", { class: "ficha-hoja-cab" }, h("h2", {}, c.nombre), h("p", { class: "bajada" }, bajada)),
    ...cuerpoFicha(ficha, moneda, { lote: true })), c.id);
}

export function renderFichasLote() {
  const todos = clientesVisibles(estado.usuario);
  const perfiles = [...new Set(todos.map((c) => c.perfil))];
  const elegidos = filtrarClientes(todos, ui);
  const planillas = ui.perfil === "todos" && estado.usuario.rol !== "cliente"
    ? planillasCargadas().filter((p) => !p.deLaMarca && filtrarClientes([{ nombre: p.ficha.nombre, perfil: null }], { buscar: ui.buscar }).length)
    : [];
  const cuantas = elegidos.length + planillas.length;
  const moneda = estado.moneda === "USD" ? "USD" : "ARS";
  const asof = fecha(obtenerMeta().asof);

  const filtro = campo({
    id: "lote-perfil", etiqueta: t("col.perfil"), tipo: "select", valor: ui.perfil,
    opciones: [{ valor: "todos", texto: t("clientes.todos_perfiles") }, ...perfiles.map((p) => ({ valor: p, texto: nombrePerfil(p) }))],
  });
  filtro.querySelector("select").addEventListener("change", (ev) => { ui.perfil = ev.target.value; repintar(); });
  // Se filtra al confirmar (Enter o salir del campo): cada repintada vuelve a dibujar todas las fichas.
  const buscador = campo({
    id: "lote-buscar", etiqueta: t("clientes.buscar"), tipo: "search", valor: ui.buscar,
    placeholder: t("clientes.buscar_ph"), autocomplete: "off",
  });
  buscador.querySelector("input").addEventListener("change", (ev) => { ui.buscar = ev.target.value; repintar(); });
  const monedas = segmentado({
    etiqueta: t("ficha.c_moneda"), activo: moneda, idBase: "lote-moneda", onCambio: (m) => setMoneda(m),
    opciones: [{ valor: "ARS", texto: t("ficha.moneda.ARS") }, { valor: "USD", texto: t("ficha.moneda.USD") }],
  });
  const guardar = boton(t("lote.guardar", { n: cuantas }), {
    id: "lote-pdf", icon: "imprimir", tono: "primario",
    onclick: () => imprimirComoPdf(t("lote.archivo", { marca: obtenerMarca().nombre || "", fecha: asof }).trim()),
  });

  // Se dibuja con la moneda pedida; al final queda «en pantalla» el dólar del primero, como en la lista.
  const hojas = [...elegidos.map((c) => hojaDe(c, moneda)), ...planillas.map((p) => hojaDePlanilla(p, moneda))];
  if (elegidos[0]) usarDolarDe(elegidos[0]);
  return h("div", { class: "vista vista-fichas" },
    cabeceraVista({
      seccion: "clientes", titulo: t("lote.titulo"), bajada: t("lote.bajada", { n: cuantas, fecha: asof }),
      acciones: [buscador, filtro, monedas, guardar],
    }),
    h("p", { class: "nota lote-nota" }, t("lote.nota")),
    hojas.length ? hojas : h("p", { class: "vacio" }, t("clientes.sin_resultados")));
}
