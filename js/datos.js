// ÚNICA PUERTA de lectura de datos del portal.
// Las vistas y el resto de los módulos nunca tocan el JSON crudo ni recalculan rendimientos:
// piden todo con las funciones obtener*() de este archivo. Hoy la fuente es datos.json;
// mañana puede ser un motor de cálculo en JS o una base (Supabase/Postgres) sin cambiar las vistas.
// El objeto cliente tiene la forma exacta de datos.json (ver datos/armar_datos.py).
import { estado } from "./estado.js";
import { CATALOGO_BONOS } from "./catalogo-bonos.js";

let D = null; // datos cargados (privado: no se exporta)
let importadas = []; // carteras que el usuario importó en esta sesión (viven solo en memoria)
let contadorImportadas = 0;

/** Benchmark de referencia de cada perfil (el que se usa en la diferencia en puntos). */
export const BENCH_PERFIL = {
  conservador: "plazo_fijo",
  moderado: "inflacion",
  agresivo: "sp500",
  dolarizado: "bonos_usd",
  agro: "inflacion",
};

// ---------- Carga ----------

/** Trae datos.json (archivo propio, ruta relativa) y lo deja listo para consultar. */
export async function cargarDatos() {
  const resp = await fetch("datos.json");
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  instalarDatos(await resp.json());
}

/** Deja listos los datos ya leídos. Va aparte de la lectura para poder probarlo sin red. */
export function instalarDatos(json) {
  D = json;
  // Pequeña limpieza: algún email generado trae puntos dobles ("hnos..gaitan").
  D.usuarios.forEach((u) => { u.email = u.email.replace(/\.{2,}/g, "."); });
  D.porId = Object.fromEntries(D.clientes.map((c) => [c.id, c]));
  D.idxPorFecha = Object.fromEntries(D.fechas.map((f, i) => [f, i]));
  importadas = [];
  contadorImportadas = 0;
}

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
export const obtenerBenchmark = (id) => D.benchmarks[id];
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

/** Convierte un monto en pesos a la moneda activa usando el MEP de la fecha i. */
export const aMoneda = (valorARS, i = ultimo(), moneda = estado.moneda) =>
  moneda === "USD" ? valorARS / D.mep[i] : valorARS;

export const serieValor = (c, moneda = estado.moneda) => c.valor_ars.map((v, i) => aMoneda(v, i, moneda));
export const serieCartera = (c, moneda = estado.moneda) => (moneda === "USD" ? c.twr_usd : c.twr_ars);
export const serieBench = (id, moneda = estado.moneda) => D.benchmarks[id][moneda === "USD" ? "usd" : "ars"];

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
