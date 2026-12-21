// Reportes: elegir un cliente, ver el reporte mensual o el resumen para el contador, bajarlo en PDF o copiar el resumen.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { obtenerCliente } from "../datos.js";
import { carterasAccesibles } from "../roles.js";
import { boton, campo, cabeceraVista, icono, segmentado } from "../componentes.js";
import { imprimirComoPdf } from "../imprimir.js";
import { toast } from "../overlay.js";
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

/** Copia el texto con la API del portapapeles; si el visor la bloquea, lo deja a la vista para copiarlo a mano. */
function copiar(texto, zonaRespaldo, cliente) {
  const respaldo = () => {
    zonaRespaldo.hidden = false;
    const area = zonaRespaldo.querySelector("textarea");
    area.value = texto;
    area.focus();
    area.select();
    toast(t("reportes.copia_manual"), "neutro");
  };
  const listo = () => {
    registrar("act.copio", { nombre: cliente.nombre });
    toast(t("reportes.copiado"), "pos");
  };
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) return respaldo();
    navigator.clipboard.writeText(texto).then(listo).catch(respaldo);
  } catch (e) {
    respaldo();
  }
}

function barraDeHojas(hoja) {
  return segmentado({
    etiqueta: t("reportes.hojas"), idBase: "hoja", activo: hoja, clase: "hojas",
    onCambio: (valor) => { vista.hoja = valor; repintar(); },
    opciones: [{ valor: "mensual", texto: t("reportes.hoja_mensual") }, { valor: "contador", texto: t("reportes.hoja_contador") }],
  });
}

export function renderReportes({ id }) {
  const hoja = hojaActiva();
  const visibles = carterasAccesibles(estado.usuario);
  const cliente = obtenerCliente(visibles.some((c) => c.id === id) ? id : visibles[0].id);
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
    cabeceraVista({ seccion: "reportes", titulo: t("reportes.titulo"), bajada: t("reportes.bajada") }),
    h("div", { class: "barra-reportes" },
      selector,
      boton(t("reportes.descargar_pdf"), {
        tono: "primario", id: "descargar-pdf", icon: "imprimir",
        onclick: () => imprimirComoPdf(t("imprimir.archivo", { titulo: t(`reportes.hoja_${hoja}`), nombre: cliente.nombre })),
      }),
      hoja === "mensual"
        ? boton(t("reportes.copiar"), { id: "copiar-resumen", icon: "copiar", onclick: () => copiar(textoResumen(cliente), respaldo, cliente) })
        : null),
    barraDeHojas(hoja),
    h("p", { class: "nota" }, icono("info", 14), t("reportes.nota_pdf_nuevo")),
    respaldo,
    hoja === "mensual" ? hojaReporte(cliente) : hojaContador(cliente));
}
