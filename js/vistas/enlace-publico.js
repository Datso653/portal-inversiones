// Ruta #t-<token>: la foto y la ficha de un cliente en solo lectura, sin menú ni ingreso. Valida firma y vencimiento.
// Las dos cortadas al cierre del trimestre: el enlace no muestra nada posterior.
// Con #c-<token> es el enlace propio del cliente (enlace-cliente.js): su ficha siempre al día.
import { h, montar } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { obtenerCliente } from "../datos.js";
import { leerToken } from "../enlaces.js";
import { finDeTrimestre, parsearTrimestre, rangoTrimestre } from "../historia.js";
import { marcarEnvio } from "../envios.js";
import { registrarAcceso } from "../accesos.js";
import { logoMarca, conPunto, icono, segmentado } from "../componentes.js";
import { selectorIdioma } from "../encabezado.js";
import { fotoCliente } from "./resumen.js";
import { fichaDelEnlace } from "./enlace-ficha.js";
import { accesoSimple } from "../marca.js";
import { botonTutorial, ofrecerTutorial } from "../tutorial.js";
import { fichaDelCliente, leerEnlaceCliente } from "./enlace-cliente.js";

const vistas = new Map(); // por enlace: { pestana: "foto" | "ficha", moneda } (se recuerda al redibujar)

export const nombreTrimestre = ({ anio, q }) => t("tri.nombre", { q: t(`tri.q${q}`), anio });

function rechazo(motivo, vence) {
  return h("div", { class: "enlace-error", role: "alert", id: `enlace-${motivo}` },
    selectorIdioma(),
    h("h1", {}, conPunto(t(`enlace.${motivo}_t`))),
    h("p", {}, t(`enlace.${motivo}`, { fecha: vence ? fecha(vence) : "" })));
}

function foto(datos, token, redibujar) {
  const trimestre = parsearTrimestre(datos.trimestre);
  const c = obtenerCliente(datos.cliente);
  if (!c) return rechazo("alterado");
  if (!estado.usuario) {
    marcarEnvio(datos.cliente, datos.trimestre, "abierto");
    registrarAcceso({ quien: c.nombre, rol: "cliente", cliente: datos.cliente, via: "enlace" });
  }
  if (!vistas.has(token)) vistas.set(token, { pestana: "foto", moneda: "USD" });
  const st = vistas.get(token);
  const aviso = t("enlace.aviso", { trimestre: nombreTrimestre(trimestre), fecha: fecha(datos.vence) });
  const pestanas = segmentado({
    etiqueta: t("enlace.ver"), idBase: "enlace-ver", activo: st.pestana,
    opciones: [{ valor: "foto", texto: t("enlace.ver_foto") }, { valor: "ficha", texto: t("enlace.ver_ficha") }],
    onCambio: (v) => { st.pestana = v; redibujar(); document.getElementById(`enlace-ver-${v}`)?.focus(); },
  });
  const contenido = st.pestana === "ficha"
    ? [h("p", { class: "enlace-aviso", id: "enlace-aviso" }, icono("candado", 16), aviso), fichaDelEnlace(c, finDeTrimestre(trimestre), st, redibujar)]
    : fotoCliente({ id: datos.cliente, enlace: { clave: datos.trimestre, trimestre, aviso }, rango: (fechas) => rangoTrimestre(fechas, trimestre) || [0, fechas.length - 1] });
  return h("div", {}, h("div", { class: "enlace-pestanas" }, pestanas), contenido);
}

export function renderEnlace({ id: token, tipo }) {
  const [leer, dibujar] = tipo === "cliente" ? [leerEnlaceCliente, fichaDelCliente] : [leerToken, foto];
  const guia = tipo === "cliente" && accesoSimple();
  const cuerpo = h("div", {}, h("p", { class: "cargando", role: "status" }, t("enlace.validando")));
  leer(token)
    .then((datos) => {
      const redibujar = () => montar(cuerpo, dibujar(datos, token, redibujar));
      if (datos.ok && guia) ofrecerTutorial();
      return datos.ok ? redibujar() : montar(cuerpo, rechazo(datos.motivo, datos.vence));
    })
    .catch((error) => { console.error(error); montar(cuerpo, rechazo("alterado")); });
  return h("div", { class: "vista-enlace" }, h("div", { class: "enlace-marca" }, logoMarca(34), guia ? botonTutorial() : null), cuerpo);
}
