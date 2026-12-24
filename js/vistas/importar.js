// Importar: subir el Excel de un ALyC o los CSV del formato estándar y ver la cartera calculada por el motor del producto.
import { h } from "../dom.js";
import { estado, repintar } from "../estado.js";
import { t, loc } from "../i18n.js";
import { numero, pct } from "../formato.js";
import { obtenerCarterasImportadas } from "../datos.js";
import { boton, cabeceraVista, campo, chip, chipPerfil, icono, tarjeta } from "../componentes.js";
import { tabla } from "../tabla.js";
import { toast } from "../overlay.js";
import { montoTxt, rendNeto } from "../calculos.js";
import { sesion, escuchar, agregarArchivos, quitarArchivo, vaciarLista, problemasDeSeleccion, calcular, probarEjemplo, quitarImportadas } from "../importar/sesion.js";
import { clasificar, hayUnSoloExcel } from "../importar/archivos.js";

const PERFILES = ["conservador", "moderado", "equilibrado", "dolarizado", "agro"];
const MAX_ERRORES_VISIBLES = 40;
const kb = (bytes) => (bytes < 1024 * 100 ? `${numero(bytes / 1024, 1)} KB` : `${numero(bytes / 1048576, 1)} MB`);

// ---------- Subida ----------

function zonaSubida() {
  const entrada = h("input", {
    type: "file", id: "archivo-entrada", multiple: true, accept: ".csv,.xlsx,.zip,.json", hidden: true,
    onchange: (ev) => { agregarArchivos(ev.target.files); ev.target.value = ""; },
  });
  const zona = h("div", { class: "zona-subida", id: "zona-subida", role: "group", "aria-label": t("importar.zona_aria") },
    icono("subir", 30), h("strong", {}, t("importar.arrastrar")), h("span", { class: "sub" }, t("importar.o")),
    boton(t("importar.elegir"), { id: "elegir-archivos", tono: "secundario", onclick: () => entrada.click() }),
    h("p", { class: "sub" }, t("importar.formatos")), entrada);
  const marcar = (activo) => zona.classList.toggle("arrastrando", activo);
  for (const nombre of ["dragenter", "dragover"]) zona.addEventListener(nombre, (ev) => { ev.preventDefault(); marcar(true); });
  zona.addEventListener("dragleave", (ev) => { if (!zona.contains(ev.relatedTarget)) marcar(false); });
  zona.addEventListener("drop", (ev) => { ev.preventDefault(); marcar(false); agregarArchivos(ev.dataTransfer.files); });
  return zona;
}

function filaArchivo(archivo, indice) {
  const { tipo, archivo: estandar } = clasificar(archivo.name);
  return h("li", {},
    h("span", { class: "archivo-nombre" }, icono("copiar", 16), h("span", {}, archivo.name), h("span", { class: "sub" }, kb(archivo.size))),
    chip(t(`importar.tipo.${tipo}`, { archivo: estandar }), tipo === "desconocido" ? "warn" : "sky"),
    h("button", {
      type: "button", class: "btn-icono", "aria-label": t("importar.quitar_archivo", { nombre: archivo.name }),
      onclick: () => quitarArchivo(indice),
    }, icono("cerrar", 16)));
}

function camposExcel() {
  const enlazar = (nodo, clave) => {
    nodo.querySelector("input, select").addEventListener("input", (ev) => { sesion.excel[clave] = ev.target.value; });
    return nodo;
  };
  return h("fieldset", { class: "campos-excel", id: "campos-excel" },
    h("legend", {}, t("importar.excel_titulo")), h("p", { class: "nota" }, t("importar.excel_nota")),
    h("div", { class: "filtros" },
      enlazar(campo({ id: "excel-codigo", etiqueta: t("importar.excel_codigo"), valor: sesion.excel.cliente_id, ayuda: t("importar.excel_codigo_ayuda"), maxlength: 20 }), "cliente_id"),
      enlazar(campo({ id: "excel-nombre", etiqueta: t("importar.excel_nombre"), valor: sesion.excel.nombre, maxlength: 80 }), "nombre"),
      enlazar(campo({
        id: "excel-perfil", etiqueta: t("importar.excel_perfil"), tipo: "select", valor: sesion.excel.perfil,
        opciones: [{ valor: "", texto: t("importar.excel_perfil_auto") }, ...PERFILES.map((p) => ({ valor: p, texto: t(`perfil.${p}`) }))],
      }), "perfil"),
      enlazar(campo({ id: "excel-inicio", etiqueta: t("importar.excel_inicio"), valor: sesion.excel.inicio, ayuda: t("importar.excel_inicio_ayuda"), maxlength: 10, placeholder: "2025-12-30" }), "inicio")));
}

