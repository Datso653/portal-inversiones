// La aclaración "Valuado a dólar …" y, para el asesor, el selector por cliente.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { mesAnio } from "../formato.js";
import { dolarDeCliente, dolaresDisponibles, primeraFechaDolar } from "../datos.js";
import { CON_CEPO, elegirDolar, TIPOS_DOLAR } from "../dolar.js";

/** Línea chica con el dólar usado; nada si el cliente no puede usar otro que el MEP (no hay qué aclarar). */
export const lineaDolar = (c, clase = "nota linea-dolar") =>
  (dolaresDisponibles(c).length > 1 ? h("p", { class: clase }, t(`dolar.valuado_${dolarDeCliente(c)}`)) : null);

const FIN_CEPO = "2025-04-14";

/** Aviso cuando las cifras en dólar oficial o mayorista arrancan durante el cepo (quedaban muy por debajo del MEP). */
export const notaCepo = (desde, clase = "nota linea-dolar") => (desde < FIN_CEPO ? h("p", { class: `${clase} nota-cepo` }, t("dolar.nota_cepo")) : null);
export const conCepo = (hc, moneda, i0 = 0) => moneda === "USD" && CON_CEPO.includes(hc.dolar) && hc.fechas[i0] < FIN_CEPO;

/** Texto de cada opción: el nombre o, si no hay serie para todo el período del cliente, desde cuándo hay datos. */
function textoOpcion(tipo, disponible) {
  if (disponible) return t(`dolar.${tipo}`);
  const desde = primeraFechaDolar(tipo);
  return desde ? t("dolar.sin_serie", { dolar: t(`dolar.${tipo}`), desde: mesAnio(desde) }) : t(`dolar.${tipo}`);
}

/** Los dólares para un cliente (solo lo ve el asesor). `alCambiar` redibuja quien lo usa. El id va en el <select>. */
export function selectorDolar(c, alCambiar, idBase = `dolar-${c.id}`) {
  const disponibles = dolaresDisponibles(c);
  if (disponibles.length < 2) return null;
  const activo = dolarDeCliente(c);
  return h("select", {
    id: idBase, class: "control selector-dolar", "aria-label": t("dolar.elegir", { nombre: c.nombre }),
    onchange: (e) => { elegirDolar(c.id, e.target.value); alCambiar(); document.getElementById(idBase)?.focus(); },
  }, TIPOS_DOLAR.map((tipo) => h("option", {
    value: tipo, selected: tipo === activo, disabled: !disponibles.includes(tipo),
  }, textoOpcion(tipo, disponibles.includes(tipo)))));
}
