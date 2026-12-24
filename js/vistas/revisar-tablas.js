// Tablas de la vista Revisar: movimientos (con reclasificación) e instrumentos del período.
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { t, tieneClave } from "../i18n.js";
import { obtenerInstrumentos } from "../datos.js";
import { dinero, fecha } from "../formato.js";
import { TIPOS_MOV, esExterno, instrumentosDelPeriodo } from "../movimientos.js";
import { reclasificar, deshacerTodo } from "../reclasificaciones.js";
import { boton, campo, chip, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";

/** Nombre legible: el del diccionario (cuentas internas) o el del catálogo de instrumentos. */
const nombreInstrumento = (id) =>
  (tieneClave(`inst.${id}`) ? t(`inst.${id}`) : obtenerInstrumentos()?.[id]?.nombre || id);

const tipoActual = (m, cambios) => cambios[m.clave] || m.tipo;
const marcado = (m, cambios) => Boolean(cambios[m.clave]) || Boolean(m.clasificacion_original && m.clasificacion_original !== m.tipo);
const FILTROS = {
  todos: () => true,
  externos: (m, cambios) => esExterno(tipoActual(m, cambios)) || esExterno(m.tipo),
  marcados: marcado,
};

function selectorTipo(cid, m, cambios, idx) {
  const control = h("select", { class: "control", id: `tipo-${idx}`, "aria-label": t("revisar.de", { fecha: fecha(m.fecha) }) },
    [...new Set([...TIPOS_MOV, m.tipo])].map((tipo) => h("option", { value: tipo, selected: tipo === tipoActual(m, cambios) }, t(`revisar.tipo.${tipo}`))));
  control.addEventListener("change", () => {
    reclasificar(cid, m.clave, control.value, m.tipo);
    repintar();
    document.getElementById(`tipo-${idx}`)?.focus();
  });
  return h("span", { class: "revisar-tipo" },
    control,
    m.clasificacion_original && m.clasificacion_original !== m.tipo
      ? chip(t("revisar.estaba", { original: t(`revisar.como.${m.clasificacion_original}`) }), "warn") : null,
    cambios[m.clave]
      ? boton(t("revisar.deshacer"), { id: `deshacer-${idx}`, onclick: () => { reclasificar(cid, m.clave, null, m.tipo); repintar(); } }) : null);
}

export function tablaMovimientos({ c, h: hc, i0, i1, movs }, ui, cambios) {
  const [desde, hasta] = [hc.fechas[i0], hc.fechas[i1]];
  const lista = movs
    .map((m, idx) => ({ ...m, idx }))
    .filter((m) => m.fecha > desde && m.fecha <= hasta && FILTROS[ui.filtro](m, cambios))
    .reverse();
  const columnas = [
    { id: "fecha", etiqueta: t("col.fecha"), principal: true, render: (m) => fecha(m.fecha) },
    { id: "instrumento", etiqueta: t("revisar.instrumento"), render: (m) => (m.instrumento ? nombreInstrumento(m.instrumento) : "—") },
    {
      id: "monto", etiqueta: t("revisar.monto"), num: true,
      render: (m) => {
        const monto = m.tipo === "retiro" ? -Math.abs(m.monto_ars) : m.monto_ars;
        return h("span", { class: monto >= 0 ? "pos" : "neg" }, dinero(monto, "ARS", { signo: true }));
      },
    },
    { id: "tipo", etiqueta: t("revisar.clasificacion"), render: (m) => selectorTipo(c.id, m, cambios, m.idx) },
  ];
  const filtro = campo({
    id: "revisar-filtro", etiqueta: t("revisar.filtro"), tipo: "select", valor: ui.filtro,
    opciones: Object.keys(FILTROS).map((f) => ({ valor: f, texto: t(`revisar.filtro.${f}`) })),
  });
  filtro.querySelector("select").addEventListener("change", (ev) => { ui.filtro = ev.target.value; repintar(); });
  const n = Object.keys(cambios).length;
  const resto = lista.length - ui.cuantos;
  return tarjeta({ titulo: t("revisar.movimientos"), nota: t("revisar.movimientos_nota"), id: "revisar-movimientos" },
    h("div", { class: "barra-revisar" }, filtro,
      n ? boton(t("revisar.deshacer_todo", { n }), { id: "deshacer-todo", onclick: () => { deshacerTodo(c.id); repintar(); } }) : null),
    lista.length
      ? tabla({ columnas, filas: lista.slice(0, ui.cuantos), clase: "stack", caption: t("revisar.movimientos") })
      : h("p", { class: "vacio" }, t("revisar.sin_movimientos")),
    resto > 0 ? boton(t("revisar.mas", { n: resto }), { id: "revisar-mas", onclick: () => { ui.cuantos += 100; repintar(); } }) : null);
}

/** "Qué tocó en el período" (solo si los datos traen la historia de instrumentos). */
export function tablaInstrumentos({ c, h: hc, i0, i1, instrumentos }) {
  if (!instrumentos.length) return null;
  const filas = instrumentosDelPeriodo(instrumentos, hc.fechas[i0], hc.fechas[i1]);
  const enCartera = new Set((c.tenencias || []).map((x) => x.id));
  const sigue = (x) => x.hasta === null || enCartera.has(x.instrumento);
  const columnas = [
    { id: "n", etiqueta: t("revisar.instrumento"), principal: true, render: (x) => x.nombre || nombreInstrumento(x.instrumento) },
    { id: "d", etiqueta: t("revisar.desde"), render: (x) => (x.desde ? fecha(x.desde) : "—") },
    { id: "a", etiqueta: t("revisar.hasta"), render: (x) => (x.hasta ? fecha(x.hasta) : "—") },
    { id: "e", etiqueta: t("col.estado"), render: (x) => chip(t(sigue(x) ? "revisar.hoy" : "revisar.ya_no"), sigue(x) ? "pos" : "warn") },
  ];
  return tarjeta({ titulo: t("revisar.instrumentos"), nota: t("revisar.instrumentos_nota"), id: "revisar-instrumentos" },
    tabla({ columnas, filas, clase: "stack", caption: t("revisar.instrumentos") }));
}
