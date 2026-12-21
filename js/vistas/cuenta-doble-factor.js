// Tarjeta de verificación en dos pasos de "Mi cuenta": alta con QR, códigos de recuperación y baja.
import { h, montar } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t } from "../i18n.js";
import { fecha } from "../formato.js";
import { boton, campo, chip, icono, tarjeta } from "../componentes.js";
import { toast } from "../overlay.js";
import { registrar, obtenerUsuario } from "../usuarios-store.js";
import {
  tieneDobleFactor, prepararActivacion, activar, desactivar, regenerarCodigos, codigosDisponibles, activadoEn,
} from "../seguridad/doble-factor.js";
import { secretoEnGrupos } from "../seguridad/totp.js";
import { dibujarQr } from "../seguridad/qr.js";
import { pedirCodigo } from "./segundo-factor.js";

// Lo que está a medio hacer sobrevive a un cambio de idioma o de moneda.
const proceso = { activacion: null, qr: null, codigos: null };

const cuentaDe = (usuario) => obtenerUsuario(usuario.id)?.email || usuario.nombre;
const ver = (id) => document.getElementById(id);

// ---------- Alta ----------

function empezarActivacion() {
  proceso.activacion = prepararActivacion({ cuenta: cuentaDe(estado.usuario), emisor: t("marca.portal") });
  proceso.qr = null;
  repintar();
}

function cancelarActivacion() {
  proceso.activacion = null;
  proceso.qr = null;
  repintar();
}

/** Dibuja el QR en su lugar. Se guarda el dibujo para no rehacerlo si la pantalla se vuelve a pintar. */
async function mostrarQr(lugar) {
  try {
    proceso.qr ||= await dibujarQr(proceso.activacion.uri, t("cuenta.qr_aria"));
    if (lugar.isConnected) montar(lugar, proceso.qr.cloneNode(true));
  } catch (error) {
    console.info("QR no disponible:", error.message);
    if (lugar.isConnected) montar(lugar, h("p", { class: "sub", id: "qr-falla" }, t("cuenta.qr_falla")));
  }
}

async function confirmarActivacion() {
  const entrada = ver("codigo-activacion");
  const error = ver("codigo-activacion-error");
  error.textContent = "";
  if (!/^\d{6}$/.test(entrada.value.replace(/\s/g, ""))) { error.textContent = t("cuenta.codigo_formato"); return; }
  const resultado = await activar(estado.usuario.id, proceso.activacion.secreto, entrada.value);
  if (!resultado.ok) { error.textContent = t("cuenta.codigo_malo"); entrada.select(); return; }
  proceso.activacion = null;
  proceso.qr = null;
  proceso.codigos = resultado.codigos;
  registrar("act.2fa_on");
  toast(t("cuenta.activada"), "pos");
  repintar();
}

function pasosDeAlta() {
  const lugarQr = h("div", { class: "qr-lugar", id: "qr-lugar" }, h("p", { class: "sub" }, t("cuenta.qr_cargando")));
  mostrarQr(lugarQr);
  const campoCodigo = campo({
    id: "codigo-activacion", etiqueta: t("cuenta.codigo"), inputmode: "numeric", maxlength: 7, autocomplete: "one-time-code", placeholder: "123 456",
  });
  campoCodigo.querySelector("input").addEventListener("keydown", (ev) => { if (ev.key === "Enter") confirmarActivacion(); });
  return h("div", { class: "alta-2fa", id: "alta-2fa" },
    h("div", {},
      h("h3", {}, t("cuenta.paso1_titulo")), h("p", { class: "sub" }, t("cuenta.paso1")),
      h("h3", {}, t("cuenta.paso2_titulo")), lugarQr,
      h("p", { class: "sub" }, t("cuenta.paso2")),
      h("code", { class: "clave-2fa", id: "clave-2fa", "aria-label": t("cuenta.clave") }, secretoEnGrupos(proceso.activacion.secreto))),
    h("div", {},
      h("h3", {}, t("cuenta.paso3_titulo")), campoCodigo,
      h("div", { class: "acciones-importar" },
        boton(t("cuenta.confirmar"), { id: "confirmar-2fa", tono: "primario", onclick: confirmarActivacion }),
        boton(t("cuenta.cancelar"), { id: "cancelar-2fa", tono: "fantasma", onclick: cancelarActivacion }))));
}

