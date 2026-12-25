// "Parte del día" del panel: qué cambió en la semana y qué conviene mirar hoy.
// Idea tomada del "Qué hacer ahora" del tablero de seguimiento de carteras.
import { h } from "../dom.js";
import { t, loc } from "../i18n.js";
import { pct, fecha, puntosAbs } from "../formato.js";
import {
  obtenerAgenda, obtenerMep, obtenerMeta, obtenerBenchmark,
} from "../datos.js";
import { kpi, tarjeta, tareaFila } from "../componentes.js";
import { estado } from "../estado.js";
import { puedeVista } from "../roles.js";
import { serieAUM, variacionSemanal, diasHasta } from "../calculos.js";
import { equilibrioCerTasaFija } from "../calculos-rf.js";
import { serieIndicador } from "../calculos-cruces.js";

const DIAS_VENTANA = 45; // se avisa de lo que pasa en los próximos 45 días
const DIAS_URGENTE = 14;

/** "hoy", "mañana" o "en N días". */
export const cuando = (dias) => (dias === 0 ? t("parte.hoy") : dias === 1 ? t("parte.manana") : t("parte.en_dias", { n: dias }));

/** Cambios de la última semana de la grilla: patrimonio, dólar MEP, S&P 500 e inflación (CER). */
function cambiosSemana(clientes) {
  // El color solo marca lo que es bueno o malo para la cartera; el dólar y la inflación van neutros.
  const celda = (id, etiqueta, valor, nota, conTono = true) => kpi({
    id: `cambio-${id}`, etiqueta, valor: pct(valor, 1, true), nota, tono: conTono ? (valor >= 0 ? "pos" : "neg") : null,
  });
  return h("div", { class: "grid grid-kpi cambios" },
    celda("aum", t("parte.c_aum"), variacionSemanal(serieAUM(clientes)), t("parte.c_aum_nota")),
    celda("mep", t("mercado.mep"), variacionSemanal(obtenerMep()), t("parte.c_semana"), false),
    celda("sp", t("mercado.sp500"), variacionSemanal(serieIndicador("sp500")), t("parte.c_semana")),
    celda("cer", t("bench.corto.inflacion"), variacionSemanal(obtenerBenchmark("inflacion").ars), t("parte.c_semana"), false));
}

/** Lista priorizada de cosas para mirar. */
function pendientes(clientes, alertas) {
  const items = [];
  for (const a of alertas.filter((x) => x.tipo === "limite")) {
    items.push({
      tipo: "alerta",
      titulo: t("parte.limite", { cliente: a.cliente.nombre, regla: t(`regla.${a.limite.regla}`), actual: pct(a.limite.actual), limite: pct(a.limite.limite, 0) }),
      detalle: t("parte.limite_det"),
      destino: `cliente-${a.cliente.id}`,
    });
  }
  const proximos = obtenerAgenda()
    .map((e) => ({ e, dias: diasHasta(e.fecha) }))
    .filter((x) => x.dias >= 0 && x.dias <= DIAS_VENTANA)
    .sort((a, b) => a.dias - b.dias);
  for (const { e, dias } of proximos) {
    items.push({ tipo: dias <= DIAS_URGENTE ? "alerta" : "fecha", titulo: `${loc(e)} · ${cuando(dias)}`, detalle: fecha(e.fecha) });
  }
  if (clientes.length && puedeVista(estado.usuario, "fichas")) {
    items.push({
      tipo: "accion", titulo: t("parte.fichas", { n: clientes.length }),
      detalle: t("parte.fichas_det", { fecha: fecha(obtenerMeta().asof) }), destino: "fichas",
    });
  }
  const bajo = alertas.filter((x) => x.tipo === "bajo");
  if (bajo.length) {
    items.push({
      tipo: "accion",
      titulo: t("parte.bajo", { n: bajo.length }),
      detalle: t("parte.bajo_det", { nombres: bajo.slice(0, 3).map((x) => x.cliente.nombre).join(", "), dif: puntosAbs(bajo[0].dif) }),
      destino: "clientes",
    });
  }
  if (clientes.some((c) => c.tenencias.some((x) => x.id === "boncer"))) {
    const eq = equilibrioCerTasaFija();
    items.push({
      tipo: eq.ganaCer ? "ok" : "fecha",
      titulo: t("parte.cer", { eq: pct(eq.equilibrio, 2) }),
      detalle: t(eq.ganaCer ? "parte.cer_gana" : "parte.cer_pierde", { inf: pct(eq.inflacion, 1) }),
    });
  }
  if (!items.length) items.push({ tipo: "ok", titulo: t("parte.todo_ok"), detalle: "" });
  return items;
}

export function parteDelDia(clientes, alertas) {
  return tarjeta({ titulo: t("parte.titulo"), nota: t("parte.nota", { fecha: fecha(obtenerMeta().asof) }), id: "panel-parte" },
    cambiosSemana(clientes),
    h("h3", {}, t("parte.mirar")),
    h("div", { class: "tareas" }, pendientes(clientes, alertas).map(tareaFila)));
}
