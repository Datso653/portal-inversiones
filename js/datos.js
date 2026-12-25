// ÚNICA PUERTA de lectura de datos del portal.
// Las vistas y el resto de los módulos nunca tocan el JSON crudo ni recalculan rendimientos:
// piden todo con las funciones obtener*() de este archivo. Hoy la fuente es datos.json;
// mañana puede ser un motor de cálculo en JS o una base (Supabase/Postgres) sin cambiar las vistas.
// El objeto cliente tiene la forma exacta de datos.json (ver datos/armar_datos.py).
import { estado } from "./estado.js";
import { CATALOGO_BONOS } from "./catalogo-bonos.js";
import { dolarDe } from "./dolar.js";
import { aplicarReclasificaciones, conClaves, esExterno, movimientosDeSeries } from "./movimientos.js";
import { cambiosDe } from "./reclasificaciones.js";
import { detalleEnDolar } from "./ficha.js";
import { indiceDe } from "./historia.js";
import { NOMBRES_VARA } from "./vara.js";

let D = null; // datos cargados (privado: no se exporta)
let importadas = []; // carteras que el usuario importó en esta sesión (viven solo en memoria)
let contadorImportadas = 0;

/** Benchmark de referencia de cada perfil (el que se usa en la diferencia en puntos). */
export const BENCH_PERFIL = {
  conservador: "plazo_fijo",
  moderado: "inflacion",
  equilibrado: "inflacion",
  agresivo: "sp500",
  dolarizado: "bonos_usd",
  agro: "inflacion",
};

// ---------- Carga ----------

/** Trae datos.json (archivo propio, ruta relativa) y lo deja listo para consultar. */
export async function cargarDatos(marca = {}) {
  const resp = await fetch("datos.json");
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  if (marca.clientes) await sumarClientesDeLaMarca(json, marca.clientes);
  instalarDatos(json);
}

/**
 * Una marca local puede traer sus propios clientes (por ejemplo, un caso real que mandó la firma):
 * van adelante de los simulados, con sus usuarios, y su valor se suma al total administrado.
 */
async function sumarClientesDeLaMarca(json, ruta) {
  try {
    const resp = await fetch(ruta);
    if (!resp.ok) return;
    const extra = await resp.json();
    // Van marcados como destacados: la lista los muestra primero y con su etiqueta.
    const nuevos = (extra.clientes || []).filter((c) => !json.clientes.some((x) => x.id === c.id)).map((c) => ({ ...c, destacado: true }));
    json.clientes = [...nuevos, ...json.clientes];
    json.usuarios = [...(extra.usuarios || []), ...json.usuarios];
    if (extra.clases) json.clases = Array.isArray(json.clases) ? [...json.clases, ...extra.clases] : { ...json.clases, ...extra.clases };
    for (const c of nuevos) {
      if (c.valor_ars?.length === json.aum_ars?.length) json.aum_ars = json.aum_ars.map((v, i) => v + (c.valor_ars[i] || 0));
    }
  } catch (e) {
    /* sin la carpeta local quedan solo los simulados */
  }
}

/** Deja listos los datos ya leídos. Va aparte de la lectura para poder probarlo sin red. */
export function instalarDatos(json) {
  D = json;
  // Pequeña limpieza: algún email generado trae puntos dobles ("hnos..gaitan").
  D.usuarios.forEach((u) => { u.email = u.email.replace(/\.{2,}/g, "."); });
  D.porId = Object.fromEntries(D.clientes.map((c) => [c.id, c]));
  D.idxPorFecha = Object.fromEntries(D.fechas.map((f, i) => [f, i]));
  D.clientes.forEach(prepararMovimientos);
  enPantalla = null;
  importadas = [];
  contadorImportadas = 0;
}

/**
 * Si el cliente trae el detalle de movimientos, se guarda aparte y en `movimientos` quedan (como siempre) solo los
 * aportes y retiros del año, que es lo que usan la ficha, el panel y los reportes.
 */
function prepararMovimientos(c) {
  const todos = c.historia?.movimientos || c.movimientos || [];
  c.instrumentos_periodo = c.instrumentos_periodo || c.historia?.instrumentos_periodo || null;
  if (!todos.some((m) => m.monto_ars !== undefined)) return;
  c.detalle_movimientos = todos;
  c.movimientos = todos
    .filter((m) => esExterno(m.tipo) && m.fecha > D.fechas[0] && m.fecha <= D.fechas[D.fechas.length - 1])
    .map((m) => ({ fecha: m.fecha, tipo: m.tipo, monto: (m.tipo === "retiro" ? -1 : 1) * Math.abs(m.monto_ars) }));
}

