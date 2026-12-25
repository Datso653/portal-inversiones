// Informes que salen solos: qué frecuencia eligió el asesor para cada cliente y cuándo sale el próximo.
// En la demo no se manda ningún mail; en la versión real lo dispara el servidor ese día.
import { preferenciaPorCliente } from "./preferencias.js";

export const FRECUENCIAS = ["no", "mensual", "trimestral"];
export const DIA_MAXIMO = 28; // así el día existe en todos los meses
const PREDETERMINADO = { frecuencia: "no", dia: 5, mensaje: "" };
const prefs = preferenciaPorCliente("portal-asesor:envio-programado");

export const envioDe = (id) => ({ ...PREDETERMINADO, ...(prefs.leer(id) || {}) });

export function fijarEnvio(id, cambios) {
  const nuevo = { ...envioDe(id), ...cambios };
  nuevo.dia = Math.min(DIA_MAXIMO, Math.max(1, Math.round(Number(nuevo.dia)) || PREDETERMINADO.dia));
  prefs.fijar(id, nuevo);
  return nuevo;
}

const iso = (anio, mes, dia) => `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

/**
 * El próximo envío desde `hoy` (AAAA-MM-DD): sale el día elegido del mes que sigue al cierre del período.
 * { fecha, anio, mes } (mensual) o { fecha, anio, q } (trimestral); null si no tiene envío.
 */
export function proximoEnvio({ frecuencia, dia }, hoy) {
  if (frecuencia !== "mensual" && frecuencia !== "trimestral") return null;
  let [anio, mes] = hoy.split("-").map(Number);
  const sirve = (m) => frecuencia === "mensual" || m % 3 === 1; // ene, abr, jul, oct
  while (!sirve(mes) || iso(anio, mes, dia) < hoy) {
    mes += 1;
    if (mes > 12) { mes = 1; anio += 1; }
  }
  const fecha = iso(anio, mes, dia);
  const cierreMes = mes === 1 ? 12 : mes - 1;
  const cierreAnio = mes === 1 ? anio - 1 : anio;
  return frecuencia === "mensual"
    ? { fecha, anio: cierreAnio, mes: cierreMes }
    : { fecha, anio: cierreAnio, q: cierreMes / 3 };
}
