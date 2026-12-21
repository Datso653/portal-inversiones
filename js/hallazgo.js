// Frases en criollo generadas a partir de los datos del cliente (en el idioma activo).
import { estado } from "./estado.js";
import { t, loc } from "./i18n.js";
import { pct, puntosAbs } from "./formato.js";
import { obtenerMeta, obtenerBenchmark, inicioPeriodo, serieCartera } from "./datos.js";
import { rendNeto, rendBench, benchDe } from "./calculos.js";

/** Con quién se compara la cartera en la oración principal, según la moneda. */
const COMPARACIONES = { ARS: ["plazo_fijo", "inflacion"], USD: ["bonos_usd", "sp500"] };

/**
 * "En 2026 la cartera rindió 30,1 % en pesos, neto de aportes y retiros: le ganó al plazo
 *  fijo (26,1 %) y quedó 1,7 puntos por debajo de la inflación (31,8 %)."
 */
export function hallazgo(c, moneda = estado.moneda) {
  const rend = rendNeto(c, moneda);
  const comps = COMPARACIONES[moneda].map((id) => ({ id, r: rendBench(id, moneda) }));
  const ganadas = comps.filter((x) => rend >= x.r);
  const perdidas = comps.filter((x) => rend < x.r);

  const partes = [];
  if (ganadas.length) {
    const lista = ganadas.map((x) => `${t(`bench.a.${x.id}`)} (${pct(x.r)})`).join(t("h.y"));
    partes.push(t("h.le_gano", { lista }));
  }
  if (perdidas.length) {
    const lista = perdidas
      .map((x) => t("h.por_debajo", { n: puntosAbs(rend - x.r), de: t(`bench.de.${x.id}`), p: pct(x.r) }))
      .join(t("h.y"));
    partes.push(t("h.quedo", { lista }));
  }
  return t("h.base", {
    anio: obtenerMeta().asof.slice(0, 4),
    rend: pct(rend),
    moneda: t(moneda === "USD" ? "moneda.dolares" : "moneda.pesos"),
    comp: partes.join(t("h.y")),
  });
}

/** Rendimiento del último mes contra la referencia del perfil. */
export function hallazgoMes(c, moneda = estado.moneda) {
  const desde = inicioPeriodo("1m");
  const s = serieCartera(c, moneda);
  const rend = s[s.length - 1] / s[desde] - 1;
  const ref = benchDe(c);
  return t("h.mes", {
    rend: pct(rend),
    bench: loc(obtenerBenchmark(ref)),
    ref: pct(rendBench(ref, moneda, desde)),
  });
}
