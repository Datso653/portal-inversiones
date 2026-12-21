// Franja "Mercado hoy": datos reales del día (bloque `hoy` de datos.json).
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { numero, pct, fecha } from "../formato.js";
import { obtenerMeta, obtenerMercadoHoy } from "../datos.js";
import { tarjeta } from "../componentes.js";

const celda = (etiqueta, valor, nota) =>
  h("div", { class: "mercado-celda" },
    h("span", { class: "kpi-etiqueta" }, etiqueta),
    h("span", { class: "mercado-valor num" }, valor),
    h("span", { class: "kpi-nota" }, nota));

export function mercadoHoy() {
  const hoy = obtenerMercadoHoy();
  const meta = obtenerMeta();
  const enElAnio = (fraccion) => `${pct(fraccion, 1, true)} ${t("mercado.en_el_anio")}`;
  return tarjeta({ titulo: t("mercado.titulo"), nota: t("mercado.al", { fecha: fecha(meta.asof) }), id: "mercado-hoy" },
    h("div", { class: "mercado" },
      celda(t("mercado.mep"), `$ ${numero(hoy.mep, 1)}`, enElAnio(hoy.mep_var_anual)),
      celda(t("mercado.ipc"), `${pct(hoy.ipc.mensual / 100)} ${t("mercado.mensual")}`,
        t("mercado.ipc_nota", { acum: pct(hoy.ipc.acumulada / 100), anual: pct(hoy.ipc.interanual / 100) })),
      celda(t("mercado.badlar"), pct(hoy.badlar / 100, 2), t("mercado.badlar_nota")),
      celda(t("mercado.sp500"), numero(hoy.sp500, 1), enElAnio(hoy.sp_var_anual)),
      celda(t("mercado.gd35"), `US$ ${numero(hoy.gd35, 1)}`, t("mercado.gd35_nota")),
      celda(t("mercado.soja"), `US$ ${numero(hoy.soja, 1)}`, enElAnio(hoy.soja_var_anual))),
    h("p", { class: "fuente-linea" }, t("mercado.fuente")));
}