// ---------- Dólar de valuación ----------

let enPantalla = null; // cliente cuya ficha o reporte se está viendo (null = vistas que suman clientes: MEP)

const hayOficial = () => Boolean(D.historia?.oficial || D.oficial);
export const hayDolarOficial = hayOficial;
/** Con qué dólar se valúa a este cliente: "oficial" | "mep". */
export const dolarDeCliente = (c) => dolarDe(c, hayOficial() && !c.importada);
/** La aplicación lo fija al dibujar una vista de un solo cliente. */
export const usarDolarDe = (c) => { enPantalla = c; };
export const dolarEnPantalla = () => (enPantalla ? dolarDeCliente(enPantalla) : "mep");
export const clienteEnPantalla = () => enPantalla;
/** Tipo de cambio de la grilla del año según lo que se esté viendo. */
export const obtenerTc = () => (dolarEnPantalla() === "oficial" && D.oficial ? D.oficial : D.mep);

// ---------- Lectura (lo que consumen las vistas) ----------

/** { asof, nota_es, nota_en } */
export const obtenerMeta = () => D.meta;
/** Grilla semanal de fechas ISO (viernes), de punta a punta del año. */
export const obtenerFechas = () => D.fechas;
/** Dólar MEP en cada fecha de la grilla. */
export const obtenerMep = () => D.mep;
/** Los clientes, con la forma exacta de datos.json. */
export const obtenerClientes = () => D.clientes;
export const obtenerCliente = (id) => D.porId[id] || null;
/** { id: { es, en, fuente, origen, ars:[…], usd:[…] } } */
export const obtenerBenchmarks = () => D.benchmarks;
export const obtenerBenchmark = (id) => D.benchmarks[id] || NOMBRES_VARA[id];
/** Nombres de las clases de activo: { id: [es, en] } */
export const obtenerClases = () => D.clases;
/** Mercado real del día (MEP, inflación, BADLAR, S&P 500, GD35, soja). */
export const obtenerMercadoHoy = () => D.hoy;
/** Usuarios de demostración del estudio (el almacén los copia y persiste los cambios). */
export const obtenerUsuarios = () => D.usuarios;
export const obtenerAgenda = () => D.agenda;
export const obtenerInstrumentos = () => D.instrumentos;
/** Soja CBOT (USD/t) alineada a la grilla semanal. */
export const obtenerSerieSoja = () => D.soja_usd_t;
/** Ficha de los bonos de las carteras (cupones y fechas; ver catalogo-bonos.js). */
export const obtenerCatalogoBonos = () => CATALOGO_BONOS;
export const obtenerLimitesPorPerfil = () => D.perfiles_limites;

// ---------- Cobros y datos impositivos (los agrega el armado de datos a cada cliente) ----------

const lista = (x) => (Array.isArray(x) ? x : []);

/** Cobros del cliente: [{ fecha, tipo: cupon | amortizacion | dividendo, instrumento, nombre, moneda_origen, monto_origen, monto_ars, origen }]. */
export const obtenerEventos = (c) => lista(c?.eventos);

/** Datos para el resumen del contador. Si el cliente no los trae, devuelve la misma forma, vacía. */
export function obtenerImpositivo(c) {
  const i = c?.impositivo || {};
  return {
    anio: i.anio ?? null,
    fecha_valuacion: i.fecha_valuacion ?? null,
    aviso_es: i.aviso_es || "",
    aviso_en: i.aviso_en || "",
    tenencias: lista(i.tenencias),
    rentas: lista(i.rentas),
    resultados_venta: lista(i.resultados_venta),
    resultados_futuros: lista(i.resultados_futuros),
    totales: i.totales || {},
  };
}

// ---------- Carteras importadas por el usuario (solo en memoria: no se guardan en ningún lado) ----------

/**
 * Registra una cartera calculada a partir de un archivo del usuario. Tiene la forma exacta de un cliente de
 * datos.json; se identifica como "imp1", "imp2"… (el ruteo solo admite letras y números).
 * No se suma a la lista de clientes del estudio: el panel y los totales siguen siendo los de la demostración.
 */
export function registrarCarteraImportada(cliente, archivo = "") {
  contadorImportadas += 1;
  const c = { ...cliente, id: `imp${contadorImportadas}`, id_origen: cliente.id, importada: true, archivo };
  importadas.push(c);
  D.porId[c.id] = c;
  return c;
}

