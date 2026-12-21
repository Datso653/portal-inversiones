// Punto de entrada: carga los datos, arma el cromo y resuelve las rutas con guardas por rol.
import { h, montar } from "./dom.js";
import { estado, suscribir, setUsuario, cargarPreferencias } from "./estado.js";
import { t } from "./i18n.js";
import { cargarDatos } from "./datos.js";
import { iniciarUsuarios } from "./usuarios-store.js";
import { parsearHash, irA } from "./ruteo.js";
import { puedeVista, puedeVerCliente, inicioDe } from "./roles.js";
import { liberarGraficos } from "./graficos.js";
import { toast } from "./overlay.js";
import { dibujarEncabezado, dibujarMenu, dibujarPie } from "./encabezado.js";
import { renderIngreso } from "./vistas/ingreso.js";
import { renderPanel } from "./vistas/panel.js";
import { renderClientes } from "./vistas/clientes.js";
import { renderCliente } from "./vistas/cliente.js";
import { renderCruces } from "./vistas/cruces.js";
import { renderLimites } from "./vistas/limites.js";
import { renderUsuarios } from "./vistas/usuarios.js";
import { renderReportes } from "./vistas/reportes.js";
import { renderFuentes } from "./vistas/fuentes.js";

const VISTAS = {
  ingreso: renderIngreso, panel: renderPanel, clientes: renderClientes, cliente: renderCliente,
  cruces: renderCruces, limites: renderLimites, usuarios: renderUsuarios, reportes: renderReportes, fuentes: renderFuentes,
};

const $ = (id) => document.getElementById(id);
let ruta = { vista: "ingreso", id: null };

// ---------- Dibujo ----------

function dibujarCromo() {
  dibujarEncabezado($("encabezado"));
  dibujarMenu($("navegacion"), ruta.vista);
  dibujarPie($("pie"));
}

/** Dibuja la vista actual. `desdeCero` = navegación nueva (vuelve arriba); si no, conserva el scroll. */
function dibujarVista(desdeCero) {
  const scroll = window.scrollY;
  liberarGraficos();
  const main = $("vista");
  try {
    montar(main, VISTAS[ruta.vista](ruta));
  } catch (error) {
    console.error(error);
    montar(main, h("p", { class: "error-vista", role: "alert" }, t("app.error_vista")));
  }
  if (desdeCero) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, scroll);
  }
}

// ---------- Ruteo con guardas ----------

function resolverRuta() {
  const pedida = parsearHash(location.hash);
  const usuario = estado.usuario;

  if (pedida.vista === "ingreso") {
    if (usuario) { setUsuario(null); return; } // el cambio de usuario vuelve a llamar a resolverRuta
  } else if (!usuario) {
    return irA("ingreso");
  } else if (pedida.vista === "desconocida") {
    return irA(inicioDe(usuario));
  } else if (pedida.vista === "cliente" && !pedida.id) {
    return irA(usuario.rol === "cliente" ? inicioDe(usuario) : "clientes");
  } else if (!puedeVista(usuario, pedida.vista) || (pedida.vista === "cliente" && !puedeVerCliente(usuario, pedida.id))) {
    toast(t("app.sin_acceso"), "neg");
    return irA(inicioDe(usuario));
  }

  ruta = pedida;
  dibujarCromo();
  dibujarVista(true);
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
  cargarPreferencias();
  montar($("vista"), h("p", { class: "cargando", role: "status" }, t("app.cargando")));
  try {
    await cargarDatos();
  } catch (error) {
    return mostrarErrorDeCarga(error);
  }
  iniciarUsuarios();

  suscribir((que) => {
    if (que === "usuario") {
      if (!estado.usuario) resolverRuta(); // se cerró la sesión
      return;
    }
    dibujarCromo();
    dibujarVista(false);
  });
  window.addEventListener("hashchange", resolverRuta);
  resolverRuta();
}

iniciar();
