// En el enlace del trimestre: la ficha del cliente cortada al cierre del trimestre, como la ve él (solo lectura).
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { detalleDeCliente, obtenerHistoriaCliente, usarDolarDe } from "../datos.js";
import { fichaDePortal, fichaHasta } from "../ficha.js";
import { segmentado } from "../componentes.js";
import { accesoSimple } from "../marca.js";
import { cuerpoFicha } from "./ficha.js";
import { selectorMonedaCliente } from "./ficha-simple.js";

/** Sin `hasta`, la ficha va al día. `estado`: { moneda } que recuerda la página del enlace; `alCambiar` la redibuja. */
export function fichaDelEnlace(c, hasta, estado, alCambiar) {
  usarDolarDe(c);
  const completa = fichaDePortal(c, obtenerHistoriaCliente(c), detalleDeCliente(c));
  const ficha = hasta ? fichaHasta(completa, hasta) : completa;
  const moneda = estado.moneda === "USD" && ficha.cuota.USD ? "USD" : "ARS";
  const idBase = "enlace-ficha-moneda";
  const elegir = (m) => { estado.moneda = m; alCambiar(); };
  // Con acceso simple, el mismo control que en su sesión: pesos y los dólares que puede ver.
  const monedas = (accesoSimple() && selectorMonedaCliente(ficha, moneda, { idBase, alElegir: elegir })) || segmentado({
    etiqueta: t("ficha.c_moneda"), activo: moneda, idBase, onCambio: elegir,
    opciones: [{ valor: "USD", texto: t("ficha.moneda.USD") }, { valor: "ARS", texto: t("ficha.moneda.ARS") }].filter((o) => o.valor === "ARS" || ficha.cuota.USD),
  });
  return h("div", { class: "vista-ficha enlace-ficha", id: "enlace-ficha" },
    h("div", { class: "enlace-ficha-cab" },
      h("div", {}, h("h2", {}, ficha.nombre), h("p", { class: "nota" }, t("enlace.ficha_al", { fecha: fecha(ficha.fechas[ficha.fechas.length - 1]) }))),
      monedas),
    ...cuerpoFicha(ficha, moneda, { comoCliente: true }));
}
