// Impresión a PDF con el diálogo del navegador ("Guardar como PDF"), con los estilos de impresion.css.
// En el visor de claude.ai la impresión está bloqueada (iframe con sandbox): ahí no hay ningún error visible,
// simplemente no pasa nada. Por eso se mira si el navegador llegó a avisar que iba a imprimir; si no, se le explica a la persona.
import { t } from "./i18n.js";
import { toast } from "./overlay.js";

const ESPERA_MS = 800;

/** Abre la impresión. `nombreArchivo` es lo que sugiere el navegador al guardar (sale del título de la página). */
export function imprimirComoPdf(nombreArchivo) {
  const tituloOriginal = document.title;
  let imprimio = false;
  const alAbrir = () => { imprimio = true; };
  const restaurar = () => { document.title = tituloOriginal; };
  window.addEventListener("beforeprint", alAbrir);
  window.addEventListener("afterprint", restaurar, { once: true });
  document.title = nombreArchivo;
  try {
    window.print();
  } catch (error) {
    console.info("Impresión no disponible:", error.message);
  }
  setTimeout(() => {
    window.removeEventListener("beforeprint", alAbrir);
    if (!imprimio) { restaurar(); toast(t("imprimir.bloqueada"), "neg"); }
  }, ESPERA_MS);
}
