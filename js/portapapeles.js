// Copiar al portapapeles con plan B: si el visor lo bloquea, deja el texto a la vista para copiarlo a mano.
import { toast } from "./overlay.js";

/** `zona` es un bloque oculto con un <textarea>. */
export function copiarTexto(texto, zona, { ok, manual, alCopiar }) {
  const respaldo = () => {
    zona.hidden = false;
    const area = zona.querySelector("textarea");
    area.value = texto;
    area.focus();
    area.select();
    toast(manual, "neutro");
  };
  const listo = () => {
    alCopiar?.();
    toast(ok, "pos");
  };
  try {
    if (!navigator.clipboard?.writeText) return respaldo();
    navigator.clipboard.writeText(texto).then(listo).catch(respaldo);
  } catch (e) {
    respaldo();
  }
}