function tarjetaSubida() {
  const problemas = problemasDeSeleccion();
  const ocupado = sesion.fase === "ejecutando";
  const hayArchivos = sesion.archivos.length > 0;
  return tarjeta({ titulo: t("importar.cargar"), nota: t("importar.cargar_nota"), id: "importar-subida" },
    zonaSubida(),
    h("h3", {}, t("importar.archivos")),
    hayArchivos
      ? h("ul", { class: "lista-archivos", id: "lista-archivos" }, sesion.archivos.map(filaArchivo))
      : h("p", { class: "vacio", id: "sin-archivos" }, t("importar.sin_archivos")),
    problemas.map((p) => h("p", { class: "error-campo", role: "alert" }, t(p.clave, p.params))),
    hayUnSoloExcel(sesion.archivos) ? camposExcel() : null,
    h("div", { class: "acciones-importar" },
      boton(t("importar.calcular"), {
        id: "btn-calcular", tono: "primario", icon: "flecha", disabled: ocupado || !hayArchivos || problemas.length > 0, onclick: calcular,
      }),
      boton(t("importar.ejemplo"), {
        id: "btn-ejemplo", disabled: ocupado,
        onclick: () => probarEjemplo().catch((e) => toast(t("importar.err_no_leyo", { nombre: e.message }), "neg")),
      }),
      hayArchivos ? boton(t("importar.limpiar"), { id: "btn-limpiar", tono: "fantasma", disabled: ocupado, onclick: vaciarLista }) : null));
}

// ---------- Progreso ----------

const mb = (bytes) => numero(bytes / 1048576, 1);

function textoDeProgreso(p) {
  const base = t(`importar.etapa.${p.etapa}`);
  return p.etapa === "descarga" && p.total ? `${base} · ${t("importar.bajados", { bajados: mb(p.bajados), total: mb(p.total) })}` : base;
}

/** Mueve la barra sin volver a dibujar toda la pantalla. */
function moverProgreso(p) {
  const barra = document.getElementById("progreso-importar");
  if (!barra) return;
  barra.setAttribute("aria-valuenow", String(p.pct));
  barra.firstElementChild.style.width = `${p.pct}%`;
  document.getElementById("progreso-texto").textContent = `${p.pct} % · ${textoDeProgreso(p)}`;
}

