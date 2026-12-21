// Formato de números, porcentajes, montos y fechas según el idioma (es-AR / en-US).
import { estado } from "./estado.js";
import { localeIntl } from "./i18n.js";

const cacheNum = new Map();
function nf(opciones) {
  const loc = localeIntl();
  const clave = loc + JSON.stringify(opciones);
  if (!cacheNum.has(clave)) cacheNum.set(clave, new Intl.NumberFormat(loc, opciones));
  return cacheNum.get(clave);
}

const cacheFecha = new Map();
function df(opciones) {
  const loc = localeIntl();
  const clave = loc + JSON.stringify(opciones);
  if (!cacheFecha.has(clave)) cacheFecha.set(clave, new Intl.DateTimeFormat(loc, { timeZone: "UTC", ...opciones }));
  return cacheFecha.get(clave);
}

const NBSP = " ";

/** Número con decimales fijos. */
export const numero = (v, dec = 0) => nf({ minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v);

/** Porcentaje a partir de una fracción (0,301 → "30,1 %"). `signo` fuerza el + en los positivos. */
export function pct(fraccion, dec = 1, signo = false) {
  const txt = nf({ minimumFractionDigits: dec, maximumFractionDigits: dec, signDisplay: signo ? "exceptZero" : "auto" }).format(fraccion * 100);
  return estado.idioma === "en" ? `${txt}%` : `${txt}${NBSP}%`;
}

/** Diferencia en puntos porcentuales (fracción → "+1,7"). Sin unidad. */
export const puntos = (fraccion, dec = 1) =>
  nf({ minimumFractionDigits: dec, maximumFractionDigits: dec, signDisplay: "exceptZero" }).format(fraccion * 100);

/** Valor sin signo para frases ("1,7"). */
export const puntosAbs = (fraccion, dec = 1) => numero(Math.abs(fraccion * 100), dec);

/**
 * Monto en la moneda indicada (el valor ya viene convertido).
 * Compacto por defecto ("$ 2.804 M"); `completo` muestra todos los dígitos.
 */
export function dinero(v, moneda, { completo = false, signo = false } = {}) {
  const prefijo = moneda === "USD" ? "US$" : estado.idioma === "en" ? "AR$" : "$";
  const abs = Math.abs(v);
  const sgn = v < 0 ? "-" : signo && v > 0 ? "+" : "";
  let cuerpo;
  if (completo) cuerpo = numero(abs, 0);
  else if (abs >= 1e6) cuerpo = `${numero(abs / 1e6, abs >= 1e8 ? 0 : 1)}${NBSP}M`;
  else if (abs >= 1e3) cuerpo = estado.idioma === "en" ? `${numero(abs / 1e3, abs >= 1e5 ? 0 : 1)}K` : `${numero(abs / 1e3, abs >= 1e5 ? 0 : 1)}${NBSP}mil`;
  else cuerpo = numero(abs, 0);
  return `${sgn}${prefijo}${NBSP}${cuerpo}`;
}

const aDate = (iso) => new Date(`${iso}T00:00:00Z`);
const sinPunto = (txt) => txt.replace(/\./g, "");

/** Fecha completa: "18-dic-2026" / "Dec 18, 2026". */
export function fecha(iso) {
  const d = aDate(iso);
  if (estado.idioma === "en") return df({ day: "numeric", month: "short", year: "numeric" }).format(d);
  const dia = df({ day: "numeric" }).format(d);
  const mes = sinPunto(df({ month: "short" }).format(d));
  return `${dia}-${mes}-${df({ year: "numeric" }).format(d)}`;
}

/** Día y mes: "18 dic" / "Dec 18". */
export const fechaCorta = (iso) => sinPunto(df({ day: "numeric", month: "short" }).format(aDate(iso)));

/** Solo el mes abreviado ("dic"). */
export const mesCorto = (iso) => sinPunto(df({ month: "short" }).format(aDate(iso)));

/** Mes y año en palabras ("diciembre de 2026"). */
export const mesAnio = (iso) => df({ month: "long", year: "numeric" }).format(aDate(iso));

/** Día + hora de un instante "AAAA-MM-DDTHH:MM" tratado como hora local simulada. */
export function fechaHora(iso) {
  const d = new Date(`${iso}:00Z`);
  const hora = df({ hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${fechaCorta(iso.slice(0, 10))} · ${hora}`;
}
