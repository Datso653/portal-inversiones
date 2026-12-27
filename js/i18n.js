// Traducciones: todos los textos de la interfaz salen de los diccionarios en ./textos/.
import { estado } from "./estado.js";
import { ES } from "./textos/es.js";
import { EN } from "./textos/en.js";
import { PORTADA_ES, PORTADA_EN } from "./textos/portada.js";
import { PWA_ES, PWA_EN } from "./textos/pwa.js";
import { IMPORTAR_ES, IMPORTAR_EN } from "./textos/importar.js";
import { CUENTA_ES, CUENTA_EN } from "./textos/cuenta.js";
import { COBROS_ES, COBROS_EN } from "./textos/cobros.js";
import { RESUMEN_ES, RESUMEN_EN } from "./textos/resumen.js";
import { REVISAR_ES, REVISAR_EN } from "./textos/revisar.js";
import { FICHA_ES, FICHA_EN } from "./textos/ficha.js";
import { PIZARRA_ES, PIZARRA_EN } from "./textos/pizarra.js";
import { GUION_ES, GUION_EN } from "./textos/guion.js";
import { LIBRO_ES, LIBRO_EN } from "./textos/libro.js";
import { ENLACES_ES, ENLACES_EN } from "./textos/enlaces.js";
import { TUTORIAL_ES, TUTORIAL_EN } from "./textos/tutorial.js";
import { SIMPLE_ES, SIMPLE_EN } from "./textos/simple.js";

const DICCIONARIOS = { es: { ...ES, ...PORTADA_ES, ...PWA_ES, ...IMPORTAR_ES, ...CUENTA_ES, ...COBROS_ES, ...RESUMEN_ES, ...REVISAR_ES, ...FICHA_ES, ...PIZARRA_ES, ...GUION_ES, ...LIBRO_ES, ...ENLACES_ES, ...TUTORIAL_ES, ...SIMPLE_ES }, en: { ...EN, ...PORTADA_EN, ...PWA_EN, ...IMPORTAR_EN, ...CUENTA_EN, ...COBROS_EN, ...RESUMEN_EN, ...REVISAR_EN, ...FICHA_EN, ...PIZARRA_EN, ...GUION_EN, ...LIBRO_EN, ...ENLACES_EN, ...TUTORIAL_EN, ...SIMPLE_EN } };
const avisadas = new Set();

/** Textos que dependen de la configuración (por ejemplo, el nombre de la marca): pisan a los dos idiomas. */
export const fijarTextos = (textos) => Object.values(DICCIONARIOS).forEach((d) => Object.assign(d, textos));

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

/** ¿Existe esta clave? (para textos que pueden no estar traducidos, como un perfil que inventó el usuario). */
export const tieneClave = (clave) => DICCIONARIOS[estado.idioma][clave] !== undefined;

/** Elige la versión del idioma activo de un par [es, en] o de un objeto {es, en}. */
export function loc(par) {
  if (!par) return "";
  return Array.isArray(par) ? par[estado.idioma === "en" ? 1 : 0] : par[estado.idioma];
}

/** Código de localización para Intl. */
export const localeIntl = () => (estado.idioma === "en" ? "en-US" : "es-AR");