export const obtenerCarterasImportadas = () => importadas;
export const esCarteraImportada = (id) => importadas.some((c) => c.id === id);

export function quitarCarteraImportada(id) {
  importadas = importadas.filter((c) => c.id !== id);
  delete D.porId[id];
}

// ---------- Historia larga (desde el alta de cada cuenta) y fondos comparables ----------

/** { fechas, mep, benchmarks, completa }. Con datos viejos (sin `historia`) cae a la grilla del año. */
export function obtenerHistoria() {
  if (D.historia) return { ...D.historia, completa: true };
  return { fechas: D.fechas, mep: D.mep, benchmarks: D.benchmarks, completa: false };
}

const porMonedas = (ars, usd) => ({ ARS: ars, USD: usd });

/** Aportes y retiros de cada semana armados con los movimientos del año (solo para datos sin historia). */
function flujosDelAnio(c) {
  const aportes = D.fechas.map(() => 0);
  const retiros = D.fechas.map(() => 0);
  aportes[0] = c.capital_inicial ?? c.valor_ars[0];
  (c.movimientos || []).forEach((m) => {
    const i = D.fechas.findIndex((f) => f >= m.fecha);
    const destino = m.monto >= 0 ? aportes : retiros;
    destino[i < 0 ? D.fechas.length - 1 : i] += Math.abs(m.monto);
  });
  return { aportes, retiros };
}

function historiaDelAnio(c) {
  const { aportes, retiros } = flujosDelAnio(c);
  const usd = (serie) => serie.map((v, i) => v / D.mep[i]);
  return {
    completa: false, alta: D.fechas[0], fechas: D.fechas, mep: D.mep, tc: D.mep, dolar: "mep", desde: 0,
    valor: porMonedas(c.valor_ars, usd(c.valor_ars)), cuota: porMonedas(c.twr_ars, c.twr_usd),
    aportes: porMonedas(aportes, usd(aportes)), retiros: porMonedas(retiros, usd(retiros)),
  };
}

/** La historia tal como viene en los datos, con los dólares del tipo de valuación del cliente. */
function historiaDelDato(c) {
  const h = c.historia;
  if (!D.historia || !h) return historiaDelAnio(c);
  const desde = h.desde_indice;
  const fin = desde + h.valor_ars.length;
  const tramo = (serie) => serie.slice(desde, fin);
  const mep = tramo(D.historia.mep);
  const dolar = D.historia.oficial && dolarDeCliente(c) === "oficial" ? "oficial" : "mep";
  const tc = dolar === "oficial" ? tramo(D.historia.oficial) : mep;
  // En oficial, cada serie en dólares sale del dato o, si falta, de los pesos y el tipo de cambio.
  const enDolares = () => {
    if (dolar === "mep") return { valor: h.valor_usd, cuota: h.cuota_usd, aportes: h.aportes_usd, retiros: h.retiros_usd };
    const dividir = (serie) => serie.map((v, i) => v / tc[i]);
    return {
      valor: h.valor_usd_oficial || dividir(h.valor_ars),
      cuota: h.cuota_usd_oficial || h.cuota_ars.map((v, i) => (v * tc[0]) / tc[i]),
      aportes: h.aportes_usd_oficial || dividir(h.aportes_ars),
      retiros: h.retiros_usd_oficial || dividir(h.retiros_ars),
    };
  };
  const usd = enDolares();
  return {
    completa: true, desde, alta: c.alta || D.historia.fechas[desde],
    fechas: tramo(D.historia.fechas), mep, tc, dolar,
    valor: porMonedas(h.valor_ars, usd.valor), cuota: porMonedas(h.cuota_ars, usd.cuota),
    aportes: porMonedas(h.aportes_ars, usd.aportes), retiros: porMonedas(h.retiros_ars, usd.retiros),
  };
}

/** Todos los movimientos de una cuenta (el detalle del dato o, si no lo trae, los aportes y retiros semanales). */
export function obtenerMovimientos(c) {
  if (c.detalle_movimientos) return conClaves(c.detalle_movimientos);
  const h = historiaDelDato(c);
  return conClaves(movimientosDeSeries(h.fechas, h.aportes.ARS, h.retiros.ARS));
}

/** Historia de una cuenta, con sus fechas propias (desde el alta). `original`: sin las reclasificaciones. */
export function obtenerHistoriaCliente(c, { original = false } = {}) {
  const h = historiaDelDato(c);
  const cambios = original ? {} : cambiosDe(c.id);
  return Object.keys(cambios).length ? aplicarReclasificaciones(h, obtenerMovimientos(c), cambios) : h;
}

