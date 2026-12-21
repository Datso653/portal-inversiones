// "Cobros del año" de la ficha: cuánto cobró la cartera en cupones, amortizaciones y dividendos, y cuál es el próximo cobro.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { dinero, fecha } from "../formato.js";
import { badgeOrigen, chip, kpi, tarjeta, tareaFila } from "../componentes.js";
import { tabla } from "../tabla.js";
import { TIPOS_COBRO, cobrosDelAnio, montoEvento, proximoCobro } from "../calculos-cobros.js";
import { cuando } from "./panel-parte.js";

const TONO_TIPO = { cupon: "sky", amortizacion: "warn", dividendo: "pos" };
const ORIGENES_CONOCIDOS = ["real", "aprox.", "simulado"];

function filaProximo(p, moneda) {
  const monto = p.monto === null ? t("cobros.monto_cer") : `${p.estimado ? "~" : ""}${dinero(p.monto, moneda)}`;
  const detalle = t("cobros.proximo_det", { nombre: p.nombre, cuando: cuando(p.dias), monto });
  return tareaFila({
    tipo: "fecha", titulo: `${t("cobros.proximo")}: ${fecha(p.fecha)}${p.estimado ? ` (${t("cobros.estimado")})` : ""}`, detalle,
  });
}

function columnas(moneda) {
  return [
    { id: "fecha", etiqueta: t("col.fecha"), principal: true, render: (e) => fecha(e.fecha) },
    { id: "tipo", etiqueta: t("col.tipo"), render: (e) => chip(t(`cobros.tipo1.${e.tipo}`), TONO_TIPO[e.tipo] || "neutro") },
    {
      id: "instrumento", etiqueta: t("col.instrumento"),
      render: (e) => h("span", { class: "instrumento" }, h("span", {}, e.nombre), ORIGENES_CONOCIDOS.includes(e.origen) ? badgeOrigen(e.origen) : null),
    },
    {
      id: "monto", etiqueta: t("col.monto"), num: true,
      render: (e) => h("span", { class: "dif" }, h("span", {}, dinero(montoEvento(e, moneda), moneda, { completo: true })),
        e.moneda_origen !== moneda
          ? h("span", { class: "sub" }, t("cobros.origen", { monto: dinero(e.monto_origen, e.moneda_origen, { completo: true }) })) : null),
    },
  ];
}

export function cobros(c) {
  const moneda = estado.moneda;
  const { lista, totales, total } = cobrosDelAnio(c, moneda);
  const proximo = proximoCobro(c, moneda);
  if (!lista.length && !proximo) return null;
  return tarjeta({ titulo: t("cobros.titulo"), nota: t("cobros.nota"), id: "cliente-cobros" },
    lista.length
      ? h("div", { class: "grid grid-kpi cambios" },
        ...TIPOS_COBRO.map((tipo) => kpi({ id: `cobros-${tipo}`, etiqueta: t(`cobros.tipo.${tipo}`), valor: dinero(totales[tipo], moneda) })),
        kpi({ id: "cobros-total", etiqueta: t("cobros.total"), valor: dinero(total, moneda), tono: "grande" }))
      : null,
    proximo ? h("div", { class: "tareas", id: "cobros-proximo" }, filaProximo(proximo, moneda)) : null,
    lista.length
      ? tabla({ columnas: columnas(moneda), filas: lista, caption: t("cobros.titulo"), clase: "tabla-cobros" })
      : h("p", { class: "vacio", id: "cobros-vacio" }, t("cobros.sin_cobros")));
}
