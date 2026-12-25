// Ruta #guion-<cliente>: el guion para preparar la revisión trimestral con un cliente. Los números, frases para
// arrancar, qué pasó, qué puede preguntar (con la respuesta) y qué revisar antes. Calculado, sin IA; se imprime.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { loc, t } from "../i18n.js";
import { dinero, fecha, mesAnio, mesCorto, pct, puntos, puntosAbs } from "../formato.js";
import { obtenerClases, obtenerCliente, obtenerHistoria } from "../datos.js";
import { trimestresCerrados } from "../historia.js";
import { periodosDe } from "../periodos-cliente.js";
import { boton, cabeceraVista, kpi, tarjeta, nombrePerfil } from "../componentes.js";
import { nombreTrimestre } from "./enlace-publico.js";
import { guionDe } from "./guion-datos.js";

const PREGUNTAS = ["tengo", "gane", "mes", "contra", "activo"];
const signo = (v) => (v < 0 ? "neg" : "pos");
const refVara = (g) => t(`ficha.comp_ref.${g.vara.id}`, { dolar: t(`ficha.dolar.${g.vara.dolar}`) });

function numeros(g) {
  const { rend: r, moneda } = g;
  const dato = (id, etiqueta, v, nota) => kpi({ id: `guion-${id}`, etiqueta, valor: v === null ? "—" : pct(v, 1, true), tono: v === null ? null : signo(v), nota });
  return h("div", { class: "grid guion-kpis" },
    kpi({ id: "guion-valor", etiqueta: t("guion.valor"), valor: dinero(g.valor, moneda), nota: t("guion.al", { fecha: fecha(g.hasta) }) }),
    dato("trim", nombreTrimestre(g.trimestre), r.trim, dinero(g.flujos.ganancia, moneda, { signo: true })),
    dato("previo", t("tri.rend_previo", { anio: g.trimestre.anio - 1 }), r.previo, r.previo === null ? t("guion.sin_previo") : null),
    dato("anio", t("guion.en_anio", { anio: g.trimestre.anio }), r.anio, g.vara
      ? t("guion.vs_vara", { pp: puntos(g.vara.cartera - g.vara.rend), ref: refVara(g), moneda: t(`guion.en_${g.vara.moneda}`) }) : null),
    dato("inicio", t("tri.rend_inicio"), r.inicio, t("guion.desde", { fecha: fecha(g.hc.alta) })));
}

/** Frases para arrancar la charla, en criollo y con sus números. */
function frases(g) {
  const { rend: r, moneda, flujos: f } = g;
  const lista = [t(f.ganancia >= 0 ? "guion.f_trim_gano" : "guion.f_trim_perdio", {
    trimestre: nombreTrimestre(g.trimestre), monto: dinero(Math.abs(f.ganancia), moneda, { completo: true }), rend: pct(r.trim, 1, true),
  })];
  if (g.vara) {
    const dif = g.vara.cartera - g.vara.rend;
    lista.push(t(dif >= 0 ? "guion.f_anio_gano" : "guion.f_anio_perdio", {
      anio: g.trimestre.anio, rend: pct(g.vara.cartera, 1, true), ref: refVara(g), pp: puntosAbs(dif), moneda: t(`guion.en_${g.vara.moneda}`),
    }));
  }
  if (r.previo !== null) lista.push(t(r.trim >= r.previo ? "guion.f_previo_mejor" : "guion.f_previo_peor", { anio: g.trimestre.anio - 1, previo: pct(r.previo, 1, true) }));
  const clave = f.ingresado && f.retirado ? "guion.f_flujos" : f.ingresado ? "guion.f_aporto" : f.retirado ? "guion.f_retiro" : null;
  if (clave) lista.push(t(clave, { ingresado: dinero(f.ingresado, moneda), retirado: dinero(f.retirado, moneda) }));
  if (g.caida.valor < -0.02) {
    lista.push(t(g.caida.recupero ? "guion.f_caida_recupero" : "guion.f_caida", { pico: fecha(g.caida.pico), valle: fecha(g.caida.valle), caida: pct(Math.abs(g.caida.valor), 1) }));
  }
  return tarjeta({ titulo: t("guion.frases_t"), nota: t("guion.frases_nota"), id: "guion-frases" },
    h("ol", { class: "guion-frases" }, lista.map((x) => h("li", {}, x))));
}

