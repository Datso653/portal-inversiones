// Traducciones: todos los textos de la interfaz salen de los diccionarios en ./textos/.
import { estado } from "./estado.js";
import { ES } from "./textos/es.js";
import { EN } from "./textos/en.js";
import { PORTADA_ES, PORTADA_EN } from "./textos/portada.js";

const DICCIONARIOS = { es: { ...ES, ...PORTADA_ES }, en: { ...EN, ...PORTADA_EN } };
const avisadas = new Set();

/** t("clave", {param: valor}) → texto en el idioma activo. Los {param} se reemplazan. */
export function t(clave, params) {
  let texto = DICCIONARIOS[estado.idioma][clave];
  if (texto === undefined) {
    if (!avisadas.has(clave)) {
      avisadas.add(clave);
      console.warn("i18n: falta la clave", clave);
    }
    return clave;
  }
  if (params) {
    texto = texto.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? params[k] : m));
  }
  return texto;
}

/** Elige la versión del idioma activo de un par [es, en] o de un objeto {es, en}. */
export function loc(par) {
  if (!par) return "";
  return Array.isArray(par) ? par[estado.idioma === "en" ? 1 : 0] : par[estado.idioma];
}

/** Código de localización para Intl. */
export const localeIntl = () => (estado.idioma === "en" ? "en-US" : "es-AR");
