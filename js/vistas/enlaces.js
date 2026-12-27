// Vista del asesor: el link propio de cada cliente, para copiarlo, mandarlo, renovarlo o anularlo.
import { h, montar } from "../dom.js";
import { t } from "../i18n.js";
import { fecha, fechaHora } from "../formato.js";
import { estado } from "../estado.js";
import { clientesVisibles } from "../roles.js";
import { crearTokenCliente } from "../enlaces.js";
import { VIGENCIAS, anularEnlace, enlaceDe, estadoEnlace, nuevoEnlace } from "../enlaces-clientes.js";
import { fechaLocal, ultimoAccesoPorEnlace } from "../accesos.js";
import { copiarTexto } from "../portapapeles.js";
import { toast } from "../overlay.js";
import { boton, cabeceraVista, campo, chip, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";

const TONO = { sin: "neutro", vigente: "pos", vencido: "warn", anulado: "neg" };
let dias = 90;

/** Una fila por cliente, con la dirección lista solo si el enlace está vigente. */
async function armarFilas() {
  const base = location.href.split("#")[0];
  return Promise.all(clientesVisibles(estado.usuario).map(async (c) => {
    const situacion = estadoEnlace(c.id);
    const datos = enlaceDe(c.id);
    const url = situacion === "vigente" ? `${base}#c-${await crearTokenCliente(c.id, datos.n, datos.vence)}` : null;
    return { c, situacion, datos, url, acceso: ultimoAccesoPorEnlace(c.id) };
  }));
}

function acciones(f, { copiar, crear, anular }) {
  if (!f.url) return boton(t(f.situacion === "sin" ? "enl.crear" : "enl.nuevo"), { id: `enl-crear-${f.c.id}`, icon: "mas", onclick: () => crear(f) });
  const mensaje = t("enl.texto_mensaje", { enlace: f.url, fecha: fecha(f.datos.venceIso) });
  return h("span", { class: "enl-acciones" },
    boton(t("enl.copiar"), { id: `enl-copiar-${f.c.id}`, icon: "copiar", onclick: () => copiar(f.url) }),
    boton(t("enl.mensaje"), { id: `enl-mensaje-${f.c.id}`, icon: "celular", onclick: () => copiar(mensaje) }),
    h("a", { class: "btn btn-fantasma", id: `enl-ver-${f.c.id}`, href: f.url, target: "_blank", rel: "noopener" }, t("enl.ver")),
    boton(t("enl.nuevo"), { id: `enl-nuevo-${f.c.id}`, tono: "fantasma", onclick: () => crear(f) }),
    boton(t("enl.anular"), { id: `enl-anular-${f.c.id}`, tono: "fantasma", onclick: () => anular(f) }));
}

const columnas = (al) => [
  { id: "c", etiqueta: t("enl.cliente"), principal: true, render: (f) => h("a", { href: `#ficha-${f.c.id}` }, f.c.nombre) },
  { id: "s", etiqueta: t("enl.estado"), render: (f) => chip(t(`enl.estado.${f.situacion}`), TONO[f.situacion], { id: `enl-estado-${f.c.id}` }) },
  { id: "v", etiqueta: t("enl.vence"), render: (f) => (f.url ? h("span", { class: "enl-fecha" }, fecha(f.datos.venceIso)) : "—") },
  { id: "u", etiqueta: t("enl.abierto"), render: (f) => (f.acceso ? fechaHora(fechaLocal(f.acceso.ms)) : h("span", { class: "sub" }, t("enl.nunca"))) },
  { id: "a", etiqueta: t("enl.acciones"), render: (f) => acciones(f, al) },
];

export function renderEnlaces() {
  const zona = h("div", { id: "enl-tabla" });
  const general = h("div", { class: "vista-acciones" });
  const respaldo = h("div", { class: "respaldo-copia", hidden: true },
    h("label", { for: "enl-texto" }, t("enl.respaldo")),
    h("textarea", { id: "enl-texto", class: "control", rows: 4, readonly: true }));

  const al = {
    copiar: (texto) => copiarTexto(texto, respaldo, { ok: t("enl.copiado"), manual: t("enl.copia_manual") }),
    crear: async (f) => { nuevoEnlace(f.c.id, dias); toast(t("enl.creado", { nombre: f.c.nombre }), "pos"); await pintar(`enl-copiar-${f.c.id}`); },
    anular: async (f) => { anularEnlace(f.c.id); toast(t("enl.anulado_ok", { nombre: f.c.nombre }), "neutro"); await pintar(`enl-crear-${f.c.id}`); },
  };

  /** Redibuja la tabla; `foco` devuelve el teclado al botón que reemplaza al que se tocó. */
  async function pintar(foco) {
    const filas = await armarFilas();
    montar(zona, tabla({ columnas: columnas(al), filas, clase: "stack", caption: t("enl.titulo") }));
    const faltan = filas.filter((f) => f.situacion === "sin");
    montar(general, faltan.length ? boton(t("enl.crear_todos", { n: faltan.length }), {
      id: "enl-crear-todos", tono: "primario", icon: "mas",
      onclick: async () => { faltan.forEach((f) => nuevoEnlace(f.c.id, dias)); toast(t("enl.creados", { n: faltan.length }), "pos"); await pintar(); },
    }) : null);
    if (foco) document.getElementById(foco)?.focus();
  }

  const vigencia = campo({
    id: "enl-vigencia", etiqueta: t("enl.vigencia"), tipo: "select", valor: String(dias),
    opciones: VIGENCIAS.map((n) => ({ valor: String(n), texto: n === 365 ? t("enl.anio") : t("enl.dias", { n }) })),
  });
  vigencia.querySelector("select").addEventListener("change", (ev) => { dias = Number(ev.target.value); });
  pintar();
  return h("div", { class: "vista-enlaces" },
    cabeceraVista({ seccion: "enlaces", titulo: t("enl.titulo"), bajada: t("enl.bajada") }),
    h("div", { class: "barra-trimestre" }, vigencia, general),
    respaldo,
    tarjeta({ id: "enl-lista" }, zona),
    tarjeta({ titulo: t("enl.cuidado_t"), id: "enl-cuidado" }, h("p", {}, t("enl.cuidado")), h("p", { class: "nota" }, t("enl.demo")), h("p", { class: "nota" }, t("enl.diferencia"))));
}
