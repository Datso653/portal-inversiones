// Reportes: elegir un cliente, ver la hoja mensual y copiar el resumen.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { obtenerCliente } from "../datos.js";
import { clientesVisibles } from "../roles.js";
import { boton, campo, cabeceraVista, icono } from "../componentes.js";
import { toast } from "../overlay.js";
import { registrar } from "../usuarios-store.js";
import { hojaReporte, textoResumen } from "./reporte-hoja.js";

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

export function renderReportes({ id }) {
  const visibles = clientesVisibles(estado.usuario);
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
      boton(t("reportes.copiar"), {
        tono: "primario", id: "copiar-resumen", icon: "copiar",
        onclick: () => copiar(textoResumen(cliente), respaldo, cliente),
      })),
    h("p", { class: "nota" }, icono("info", 14), t("reportes.nota_pdf")),
    respaldo,
    hojaReporte(cliente));
}
