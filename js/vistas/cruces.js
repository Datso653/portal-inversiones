// Cruces: elegir una cartera y un indicador y ver cómo se mueven juntos, semana a semana.
// Dispersión de rendimientos semanales, recta de tendencia, correlación y lectura en criollo.
// Todo se calcula en el navegador con las series de datos.js.
import { h, montar } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { pct, numero, fecha } from "../formato.js";
import { obtenerCliente, obtenerFechas } from "../datos.js";
import { clientesVisibles } from "../roles.js";
import { campo, cabeceraVista, kpi, tarjeta } from "../componentes.js";
import { barrasDivergentes } from "../graficos.js";
import { graficoDispersion } from "../graficos-dispersion.js";
import { INDICADORES, cruzar } from "../calculos-cruces.js";

// Se recuerda la elección al cambiar de idioma o de moneda.
const ui = { cliente: null, indicador: "dolar_mep", sinAtipicos: false };

const fuerzaDe = (r) => {
  const a = Math.abs(r);
  return a < 0.4 ? "debil" : a < 0.7 ? "moderada" : "fuerte";
};

/** Lectura en criollo del cruce. Si la relación no se distingue de cero, lo dice. */
function lectura(res, id) {
  if (Math.abs(res.t) < 2) {
    return t("cruces.lectura.nula", { de: t(`bench.de.${id}`), r: numero(res.r, 2) });
  }
  return t(res.r > 0 ? "cruces.lectura.pos" : "cruces.lectura.neg", {
    sube: t(`cruces.sube.${id}`), de: t(`bench.de.${id}`), beta: numero(Math.abs(res.beta), 2),
    fuerza: t(`cruces.fuerza.${fuerzaDe(res.r)}`), r2: pct(res.r2, 0),
  });
}

/** Frase final: avisa si hay semanas atípicas o si se sacaron. */
const avisoAtipicas = (res) => {
  if (!res.nAtipicas) return "";
  return t(res.sinAtipicos ? "cruces.atipicas_fuera" : "cruces.atipicas_aviso", { n: res.nAtipicas });
};

function detalleTecnico(res) {
  const fila = (etiqueta, valor) => [h("dt", {}, etiqueta), h("dd", { class: "num" }, valor)];
  return h("details", { class: "detalle", id: "cruces-detalle" },
    h("summary", {}, t("fuentes.detalle_tecnico")),
    h("dl", { class: "lista-datos" },
      ...fila(t("cruces.d_r"), numero(res.r, 3)),
      ...fila(t("cruces.d_beta"), numero(res.beta, 3)),
      ...fila(t("cruces.d_alfa"), `${numero(res.alfa * 100, 3)} %`),
      ...fila(t("cruces.d_r2"), numero(res.r2, 3)),
      ...fila(t("cruces.d_t"), numero(res.t, 2)),
      ...fila(t("cruces.d_n"), String(res.n)),
      ...fila(t("cruces.d_desvio_x"), `${numero(res.desvioX * 100, 2)} %`),
      ...fila(t("cruces.d_desvio_y"), `${numero(res.desvioY * 100, 2)} %`)),
    h("p", { class: "nota" }, t("cruces.d_nota")));
}

