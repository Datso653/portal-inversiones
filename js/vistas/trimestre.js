// Vista del asesor: rendimientos del trimestre y un enlace para mandarle a cada cliente.
import { h, montar } from "../dom.js";
import { t } from "../i18n.js";
import { pct, fecha } from "../formato.js";
import { obtenerClientes, obtenerHistoria, obtenerHistoriaCliente, hayOtrosDolares } from "../datos.js";
import { selectorDolar, notaCepo, conCepo } from "./selector-dolar.js";
import { trimestresCerrados, rendimientosDelTrimestre, finDeTrimestre, idTrimestre } from "../historia.js";
import { crearToken, DIAS_VIGENCIA } from "../enlaces.js";
import { estadoEnvio, marcarEnvio } from "../envios.js";
import { copiarTexto } from "../portapapeles.js";
import { boton, campo, cabeceraVista, chip, segmentado, tarjeta, icono } from "../componentes.js";
import { tabla } from "../tabla.js";
import { nombreTrimestre } from "./enlace-publico.js";
import { tarjetaEnvios } from "./envio-automatico.js";

const elegido = { id: null, moneda: "USD" };
const TONO = { no: "neutro", enviado: "warn", abierto: "pos" };

/** Una fila por cliente; sin rango si la cuenta todavía no existía ese trimestre. */
function armarFilas(trimestre) {
  return obtenerClientes().map((c) => {
    const rendimientos = rendimientosDelTrimestre(obtenerHistoriaCliente(c), trimestre, elegido.moneda);
    return { c, enlace: null, rendimientos };
  });
}

async function crearEnlaces(filas, trimestre) {
  const base = location.href.split("#")[0];
  await Promise.all(filas.filter((f) => f.rendimientos).map(async (f) => {
    f.enlace = `${base}#t-${await crearToken(f.c.id, idTrimestre(trimestre))}`;
  }));
}

const lineaDe = (f, trimestre) => t("tri.linea", { nombre: f.c.nombre, trimestre: nombreTrimestre(trimestre), enlace: f.enlace });

