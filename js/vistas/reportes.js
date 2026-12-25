// Reportes: elegir un cliente, ver el reporte mensual o el resumen para el contador, bajarlo en PDF o copiar el resumen.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { obtenerCliente, usarDolarDe } from "../datos.js";
import { carterasAccesibles } from "../roles.js";
import { boton, campo, cabeceraVista, icono, segmentado } from "../componentes.js";
import { imprimirComoPdf } from "../imprimir.js";
import { copiarTexto } from "../portapapeles.js";
import { registrar } from "../usuarios-store.js";
import { hojaReporte, textoResumen } from "./reporte-hoja.js";
import { hojaContador } from "./resumen-contador.js";

// Qué hoja se está viendo; se recuerda mientras se navega, pero cada usuario arranca con la suya (el contador, con su resumen).
const vista = { usuario: null, hoja: "mensual" };

function hojaActiva() {
  if (vista.usuario !== estado.usuario.id) {
    vista.usuario = estado.usuario.id;
    vista.hoja = estado.usuario.rol === "contador" ? "contador" : "mensual";
  }
  return vista.hoja;
}

function copiar(texto, zonaRespaldo, cliente) {
  copiarTexto(texto, zonaRespaldo, {
    ok: t("reportes.copiado"), manual: t("reportes.copia_manual"),
    alCopiar: () => registrar("act.copio", { nombre: cliente.nombre }),
  });
}

function barraDeHojas(hoja) {
  return segmentado({
    etiqueta: t("reportes.hojas"), idBase: "hoja", activo: hoja, clase: "hojas",
    onCambio: (valor) => { vista.hoja = valor; repintar(); },
    opciones: [{ valor: "mensual", texto: t("reportes.hoja_mensual") }, { valor: "contador", texto: t("reportes.hoja_contador") }],
  });
}

export function renderReportes({ id }) {
  const esCliente = estado.usuario.rol === "cliente";
  const hoja = hojaActiva();
  const visibles = carterasAccesibles(estado.usuario);
  const cliente = obtenerCliente(visibles.some((c) => c.id === id) ? id : visibles[0].id);
  usarDolarDe(cliente);
  const unico = visibles.length === 1;

  const selector = campo({
    id: "rep-cliente", etiqueta: t("reportes.cliente"), tipo: "select", valor: cliente.id, disabled: unico,
    opciones: visibles.map((c) => ({ valor: c.id, texto: c.nombre })),
  });
  selector.querySelector("select").addEventListener("change", (ev) => { location.hash = `#reportes-${ev.target.value}`; });

  const respaldo = h("div", { class: "respaldo-copia", hidden: true },
    h("label", { for: "resumen-texto" }, t("reportes.texto_para_copiar")),
    h("textarea", { id: "resumen-texto", class: "control", rows: 8, readonly: true }));

  return h("div", { class: "vista-reportes" },
    cabeceraVista({ seccion: "reportes", titulo: t("reportes.titulo"), bajada: t(esCliente ? "reportes.bajada_cliente" : "reportes.bajada") }),
    h("div", { class: "barra-reportes" },
      esCliente && carterasAccesibles(estado.usuario).length < 2 ? null : selector,
      boton(t("reportes.descargar_pdf"), {
        tono: "primario", id: "descargar-pdf", icon: "imprimir",
        onclick: () => imprimirComoPdf(t("imprimir.archivo", { titulo: t(`reportes.hoja_${hoja}`), nombre: cliente.nombre })),
      }),
      hoja === "mensual" && !esCliente
        ? boton(t("reportes.copiar"), { id: "copiar-resumen", icon: "copiar", onclick: () => copiar(textoResumen(cliente), respaldo, cliente) })
        : null),
    barraDeHojas(hoja),
    h("p", { class: "nota" }, icono("info", 14), t(esCliente ? "reportes.nota_pdf_cliente" : "reportes.nota_pdf_nuevo")),
    respaldo,
    hoja === "mensual" ? hojaReporte(cliente) : hojaContador(cliente));
}