/** Serie de un índice de mercado alineada a las fechas de una historia de cliente (o null). */
export function obtenerBenchmarkHistoria(id, moneda, hc) {
  const fuente = hc.completa ? D.historia.benchmarks : D.benchmarks;
  const enOficial = moneda === "USD" && hc.dolar === "oficial";
  const serie = fuente[id]?.[moneda === "USD" && !enOficial ? "usd" : "ars"];
  if (!serie) return null;
  const tramo = serie.slice(hc.desde, hc.desde + hc.fechas.length); // puede traer null donde el índice todavía no existía
  return enOficial ? tramo.map((v, i) => (v === null ? null : v / hc.tc[i])) : tramo;
}

const detallesEnDolar = new Map();
/**
 * El detalle mes a mes del cliente con los dólares del tipo que tiene elegido: si no es el del dato,
 * se vuelve a pasar a dólares con esa serie (los pesos no cambian).
 */
export function detalleDeCliente(c) {
  const anios = c.detalle?.anios || [];
  const dolar = dolarDeCliente(c);
  if (!anios.length || c.detalle.dolar === dolar || !D.historia) return anios;
  const clave = `${c.id}|${dolar}`;
  if (!detallesEnDolar.has(clave)) {
    const serie = dolar === "oficial" ? D.historia.oficial : D.historia.mep;
    detallesEnDolar.set(clave, detalleEnDolar(anios, (iso) => serie[indiceDe(D.historia.fechas, iso)]));
  }
  return detallesEnDolar.get(clave);
}

export const obtenerComparablesFci = () => lista(D.comparables_fci);
export const obtenerPromedioRentaDolar = () => D.promedios_fci?.renta_dolar || D.promedio_renta_dolar || null;
/** Promedios de fondos de renta mixta por plazo: { renta_mixta_usd, renta_mixta_ars } (o nada si no vienen). */
export const obtenerPromediosFci = () => D.promedios_fci || {};

// ---------- Utilidades sobre lo que ya viene calculado ----------

export const ultimo = () => D.fechas.length - 1;
export const idxDeFecha = (iso) => D.idxPorFecha[iso] ?? 0;

/** Índice de la última fecha de la grilla que no es posterior a `iso` (para fechas que caen entre dos viernes). */
export function idxDeFechaCercana(iso) {
  const exacta = D.idxPorFecha[iso];
  if (exacta !== undefined) return exacta;
  let i = 0;
  while (i < D.fechas.length - 1 && D.fechas[i + 1] <= iso) i += 1;
  return i;
}

/** Convierte un monto en pesos a la moneda activa con el dólar de lo que se está viendo, a la fecha i. */
export const aMoneda = (valorARS, i = ultimo(), moneda = estado.moneda) =>
  moneda === "USD" ? valorARS / obtenerTc()[i] : valorARS;

export const serieValor = (c, moneda = estado.moneda) => c.valor_ars.map((v, i) => aMoneda(v, i, moneda));
const aOficial = (serie) => serie.map((v, i) => (v * D.oficial[0]) / D.oficial[i]);
const conOficial = (moneda) => moneda === "USD" && dolarEnPantalla() === "oficial" && Boolean(D.oficial);
export const serieCartera = (c, moneda = estado.moneda) =>
  (conOficial(moneda) ? aOficial(c.twr_ars) : moneda === "USD" ? c.twr_usd : c.twr_ars);
export const serieBench = (id, moneda = estado.moneda) =>
  (conOficial(moneda) ? aOficial(D.benchmarks[id].ars) : D.benchmarks[id][moneda === "USD" ? "usd" : "ars"]);

/** Índice de la grilla donde arranca cada período del gráfico. */
export function inicioPeriodo(periodo) {
  const meses = { "6m": 6, "3m": 3, "1m": 1 }[periodo];
  if (!meses) return 0;
  const corte = new Date(`${D.meta.asof}T00:00:00Z`);
  corte.setUTCMonth(corte.getUTCMonth() - meses);
  const iso = corte.toISOString().slice(0, 10);
  const i = D.fechas.findIndex((f) => f >= iso);
  return i < 0 ? 0 : i;
}

/** Reexpresa una serie en base 100 a partir del índice `desde`. */
export function rebasear(serie, desde = 0) {
  const base = serie[desde];
  return serie.slice(desde).map((v) => (100 * v) / base);
}