// ---------- Códigos de recuperación ----------

function copiarCodigos(codigos) {
  const texto = codigos.join("\n");
  const manual = () => toast(t("cuenta.copia_manual"));
  try {
    if (!navigator.clipboard?.writeText) return manual();
    navigator.clipboard.writeText(texto).then(() => toast(t("cuenta.copiados"), "pos")).catch(manual);
  } catch (error) {
    manual();
  }
}

function descargarCodigos(codigos) {
  try {
    const enlace = h("a", { href: URL.createObjectURL(new Blob([`${t("marca.portal")}\n${codigos.join("\n")}\n`], { type: "text/plain" })), download: "codigos-de-recuperacion.txt" });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
  } catch (error) {
    toast(t("cuenta.copia_manual"));
  }
}

function bloqueCodigos(codigos) {
  return h("div", { class: "recuperacion", id: "recuperacion" },
    h("h3", {}, t("cuenta.recuperacion_titulo")), h("p", { class: "nota" }, icono("alerta", 16), t("cuenta.recuperacion_nota")),
    h("ul", { class: "codigos", id: "codigos-recuperacion" }, codigos.map((c) => h("li", {}, h("code", {}, c)))),
    h("div", { class: "acciones-importar" },
      boton(t("cuenta.copiar"), { id: "copiar-codigos", icon: "copiar", onclick: () => copiarCodigos(codigos) }),
      boton(t("cuenta.descargar"), { id: "descargar-codigos", icon: "descargar", onclick: () => descargarCodigos(codigos) }),
      boton(t("cuenta.guardados"), { id: "codigos-guardados", tono: "primario", onclick: () => { proceso.codigos = null; repintar(); } })));
}

// ---------- Cuenta con doble factor activo ----------

async function pedirYGenerarCodigos() {
  const nuevos = await pedirCodigo({
    texto: t("cuenta.pide_nuevos"), verificar: (codigo) => regenerarCodigos(estado.usuario.id, codigo),
  });
  if (!nuevos) return;
  proceso.codigos = nuevos;
  registrar("act.2fa_codigos");
  toast(t("cuenta.nuevos_ok"), "pos");
  repintar();
}

async function pedirYDesactivar() {
  const hecho = await pedirCodigo({ texto: t("cuenta.pide_desactivar"), verificar: (codigo) => desactivar(estado.usuario.id, codigo) });
  if (!hecho) return;
  proceso.codigos = null;
  registrar("act.2fa_off");
  toast(t("cuenta.desactivada"));
  repintar();
}

function estadoActivo(id) {
  const desde = activadoEn(id);
  return h("div", { class: "estado-2fa", id: "estado-2fa-activo" },
    h("p", {}, t("cuenta.restantes", { n: codigosDisponibles(id) }), desde ? ` ${t("cuenta.activada_el", { fecha: fecha(desde.slice(0, 10)) })}` : ""),
    h("div", { class: "acciones-importar" },
      boton(t("cuenta.nuevos_codigos"), { id: "nuevos-codigos", onclick: pedirYGenerarCodigos }),
      boton(t("cuenta.desactivar"), { id: "desactivar-2fa", tono: "peligro", onclick: pedirYDesactivar })));
}

export function tarjetaDobleFactor() {
  const id = estado.usuario.id;
  const activo = tieneDobleFactor(id);
  let cuerpo;
  if (proceso.codigos) cuerpo = bloqueCodigos(proceso.codigos);
  else if (proceso.activacion) cuerpo = pasosDeAlta();
  else if (activo) cuerpo = estadoActivo(id);
  else cuerpo = boton(t("cuenta.activar"), { id: "activar-2fa", tono: "primario", icon: "candado", onclick: empezarActivacion });
  return tarjeta({
    titulo: t("cuenta.dos_pasos"), nota: t("cuenta.dos_pasos_nota"), id: "cuenta-2fa",
    acciones: chip(t(activo ? "cuenta.estado_activo" : "cuenta.estado_inactivo"), activo ? "pos" : "neutro", { id: "chip-2fa" }),
  }, cuerpo, h("p", { class: "nota aviso-demo", id: "aviso-demo-2fa" }, icono("info", 14), t("cuenta.demo")));
}
