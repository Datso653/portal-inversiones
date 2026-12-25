// Envío automático de informes (en Trimestre): frecuencia por cliente y vista previa del mail.
import { h, montar } from "../dom.js";
import { estado } from "../estado.js";
import { t } from "../i18n.js";
import { fecha, mesAnio } from "../formato.js";
import { obtenerClientes, obtenerMeta } from "../datos.js";
import { boton, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";
import { usuarioDeCliente } from "../usuarios-store.js";
import { DIAS_VIGENCIA } from "../enlaces.js";
import { envioDe, fijarEnvio, proximoEnvio, FRECUENCIAS, DIA_MAXIMO } from "../envios-programados.js";
import { nombreTrimestre } from "./enlace-publico.js";

const nombrePeriodo = (p) => (p.q ? nombreTrimestre(p) : mesAnio(`${p.anio}-${String(p.mes).padStart(2, "0")}-01`));
const siguiente = (id) => proximoEnvio(envioDe(id), obtenerMeta().asof);

function mail(c, alCambiar) {
  const prox = siguiente(c.id);
  if (!prox) return h("p", { class: "vacio" }, t("envauto.sin_programar"));
  const periodo = nombrePeriodo(prox);
  const usuario = usuarioDeCliente(c.id);
  const portal = `${location.href.split("#")[0]}#resumen-${c.id}`;
  const mensaje = envioDe(c.id).mensaje;
  const fila = (k, v) => h("div", { class: "mail-fila" }, h("dt", {}, t(k)), h("dd", {}, v));
  return h("div", { class: "mail-previo", id: "envauto-mail" },
    h("h3", {}, t("envauto.mail_t", { nombre: c.nombre })),
    h("dl", {},
      fila("envauto.de", `${estado.usuario.nombre}`),
      fila("envauto.para", usuario?.email || t("envauto.sin_mail")),
      fila("envauto.asunto", t("envauto.asunto_txt", { periodo }))),
    h("div", { class: "mail-cuerpo" },
      h("p", {}, t("envauto.saludo", { nombre: c.nombre })),
      h("p", {}, prox.q ? t("envauto.cuerpo_trim", { periodo, dias: DIAS_VIGENCIA }) : t("envauto.cuerpo_mes", { periodo, url: portal })),
      h("p", { id: "envauto-mensaje-previo" }, mensaje),
      h("p", {}, t("envauto.firma", { quien: estado.usuario.nombre }))),
    h("label", { for: "envauto-mensaje" }, t("envauto.mensaje")),
    h("textarea", {
      id: "envauto-mensaje", class: "control", rows: 2,
      oninput: (ev) => { fijarEnvio(c.id, { mensaje: ev.target.value }); alCambiar(ev.target.value); },
    }, mensaje));
}

export function tarjetaEnvios() {
  const zona = h("div", {});
  const previa = h("div", {});
  const clientes = obtenerClientes();
  let elegido = null;

  const pintarMail = () => montar(previa, elegido
    ? mail(elegido, (texto) => { document.getElementById("envauto-mensaje-previo").textContent = texto; })
    : null);

  const cambiar = (c, cambios, foco) => {
    fijarEnvio(c.id, cambios);
    pintar();
    if (elegido?.id === c.id) pintarMail();
    document.getElementById(foco)?.focus();
  };

  const columnas = [
    { id: "c", etiqueta: t("envauto.cliente"), principal: true, render: (c) => c.nombre },
    {
      id: "f", etiqueta: t("envauto.frecuencia"),
      render: (c) => h("select", {
        class: "control control-tabla", id: `envauto-frec-${c.id}`, "aria-label": `${t("envauto.frecuencia")}: ${c.nombre}`,
        onchange: (ev) => cambiar(c, { frecuencia: ev.target.value }, `envauto-frec-${c.id}`),
      }, FRECUENCIAS.map((f) => h("option", { value: f, selected: f === envioDe(c.id).frecuencia }, t(`envauto.${f}`)))),
    },
    {
      id: "d", etiqueta: t("envauto.dia"),
      render: (c) => h("input", {
        class: "control control-tabla envauto-dia", id: `envauto-dia-${c.id}`, type: "number", min: 1, max: DIA_MAXIMO,
        value: envioDe(c.id).dia, "aria-label": `${t("envauto.dia")}: ${c.nombre}`,
        onchange: (ev) => cambiar(c, { dia: ev.target.value }, `envauto-dia-${c.id}`),
      }),
    },
    {
      id: "p", etiqueta: t("envauto.proximo"),
      render: (c) => {
        const prox = siguiente(c.id);
        return prox ? h("span", { class: "num" }, `${fecha(prox.fecha)} · ${nombrePeriodo(prox)}`) : "—";
      },
    },
    {
      id: "v", etiqueta: "",
      render: (c) => boton(t("envauto.ver"), {
        id: `envauto-ver-${c.id}`, tono: "fantasma", disabled: !siguiente(c.id),
        onclick: () => { elegido = c; pintarMail(); previa.scrollIntoView({ behavior: "smooth", block: "nearest" }); },
      }),
    },
  ];

  function pintar() {
    const n = clientes.filter((c) => siguiente(c.id)).length;
    montar(zona,
      h("p", { class: "nota", id: "envauto-resumen" }, t("envauto.programados", { n, total: clientes.length })),
      tabla({ columnas, filas: clientes, clase: "stack", caption: t("envauto.titulo") }));
  }

  pintar();
  return tarjeta({ titulo: t("envauto.titulo"), nota: t("envauto.nota"), id: "tri-envio-auto" }, zona, previa);
}
