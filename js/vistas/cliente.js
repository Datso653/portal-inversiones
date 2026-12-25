// Ficha del cliente (y "Mi cartera" para el rol cliente): el corazón del portal.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { pct, dinero } from "../formato.js";
import { obtenerCliente, aMoneda, ultimo, usarDolarDe, dolarEnPantalla } from "../datos.js";
import { lineaDolar, selectorDolar } from "./selector-dolar.js";
import { puede } from "../roles.js";
import { hallazgo } from "../hallazgo.js";
import { kpi, tarjeta, cabeceraVista, chip, chipPerfil, boton, enlace, icono } from "../componentes.js";
import { rendNeto, rendSimple, ganancia, aportesNetos } from "../calculos.js";
import { graficoCliente } from "./cliente-grafico.js";
import { atribucion, tenencias, composicion, limites, soja, movimientos } from "./cliente-secciones.js";
import { rentaFija } from "./cliente-renta-fija.js";
import { cobros } from "./cliente-cobros.js";

const signoClase = (v) => (v >= 0 ? "pos" : "neg");
/** Cómo se nombran los dólares del cliente en pantalla: "dólares MEP", "dólar blue"… */
const nombreDolar = () => t(`ficha.dolar.${dolarEnPantalla()}`);
const enDolares = () => (dolarEnPantalla() === "mep" ? t("moneda.dolares") : t("moneda.dolar_de", { dolar: nombreDolar() }));
const etiquetaUsd = () => (dolarEnPantalla() === "mep" ? t("cliente.kpi_usd") : t("cliente.kpi_usd_de", { dolar: nombreDolar() }));

function encabezadoCliente(c) {
  const usuario = estado.usuario;
  const esCliente = usuario.rol === "cliente";
  const valorARS = c.valor_ars[ultimo()];
  const enUSD = estado.moneda === "USD";
  const monto = (moneda) => dinero(aMoneda(valorARS, ultimo(), moneda), moneda);
  return cabeceraVista({
    seccion: "cliente", idArte: c.id,
    titulo: esCliente ? t("cliente.mi_cartera") : c.nombre,
    antes: esCliente ? null : h("a", { class: "volver", href: c.importada ? "#importar" : "#clientes" }, icono("atras", 16), t(c.importada ? "importar.volver" : "cliente.volver")),
    extra: h("div", { class: "ficha-valor" },
      h("span", { class: "ficha-monto num", id: enUSD ? "valor-usd" : "valor-ars" }, monto(enUSD ? "USD" : "ARS")),
      h("span", { class: "ficha-monto-sec num", id: enUSD ? "valor-ars" : "valor-usd" }, monto(enUSD ? "ARS" : "USD")),
      esCliente ? h("span", { class: "ficha-nombre" }, c.nombre) : null,
      chipPerfil(c.perfil),
      esCliente ? null : selectorDolar(c, repintar),
      lineaDolar(c),
      c.importada ? chip(t("importar.carteras_aviso"), "amber", { id: "chip-importada" }) : null),
    acciones: [
      puede(usuario, "editarClientes") && !c.importada
        ? h("a", { class: "btn btn-fantasma", id: "revisar-movimientos", href: `#revisar-${c.id}` }, icono("buscar", 16), t("cliente.revisar"))
        : null,
      h("a", { class: "btn btn-secundario", id: "ver-como-cliente", href: `#resumen-${c.id}` }, icono("usuario", 16), t("cliente.ver_como")),
      puede(usuario, "armarReportes")
        ? boton(t("cliente.armar_reporte"), { tono: "primario", id: "armar-reporte", icon: "flecha", onclick: () => { location.hash = `#reportes-${c.id}`; } })
        : null,
    ],
  });
}

export function renderCliente({ id }) {
  const c = obtenerCliente(id);
  usarDolarDe(c);
  const moneda = estado.moneda;
  const net = rendNeto(c);
  const otraMoneda = moneda === "ARS" ? "USD" : "ARS";
  const g = ganancia(c);
  const ap = aportesNetos(c);

  return h("div", { class: "vista-cliente" },
    encabezadoCliente(c),
    c.importada ? h("p", { class: "aviso-importada", id: "aviso-importada" }, icono("info", 16), t("importar.ficha_aviso")) : null,
    tarjeta({ titulo: t("cliente.hallazgo"), id: "cliente-hallazgo", clase: "hallazgo" },
      h("p", { class: "hallazgo-texto", id: "hallazgo-texto" }, hallazgo(c))),
    h("div", { class: "grid grid-kpi-5" },
      kpi({
        id: "kpi-twr", etiqueta: t("cliente.kpi_twr"), valor: pct(net, 1, true), tono: `grande ${signoClase(net)}`,
        nota: t("cliente.kpi_twr_nota", { moneda: moneda !== "USD" ? t("moneda.pesos") : enDolares() }),
      }),
      kpi({
        id: "kpi-simple", etiqueta: t("cliente.kpi_simple"), valor: pct(rendSimple(c), 1, true), tono: signoClase(rendSimple(c)),
        nota: t("cliente.kpi_simple_nota"),
      }),
      kpi({
        id: "kpi-ganancia", etiqueta: t("cliente.kpi_ganancia"), valor: dinero(g, moneda, { signo: true }), tono: signoClase(g),
        nota: t("cliente.kpi_ganancia_nota"),
      }),
      kpi({
        id: "kpi-aportes", etiqueta: t("cliente.kpi_aportes"), valor: dinero(ap, moneda, { signo: true }),
        nota: t("cliente.kpi_aportes_nota"),
      }),
      kpi({
        id: "kpi-otra", etiqueta: otraMoneda !== "USD" ? t("cliente.kpi_ars") : etiquetaUsd(),
        valor: pct(rendNeto(c, otraMoneda), 1, true), tono: signoClase(rendNeto(c, otraMoneda)),
        nota: t("cliente.kpi_otra_nota"),
      })),
    h("p", { class: "explicacion", id: "explicacion-simple" }, icono("info", 16),
      h("span", {}, c.movimientos.length ? t("cliente.explica_simple") : t("cliente.explica_sin_flujos"))),
    graficoCliente(c),
    atribucion(c),
    tenencias(c),
    rentaFija(c, moneda),
    cobros(c),
    h("div", { class: "grid grid-2" }, composicion(c), limites(c)),
    soja(c),
    movimientos(c),
    h("div", { class: "cierre-ficha" },
      puede(estado.usuario, "armarReportes")
        ? boton(t("cliente.armar_reporte"), { tono: "primario", icon: "flecha", onclick: () => { location.hash = `#reportes-${c.id}`; } })
        : enlace(t("cliente.volver"), "clientes")));
}
