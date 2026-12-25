// Las planillas «Detalle de resultados» que sube el asesor (una o varias): se leen con el motor en el navegador
// y cada una se ve como ficha. También arma lo que el asesor revisa antes de mandarla (saltos sin explicar y
// tropiezos de la planilla) y la bandeja con todas las subidas.
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { t } from "../i18n.js";
import { dinero, mesAnio, numero, pct } from "../formato.js";
import { boton, chip, icono, tarjeta } from "../componentes.js";
import { detalleEnPython } from "../importar/pyodide.js";
import { agruparRevision, fichaDePlanilla, montosFuera } from "../ficha.js";
import { obtenerMarca } from "../marca.js";

const EJEMPLO = { json: "ejemplos/planilla_detalle_ejemplo.json", xlsx: "ejemplos/planilla_detalle_ejemplo.xlsx", archivo: "planilla_detalle_ejemplo.xlsx" };
// Cada planilla: { id, archivo (File, si ya está en memoria), origen (de dónde bajar el Excel si hace falta recalcular),
// ajustes, ficha, deLaMarca }. `actual` es la que se está viendo.
const sesion = { planillas: [], actual: null, cuenta: 0, estado: null, intentoMarca: false };

const actual = () => sesion.planillas.find((p) => p.id === sesion.actual) || null;
/** La ficha de la planilla que se está viendo (o null). */
export const planillaCargada = () => actual()?.ficha || null;
/** Todas las planillas abiertas en esta sesión, en el orden en que llegaron. */
export const planillasCargadas = () => sesion.planillas;
export function elegirPlanilla(id) {
  if (sesion.planillas.some((p) => p.id === id)) sesion.actual = id;
}

