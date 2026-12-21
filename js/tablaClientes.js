// Tabla de clientes compartida por el panel y la lista de clientes.
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { pct, puntos } from "./formato.js";
import { ultimo } from "./datos.js";
import { chip, chipPerfil } from "./componentes.js";
import { montoTxt, rendNeto, difVsBench, benchDe, estadoCliente } from "./calculos.js";
import { tabla, ordenar } from "./tabla.js";

const signoClase = (v) => (v >= 0 ? "pos" : "neg");
const ORDEN_ESTADO = { limite: 0, bajo: 1, ok: 2 };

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
      render: (c) => h("a", { href: `#cliente-${c.id}` }, c.nombre),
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
      render: (c) => h("span", { class: signoClase(rendNeto(c)) }, pct(rendNeto(c), 1, true)),
    },
    {
      id: "dif", etiqueta: t("col.vs_bench"), num: true, ordenable: true,
      valor: (c) => difVsBench(c),
      render: (c) => h("span", { class: "dif" },
        h("span", { class: signoClase(difVsBench(c)) }, `${puntos(difVsBench(c))} ${t("u.pp")}`),
        h("span", { class: "sub" }, `${t("comun.vs")} ${t(`bench.corto.${benchDe(c)}`)}`)),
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
  return tabla({
    columnas, filas: ordenar(clientes, columnas, orden), orden, onOrden, vacio,
    filaHref: (c) => `#cliente-${c.id}`, caption: t("col.cliente"),
  });
}

/** Opciones del selector de orden que se ve en pantallas angostas. */
export const opcionesOrden = () => columnasClientes().map((col) => ({ valor: col.id, texto: col.etiqueta }));
