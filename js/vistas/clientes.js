// Lista de clientes: búsqueda por nombre, filtro por perfil y orden por columna.
import { h, montar } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { clientesVisibles, puedeVista } from "../roles.js";
import { boton, campo, cabeceraVista, tarjeta, icono } from "../componentes.js";
import { irA } from "../ruteo.js";
import { tablaClientes, opcionesOrden } from "../tablaClientes.js";

const ORDEN_PERFILES = ["conservador", "moderado", "equilibrado", "agresivo", "dolarizado", "agro"];

// Se recuerdan los filtros mientras se navega y al cambiar idioma o moneda.
const ui = { buscar: "", perfil: "todos", orden: { col: "nombre", dir: 1 } };

const sinAcentos = (txt) => txt.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function renderClientes() {
  const todos = clientesVisibles(estado.usuario);
  const zonaTabla = h("div", { id: "zona-tabla-clientes" });
  const contador = h("p", { class: "nota", role: "status", id: "cuenta-clientes" });

  function actualizar() {
    const q = sinAcentos(ui.buscar.trim());
    const filtrados = todos.filter((c) =>
      (ui.perfil === "todos" || c.perfil === ui.perfil) && (!q || sinAcentos(c.nombre).includes(q)));
    contador.textContent = t("clientes.cuenta", { n: filtrados.length, total: todos.length });
    montar(zonaTabla, tablaClientes({
      clientes: filtrados, orden: ui.orden, vacio: t("clientes.sin_resultados"),
      onOrden: (col) => {
        ui.orden.dir = ui.orden.col === col ? -ui.orden.dir : col === "nombre" || col === "perfil" ? 1 : -1;
        ui.orden.col = col;
        actualizar();
      },
    }));
  }

  const buscador = campo({
    id: "buscar-cliente", etiqueta: t("clientes.buscar"), tipo: "search", valor: ui.buscar,
    placeholder: t("clientes.buscar_ph"), autocomplete: "off",
  });
  buscador.querySelector("input").addEventListener("input", (ev) => { ui.buscar = ev.target.value; actualizar(); });

  const filtro = campo({
    id: "filtro-perfil", etiqueta: t("col.perfil"), tipo: "select", valor: ui.perfil,
    opciones: [{ valor: "todos", texto: t("clientes.todos_perfiles") }, ...ORDEN_PERFILES.filter((p) => clientesVisibles(estado.usuario).some((c) => c.perfil === p)).map((p) => ({ valor: p, texto: t(`perfil.${p}`) }))],
  });
  filtro.querySelector("select").addEventListener("change", (ev) => { ui.perfil = ev.target.value; actualizar(); });

  // En pantallas angostas la tabla se vuelve tarjetas y no hay encabezados para ordenar.
  const ordenMovil = campo({
    id: "orden-clientes", etiqueta: t("clientes.ordenar"), tipo: "select", valor: ui.orden.col,
    opciones: opcionesOrden(),
  });
  ordenMovil.classList.add("solo-movil");
  ordenMovil.querySelector("select").addEventListener("change", (ev) => { ui.orden.col = ev.target.value; actualizar(); });

  actualizar();
  return h("div", { class: "vista-clientes" },
    cabeceraVista({
      seccion: "clientes", titulo: t("clientes.titulo"), bajada: t("clientes.bajada"),
      acciones: puedeVista(estado.usuario, "fichas") ? [boton(t("clientes.fichas"), { id: "clientes-fichas", icon: "imprimir", onclick: () => irA("fichas") })] : null,
    }),
    tarjeta({ id: "clientes-lista" },
      h("div", { class: "filtros" }, buscador, filtro, ordenMovil),
      contador, zonaTabla,
      h("p", { class: "nota" }, icono("info", 14), t("clientes.tip"))));
}
