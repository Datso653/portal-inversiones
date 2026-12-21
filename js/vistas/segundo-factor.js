// Ventana que pide el código de la app autenticadora (o uno de recuperación). La usan el ingreso y "Mi cuenta".
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { campo } from "../componentes.js";
import { abrirModal } from "../overlay.js";

const ver = (id) => document.getElementById(id);

/**
 * Pide un código y lo comprueba con `verificar(codigo)`, que devuelve algo verdadero si sirve (puede ser un valor,
 * por ejemplo los códigos nuevos). Resuelve con ese valor, o con null si la persona cierra la ventana.
 */
export function pedirCodigo({ titulo, texto, confirmar, verificar }) {
  return new Promise((resolver) => {
    let resuelto = false;
    const terminar = (valor) => { resuelto = true; resolver(valor); };
    const cuerpo = h("form", { class: "form-modal", novalidate: true, onsubmit: (ev) => { ev.preventDefault(); ver("modal-codigo-ok").click(); } },
      h("p", { class: "nota" }, texto || t("segundo.texto")),
      campo({
        id: "codigo-segundo", etiqueta: t("segundo.codigo"), inputmode: "text", maxlength: 12, autocomplete: "one-time-code",
        ayuda: t("segundo.ayuda"),
      }));
    abrirModal({
      id: "modal-codigo", titulo: titulo || t("segundo.titulo"), cuerpo,
      alCerrar: () => { if (!resuelto) resolver(null); },
      acciones: [
        { texto: t("comun.cancelar"), tono: "fantasma", onclick: (cerrar) => cerrar() },
        {
          texto: confirmar || t("segundo.verificar"), tono: "primario",
          onclick: async (cerrar) => {
            const error = ver("codigo-segundo-error");
            const resultado = await verificar(ver("codigo-segundo").value);
            if (!resultado) { error.textContent = t("segundo.invalido"); ver("codigo-segundo").select(); return; }
            terminar(resultado);
            cerrar();
          },
        },
      ],
    });
    document.querySelector("#modal-codigo .modal-pie .btn-primario").id = "modal-codigo-ok";
  });
}
