// Para el asesor: los dólares lado a lado (a cuánto estaba cada uno y cuánto da el año en dólares con cada uno),
// para elegir con los números a la vista con cuál se arma la ficha del cliente. No se imprime.
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { t } from "../i18n.js";
import { fecha, numero, pct } from "../formato.js";
import { dolarDeCliente, dolaresParaCliente, obtenerCliente } from "../datos.js";
import { elegirDolar } from "../dolar.js";
import { boton, chip, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";

const conMayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

function accion(f, enUso, c) {
  if (f.tipo === enUso) return chip(t("ficha.dolares_en_uso"), "pos", { id: `ficha-dolares-${f.tipo}` });
  if (!f.disponible) return h("span", { class: "nota" }, t("ficha.dolares_sin"));
  return boton(t("ficha.dolares_usar"), {
    id: `ficha-dolares-${f.tipo}`, tono: "fantasma",
    onclick: () => { elegirDolar(c.id, f.tipo); repintar(); },
  });
}

/** La tabla de dólares de un cliente del portal (nada si no hay más de un dólar para elegir). */
export function tarjetaDolares(ficha) {
  const c = obtenerCliente(ficha.id);
  if (!c) return null;
  const hasta = ficha.fechas[ficha.fechas.length - 1];
  const filas = dolaresParaCliente(c, hasta);
  if (filas.filter((f) => f.disponible).length < 2) return null;
  const enUso = dolarDeCliente(c);
  const anio = ficha.anios[0]?.anio || hasta.slice(0, 4);
  const columnas = [
    { id: "d", etiqueta: t("ficha.dolares_c_dolar"), principal: true, render: (f) => conMayuscula(t(`ficha.dolar.${f.tipo}`)) },
    { id: "tc", etiqueta: t("ficha.dolares_c_tc"), num: true, render: (f) => (f.tc ? `$ ${numero(f.tc, 2)}` : "—") },
    { id: "r", etiqueta: t("ficha.dolares_c_rend", { anio }), num: true, render: (f) => (f.rend === null ? "—" : pct(f.rend, 1, true)) },
    { id: "u", etiqueta: "", render: (f) => accion(f, enUso, c) },
  ];
  return tarjeta({
    titulo: t("ficha.dolares_titulo"), nota: t("ficha.dolares_bajada", { fecha: fecha(hasta), anio }),
    id: "ficha-dolares", clase: "ficha-dolares",
  }, tabla({ columnas, filas, clase: "tabla-dolares" }));
}
