// Tarjeta del panel "Para mirar esta semana": cobros cercanos, caja parada y concentración.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { pct, dinero, fecha } from "../formato.js";
import { obtenerMeta } from "../datos.js";
import { tarjeta } from "../componentes.js";
import { proximoCobro } from "../calculos-cobros.js";
import { alertasLibro, DIAS_COBRO, UMBRAL_CAJA, UMBRAL_CONCENTRACION } from "../alertas-libro.js";
import { cuando } from "./panel-parte.js";

const MAX_VISIBLES = 4;

const item = (cliente, texto, extra) => h("li", {},
  h("a", { href: `#cliente-${cliente.id}`, class: "alerta-cliente" }, cliente.nombre),
  h("p", {}, texto),
  extra ? h("p", { class: "nota" }, extra) : null);

function bloque(id, titulo, vacio, lineas) {
  const resto = lineas.slice(MAX_VISIBLES);
  return h("div", { class: "libro-bloque", id: `libro-${id}` },
    h("h3", {}, titulo, " ", h("span", { class: "libro-cuenta num" }, String(lineas.length))),
    lineas.length ? h("ul", { class: "lista-simple libro-lista" }, lineas.slice(0, MAX_VISIBLES)) : h("p", { class: "vacio" }, vacio),
    resto.length ? h("details", {},
      h("summary", {}, t("libro.ver_todos", { n: resto.length })),
      h("ul", { class: "lista-simple libro-lista" }, resto)) : null);
}

function textoCobro({ cobro }, moneda) {
  const base = t("libro.cobro", { especie: cobro.nombre, cuando: cuando(cobro.dias) });
  const monto = cobro.monto === null ? t("libro.cobro_sin_monto") : dinero(cobro.monto, moneda);
  return `${base} · ${monto}${cobro.estimado ? ` (${t("libro.cobro_estimado")})` : ""}`;
}

export function tarjetaLibro(clientes) {
  const moneda = estado.moneda;
  const { cobran, caja, concentracion } = alertasLibro(clientes, (c) => proximoCobro(c, moneda));
  return tarjeta({ titulo: t("libro.titulo"), nota: t("libro.nota", { fecha: fecha(obtenerMeta().asof) }), id: "panel-libro" },
    h("div", { class: "grid grid-3" },
      bloque("cobran", t("libro.cobran", { dias: DIAS_COBRO }), t("libro.cobran_vacio"),
        cobran.map((x) => item(x.cliente, textoCobro(x, moneda)))),
      bloque("caja", t("libro.caja", { umbral: pct(UMBRAL_CAJA, 0) }), t("libro.caja_vacio"),
        caja.map((x) => item(x.cliente, t("libro.caja_linea", { peso: pct(x.peso, 0) })))),
      bloque("conc", t("libro.conc", { umbral: pct(UMBRAL_CONCENTRACION, 0) }), t("libro.conc_vacio"),
        concentracion.map((x) => item(x.cliente, t("libro.conc_linea", { peso: pct(x.especie.peso, 0), especie: x.especie.nombre }))))));
}
