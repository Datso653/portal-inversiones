// Tabla de clientes compartida por el panel y la lista de clientes.
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { dinero, pct, puntos } from "./formato.js";
import { obtenerMeta, ultimo } from "./datos.js";
import { resumenFinanciamiento } from "./financiamiento.js";
import { chip, chipPerfil } from "./componentes.js";
import { obtenerMarca } from "./marca.js";
import { montoTxt, rendNeto, difVsBench, benchDe, estadoCliente } from "./calculos.js";
import { tabla, ordenar } from "./tabla.js";

const signoClase = (v) => (v >= 0 ? "pos" : "neg");
/** Adónde lleva cada cliente de la lista: su ficha completa o, si la marca lo pide, la ficha simple. */
const destino = (c) => `#${obtenerMarca().abrirCliente === "ficha" ? "ficha" : "cliente"}-${c.id}`;
const ORDEN_ESTADO = { limite: 0, bajo: 1, ok: 2 };

const sinAcentos = (txt) => txt.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Clientes de un perfil ("todos" = cualquiera) cuyo nombre contiene `buscar` (sin importar tildes ni mayúsculas). */
export function filtrarClientes(clientes, { perfil = "todos", buscar = "" } = {}) {
  const q = sinAcentos(buscar.trim());
  return clientes.filter((c) => (perfil === "todos" || c.perfil === perfil) && (!q || sinAcentos(c.nombre).includes(q)));
}

export function chipEstadoCliente(c) {
  const e = estadoCliente(c);
  const tono = { limite: "neg", bajo: "warn", ok: "pos" }[e];
  return chip(t(`alerta.estado.${e}`), tono);
}

/** Definición de columnas (las etiquetas dependen del idioma, por eso es una función). */
export function columnasClientes() {
  return [
    {
      id: "nombre", etiqueta: t("col.cliente"), principal: true, ordenable: true,
      valor: (c) => c.nombre.toLowerCase(),
      render: (c) => [h("a", { href: destino(c) }, c.nombre), c.destacado ? chip(t("clientes.caso_real"), "sky", { class: "chip chip-sky chip-caso" }) : null],
    },
    {
      id: "perfil", etiqueta: t("col.perfil"), ordenable: true,
      valor: (c) => t(`perfil.${c.perfil}`), render: (c) => chipPerfil(c.perfil),
    },
    {
      id: "valor", etiqueta: t("col.valor"), num: true, ordenable: true,
      valor: (c) => c.valor_ars[ultimo()], render: (c) => montoTxt(c.valor_ars[ultimo()]),
    },
    {
      id: "rend", etiqueta: t("col.rend_neto"), num: true, ordenable: true,
      valor: (c) => rendNeto(c),
      render: (c) => {
        // Una cuenta empresa que se financia muestra lo que debe y a qué tasa, en lugar del rendimiento.
        const fin = resumenFinanciamiento(c.financiamiento, obtenerMeta().asof);
        if (fin) {
          return h("span", { class: "dif fin-celda" }, h("span", {}, dinero(fin.saldo, "ARS")),
            h("span", { class: "sub" }, t("fin.celda", { tna: pct(fin.tna ?? fin.tnaAnio, 1) })));
        }
        return h("span", { class: signoClase(rendNeto(c)) }, pct(rendNeto(c), 1, true));
      },
    },
    {
      id: "dif", etiqueta: t("col.vs_bench"), num: true, ordenable: true,
      valor: (c) => difVsBench(c),
      render: (c) => (c.financiamiento ? "—" : h("span", { class: "dif" },
        h("span", { class: signoClase(difVsBench(c)) }, `${puntos(difVsBench(c))} ${t("u.pp")}`),
        h("span", { class: "sub" }, `${t("comun.vs")} ${t(`bench.corto.${benchDe(c)}`)}`))),
    },
    {
      id: "estado", etiqueta: t("col.estado"), ordenable: true,
      valor: (c) => ORDEN_ESTADO[estadoCliente(c)], render: chipEstadoCliente,
    },
  ];
}

/** Tabla lista para insertar. `orden` = { col, dir }; `onOrden(colId)` cambia el criterio. */
export function tablaClientes({ clientes, orden, onOrden, vacio }) {
  const columnas = columnasClientes();
  const ordenados = ordenar(clientes, columnas, orden);
  // Los destacados (un caso real que trajo la firma) van siempre primero; después los demás, en el orden elegido.
  const filas = [...ordenados.filter((c) => c.destacado), ...ordenados.filter((c) => !c.destacado)];
  return tabla({ columnas, filas, orden, onOrden, vacio, filaHref: destino, caption: t("col.cliente") });
}

/** Opciones del selector de orden que se ve en pantallas angostas. */
export const opcionesOrden = () => columnasClientes().map((col) => ({ valor: col.id, texto: col.etiqueta }));