function quePaso(g) {
  const meses = g.meses.length ? h("p", { id: "guion-meses" }, t("guion.meses"), " ",
    g.meses.map((m, k) => [k ? " · " : "", `${mesCorto(m.fecha)} `, h("strong", { class: `num ${signo(m.rend)}` }, pct(m.rend, 1, true))])) : null;
  const s = g.sumo;
  const activo = (x) => `${x.nombre} (${t("sumo.puntos", { pp: puntos(x.contrib) })})`;
  const sumaron = s.sumaron.length ? h("p", {}, t("guion.sumaron", { anio: s.anio }), " ", s.sumaron.slice(0, 2).map(activo).join(" · ")) : null;
  const restaron = h("p", {}, s.restaron.length ? [t("guion.restaron"), " ", s.restaron.slice(0, 2).map(activo).join(" · ")] : t("sumo.nada_resto"));
  const clases = s.clases.length ? h("p", {}, t("guion.clases"), " ",
    s.clases.map((x) => `${loc(obtenerClases()[x.clase] || { es: x.clase, en: x.clase }).toLowerCase()} ${pct(x.rend, 1, true)}`).join(" · ")) : null;
  return tarjeta({ titulo: t("guion.paso_t"), nota: t("guion.paso_nota"), id: "guion-paso" }, meses, sumaron, restaron, clases);
}

function siPregunta(g) {
  const ids = PREGUNTAS.filter((id) => g.respuestas[id]);
  if (!ids.length) return null;
  return tarjeta({ titulo: t("guion.preguntas_t"), nota: t("guion.preguntas_nota", { fecha: fecha(g.ficha.fechas[g.ficha.fechas.length - 1]) }), id: "guion-preguntas" },
    h("dl", { class: "guion-preguntas" }, ids.map((id) => [h("dt", {}, t(`preg5.${id}`)), h("dd", {}, g.respuestas[id])])));
}

function textoRevisar({ clave, datos: d }) {
  if (clave === "dietz") return t("guion.r_dietz", { mes: mesAnio(`${d.periodo}-01`), planilla: pct(d.planilla, 1, true), dias: pct(d.dietz, 1, true) });
  if (clave === "salto") return t("guion.r_salto", { mes: mesAnio(`${d.periodo}-01`) });
  if (clave === "ida") return t("guion.r_ida", { monto: dinero(Math.abs(d.primero.monto_ars), "ARS"), desde: fecha(d.primero.fecha), hasta: fecha(d.segundo.fecha) });
  if (clave === "caucion") return t("guion.r_caucion", { saldo: dinero(d.saldo, "ARS"), tna: pct(d.tna, 1) });
  return t(`guion.r_${clave}`);
}

function antes(g) {
  const items = g.revisar.map((x) => h("li", { class: `guion-r-${x.clave}` }, textoRevisar(x)));
  const config = t("guion.r_config", {
    periodos: periodosDe(g.c.id).map((p) => t(`foto.periodo.${p}`).toLowerCase()).join(", "),
    dolar: t(`ficha.dolar.${g.hc.dolar}`), vara: g.vara ? refVara(g) : "—",
  });
  return tarjeta({ titulo: t("guion.antes_t"), id: "guion-antes" },
    h("ul", { class: "guion-antes" }, items.length ? items : h("li", {}, t("guion.r_nada")), h("li", { class: "guion-r-config" }, config)),
    h("p", { class: "guion-links" },
      h("a", { href: `#ficha-${g.c.id}` }, t("guion.ir_ficha")), " · ",
      h("a", { href: `#revisar-${g.c.id}` }, t("guion.ir_revisar")), " · ",
      h("a", { href: "#trimestre" }, t("guion.ir_trimestre"))));
}

export function renderGuion({ id }) {
  const c = id ? obtenerCliente(id) : null;
  const trimestre = trimestresCerrados(obtenerHistoria().fechas)[0];
  const g = c && trimestre ? guionDe(c, trimestre) : null;
  if (!g) return h("div", { class: "vista vista-guion" }, h("p", { class: "vacio" }, t("guion.sin_datos")));
  return h("div", { class: "vista vista-guion" },
    cabeceraVista({
      seccion: "trimestre", titulo: t("guion.titulo", { nombre: c.nombre }),
      bajada: t("guion.bajada", { trimestre: nombreTrimestre(trimestre), perfil: nombrePerfil(c.perfil).toLowerCase(), dolar: t(`ficha.dolar.${g.hc.dolar}`), asesor: estado.usuario?.nombre || "" }),
      acciones: [boton(t("guion.imprimir"), { id: "guion-imprimir", icon: "imprimir", tono: "primario", onclick: () => window.print() })],
    }),
    numeros(g),
    frases(g),
    h("div", { class: "grid grid-2 guion-doble" }, quePaso(g), antes(g)),
    siPregunta(g));
}