function tarjetaProgreso() {
  const p = sesion.progreso || { etapa: "descarga", pct: 0 };
  return tarjeta({ titulo: t("importar.calcular"), id: "importar-progreso" },
    h("div", { class: "progreso", id: "progreso-importar", role: "progressbar", "aria-label": t("importar.progreso_aria"), "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(p.pct) },
      h("span", { style: { width: `${p.pct}%` } })),
    h("p", { class: "nota", id: "progreso-texto", role: "status" }, `${p.pct} % · ${textoDeProgreso(p)}`),
    h("p", { class: "sub" }, t("importar.primera_vez")));
}

// ---------- Resultado ----------

function listaProblemas(problemas) {
  const visibles = problemas.slice(0, MAX_ERRORES_VISIBLES);
  return h("ul", { class: "lista-errores", id: "lista-errores" },
    visibles.map((e) => h("li", {},
      chip(e.fila ? `${e.archivo}.csv · ${t("importar.fila", { fila: e.fila })}` : (e.archivo || "—"), "neg"),
      h("span", {}, loc({ es: e.es, en: e.en })))),
    problemas.length > visibles.length ? h("li", { class: "sub" }, t("importar.mas_errores", { n: problemas.length - visibles.length })) : null);
}

function bloqueErrores(resultado) {
  return tarjeta({ titulo: t("importar.errores_titulo", { n: resultado.errores.length }), nota: t("importar.errores_nota"), id: "importar-errores" },
    listaProblemas(resultado.errores));
}

function bloqueAvisos(avisos) {
  if (!avisos.length) return null;
  return h("details", { class: "detalle", id: "importar-avisos" },
    h("summary", {}, t("importar.avisos_titulo", { n: avisos.length })), listaProblemas(avisos));
}

function tablaCarteras(carteras) {
  const columnas = [
    { id: "nombre", etiqueta: t("importar.cartera"), principal: true, render: (c) => h("a", { href: `#cliente-${c.id}` }, c.nombre) },
    { id: "perfil", etiqueta: t("col.perfil"), render: (c) => chipPerfil(c.perfil) },
    { id: "valor", etiqueta: t("importar.valor"), num: true, render: (c) => montoTxt(c.valor_ars[c.valor_ars.length - 1]) },
    { id: "rend", etiqueta: t("importar.rend"), num: true, render: (c) => h("span", { class: rendNeto(c) >= 0 ? "pos" : "neg" }, pct(rendNeto(c), 1, true)) },
    { id: "movs", etiqueta: t("importar.movs"), num: true, render: (c) => String(c.movimientos.length) },
    { id: "cobros", etiqueta: t("importar.cobros"), num: true, render: (c) => String((c.eventos || []).length) },
    {
      id: "acciones", etiqueta: "",
      render: (c) => h("div", { class: "acciones-fila" },
        h("a", { class: "btn btn-secundario", href: `#cliente-${c.id}` }, t("importar.abrir")),
        h("a", { class: "btn btn-fantasma", href: `#reportes-${c.id}` }, t("importar.reporte"))),
    },
  ];
  return tabla({ columnas, filas: carteras, caption: t("importar.ok_titulo"), clase: "tabla-importadas" });
}

function bloqueResultado(resultado) {
  const carteras = obtenerCarterasImportadas();
  return h("div", {},
    tarjeta({
      titulo: t("importar.ok_titulo"), nota: t("importar.ok_nota", { version: sesion.versionMotor }), id: "importar-resultado",
      acciones: boton(t("importar.quitar"), { id: "btn-quitar-importadas", tono: "fantasma", onclick: () => { quitarImportadas(); toast(t("importar.quitadas")); } }),
    }, tablaCarteras(carteras), bloqueAvisos(resultado.avisos)));
}

function bloqueFallo() {
  return tarjeta({ titulo: t("importar.err_carga_titulo"), id: "importar-fallo" },
    h("p", { class: "error-campo", role: "alert" }, t("importar.err_carga", { detalle: sesion.errorCarga })));
}

function bloqueSalida() {
  if (sesion.errorCarga) return bloqueFallo();
  const r = sesion.resultado;
  if (!r) return obtenerCarterasImportadas().length ? bloqueResultado({ avisos: [] }) : null;
  return r.ok ? bloqueResultado(r) : h("div", {}, bloqueErrores(r), bloqueAvisos(r.avisos));
}

// ---------- Ejemplos ----------

function descarga(href, titulo, detalle, id) {
  return h("a", { class: "descarga", href, download: "", id }, icono("descargar", 20),
    h("span", {}, h("strong", {}, titulo), h("span", { class: "sub" }, detalle)));
}

function tarjetaEjemplos() {
  const archivos = ["clientes", "instrumentos", "tenencias_iniciales", "movimientos", "precios", "mep"];
  return tarjeta({ titulo: t("importar.ejemplos"), nota: t("importar.ejemplos_nota"), id: "importar-ejemplos" },
    h("div", { class: "grid grid-3" },
      descarga("ejemplos/formato_estandar.zip", t("importar.dl_zip"), t("importar.dl_zip_desc"), "dl-zip"),
      descarga("ejemplos/ejemplo_estado_de_cuenta.xlsx", t("importar.dl_xlsx"), t("importar.dl_xlsx_desc"), "dl-xlsx"),
      descarga("ejemplos/LEEME-formato.md", t("importar.dl_guia"), t("importar.dl_guia_desc"), "dl-guia")),
    h("details", { class: "detalle" },
      h("summary", {}, t("importar.archivos_formato")),
      h("ul", { class: "lista-simple" }, archivos.map((a) => h("li", {}, t(`importar.f.${a}`))))),
    h("h3", {}, t("importar.mercado_titulo")), h("p", { class: "texto-largo" }, t("importar.mercado")));
}

export function renderImportar() {
  escuchar({ cambio: repintar, avance: moverProgreso });
  return h("div", { class: "vista-importar" },
    cabeceraVista({ seccion: "importar", titulo: t("importar.titulo"), bajada: t("importar.bajada") }),
    h("p", { class: "nota privado" }, icono("candado", 14), t("importar.privado")),
    tarjetaSubida(),
    sesion.fase === "ejecutando" ? tarjetaProgreso() : null,
    bloqueSalida(),
    tarjetaEjemplos());
}
