// Secciones de la ficha del cliente: atribución, tenencias, composición, límites, soja y movimientos.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t, loc } from "../i18n.js";
import { pct, puntos, dinero, numero, fecha } from "../formato.js";
import { obtenerClases, idxDeFecha } from "../datos.js";
import { badgeOrigen, chip, nombrePerfil, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";
import { barrasDivergentes, barrasPeso, barraLimite } from "../graficos.js";
import { montoTxt, rendTenencia, aportesNetos } from "../calculos.js";

const claseNombre = (id) => loc(obtenerClases()[id]);
const signoClase = (v) => (v >= 0 ? "pos" : "neg");

/** "¿Por qué rindió X %?": contribución de cada tenencia (y de los futuros) al rendimiento neto. */
export function atribucion(c) {
  const items = c.tenencias.map((x) => ({ etiqueta: x.nombre, valor: x.contrib }));
  if (c.soja) items.push({ etiqueta: claseNombre("futuros"), valor: c.contrib_futuros });
  items.sort((a, b) => b.valor - a.valor);
  return tarjeta({ titulo: t("cliente.porque", { rend: pct(c.rend_twr_ars) }), nota: t("cliente.porque_nota"), id: "cliente-atribucion" },
    barrasDivergentes(items.map((it) => ({ ...it, texto: `${puntos(it.valor)} ${t("u.pp")}` }))),
    h("p", { class: "fuente-linea" }, t("cliente.porque_suma", { rend: pct(c.rend_twr_ars, 1, true) }),
      estado.moneda === "USD" ? ` ${t("cliente.porque_pesos")}` : ""));
}

/** Tabla de tenencias con el origen de cada dato (real / aprox. / simulado). */
export function tenencias(c) {
  const columnas = [
    {
      id: "nombre", etiqueta: t("col.instrumento"), principal: true,
      render: (x) => h("span", { class: "instrumento" }, h("span", {}, x.nombre), badgeOrigen(x.origen)),
    },
    { id: "clase", etiqueta: t("col.clase"), render: (x) => claseNombre(x.clase) },
    { id: "moneda", etiqueta: t("col.moneda"), render: (x) => x.moneda },
    { id: "valor", etiqueta: t("col.valor"), num: true, render: (x) => montoTxt(x.valor_ars) },
    { id: "peso", etiqueta: t("col.peso"), num: true, render: (x) => pct(x.peso) },
    {
      id: "rend", etiqueta: t("col.rend_anio"), num: true,
      render: (x) => h("span", { class: signoClase(rendTenencia(x)) }, pct(rendTenencia(x), 1, true)),
    },
    {
      id: "contrib", etiqueta: t("col.contrib"), num: true,
      render: (x) => h("span", { class: signoClase(x.contrib) }, `${puntos(x.contrib)} ${t("u.pp")}`),
    },
  ];
  return tarjeta({ titulo: t("cliente.tenencias"), nota: t("cliente.tenencias_nota"), id: "cliente-tenencias" },
    tabla({ columnas, filas: c.tenencias, caption: t("cliente.tenencias") }),
    h("p", { class: "fuente-linea" }, t("origen.leyenda")));
}

/** Composición por clase de activo y por moneda. */
export function composicion(c) {
  const porClase = Object.entries(c.por_clase).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => ({ etiqueta: claseNombre(k), valor: v }));
  const porMoneda = {};
  for (const x of c.tenencias) porMoneda[x.moneda] = (porMoneda[x.moneda] || 0) + x.peso;
  const monedas = Object.entries(porMoneda).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => ({ etiqueta: t(`moneda.${k}`), valor: v }));
  return tarjeta({ titulo: t("cliente.composicion"), nota: t("cliente.composicion_nota"), id: "cliente-composicion" },
    h("div", { class: "grid grid-2" },
      h("div", {}, h("h3", {}, t("cliente.por_clase")), barrasPeso(porClase)),
      h("div", {}, h("h3", {}, t("cliente.por_moneda")), barrasPeso(monedas))));
}

/** Límites de su perfil: uso contra el tope (o el piso) de cada regla. */
export function limites(c) {
  return tarjeta({ titulo: t("cliente.limites"), nota: t("cliente.limites_nota", { perfil: nombrePerfil(c.perfil) }), id: "cliente-limites" },
    h("ul", { class: "lista-limites" }, c.limites.map((l) =>
      h("li", { class: l.ok ? "ok" : "excedido" },
        h("div", { class: "limite-cab" },
          h("span", { class: "limite-nombre" }, t(`regla.${l.regla}`)),
          chip(l.ok ? t("limites.ok") : t(l.tipo === "max" ? "limites.excedido" : "limites.bajo_piso"), l.ok ? "pos" : "neg")),
        barraLimite(l),
        h("p", { class: "limite-txt" }, t("limites.detalle", {
          actual: pct(l.actual), tipo: t(l.tipo === "max" ? "limites.maximo" : "limites.minimo"), limite: pct(l.limite, 0),
        }))))));
}

/** Futuros de soja: posición, precios y resultado (el P&L viene en dólares). */
export function soja(c) {
  const s = c.soja;
  if (!s) return null;
  const regla = c.limites.find((l) => l.regla === "futuros_nocional");
  const dato = (etiqueta, valor, nota) => h("div", { class: "dato" },
    h("span", { class: "kpi-etiqueta" }, etiqueta), h("span", { class: "dato-valor num" }, valor),
    nota ? h("span", { class: "kpi-nota" }, nota) : null);
  return tarjeta({ titulo: t("soja.titulo"), nota: t("soja.nota"), id: "cliente-soja" },
    h("div", { class: "datos-soja" },
      dato(t("soja.toneladas"), `${numero(s.toneladas)} t`, t("soja.posicion")),
      dato(t("soja.entrada"), `US$ ${numero(s.precio_entrada, 1)}/t`, fecha(s.entrada_fecha)),
      dato(t("soja.actual"), `US$ ${numero(s.precio_actual, 1)}/t`, t("soja.proxy")),
      dato(t("soja.resultado"), h("span", { class: signoClase(s.pnl_usd) }, dinero(s.pnl_usd, "USD", { completo: true, signo: true })), t("soja.resultado_nota")),
      dato(t("soja.nocional"), pct(s.nocional_pct), regla
        ? chip(regla.ok ? t("soja.dentro", { limite: pct(regla.limite, 0) }) : t("soja.excede", { limite: pct(regla.limite, 0) }), regla.ok ? "pos" : "neg")
        : null)));
}

/** Aportes y retiros del año. */
export function movimientos(c) {
  const moneda = estado.moneda;
  const columnas = [
    { id: "fecha", etiqueta: t("col.fecha"), principal: true, render: (m) => fecha(m.fecha) },
    { id: "tipo", etiqueta: t("col.tipo"), render: (m) => chip(t(`mov.${m.tipo}`), m.tipo === "aporte" ? "pos" : "warn") },
    {
      id: "monto", etiqueta: t("col.monto"), num: true,
      render: (m) => h("span", { class: signoClase(m.monto) }, montoTxt(m.monto, { signo: true }, idxDeFecha(m.fecha))),
    },
  ];
  return tarjeta({
    titulo: t("cliente.movimientos"), id: "cliente-movimientos",
    nota: c.movimientos.length ? t("cliente.movimientos_neto", { neto: dinero(aportesNetos(c, moneda), moneda, { signo: true }) }) : null,
  }, c.movimientos.length
    ? tabla({ columnas, filas: c.movimientos, caption: t("cliente.movimientos") })
    : h("p", { class: "vacio" }, t("cliente.sin_movimientos")));
}
