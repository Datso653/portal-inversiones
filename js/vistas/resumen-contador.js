// "Resumen para el contador": hoja con la tenencia valuada, las rentas del año por tipo, los resultados de venta y el aviso.
// Es información ordenada: no dice qué está exento ni qué está gravado; eso lo decide el contador. Siempre en pesos.
import { h } from "../dom.js";
import { t, tieneClave, loc } from "../i18n.js";
import { dinero, numero, fecha } from "../formato.js";
import { obtenerClases, obtenerImpositivo } from "../datos.js";
import { chipPerfil, kpi, logoReporte } from "../componentes.js";
import { tabla } from "../tabla.js";

const pesos = (v, opciones = {}) => dinero(v, "ARS", { completo: true, ...opciones });
const signoClase = (v) => (v >= 0 ? "pos" : "neg");
const suma = (lista, campo) => lista.reduce((acc, x) => acc + (x[campo] || 0), 0);

/** Nombre legible del tipo de renta; si llega uno que no conocemos, se muestra prolijo igual. */
export function nombreDeRenta(tipo) {
  if (tieneClave(`renta.tipo.${tipo}`)) return t(`renta.tipo.${tipo}`);
  const texto = tipo.replace(/_/g, " ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const titulo = (texto) => h("h3", {}, texto);
const sinDatos = (clave) => h("p", { class: "vacio" }, t(clave));
const total = (etiqueta, valor, id) => h("p", { class: "total-hoja", id }, h("span", {}, etiqueta), h("strong", { class: "num" }, valor));

function seccionTenencia(imp, totales) {
  const columnas = [
    { id: "n", etiqueta: t("col.instrumento"), principal: true, render: (x) => x.nombre },
    { id: "c", etiqueta: t("col.clase"), render: (x) => loc(obtenerClases()[x.clase]) || x.clase },
    { id: "m", etiqueta: t("col.moneda"), render: (x) => x.moneda },
    { id: "q", etiqueta: t("contador.col_cantidad"), num: true, render: (x) => numero(x.cantidad, x.moneda === "USD" && x.cantidad < 1e5 ? 2 : 0) },
    { id: "v", etiqueta: t("contador.col_valuacion"), num: true, render: (x) => pesos(x.valuacion_ars) },
  ];
  return [
    titulo(t("contador.tenencia", { fecha: fecha(imp.fecha_valuacion) })),
    tabla({ columnas, filas: imp.tenencias, clase: "tabla-compacta", caption: t("contador.tenencia", { fecha: fecha(imp.fecha_valuacion) }) }),
    total(t("contador.total_tenencia"), pesos(totales.valuacion_ars ?? suma(imp.tenencias, "valuacion_ars")), "contador-total-tenencia"),
  ];
}

function seccionRentas(imp, totales) {
  const columnas = [
    { id: "t", etiqueta: t("contador.col_tipo"), principal: true, render: (r) => nombreDeRenta(r.tipo) },
    { id: "i", etiqueta: t("col.instrumento"), render: (r) => r.nombre },
    { id: "m", etiqueta: t("contador.col_importe"), num: true, render: (r) => pesos(r.monto_ars) },
  ];
  const capital = totales.devolucion_de_capital_ars || 0;
  return [
    titulo(t("contador.rentas")),
    imp.rentas.length
      ? tabla({ columnas, filas: imp.rentas, clase: "tabla-compacta", caption: t("contador.rentas") })
      : sinDatos("contador.sin_rentas"),
    total(t("contador.total_rentas"), pesos(totales.rentas_ars ?? suma(imp.rentas, "monto_ars")), "contador-total-rentas"),
    capital ? h("p", { class: "sub" }, t("contador.capital", { monto: pesos(capital) })) : null,
  ];
}

function seccionVentas(imp, totales) {
  const columnas = [
    { id: "f", etiqueta: t("col.fecha"), principal: true, render: (v) => fecha(v.fecha) },
    { id: "i", etiqueta: t("col.instrumento"), render: (v) => v.nombre },
    { id: "q", etiqueta: t("contador.col_cantidad"), num: true, render: (v) => numero(v.cantidad, v.cantidad % 1 ? 2 : 0) },
    { id: "v", etiqueta: t("contador.col_venta"), num: true, render: (v) => pesos(v.venta_ars) },
    { id: "c", etiqueta: t("contador.col_costo"), num: true, render: (v) => pesos(v.costo_ars) },
    { id: "r", etiqueta: t("contador.col_resultado"), num: true, render: (v) => h("span", { class: signoClase(v.resultado_ars) }, pesos(v.resultado_ars, { signo: true })) },
  ];
  const resultado = totales.resultado_ventas_ars ?? suma(imp.resultados_venta, "resultado_ars");
  return [
    titulo(t("contador.ventas")), h("p", { class: "sub" }, t("contador.ventas_nota")),
    imp.resultados_venta.length
      ? tabla({ columnas, filas: imp.resultados_venta, clase: "tabla-compacta", caption: t("contador.ventas") })
      : sinDatos("contador.sin_ventas"),
    imp.resultados_venta.length ? total(t("contador.total_ventas"), h("span", { class: signoClase(resultado) }, pesos(resultado, { signo: true })), "contador-total-ventas") : null,
  ];
}

function seccionFuturos(imp) {
  if (!imp.resultados_futuros.length) return null;
  const columnas = [
    { id: "i", etiqueta: t("col.instrumento"), principal: true, render: (f) => f.nombre },
    { id: "p", etiqueta: t("contador.col_posicion"), num: true, render: (f) => numero(f.posicion, 0) },
    { id: "u", etiqueta: t("contador.col_usd"), num: true, render: (f) => h("span", { class: signoClase(f.resultado_usd) }, dinero(f.resultado_usd, "USD", { completo: true, signo: true })) },
    { id: "a", etiqueta: t("contador.col_ars"), num: true, render: (f) => h("span", { class: signoClase(f.resultado_ars) }, pesos(f.resultado_ars, { signo: true })) },
  ];
  return [titulo(t("contador.futuros")), tabla({ columnas, filas: imp.resultados_futuros, clase: "tabla-compacta", caption: t("contador.futuros") })];
}

/** El aviso que manda el armado de datos (en el idioma activo) y, aparte, las notas del cálculo si las hay. */
function pieDeHoja(imp) {
  const aviso = loc({ es: imp.aviso_es, en: imp.aviso_en });
  return h("footer", { class: "hoja-legal" },
    aviso ? h("p", { id: "contador-aviso" }, h("strong", {}, `${t("contador.aviso")}: `), aviso) : null,
    h("p", {}, t("reportes.aviso")));
}

export function hojaContador(c) {
  const imp = obtenerImpositivo(c);
  const hayDatos = imp.tenencias.length || imp.rentas.length || imp.resultados_venta.length || imp.resultados_futuros.length;
  const totales = imp.totales;
  return h("article", { class: "hoja hoja-contador", id: "resumen-contador-hoja", "aria-label": t("contador.hoja_aria", { nombre: c.nombre }) },
    h("header", { class: "hoja-cab" },
      logoReporte(),
      h("div", { class: "hoja-titulo" }, h("strong", {}, t("contador.titulo")), h("span", {}, imp.anio ? t("contador.anio", { anio: imp.anio }) : ""))),
    h("div", { class: "hoja-cliente" }, h("h2", {}, c.nombre), chipPerfil(c.perfil)),
    h("p", { class: "sub" }, t("contador.importes")),
    hayDatos
      ? [
        h("div", { class: "hoja-kpis" },
          kpi({ etiqueta: t("contador.total_tenencia"), valor: pesos(totales.valuacion_ars ?? suma(imp.tenencias, "valuacion_ars")) }),
          kpi({ etiqueta: t("contador.total_rentas"), valor: pesos(totales.rentas_ars ?? suma(imp.rentas, "monto_ars")) }),
          kpi({ etiqueta: t("contador.total_ventas"), valor: pesos(totales.resultado_ventas_ars ?? suma(imp.resultados_venta, "resultado_ars"), { signo: true }) })),
        seccionTenencia(imp, totales), seccionRentas(imp, totales), seccionVentas(imp, totales), seccionFuturos(imp),
      ]
      : sinDatos("contador.sin_datos"),
    pieDeHoja(imp));
}
