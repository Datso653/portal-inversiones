// Panel del asesor: KPIs, mercado de hoy, evolución del AUM, clientes, alertas, agenda y movimientos.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { pct, dinero, fecha } from "../formato.js";
import { obtenerMeta, obtenerFechas, hayOtrosDolares } from "../datos.js";
import { clientesVisibles } from "../roles.js";
import { kpi, tarjeta, cabeceraVista, chip } from "../componentes.js";
import { graficoLineas, leyendaMarcas } from "../graficos.js";
import { tablaClientes } from "../tablaClientes.js";
import {
  serieAUM, flujosAgregados, alertas, ultimosMovimientos, difVsBench,
} from "../calculos.js";
import { mercadoHoy } from "./panel-mercado.js";
import { parteDelDia } from "./panel-parte.js";
import { tarjetaLibro } from "./panel-libro.js";
import { listaAlertas, listaAgenda, listaMovimientos } from "./panel-listas.js";

// El orden de la tabla se conserva si se cambia de idioma o de moneda.
const orden = { col: "valor", dir: -1 };

function graficoAUM(clientes) {
  const moneda = estado.moneda;
  const flujos = flujosAgregados(clientes);
  const host = h("div", { class: "grafico-host", id: "grafico-aum" });
  const serie = serieAUM(clientes);
  graficoLineas(host, {
    fechas: obtenerFechas(),
    series: [{ id: "aum", etiqueta: t("panel.aum_corto"), valores: serie, color: "var(--c-cartera)", ancho: 3, principal: true }],
    marcas: flujos.map((f) => ({ i: f.i, tipo: f.tipo })),
    formatoEje: (v) => dinero(v, moneda),
    formatoPunto: (v) => dinero(v, moneda),
    extraTooltip: (i) => flujos.filter((f) => f.i === i)
      .map((f) => t(f.tipo === "aporte" ? "graf.tip_aporte" : "graf.tip_retiro", { monto: dinero(Math.abs(f.monto), moneda) })),
    sinEtiquetasFin: true,
    ariaLabel: t("panel.aum_aria"),
  });
  return host;
}

export function renderPanel() {
  const usuario = estado.usuario;
  const clientes = clientesVisibles(usuario);
  const moneda = estado.moneda;
  const aum = serieAUM(clientes);
  const variacion = aum[aum.length - 1] / aum[0] - 1;
  const lista = alertas(clientes);
  const nLimites = lista.filter((a) => a.tipo === "limite").length;
  const nBajo = lista.length - nLimites;
  const ganan = clientes.filter((c) => difVsBench(c) >= 0).length;
  const soloLectura = usuario.rol === "contador";

  return h("div", { class: "vista-panel" },
    cabeceraVista({
      seccion: "panel",
      titulo: t("panel.titulo"),
      bajada: t(soloLectura ? "panel.bajada_contador" : "panel.bajada"),
      acciones: soloLectura ? chip(t("comun.solo_lectura"), "neutro") : null,
    }),
    h("div", { class: "grid grid-kpi" },
      kpi({
        id: "kpi-aum", etiqueta: t("panel.kpi_aum"), valor: dinero(aum[aum.length - 1], moneda),
        nota: `${pct(variacion, 1, true)} ${t("panel.en_el_anio")} · ${t("panel.incluye_flujos")}`,
        tono: "grande",
      }),
      kpi({ id: "kpi-clientes", etiqueta: t("panel.kpi_clientes"), valor: String(clientes.length), nota: t("panel.kpi_clientes_nota") }),
      kpi({
        id: "kpi-alertas", etiqueta: t("panel.kpi_alertas"), valor: String(lista.length),
        nota: t("panel.kpi_alertas_nota", { l: nLimites, b: nBajo }), tono: lista.length ? "warn" : "pos",
      }),
      kpi({
        id: "kpi-ganan", etiqueta: t("panel.kpi_ganan"), valor: `${ganan} / ${clientes.length}`,
        nota: t("panel.kpi_ganan_nota"),
      })),
    hayOtrosDolares() ? h("p", { class: "nota", id: "panel-dolar" }, t("dolar.nota_agregados")) : null,
    parteDelDia(clientes, lista),
    tarjetaLibro(clientes),
    mercadoHoy(),
    tarjeta({ titulo: t("panel.evolucion"), nota: t("panel.evolucion_nota", { desde: fecha(obtenerFechas()[0]), hasta: fecha(obtenerMeta().asof) }), id: "panel-evolucion" },
      graficoAUM(clientes), leyendaMarcas()),
    tarjeta({ titulo: t("panel.clientes"), id: "panel-clientes", nota: t("panel.clientes_nota") },
      tablaClientes({
        clientes, orden,
        onOrden: (col) => {
          orden.dir = orden.col === col ? -orden.dir : col === "nombre" || col === "perfil" ? 1 : -1;
          orden.col = col;
          repintar();
        },
      })),
    h("div", { class: "grid grid-3" },
      listaAlertas(lista),
      listaAgenda(),
      listaMovimientos(ultimosMovimientos(clientes, 6))));
}