export function renderCruces() {
  const visibles = clientesVisibles(estado.usuario);
  if (!visibles.some((c) => c.id === ui.cliente)) ui.cliente = visibles[0].id;
  const fechas = obtenerFechas();

  const zona = h("div", { id: "cruces-resultado" });

  function pintar() {
    const c = obtenerCliente(ui.cliente);
    const r = cruzar(c, ui.indicador, { sinAtipicos: ui.sinAtipicos });
    const host = h("div", { class: "grafico-host", id: "grafico-cruces" });
    graficoDispersion(host, {
      x: r.usados.map((i) => r.x[i]), y: r.usados.map((i) => r.y[i]), recta: r,
      etiquetas: r.usados.map((i) => t("cruces.semana_al", { fecha: fecha(fechas[i + 1]) })),
      tituloX: t("cruces.eje_x", { ind: t(`bench.corto.${ui.indicador}`) }),
      tituloY: t("cruces.eje_y"),
      ariaLabel: t("cruces.aria", { nombre: c.nombre, ind: t(`bench.corto.${ui.indicador}`) }),
    });
    const todos = INDICADORES.map((id) => {
      const rr = cruzar(c, id, { sinAtipicos: ui.sinAtipicos }).r;
      return { etiqueta: t(`bench.corto.${id}`), valor: rr, texto: numero(rr, 2) };
    });
    montar(zona,
      tarjeta({ titulo: t("cruces.lectura_titulo"), id: "cruces-lectura" },
        h("p", { class: "hallazgo-texto", id: "cruces-texto" }, lectura(r, ui.indicador)),
        h("p", { class: "nota" }, t("cruces.cautela", { n: r.n })),
        r.nAtipicas ? h("p", { class: "nota", id: "cruces-atipicas" }, avisoAtipicas(r)) : null),
      h("div", { class: "grid grid-kpi" },
        kpi({ id: "kpi-corr", etiqueta: t("cruces.k_corr"), valor: numero(r.r, 2), tono: `grande ${Math.abs(r.r) < 0.2 ? "" : r.r > 0 ? "pos" : "neg"}`, nota: t(`cruces.fuerza.${Math.abs(r.r) < 0.2 ? "nula" : fuerzaDe(r.r)}`) }),
        kpi({ id: "kpi-beta", etiqueta: t("cruces.k_beta"), valor: numero(r.beta, 2), nota: t("cruces.k_beta_nota") }),
        kpi({ id: "kpi-r2", etiqueta: t("cruces.k_r2"), valor: pct(r.r2, 0), nota: t("cruces.k_r2_nota") }),
        kpi({ id: "kpi-n", etiqueta: t("cruces.k_n"), valor: String(r.n), nota: t("cruces.k_n_nota") })),
      tarjeta({ titulo: t("cruces.grafico"), nota: t("cruces.grafico_nota"), id: "cruces-grafico" }, host, detalleTecnico(r)),
      tarjeta({ titulo: t("cruces.todos", { nombre: c.nombre }), nota: t("cruces.todos_nota"), id: "cruces-todos" }, barrasDivergentes(todos)));
  }

  const selCliente = campo({
    id: "cruces-cliente", etiqueta: t("cruces.cartera"), tipo: "select", valor: ui.cliente,
    opciones: visibles.map((c) => ({ valor: c.id, texto: c.nombre })),
  });
  selCliente.querySelector("select").addEventListener("change", (ev) => { ui.cliente = ev.target.value; pintar(); });
  const selInd = campo({
    id: "cruces-indicador", etiqueta: t("cruces.indicador"), tipo: "select", valor: ui.indicador,
    opciones: INDICADORES.map((id) => ({ valor: id, texto: t(`cruces.ind.${id}`) })),
  });
  selInd.querySelector("select").addEventListener("change", (ev) => { ui.indicador = ev.target.value; pintar(); });

  const chkAtipicas = h("label", { class: "check", for: "cruces-sin-atipicos" },
    h("input", {
      type: "checkbox", id: "cruces-sin-atipicos", checked: ui.sinAtipicos,
      onchange: (ev) => { ui.sinAtipicos = ev.target.checked; pintar(); },
    }), t("cruces.sin_atipicos"));

  pintar();
  return h("div", { class: "vista-cruces" },
    cabeceraVista({ seccion: "cruces", titulo: t("cruces.titulo"), bajada: t("cruces.bajada") }),
    tarjeta({ id: "cruces-controles" }, h("div", { class: "filtros" }, selCliente, selInd), chkAtipicas, h("p", { class: "nota" }, t("cruces.unidades"))),
    zona);
}
