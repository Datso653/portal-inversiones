// Las tarjetas de números y "Lo que tenés hoy".
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { pct, dinero, fecha, mesAnio } from "../formato.js";
import { kpi, tarjeta } from "../componentes.js";
import { barrasPeso } from "../graficos.js";
import { lineaPerfil } from "./perfil-linea.js";

const signo = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");

function tarjetaMes(id, clave, mes) {
  return kpi({
    id, etiqueta: t(clave), valor: mes ? pct(mes.valor, 1, true) : "—", tono: mes ? signo(mes.valor) : null,
    nota: mes ? mesAnio(mes.fecha) : null,
  });
}

export function tarjetasResumen({ r, moneda, hc }) {
  const monto = (v, extra) => dinero(v, moneda, { completo: true, ...extra });
  const enPeriodo = t("foto.en_periodo");
  const hayCaida = r.caida.valor < 0;
  return [
    kpi({ id: "foto-ingresado", etiqueta: t("foto.ingresado"), valor: monto(r.ingresado), nota: enPeriodo }),
    kpi({ id: "foto-retirado", etiqueta: t("foto.retirado"), valor: monto(r.retirado), nota: enPeriodo }),
    kpi({
      id: "foto-ganancia", etiqueta: t(r.ganancia < 0 ? "foto.perdida" : "foto.ganancia"),
      valor: monto(r.ganancia, { signo: true }), tono: signo(r.ganancia), nota: enPeriodo,
    }),
    kpi({
      id: "foto-caida", etiqueta: t("foto.caida"), valor: hayCaida ? pct(r.caida.valor) : pct(0), tono: hayCaida ? "neg" : null,
      nota: hayCaida ? t("foto.caida_fechas", { desde: fecha(hc.fechas[r.caida.pico]), hasta: fecha(hc.fechas[r.caida.valle]) }) : t("foto.sin_caida"),
    }),
    tarjetaMes("foto-mejor", "foto.mejor", r.mejor),
    tarjetaMes("foto-peor", "foto.peor", r.peor),
  ];
}

/** Lo que hay hoy en la cuenta, en una frase y barras. */
export function loQueTenes(c) {
  const orden = [...c.tenencias].filter((x) => x.peso > 0).sort((a, b) => b.peso - a.peso);
  const principales = orden.slice(0, 4);
  const resto = orden.slice(4).reduce((s, x) => s + x.peso, 0);
  const [a, b] = principales;
  const entero = (v) => pct(v, 0);
  const frase = !a ? "" : b
    ? t("foto.tenes_dos", { peso: entero(a.peso), nombre: a.nombre, peso2: entero(b.peso), nombre2: b.nombre })
    : t("foto.tenes_uno", { peso: entero(a.peso), nombre: a.nombre });
  const items = principales.map((x) => ({ etiqueta: x.nombre, valor: x.peso, texto: entero(x.peso) }));
  if (resto > 0.005) items.push({ etiqueta: t("foto.tenes_resto"), valor: resto, texto: entero(resto) });
  return tarjeta({ titulo: t("foto.tenes"), id: "foto-tenes" },
    h("p", { class: "foto-frase" }, frase),
    items.length ? barrasPeso(items) : null,
    lineaPerfil(c));
}