const mes = (periodo) => mesAnio(`${periodo}-01`);
const mesCap = (periodo) => { const txt = mes(periodo); return txt.charAt(0).toUpperCase() + txt.slice(1); };
/** Solo el nombre del mes (el año ya va al principio del aviso). */
const mesSolo = (periodo) => mes(periodo).replace(/ de \d{4}$| \d{4}$/, "");
const monedaDe = (codigo) => (codigo === "usd" ? "USD" : "ARS");
const lista = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${t("ficha.y")} ${items[items.length - 1]}`);
const claveDe = (datos) => datos.origen?.json || datos.archivo?.name;

/** Suma la planilla (o reemplaza a la del mismo archivo) y la deja elegida. */
function guardar(datos) {
  let p = sesion.planillas.find((x) => claveDe(x) === claveDe(datos));
  if (!p) {
    sesion.cuenta += 1;
    p = { id: `p${sesion.cuenta}` };
    sesion.planillas.push(p);
  }
  Object.assign(p, datos);
  p.ficha.idPlanilla = p.id;
  sesion.actual = p.id;
  return p;
}

function mostrarProgreso(avance, n, total) {
  const nodo = document.getElementById("ficha-progreso");
  if (nodo) nodo.textContent = total > 1 ? t("ficha.cargando_varias", { pct: avance, n, total }) : t("ficha.cargando", { pct: avance });
}

const errorDe = (informe) => (informe.error === "formato" ? "ficha.error_formato" : "ficha.error_ilegible");

/** Lee una o varias planillas, de a una. `alCargar` se llama si quedó al menos una lista. */
async function leerVarias(archivos, alCargar) {
  const todas = [...archivos];
  const fallidas = [];
  let leidas = 0;
  for (const [k, archivo] of todas.entries()) {
    sesion.estado = { tipo: "cargando", n: k + 1, total: todas.length };
    repintar();
    try {
      const informe = await detalleEnPython(archivo, {}, ({ pct: avance }) => mostrarProgreso(avance, k + 1, todas.length));
      if (informe.ok) {
        guardar({ archivo, origen: null, ajustes: {}, ficha: fichaDePlanilla(informe, archivo.name), deLaMarca: false });
        leidas += 1;
      } else fallidas.push({ archivo: archivo.name, clave: errorDe(informe) });
    } catch (error) {
      fallidas.push({ archivo: archivo.name, clave: "ficha.error_motor", detalle: String(error?.message || error).slice(0, 140) });
    }
  }
  sesion.estado = fallidas.length ? { tipo: "error", fallidas, total: todas.length } : null;
  if (leidas) alCargar?.();
  repintar();
}

/** El Excel de la planilla (se baja recién cuando hay que recalcular). */
async function archivoDe(p) {
  if (!p.archivo && p.origen) {
    const respuesta = await fetch(p.origen.xlsx);
    p.archivo = new File([await respuesta.blob()], p.origen.archivo);
  }
  return p.archivo;
}

/** Vuelve a leer la planilla que se está viendo con otros ajustes (un movimiento anotado o deshecho). */
async function recalcular(ajustes) {
  const p = actual();
  if (!p) return;
  sesion.estado = { tipo: "cargando", recalculo: true };
  repintar();
  try {
    const archivo = await archivoDe(p);
    const informe = await detalleEnPython(archivo, ajustes, ({ pct: avance }) => mostrarProgreso(avance, 1, 1));
    if (informe.ok) {
      guardar({ ...p, archivo, ajustes, ficha: fichaDePlanilla(informe, archivo.name) });
      sesion.estado = null;
    } else sesion.estado = { tipo: "error", fallidas: [{ archivo: archivo.name, clave: errorDe(informe) }], total: 1 };
  } catch (error) {
    sesion.estado = { tipo: "error", fallidas: [{ archivo: p.ficha.archivo, clave: "ficha.error_motor", detalle: String(error?.message || error).slice(0, 140) }], total: 1 };
  }
  repintar();
}

/** Abre una planilla ya leída por el motor (JSON): al instante, sin cargar el motor en el navegador. */
async function abrirPrecalculada(origen, alCargar, deLaMarca = false) {
  try {
    const respuesta = await fetch(origen.json);
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const informe = await respuesta.json();
    guardar({ archivo: null, origen, ajustes: {}, ficha: fichaDePlanilla(informe, origen.archivo), deLaMarca });
    sesion.estado = null;
    alCargar?.();
  } catch (error) {
    sesion.estado = { tipo: "error", fallidas: [{ archivo: origen.archivo, clave: "ficha.error_ilegible", detalle: String(error?.message || error) }], total: 1 };
  }
  repintar();
}

const probarEjemplo = (alCargar) => abrirPrecalculada(EJEMPLO, alCargar);

/** Si la marca local trae su planilla, la abre una vez (la primera vez que el asesor entra a la ficha). */
export function abrirDeLaMarca(alCargar) {
  const { planilla } = obtenerMarca();
  if (!planilla || sesion.intentoMarca || sesion.planillas.length) return;
  sesion.intentoMarca = true;
  abrirPrecalculada(planilla, alCargar, true);
}

// ---------- Subida ----------

function textoError(estado) {
  if (estado.fallidas.length === 1 && estado.total === 1) {
    const [f] = estado.fallidas;
    return t(f.clave, { detalle: f.detalle || "" });
  }
  return t("ficha.error_varias", { n: estado.fallidas.length, total: estado.total, archivos: lista(estado.fallidas.map((f) => `«${f.archivo}»`)) });
}

/** Tarjeta para traer las planillas (solo el asesor). Acepta varias a la vez. */
export function tarjetaSubida(alCargar) {
  const entrada = h("input", {
    type: "file", id: "ficha-archivo", accept: ".xlsx", multiple: true, hidden: true,
    onchange: (ev) => { const archivos = [...ev.target.files]; ev.target.value = ""; if (archivos.length) leerVarias(archivos, alCargar); },
  });
  const ocupado = sesion.estado?.tipo === "cargando";
  const progreso = () => {
    if (sesion.estado.recalculo) return t("ficha.recalculando");
    const { n, total } = sesion.estado;
    return total > 1 ? t("ficha.cargando_varias", { pct: 0, n, total }) : t("ficha.cargando", { pct: 0 });
  };
  const zona = h("div", { class: "ficha-subida", id: "ficha-subida" },
    h("div", { class: "ficha-subida-textos" },
      h("strong", {}, t("ficha.subir_titulo")),
      h("p", {}, t("ficha.subir_texto"))),
    h("div", { class: "ficha-subida-acciones" },
      boton(t("ficha.subir_elegir"), { id: "ficha-elegir", tono: "primario", icon: "subir", disabled: ocupado, onclick: () => entrada.click() }),
      boton(t("ficha.subir_ejemplo"), { id: "ficha-ejemplo", tono: "secundario", disabled: ocupado, onclick: () => probarEjemplo(alCargar) }),
      h("a", { class: "enlace-sutil", href: EJEMPLO.xlsx, download: "" }, t("ficha.subir_bajar"))),
    entrada,
    ocupado ? h("p", { class: "ficha-estado", id: "ficha-progreso", role: "status" }, progreso()) : null,
    sesion.estado?.tipo === "error" ? h("p", { class: "ficha-estado error", role: "alert" }, textoError(sesion.estado)) : null);
  const marcar = (activo) => zona.classList.toggle("arrastrando", activo);
  for (const nombre of ["dragenter", "dragover"]) zona.addEventListener(nombre, (ev) => { ev.preventDefault(); marcar(true); });
  zona.addEventListener("dragleave", (ev) => { if (!zona.contains(ev.relatedTarget)) marcar(false); });
  zona.addEventListener("drop", (ev) => {
    ev.preventDefault();
    marcar(false);
    const archivos = [...ev.dataTransfer.files];
    if (archivos.length) leerVarias(archivos, alCargar);
  });
  return zona;
}

/** Cuántas cosas hay para revisar en la ficha de una planilla (saltos sin explicar y tropiezos). */
export function cuantasParaRevisar(ficha) {
  const saltos = ficha.avisos.filter((av) => av.codigo === "salto").length;
  return saltos + agruparRevision(ficha.revision).filter((r) => textoRevision(r, ficha)).length;
}

/**
 * Bandeja con todas las planillas subidas (desde dos): cuál cierra y cuál tiene cosas para revisar.
 * `alElegir(id)` abre la ficha de una; `alLote()` va a las fichas del mes.
 */
export function bandejaPlanillas(fichaVista, { alElegir, alLote }) {
  if (sesion.planillas.length < 2) return null;
  const filas = sesion.planillas.map((p) => {
    const n = cuantasParaRevisar(p.ficha);
    const vista = fichaVista?.origen === "planilla" && fichaVista.idPlanilla === p.id;
    return h("li", { class: vista ? "actual" : null },
      h("button", { type: "button", class: "bandeja-nombre", id: `ficha-bandeja-${p.id}`, "aria-current": vista ? "true" : null, onclick: () => alElegir(p.id) },
        h("strong", {}, p.ficha.nombre), h("span", {}, p.ficha.archivo)),
      chip(n ? t("ficha.bandeja_revisar", { n }) : t("ficha.bandeja_ok"), n ? "warn" : "pos"));
  });
  return tarjeta({
    titulo: t("ficha.bandeja", { n: sesion.planillas.length }), nota: t("ficha.bandeja_nota"), id: "ficha-bandeja", clase: "ficha-bandeja",
    acciones: alLote ? boton(t("ficha.bandeja_lote"), { id: "ficha-bandeja-lote", icon: "imprimir", onclick: alLote }) : null,
  }, h("ul", { class: "bandeja-lista" }, filas));
}

// ---------- Para revisar ----------

function textoSalto(av) {
  const sube = av.movimiento === "ingreso";
  return [
    h("strong", {}, t("ficha.salto", { mes: mesCap(av.periodo), sentido: t(sube ? "ficha.salto.subio" : "ficha.salto.bajo"), rend: pct(Math.abs(av.rend_ars), 1) })),
    h("span", {}, t("ficha.salto_detalle", { tipico: pct(av.tipico, 1, true), monto: dinero(Math.abs(av.sin_explicar), "ARS"), direccion: t(sube ? "ficha.salto.desde" : "ficha.salto.hacia") })),
  ];
}

/** El salto con su acción: anotar el movimiento que falta (solo con una planilla, que se puede recalcular). */
function itemSalto(av, editable) {
  const id = `ficha-monto-${av.periodo}`;
  const formulario = editable
    ? h("form", {
      class: "ficha-anotar",
      onsubmit: (ev) => {
        ev.preventDefault();
        const monto = Math.abs(Number(String(document.getElementById(id).value).replace(/\./g, "").replace(",", ".")));
        if (!monto) return;
        const signo = av.movimiento === "ingreso" ? 1 : -1;
        recalcular({ ...(actual()?.ajustes || {}), [av.periodo]: signo * monto });
      },
    },
    h("label", { for: id }, t("ficha.anotar_monto")),
    h("input", { id, class: "control", inputmode: "numeric", value: String(Math.round(Math.abs(av.sin_explicar))) }),
    boton(t(`ficha.anotar.${av.movimiento}`), { tono: "primario", type: "submit", id: `ficha-anotar-${av.periodo}` }),
    h("span", { class: "sub" }, t("ficha.anotar_nota")))
    : null;
  return h("li", { class: "aviso-salto" }, icono("alerta", 16), h("div", {}, ...textoSalto(av), formulario));
}

function itemAnotado(periodo, monto) {
  const sin = { ...(actual()?.ajustes || {}) };
  delete sin[periodo];
  return h("li", { class: "aviso-anotado" }, icono("check", 16), h("div", {},
    h("span", {}, t("ficha.anotado", { mes: mes(periodo), movimiento: t(monto > 0 ? "ficha.mov.ingreso" : "ficha.mov.egreso"), monto: dinero(Math.abs(monto), "ARS") })),
    h("button", { type: "button", class: "btn btn-fantasma", id: `ficha-deshacer-${periodo}`, onclick: () => recalcular(sin) }, t("ficha.deshacer"))));
}

/** Un tropiezo de la planilla, en criollo. */
function textoRevision(r, ficha) {
  const moneda = (codigo) => t(`ficha.moneda.${monedaDe(codigo)}`);
  switch (r.codigo) {
    case "tramo": {
      const fuera = montosFuera(ficha, r.anio, r.fuera, "ARS");
      return [h("strong", {}, t("ficha.tramo", { anio: r.anio, desde: mesSolo(r.desde), hasta: mesSolo(r.hasta) })),
        h("span", {}, t("ficha.tramo_detalle", { desde: mesSolo(r.desde), fuera: lista(r.fuera.map(mesSolo)), ingresos: dinero(fuera.ingresos, "ARS"), egresos: dinero(fuera.egresos, "ARS") }))];
    }
    case "planilla_rend_mes":
      return [h("strong", {}, t("ficha.rend_mes", { mes: mesCap(r.periodo), moneda: moneda(r.moneda), planilla: pct(r.planilla, 2, true), calculado: pct(r.calculado, 2, true) })),
        r.mira_periodo ? h("span", {}, t("ficha.rend_mes_mira", { mira: mes(r.mira_periodo) })) : null];
    case "planilla_inicial":
      return [h("strong", {}, t("ficha.inicial", { anio: r.anio, moneda: moneda(r.moneda), mes: r.toma_periodo ? mesSolo(r.toma_periodo) : "—" }))];
    case "planilla_total":
      return [h("strong", {}, t("ficha.total_campo", { anio: r.anio, campo: t(`ficha.campo.${r.campo}`), moneda: moneda(r.moneda), fuera: lista(r.fuera.map(mesSolo)) }))];
    case "planilla_rotulos":
      return [h("strong", {}, t("ficha.rotulos", { anio: r.anio, rotulo: mes(r.rotulo), periodo: mes(r.periodo) }))];
    case "planilla_continuidad_usd":
      return [h("strong", {}, t("ficha.continuidad", { anio: r.anio, meses: lista(r.periodos.map(mesSolo)) }))];
    default:
      return null;
  }
}

/** Un mes donde la cuenta con los días reales se aleja más de medio punto de la de la planilla. */
function itemDietz(m) {
  const movs = m.flujos.map((f) => t(f.monto > 0 ? "ficha.dietz_entro" : "ficha.dietz_salio", { monto: dinero(Math.abs(f.monto), "ARS"), dia: Number(f.fecha.slice(8)) }));
  return h("li", { class: "aviso-dietz" }, icono("buscar", 16), h("div", {},
    h("strong", {}, t("ficha.dietz", { mes: mesCap(m.periodo), dietz: pct(m.dietz, 2, true), planilla: pct(m.planilla, 2, true) })),
    h("span", {}, t("ficha.dietz_detalle", { movs: lista(movs), pp: numero(Math.abs(m.dif) * 100, 1) }))));
}

/** Lo que el asesor revisa antes de mandar la ficha. null si no hay nada. */
export function tarjetaRevision(ficha) {
  const esPlanilla = ficha.origen === "planilla";
  const anotados = esPlanilla ? Object.entries(actual()?.ajustes || {}) : [];
  const saltos = ficha.avisos.filter((av) => av.codigo === "salto");
  const tropiezos = esPlanilla ? agruparRevision(ficha.revision).map((r) => textoRevision(r, ficha)).filter(Boolean) : [];
  const dietz = ficha.dietz || [];
  if (!saltos.length && !anotados.length && !esPlanilla && !dietz.length) return null;
  return tarjeta({ titulo: t("ficha.revisar"), nota: t("ficha.revisar_nota"), id: "ficha-revisar", clase: "ficha-revisar" },
    saltos.length || anotados.length
      ? h("ul", { class: "ficha-avisos" }, saltos.map((av) => itemSalto(av, esPlanilla)), anotados.map(([p, m]) => itemAnotado(p, m)))
      : null,
    dietz.length
      ? h("div", { class: "ficha-control-dias", id: "ficha-control-dias" },
        h("h3", {}, t("ficha.dietz_titulo")), h("p", { class: "nota" }, t("ficha.dietz_nota")),
        h("ul", { class: "ficha-tropiezos" }, dietz.map(itemDietz)))
      : null,
    esPlanilla
      ? h("div", { class: "ficha-planilla-revision", id: "ficha-planilla-revision" },
        h("h3", {}, t("ficha.planilla_titulo")), h("p", { class: "nota" }, t("ficha.planilla_nota")),
        tropiezos.length
          ? h("ul", { class: "ficha-tropiezos" }, tropiezos.map((partes) => h("li", {}, icono("buscar", 16), h("div", {}, ...partes))))
          : h("p", { class: "vacio" }, t("ficha.planilla_ok")))
      : null);
}
