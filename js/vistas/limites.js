// Límites por perfil: matriz clientes × reglas y exposición agregada del patrimonio.
import { h } from "../dom.js";
import { estado } from "../estado.js";
import { t, loc } from "../i18n.js";
import { pct } from "../formato.js";
import { obtenerClases } from "../datos.js";
import { clientesVisibles } from "../roles.js";
import { cabeceraVista, chip, chipPerfil, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";
import { barrasPeso } from "../graficos.js";
import { exposicion, limitesExcedidos, montoTxt, REGLAS } from "../calculos.js";

/** Celda de una regla: valor actual contra el límite, o vacío si el perfil no la tiene. */
function celdaRegla(c, regla) {
  const l = c.limites.find((x) => x.regla === regla);
  if (!l) return null;
  return h("span", { class: `celda-limite ${l.ok ? "ok" : "excedido"}` },
    h("span", { class: "celda-valor num" }, pct(l.actual)),
    h("span", { class: "sub" }, `${t(l.tipo === "max" ? "limites.maximo_corto" : "limites.minimo_corto")} ${pct(l.limite, 0)}`),
    l.ok ? null : chip(t(l.tipo === "max" ? "limites.excedido" : "limites.bajo_piso"), "neg"));
}

export function renderLimites() {
  const clientes = clientesVisibles(estado.usuario);
  const excedidos = clientes.flatMap((c) => limitesExcedidos(c).map((l) => ({ c, l })));

  const columnas = [
    { id: "cliente", etiqueta: t("col.cliente"), principal: true, render: (c) => h("a", { href: `#cliente-${c.id}` }, c.nombre) },
    { id: "perfil", etiqueta: t("col.perfil"), render: (c) => chipPerfil(c.perfil) },
    ...REGLAS.map((r) => ({ id: r, etiqueta: t(`regla.${r}`), render: (c) => celdaRegla(c, r), ocultaVacia: true })),
    {
      id: "estado", etiqueta: t("col.estado"),
      render: (c) => (limitesExcedidos(c).length ? chip(t("limites.excedido"), "neg") : chip(t("limites.ok"), "pos")),
    },
  ];

  const { total, porClase, porMoneda } = exposicion(clientes);
  const filasClase = Object.entries(porClase).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({
    etiqueta: loc(obtenerClases()[k]), valor: v / total, texto: `${pct(v / total)} · ${montoTxt(v)}`,
  }));
  const filasMoneda = Object.entries(porMoneda).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({
    etiqueta: t(`moneda.${k}`), valor: v / total, texto: `${pct(v / total)} · ${montoTxt(v)}`,
  }));

  return h("div", { class: "vista-limites" },
    cabeceraVista({ seccion: "limites", titulo: t("limites.titulo"), bajada: t("limites.bajada") }),
    tarjeta({
      titulo: t("limites.matriz"), id: "limites-matriz",
      nota: excedidos.length ? t("limites.resumen", { n: excedidos.length, clientes: new Set(excedidos.map((x) => x.c.id)).size }) : t("limites.todo_ok"),
    }, tabla({ columnas, filas: clientes, clase: "tabla-limites", caption: t("limites.matriz") })),
    tarjeta({ titulo: t("limites.exposicion"), nota: t("limites.exposicion_nota", { total: montoTxt(total) }), id: "limites-exposicion" },
      h("div", { class: "grid grid-2" },
        h("div", {}, h("h3", {}, t("cliente.por_clase")), barrasPeso(filasClase)),
        h("div", {}, h("h3", {}, t("cliente.por_moneda")), barrasPeso(filasMoneda))),
      h("p", { class: "fuente-linea" }, t("limites.exposicion_futuros"))));
}
