// Punto de entrada: carga los datos, arma el cromo y resuelve las rutas con guardas por rol.
import { h, montar } from "./dom.js";
import { estado, suscribir, setUsuario, cargarPreferencias } from "./estado.js";
import { t } from "./i18n.js";
import { cargarDatos, usarDolarDe, obtenerCliente } from "./datos.js";
import { registrarAcceso } from "./accesos.js";
import { accesoSimple, cargarMarca } from "./marca.js";
import { usarVistaCliente } from "./dolar.js";
import { mostrarEntrada } from "./entrada.js";
import { conTransicion } from "./transiciones.js";
import { ofrecerTutorial } from "./tutorial.js";
import { fijarTextos } from "./i18n.js";
import { iniciarUsuarios } from "./usuarios-store.js";
import { parsearHash, irA } from "./ruteo.js";
import { puedeVista, puedeVerCliente, inicioDe } from "./roles.js";
import { liberarGraficos } from "./graficos.js";
import { toast } from "./overlay.js";
import { iniciarPwa } from "./pwa.js";
import { dibujarEncabezado, dibujarEncabezadoSimple, dibujarMenu, dibujarPie, iniciarMarco } from "./encabezado.js";
import { dibujarMenuSimple } from "./menu-simple.js";
import { renderInicio } from "./vistas/inicio.js";
import { renderIngreso } from "./vistas/ingreso.js";
import { renderPanel } from "./vistas/panel.js";
import { renderClientes } from "./vistas/clientes.js";
import { renderCliente } from "./vistas/cliente.js";
import { renderResumen } from "./vistas/resumen.js";
import { renderEnlaces } from "./vistas/enlaces.js";
import { renderTrimestre } from "./vistas/trimestre.js";
import { renderRevisar } from "./vistas/revisar.js";
import { renderFicha } from "./vistas/ficha.js";
import { renderPizarra } from "./vistas/pizarra.js";
import { renderFichasLote } from "./vistas/fichas-lote.js";
import { renderGuion } from "./vistas/guion.js";
import { renderEnlace } from "./vistas/enlace-publico.js";
import { renderCruces } from "./vistas/cruces.js";
import { renderLimites } from "./vistas/limites.js";
import { renderUsuarios } from "./vistas/usuarios.js";
import { renderReportes } from "./vistas/reportes.js";
import { renderFuentes } from "./vistas/fuentes.js";
import { renderImportar } from "./vistas/importar.js";
import { renderCuenta } from "./vistas/cuenta.js";

const VISTAS = {
  inicio: renderInicio, ingreso: renderIngreso, panel: renderPanel, clientes: renderClientes, cliente: renderCliente,
  resumen: renderResumen, trimestre: renderTrimestre, enlaces: renderEnlaces, revisar: renderRevisar, ficha: renderFicha, fichas: renderFichasLote, guion: renderGuion, pizarra: renderPizarra, enlace: renderEnlace,
  cruces: renderCruces, limites: renderLimites, usuarios: renderUsuarios, reportes: renderReportes, fuentes: renderFuentes, importar: renderImportar, cuenta: renderCuenta,
};

const $ = (id) => document.getElementById(id);
// Estas vistas ocupan toda la pantalla: no llevan menú lateral ni barra.
const SIN_MARCO = ["inicio", "ingreso", "enlace"];
let ruta = { vista: "inicio", id: null };
// Abrir cualquiera de estas con un cliente queda anotado en el registro de accesos.
const VISTAS_DE_CARTERA = ["cliente", "resumen", "ficha", "guion"];

// ---------- Dibujo ----------

function dibujarCromo() {
  const conMarco = !SIN_MARCO.includes(ruta.vista);
  document.body.dataset.modo = conMarco ? "portal" : ruta.vista;
  $("lateral").hidden = $("encabezado").hidden = !conMarco;
  // Acceso simple: el cliente ve su ficha con una barra mínima y un menú propio, que se achica a íconos.
  const simple = conMarco && accesoSimple() && estado.usuario?.rol === "cliente";
  document.body.dataset.acceso = simple ? "simple" : "";
  document.body.toggleAttribute("data-claro-nitido", accesoSimple()); // el tema claro con más contraste
  document.body.toggleAttribute("data-pulido", accesoSimple() && (simple || !conMarco)); // el acabado de simple.css
  if (simple) {
    dibujarEncabezadoSimple($("encabezado"), ruta.vista);
    dibujarMenuSimple($("lateral"), ruta.vista);
  } else if (conMarco) { // en la portada puede haber un usuario con sesión: igual va sin marco
    dibujarEncabezado($("encabezado"), ruta.vista);
    dibujarMenu($("lateral"), ruta.vista);
  } else {
    montar($("encabezado")); // se vacían para no dejar controles repetidos escondidos
    montar($("lateral"));
  }
  dibujarPie($("pie"));
}

