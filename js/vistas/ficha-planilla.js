// La planilla «Detalle de resultados» que sube el asesor: se lee con el motor en el navegador y se ve como ficha.
// También arma lo que el asesor revisa antes de mandarla (saltos sin explicar y tropiezos de la planilla).
import { h } from "../dom.js";
import { repintar } from "../estado.js";
import { t } from "../i18n.js";
import { dinero, mesAnio, pct } from "../formato.js";
import { boton, icono, tarjeta } from "../componentes.js";
import { detalleEnPython } from "../importar/pyodide.js";
import { agruparRevision, fichaDePlanilla, montosFuera } from "../ficha.js";
import { obtenerMarca } from "../marca.js";

const EJEMPLO = { json: "ejemplos/planilla_detalle_ejemplo.json", xlsx: "ejemplos/planilla_detalle_ejemplo.xlsx", archivo: "planilla_detalle_ejemplo.xlsx" };
// archivo: el Excel (File) si ya está en memoria; origen: de dónde bajarlo si hace falta recalcular.
const sesion = { archivo: null, origen: null, ajustes: {}, ficha: null, estado: null, intentoMarca: false };

export const planillaCargada = () => sesion.ficha;

const mes = (periodo) => mesAnio(`${periodo}-01`);
const mesCap = (periodo) => { const txt = mes(periodo); return txt.charAt(0).toUpperCase() + txt.slice(1); };
/** Solo el nombre del mes (el año ya va al principio del aviso). */
const mesSolo = (periodo) => mes(periodo).replace(/ de \d{4}$| \d{4}$/, "");
const monedaDe = (codigo) => (codigo === "usd" ? "USD" : "ARS");
const lista = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${t("ficha.y")} ${items[items.length - 1]}`);

function mostrarProgreso(pct) {
  const nodo = document.getElementById("ficha-progreso");
  if (nodo) nodo.textContent = t("ficha.cargando", { pct });
}

/** Lee (o vuelve a leer con otros ajustes) la planilla. `alCargar` se llama cuando quedó lista. */
async function leer(archivo, ajustes, alCargar) {
  sesion.estado = { tipo: "cargando", recalculo: archivo === sesion.archivo };
  repintar();
  try {
    const informe = await detalleEnPython(archivo, ajustes, ({ pct }) => mostrarProgreso(pct));
    if (!informe.ok) {
      sesion.estado = { tipo: "error", clave: informe.error === "formato" ? "ficha.error_formato" : "ficha.error_ilegible" };
    } else {
      if (archivo !== sesion.archivo) sesion.origen = null; // un archivo nuevo reemplaza al de la marca o al de ejemplo
      Object.assign(sesion, { archivo, ajustes, ficha: fichaDePlanilla(informe, archivo.name), estado: null });
      alCargar?.();
    }
  } catch (error) {
    sesion.estado = { tipo: "error", clave: "ficha.error_motor", detalle: String(error?.message || error).slice(0, 140) };
  }
  repintar();
}

/** El Excel de la planilla abierta (se baja recién cuando hay que recalcular). */
async function archivoActual() {
  if (!sesion.archivo && sesion.origen) {
    const respuesta = await fetch(sesion.origen.xlsx);
    sesion.archivo = new File([await respuesta.blob()], sesion.origen.archivo);
  }
  return sesion.archivo;
}

async function recalcular(ajustes) {
  sesion.estado = { tipo: "cargando", recalculo: true };
  repintar();
  leer(await archivoActual(), ajustes);
}

/** Abre una planilla ya leída por el motor (JSON): al instante, sin cargar el motor en el navegador. */
async function abrirPrecalculada(origen, alCargar) {
  try {
    const respuesta = await fetch(origen.json);
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const informe = await respuesta.json();
    Object.assign(sesion, { archivo: null, origen, ajustes: {}, ficha: fichaDePlanilla(informe, origen.archivo), estado: null });
    alCargar?.();
  } catch (error) {
    sesion.estado = { tipo: "error", clave: "ficha.error_ilegible", detalle: String(error?.message || error) };
  }
  repintar();
}

const probarEjemplo = (alCargar) => abrirPrecalculada(EJEMPLO, alCargar);

/** Si la marca local trae su planilla, la abre una vez (la primera vez que el asesor entra a la ficha). */
export function abrirDeLaMarca(alCargar) {
  const { planilla } = obtenerMarca();
  if (!planilla || sesion.intentoMarca || sesion.ficha) return;
  sesion.intentoMarca = true;
  abrirPrecalculada(planilla, alCargar);
}

// ---------- Subida ----------

/** Tarjeta para traer la planilla (solo el asesor). */
export function tarjetaSubida(alCargar) {
  const entrada = h("input", {
    type: "file", id: "ficha-archivo", accept: ".xlsx", hidden: true,
    onchange: (ev) => { const [f] = ev.target.files; ev.target.value = ""; if (f) leer(f, {}, alCargar); },
  });
  const ocupado = sesion.estado?.tipo === "cargando";
  const zona = h("div", { class: "ficha-subida", id: "ficha-subida" },
    h("div", { class: "ficha-subida-textos" },
      h("strong", {}, t("ficha.subir_titulo")),
      h("p", {}, t("ficha.subir_texto"))),
    h("div", { class: "ficha-subida-acciones" },
      boton(t("ficha.subir_elegir"), { id: "ficha-elegir", tono: "primario", icon: "subir", disabled: ocupado, onclick: () => entrada.click() }),
      boton(t("ficha.subir_ejemplo"), { id: "ficha-ejemplo", tono: "secundario", disabled: ocupado, onclick: () => probarEjemplo(alCargar) }),
      h("a", { class: "enlace-sutil", href: EJEMPLO.xlsx, download: "" }, t("ficha.subir_bajar"))),
    entrada,
    ocupado ? h("p", { class: "ficha-estado", id: "ficha-progreso", role: "status" }, sesion.estado.recalculo ? t("ficha.recalculando") : t("ficha.cargando", { pct: 0 })) : null,
    sesion.estado?.tipo === "error"
      ? h("p", { class: "ficha-estado error", role: "alert" }, t(sesion.estado.clave, { detalle: sesion.estado.detalle || "" }))
      : null);
  const marcar = (activo) => zona.classList.toggle("arrastrando", activo);
  for (const nombre of ["dragenter", "dragover"]) zona.addEventListener(nombre, (ev) => { ev.preventDefault(); marcar(true); });
  zona.addEventListener("dragleave", (ev) => { if (!zona.contains(ev.relatedTarget)) marcar(false); });
  zona.addEventListener("drop", (ev) => {
    ev.preventDefault();
    marcar(false);
    const [f] = ev.dataTransfer.files;
    if (f) leer(f, {}, alCargar);
  });
  return zona;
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
        recalcular({ ...sesion.ajustes, [av.periodo]: signo * monto });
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
  const sin = { ...sesion.ajustes };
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

/** Lo que el asesor revisa antes de mandar la ficha. null si no hay nada. */
export function tarjetaRevision(ficha) {
  const esPlanilla = ficha.origen === "planilla";
  const anotados = esPlanilla ? Object.entries(sesion.ajustes) : [];
  const saltos = ficha.avisos.filter((av) => av.codigo === "salto");
  const tropiezos = esPlanilla ? agruparRevision(ficha.revision).map((r) => textoRevision(r, ficha)).filter(Boolean) : [];
  if (!saltos.length && !anotados.length && !esPlanilla) return null;
  return tarjeta({ titulo: t("ficha.revisar"), nota: t("ficha.revisar_nota"), id: "ficha-revisar", clase: "ficha-revisar" },
    saltos.length || anotados.length
      ? h("ul", { class: "ficha-avisos" }, saltos.map((av) => itemSalto(av, esPlanilla)), anotados.map(([p, m]) => itemAnotado(p, m)))
      : null,
    esPlanilla
      ? h("div", { class: "ficha-planilla-revision", id: "ficha-planilla-revision" },
        h("h3", {}, t("ficha.planilla_titulo")), h("p", { class: "nota" }, t("ficha.planilla_nota")),
        tropiezos.length
          ? h("ul", { class: "ficha-tropiezos" }, tropiezos.map((partes) => h("li", {}, icono("buscar", 16), h("div", {}, ...partes))))
          : h("p", { class: "vacio" }, t("ficha.planilla_ok")))
      : null);
}
