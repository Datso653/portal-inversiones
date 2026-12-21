// Listas del panel: alertas activas, agenda y últimos movimientos.
import { h } from "../dom.js";
import { t, loc } from "../i18n.js";
import { pct, puntosAbs, fecha, fechaCorta } from "../formato.js";
import { obtenerBenchmark, obtenerAgenda, idxDeFecha } from "../datos.js";
import { icono, chip, tarjeta, enlace } from "../componentes.js";
import { montoTxt } from "../calculos.js";

const MAX_ALERTAS_BAJO = 4;

/** Texto de una alerta (sin el nombre del cliente, que va como enlace aparte). */
function textoAlerta(a) {
  if (a.tipo === "limite") {
    const l = a.limite;
    return t(l.tipo === "max" ? "alerta.item.max" : "alerta.item.min", {
      regla: t(`regla.${l.regla}`), actual: pct(l.actual), limite: pct(l.limite, 0),
    });
  }
  return t("alerta.item.bajo", {
    rend: pct(a.rend), bench: loc(obtenerBenchmark(a.bench)), ref: pct(a.refRend), dif: puntosAbs(a.rend - a.refRend),
  });
}

export function listaAlertas(alertas) {
  const limites = alertas.filter((a) => a.tipo === "limite");
  const bajo = alertas.filter((a) => a.tipo === "bajo");
  const visibles = [...limites, ...bajo.slice(0, MAX_ALERTAS_BAJO)];
  const resto = bajo.length - MAX_ALERTAS_BAJO;
  return tarjeta({ titulo: t("panel.alertas"), nota: t("panel.alertas_nota", { l: limites.length, b: bajo.length }), id: "panel-alertas" },
    visibles.length
      ? h("ul", { class: "lista-alertas" }, visibles.map((a) =>
        h("li", { class: `alerta alerta-${a.tipo}` },
          h("span", { class: "alerta-icono" }, icono("alerta")),
          h("div", {},
            h("a", { href: `#cliente-${a.cliente.id}`, class: "alerta-cliente" }, a.cliente.nombre),
            h("p", {}, textoAlerta(a))))))
      : h("p", { class: "vacio" }, t("panel.sin_alertas")),
    resto > 0 ? h("p", { class: "mas" }, enlace(t("panel.ver_mas_alertas", { n: resto }), "clientes")) : null);
}

export function listaAgenda() {
  const eventos = [...obtenerAgenda()].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  return tarjeta({ titulo: t("panel.agenda"), id: "panel-agenda" },
    h("ul", { class: "lista-agenda" }, eventos.map((e) =>
      h("li", {},
        h("span", { class: "agenda-fecha num" }, fechaCorta(e.fecha)),
        h("span", { class: "agenda-texto" }, loc(e))))));
}

export function listaMovimientos(movimientos) {
  return tarjeta({ titulo: t("panel.movimientos"), id: "panel-movimientos" },
    movimientos.length
      ? h("ul", { class: "lista-mov" }, movimientos.map((m) =>
        h("li", {},
          h("span", { class: "agenda-fecha num" }, fecha(m.fecha)),
          h("div", { class: "mov-cuerpo" },
            h("a", { href: `#cliente-${m.cliente.id}` }, m.cliente.nombre),
            chip(t(`mov.${m.tipo}`), m.tipo === "aporte" ? "pos" : "warn")),
          h("span", { class: `num ${m.monto >= 0 ? "pos" : "neg"}` },
            montoTxt(m.monto, { signo: true }, idxDeFecha(m.fecha))))))
      : h("p", { class: "vacio" }, t("panel.sin_movimientos")));
}