/** Dibuja la vista actual. `desdeCero` = navegación nueva (vuelve arriba); si no, conserva el scroll. */
function dibujarVista(desdeCero) {
  const scroll = window.scrollY;
  liberarGraficos();
  usarDolarDe(null); // las vistas de un solo cliente lo vuelven a fijar
  usarVistaCliente(estado.usuario?.rol === "cliente" || ruta.vista === "enlace"); // ahí vale el dólar que eligió el cliente
  const main = $("vista");
  try {
    montar(main, VISTAS[ruta.vista](ruta));
  } catch (error) {
    console.error(error);
    montar(main, h("p", { class: "error-vista", role: "alert" }, t("app.error_vista")));
  }
  if (desdeCero) {
    window.scrollTo(0, 0);
    // Sin interacción previa no se mueve el foco: dentro de un iframe (visor de claude.ai) el navegador lo prohíbe y lo reporta como error.
    if (navigator.userActivation?.hasBeenActive !== false) main.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, scroll);
  }
}

// ---------- Ruteo con guardas ----------

function resolverRuta() {
  const pedida = parsearHash(location.hash);
  const usuario = estado.usuario;

  if (pedida.vista === "inicio" || pedida.vista === "enlace") {
    // la portada y el enlace del trimestre son públicos: se ven con o sin sesión
  } else if (pedida.vista === "ingreso") {
    if (usuario) { setUsuario(null); return; } // el cambio de usuario vuelve a llamar a resolverRuta
  } else if (!usuario) {
    return irA(pedida.vista === "desconocida" ? "inicio" : "ingreso");
  } else if (pedida.vista === "desconocida") {
    return irA(inicioDe(usuario));
  } else if ((pedida.vista === "cliente" || pedida.vista === "resumen") && !pedida.id) {
    return irA(usuario.rol === "cliente" ? inicioDe(usuario) : "clientes");
  } else if (!puedeVista(usuario, pedida.vista) || (["cliente", "resumen", "revisar", "ficha", "guion"].includes(pedida.vista) && pedida.id && !puedeVerCliente(usuario, pedida.id))) {
    toast(t("app.sin_acceso"), "neg");
    return irA(inicioDe(usuario));
  }

  if (usuario && pedida.id && VISTAS_DE_CARTERA.includes(pedida.vista) && obtenerCliente(pedida.id)) {
    registrarAcceso({ quien: usuario.nombre, rol: usuario.rol, cliente: pedida.id, via: "portal" });
  }

  conTransicion(() => {
    ruta = pedida;
    dibujarCromo();
    dibujarVista(true);
    if (ruta.vista === "ficha" && document.body.dataset.acceso === "simple") ofrecerTutorial();
  }, { nueva: true });
}

// ---------- Arranque ----------

function mostrarErrorDeCarga(error) {
  console.error(error);
  montar($("vista"),
    h("div", { class: "error-carga", role: "alert" },
      h("h1", {}, t("app.error_titulo")),
      h("p", {}, t("app.error_texto")),
      h("button", { type: "button", class: "btn btn-primario", onclick: () => location.reload() }, t("app.reintentar"))));
}

async function iniciar() {
  const marca = await cargarMarca();
  fijarTextos({ "marca.nombre": marca.nombre });
  cargarPreferencias(marca.id);
  mostrarEntrada();
  montar($("vista"), h("p", { class: "cargando", role: "status" }, t("app.cargando")));
  try {
    await cargarDatos(marca);
  } catch (error) {
    return mostrarErrorDeCarga(error);
  }
  iniciarUsuarios();
  iniciarMarco();
  iniciarPwa();

  suscribir((que) => {
    if (que === "usuario") {
      if (!estado.usuario) resolverRuta(); // se cerró la sesión
      return;
    }
    conTransicion(() => {
      dibujarCromo();
      if (que !== "tema" || ruta.vista === "enlace") dibujarVista(false); // el tema es solo CSS, salvo que el control esté en la vista
    });
  });
  window.addEventListener("hashchange", resolverRuta);
  resolverRuta();
}

iniciar();
