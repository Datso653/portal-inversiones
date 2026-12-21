// App instalable (PWA): registra el service worker, guarda el aviso de instalación del navegador y dibuja el botón "Instalar app".
// Todo está pensado para no romper nada si el portal se abre dentro de otra página (por ejemplo, el visor de claude.ai):
// ahí no hay service worker ni instalación, y simplemente no se ofrece.
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { repintar } from "./estado.js";
import { abrirModal, toast } from "./overlay.js";
import { icono } from "./componentes.js";

const ES_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
let avisoDeInstalacion = null; // el evento beforeinstallprompt, guardado para usarlo cuando la persona toque el botón

/** ¿Está abierto dentro de otra página? (también si el navegador no deja mirar el marco). */
function enMarco() {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
}

const esIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const yaInstalada = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

/** ¿Se puede ofrecer instalar? Sí si el navegador mandó el aviso, o en iPhone, donde se hace a mano desde Compartir. */
export const puedeOfrecerInstalar = () => !enMarco() && !yaInstalada() && (avisoDeInstalacion !== null || esIos());

// ---------- Service worker ----------

const puedeRegistrar = () => {
  try {
    return "serviceWorker" in navigator && (location.protocol === "https:" || ES_LOCAL);
  } catch (e) {
    return false; // iframe con sandbox: ni siquiera se puede preguntar
  }
};

/** Registra sw.js. Si no se puede (sin https, iframe con sandbox, navegador viejo) sigue todo igual. */
export async function registrarServiceWorker() {
  if (!puedeRegistrar()) return null;
  try {
    const habiaControlador = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (habiaControlador) toast(t("pwa.actualizada"), "pos"); // no se recarga sola: la persona puede estar a mitad de algo
    });
    return await navigator.serviceWorker.register("sw.js");
  } catch (error) {
    console.info("Sin service worker:", error.message);
    return null;
  }
}

// ---------- Instalar ----------

function abrirInstrucciones() {
  const pasos = (clave, cantidad) => h("ol", {}, Array.from({ length: cantidad }, (_, k) => h("li", {}, t(`${clave}_${k + 1}`))));
  const iphone = [h("h3", {}, t("pwa.iphone")), pasos("pwa.iphone", 3)];
  const otros = [h("h3", {}, t("pwa.android")), pasos("pwa.android", 2)];
  abrirModal({
    id: "modal-instalar", titulo: t("pwa.instalar_titulo"),
    cuerpo: h("div", { class: "instrucciones-instalar" },
      h("p", {}, t("pwa.instalar_intro")), ...(esIos() ? [iphone, otros] : [otros, iphone]), h("p", { class: "nota" }, t("pwa.visor"))),
    acciones: [{ texto: t("comun.cerrar"), tono: "primario", onclick: (cerrar) => cerrar() }],
  });
}

async function instalar() {
  if (!avisoDeInstalacion) return abrirInstrucciones();
  const aviso = avisoDeInstalacion;
  avisoDeInstalacion = null; // el navegador solo deja usarlo una vez
  aviso.prompt();
  const { outcome } = await aviso.userChoice;
  if (outcome === "accepted") toast(t("pwa.instalada"), "pos");
  repintar();
}

/** Botón "Instalar app", o nada si no corresponde. */
export function botonInstalar(clase = "") {
  if (!puedeOfrecerInstalar()) return null;
  return h("button", { type: "button", class: `btn-instalar ${clase}`.trim(), id: "btn-instalar", onclick: instalar },
    icono("celular", 16), h("span", {}, t("pwa.instalar")));
}

/** Engancha los eventos del navegador. Se llama una sola vez al arrancar. */
export function iniciarPwa() {
  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault(); // en lugar de la barra automática, se ofrece nuestro botón
    avisoDeInstalacion = evento;
    repintar();
  });
  window.addEventListener("appinstalled", () => { avisoDeInstalacion = null; repintar(); });
  registrarServiceWorker();
}
