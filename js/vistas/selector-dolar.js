// La aclaración "Valuado a dólar …" y, para el asesor, el selector por cliente.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { dolarDeCliente, hayDolarOficial } from "../datos.js";
import { elegirDolar, TIPOS_DOLAR } from "../dolar.js";
import { segmentado } from "../componentes.js";

/** Línea chica con el dólar usado; nada si los datos no traen el oficial (no hay qué aclarar). */
export const lineaDolar = (c, clase = "nota linea-dolar") =>
  (hayDolarOficial() && !c.importada ? h("p", { class: clase }, t(`dolar.valuado_${dolarDeCliente(c)}`)) : null);

const FIN_CEPO = "2025-04-14";

/** Aviso cuando las cifras en dólar oficial arrancan durante el cepo (el oficial quedaba muy por debajo del MEP). */
export const notaCepo = (desde, clase = "nota linea-dolar") => (desde < FIN_CEPO ? h("p", { class: `${clase} nota-cepo` }, t("dolar.nota_cepo")) : null);
export const conCepo = (hc, moneda, i0 = 0) => moneda === "USD" && hc.dolar === "oficial" && hc.fechas[i0] < FIN_CEPO;

/** Oficial | MEP para un cliente (solo lo ve el asesor). `alCambiar` redibuja quien lo usa. */
export function selectorDolar(c, alCambiar, idBase = `dolar-${c.id}`) {
  if (!hayDolarOficial() || c.importada) return null;
  return segmentado({
    etiqueta: t("dolar.elegir", { nombre: c.nombre }), idBase, clase: "selector-dolar", activo: dolarDeCliente(c),
    opciones: TIPOS_DOLAR.map((valor) => ({ valor, texto: t(`dolar.${valor}`) })),
    onCambio: (tipo) => { elegirDolar(c.id, tipo); alCambiar(); document.getElementById(`${idBase}-${tipo}`)?.focus(); },
  });
}