function descargarCsv(filas, trimestre) {
  const celda = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const cabecera = ["tri.cliente", "tri.rend_trim", "tri.rend_previo", "tri.rend_anio", "tri.rend_inicio", "tri.estado", "tri.enlace"]
    .map((k) => t(k, { anio: trimestre.anio - 1 }));
  const opcional = (v) => (v === null ? "" : pct(v));
  const cuerpo = filas.filter((f) => f.enlace).map((f) => [
    f.c.nombre, pct(f.rendimientos.trim), opcional(f.rendimientos.previo), pct(f.rendimientos.anio), pct(f.rendimientos.inicio),
    t(`tri.estado.${estadoEnvio(f.c.id, idTrimestre(trimestre))}`), f.enlace,
  ]);
  const texto = [cabecera, ...cuerpo].map((fila) => fila.map(celda).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", texto], { type: "text/csv;charset=utf-8" }));
  h("a", { href: url, download: `trimestre-${idTrimestre(trimestre)}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function columnas(trimestre, copiar, alCambiarDolar) {
  const id = idTrimestre(trimestre);
  const rend = (clave) => ({
    id: clave, etiqueta: t(`tri.rend_${clave}`, { anio: trimestre.anio - 1 }), num: true,
    render: (f) => {
      const v = f.rendimientos?.[clave];
      return v === undefined || v === null ? "—" : h("span", { class: v >= 0 ? "pos" : "neg" }, pct(v, 1, true));
    },
  });
  const estadoDe = (f) => {
    const e = estadoEnvio(f.c.id, id);
    return chip(t(`tri.estado.${e}`), TONO[e], { id: `estado-${f.c.id}` });
  };
  return [
    { id: "c", etiqueta: t("tri.cliente"), principal: true, render: (f) => h("a", { href: `#resumen-${f.c.id}` }, f.c.nombre) },
    rend("trim"), rend("previo"), rend("anio"), rend("inicio"),
    ...(elegido.moneda === "USD" && hayOtrosDolares()
      ? [{ id: "d", etiqueta: t("dolar.columna"), render: (f) => selectorDolar(f.c, alCambiarDolar) }] : []),
    {
      id: "e", etiqueta: t("tri.enlace"),
      render: (f) => (f.enlace
        ? h("span", { class: "tri-enlace" },
          h("a", { class: "btn btn-fantasma", id: `guion-${f.c.id}`, href: `#guion-${f.c.id}` }, t("tri.guion")),
          boton(t("tri.copiar"), { id: `copiar-${f.c.id}`, icon: "copiar", onclick: () => copiar([f], f.enlace) }),
          h("a", { class: "btn btn-fantasma", id: `abrir-${f.c.id}`, href: f.enlace, target: "_blank", rel: "noopener" }, t("tri.abrir")))
        : h("span", { class: "sub" }, t("tri.sin_cuenta"))),
    },
    { id: "s", etiqueta: t("tri.estado"), render: (f) => (f.enlace ? estadoDe(f) : "—") },
  ];
}

export function renderTrimestre() {
  const historia = obtenerHistoria();
  const lista = trimestresCerrados(historia.fechas);
  const trimestre = lista.find((x) => idTrimestre(x) === elegido.id) || lista[0];
  const ultima = historia.fechas[historia.fechas.length - 1];
  const zona = h("div", { id: "tri-tabla" });
  const acciones = h("div", { class: "vista-acciones" });
  const respaldo = h("div", { class: "respaldo-copia", hidden: true },
    h("label", { for: "tri-texto" }, t("tri.texto")),
    h("textarea", { id: "tri-texto", class: "control", rows: 8, readonly: true }));
  let filas = [];

  const copiar = (cuales, texto) => copiarTexto(texto, respaldo, {
    ok: t("tri.copiado"), manual: t("tri.copia_manual"),
    alCopiar: () => { cuales.forEach((f) => marcarEnvio(f.c.id, idTrimestre(trimestre), "enviado")); pintarTabla(); },
  });
  const cepo = h("div", {});
  const pintarTabla = () => {
    montar(zona, tabla({ columnas: columnas(trimestre, copiar, () => pintar()), filas, clase: "stack", caption: t("tri.titulo") }));
    const viejo = obtenerClientes().map((c) => obtenerHistoriaCliente(c)).find((hc) => conCepo(hc, elegido.moneda));
    montar(cepo, viejo ? notaCepo(viejo.fechas[0]) : null);
  };

  async function pintar() {
    filas = armarFilas(trimestre);
    pintarTabla();
    await crearEnlaces(filas, trimestre);
    pintarTabla();
    const conEnlace = filas.filter((f) => f.enlace);
    montar(acciones,
      boton(t("tri.copiar_todos"), { tono: "primario", id: "tri-copiar-todos", icon: "copiar", onclick: () => copiar(conEnlace, conEnlace.map((f) => lineaDe(f, trimestre)).join("\n")) }),
      boton(t("tri.csv"), { id: "tri-csv", icon: "descargar", onclick: () => descargarCsv(filas, trimestre) }));
  }

  const selector = campo({
    id: "tri-elegir", etiqueta: t("tri.elegir"), tipo: "select", valor: idTrimestre(trimestre),
    opciones: lista.map((x) => ({ valor: idTrimestre(x), texto: nombreTrimestre(x) })),
  });
  const moneda = h("div", {});
  const dibujarMoneda = () => montar(moneda, segmentado({
    etiqueta: t("foto.moneda"), idBase: "tri-moneda", activo: elegido.moneda,
    opciones: [{ valor: "USD", texto: "USD" }, { valor: "ARS", texto: "ARS" }],
    onCambio: (v) => { elegido.moneda = v; dibujarMoneda(); pintar(); },
  }));
  const vista = h("div", { class: "vista-trimestre" },
    cabeceraVista({ seccion: "trimestre", titulo: t("tri.titulo"), bajada: t("tri.bajada") }),
    h("div", { class: "barra-trimestre" }, selector, moneda, acciones),
    finDeTrimestre(trimestre) > ultima ? h("p", { class: "nota", id: "tri-preliminar" }, icono("info", 14), t("tri.preliminar", { fecha: fecha(ultima) })) : null,
    respaldo,
    tarjeta({ id: "tri-lista" }, zona),
    cepo,
    h("p", { class: "nota" }, t("tri.moneda_nota", { moneda: elegido.moneda })),
    tarjetaEnvios(),
    tarjeta({ titulo: t("tri.seguridad_t"), id: "tri-seguridad" }, h("p", {}, t("tri.seguridad", { dias: DIAS_VIGENCIA }))));
  selector.querySelector("select").addEventListener("change", (ev) => {
    elegido.id = ev.target.value;
    vista.replaceWith(renderTrimestre());
  });
  dibujarMoneda();
  pintar();
  return vista;
}
