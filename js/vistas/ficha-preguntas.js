// Cinco preguntas del cliente en la ficha, con respuestas calculadas (sin IA) con los números de su cuenta:
// cuánto tengo, cuánto gané, por qué bajó este mes, cómo me fue contra el dólar y la inflación, qué activo sumó más.
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { loc, t } from "../i18n.js";
import { dinero, fecha, pct, puntosAbs } from "../formato.js";
import { obtenerClases, obtenerHistoria } from "../datos.js";
import { tarjeta } from "../componentes.js";
import { comparacion } from "../ficha.js";
import { extremosDelAnio, motivosDelTramo, pesosPorClase } from "../preguntas.js";

const ui = { abierta: "tengo" };
const clase = (id) => loc(obtenerClases()[id] || { es: id, en: id }).toLowerCase();

function tengo(ficha, moneda) {
  const n = ficha.fechas.length - 1;
  const otra = moneda === "ARS" && ficha.valor.USD
    ? t("preg5.tengo_usd", { usd: dinero(ficha.valor.USD, "USD"), dolar: t(`ficha.dolar.${ficha.dolar}`) }) : "";
  const [a, b] = pesosPorClase(ficha.tenencias);
  const reparto = a ? t(b ? "preg5.tengo_reparto2" : "preg5.tengo_reparto", { clase: clase(a.clase), peso: pct(a.peso, 0), clase2: b ? clase(b.clase) : "", peso2: b ? pct(b.peso, 0) : "" }) : "";
  return t("preg5.tengo_r", { fecha: fecha(ficha.fechas[n]), valor: dinero(ficha.valor[moneda], moneda, { completo: true }), otra, reparto });
}

function gane(ficha, moneda, actual) {
  const tot = ficha.anios.find((x) => x.anio === actual.anio)?.totales?.[moneda === "USD" ? "usd" : "ars"];
  if (!tot) return null;
  const montos = { ingresos: dinero(tot.ingresos, moneda), egresos: dinero(tot.egresos, moneda) };
  const cuales = tot.ingresos && tot.egresos ? "ambos" : tot.ingresos ? "puso" : tot.egresos ? "saco" : null;
  return t(tot.resultado >= 0 ? "preg5.gane_r" : "preg5.perdi_r", {
    anio: actual.anio, resultado: dinero(Math.abs(tot.resultado), moneda, { completo: true }), rend: pct(actual.ytd, 1, true),
    flujos: cuales ? t(`preg5.flujos_${cuales}`, montos) : "",
  });
}

function mes(ficha, moneda) {
  const n = ficha.fechas.length - 1;
  const [desde, hasta] = [ficha.fechas[n - 1], ficha.fechas[n]];
  const rend = ficha.cuota[moneda][n] / ficha.cuota[moneda][n - 1] - 1;
  const motivos = motivosDelTramo(ficha.tenencias, obtenerHistoria(), desde, hasta);
  const clave = rend < 0 ? motivos[0] : motivos[motivos.length - 1];
  const porque = clave
    ? t(rend < 0 ? "preg5.mes_resto" : "preg5.mes_sumo", { clase: clase(clave.clase), rend: pct(clave.rend, 1, true), peso: pct(clave.peso, 0), pp: puntosAbs(clave.aporte) })
    : "";
  const ultimo = ficha.anios[0]?.meses?.at(-1)?.ars;
  const flujos = ultimo && (ultimo.ingresos || ultimo.egresos)
    ? t("preg5.mes_flujos", { ingresos: dinero(ultimo.ingresos, "ARS"), egresos: dinero(ultimo.egresos, "ARS") }) : "";
  return t(rend < 0 ? "preg5.mes_bajo" : "preg5.mes_subio", { desde: fecha(desde), hasta: fecha(hasta), rend: pct(Math.abs(rend), 1) }) + porque + flujos;
}

function contra(ficha, actual) {
  const n = ficha.fechas.length - 1;
  let k = 0;
  ficha.fechas.forEach((f, i) => { if (f < `${actual.anio}-01-01`) k = i; });
  const comp = comparacion(ficha, "ARS", k, n, obtenerHistoria(), "inflacion");
  const inf = comp?.filas.find((x) => x.id === "inflacion");
  const usd = comp?.filas.find((x) => x.id === "dolar");
  if (!inf || !usd) return null;
  const vs = (fila, gano, perdio) => t(comp.cartera >= fila.rend ? gano : perdio, { pp: puntosAbs(comp.cartera - fila.rend) });
  return t("preg5.contra_r", { anio: actual.anio, rend: pct(comp.cartera, 1, true), inf: pct(inf.rend, 1, true), dolar: t(`ficha.dolar.${comp.dolar}`), usd: pct(usd.rend, 1, true) })
    + vs(inf, "preg5.contra_inf_gano", "preg5.contra_inf_perdio") + vs(usd, "preg5.contra_usd_gano", "preg5.contra_usd_perdio");
}

/** Lo que más sumó y, si algo restó, lo que más restó (si nada restó, lo dice: no llama «restó» a lo que sumó poco). */
function activo(ficha) {
  const e = extremosDelAnio(ficha.tenencias);
  if (!e) return null;
  const base = { mas: e.mas.nombre, pp: puntosAbs(e.mas.contrib), rend: pct(e.mas.rend_ars, 1, true) };
  if (e.mas === e.menos) return t("preg5.activo_uno", base);
  return t(e.menos.contrib < 0 ? "preg5.activo_r" : "preg5.activo_r_sin_resta", { ...base, menos: e.menos.nombre, pp2: puntosAbs(e.menos.contrib) });
}

/** Las cinco respuestas ({ id: texto o null }); las usa la tarjeta del cliente y el guion del asesor. */
export function respuestasDelCliente(ficha, moneda, actual) {
  return {
    tengo: tengo(ficha, moneda), gane: gane(ficha, moneda, actual), mes: ficha.fechas.length > 2 ? mes(ficha, moneda) : null,
    contra: contra(ficha, actual), activo: activo(ficha),
  };
}

/** La tarjeta, con la grilla del año (`actual` es su último renglón). Nada en el lote ni en papel. */
export function bloquePreguntas(ficha, moneda, actual) {
  const respuestas = respuestasDelCliente(ficha, moneda, actual);
  const ids = Object.keys(respuestas).filter((id) => respuestas[id]);
  if (!ids.length) return null;
  if (!ids.includes(ui.abierta)) [ui.abierta] = ids;
  return tarjeta({ titulo: t("preg5.titulo"), nota: t("preg5.nota"), id: "ficha-preguntas", clase: "ficha-preguntas" },
    h("div", { class: "preg5-botones", role: "group", "aria-label": t("preg5.titulo") }, ids.map((id) => h("button", {
      type: "button", class: "chip-alternar", id: `preg5-${id}`, "aria-pressed": ui.abierta === id ? "true" : "false",
      onclick: () => { ui.abierta = id; repintar(); document.getElementById(`preg5-${id}`)?.focus(); },
    }, t(`preg5.${id}`)))),
    h("p", { class: "preg5-respuesta", id: "preg5-respuesta", "aria-live": "polite" }, respuestas[ui.abierta]));
}
