// "Mi cartera": la foto simple. La usan el cliente, el asesor ("ver como el cliente") y el enlace del trimestre.
import { h, montar } from "../dom.js";
import { estado, setTema, temaActual } from "../estado.js";
import { t } from "../i18n.js";
import { pct, dinero, fecha, mesAnio } from "../formato.js";
import { obtenerCliente, obtenerHistoriaCliente, usarDolarDe } from "../datos.js";
import { lineaDolar, notaCepo, conCepo } from "./selector-dolar.js";
import { comparacionInicial } from "./resumen-series.js";
import { PERIODOS, rangoDe, rendimientosDelTrimestre, resumenPeriodo } from "../historia.js";
import { periodosDe } from "../periodos-cliente.js";
import { boton, icono, segmentado, conPunto, logoReporte } from "../componentes.js";
import { selectorIdioma, selectorTema } from "../encabezado.js";
import { imprimirComoPdf } from "../imprimir.js";
import { selectorPeriodo } from "./resumen-periodo.js";
import { graficoResumen } from "./resumen-grafico.js";
import { tarjetasResumen, loQueTenes } from "./resumen-bloques.js";
import { tablaFondos } from "./resumen-fondos.js";
import { preguntasResumen } from "./resumen-preguntas.js";

// Lo elegido se recuerda al redibujar (cambio de idioma) y al volver.
const memoria = new Map();

function estadoDe(clave, tope, rango, comparar) {
  if (!memoria.has(clave)) {
    const [i0, i1] = rango || [0, tope];
    memoria.set(clave, { i0, i1, moneda: "USD", pestana: "cuota", comparar, pregunta: null });
  }
  return memoria.get(clave);
}

/** En la foto del enlace: cómo había dado el mismo trimestre del año anterior (nada si la cuenta no lo tuvo entero). */
function comparadoConElAnioAnterior(hc, trimestre, moneda) {
  const r = trimestre ? rendimientosDelTrimestre(hc, trimestre, moneda) : null;
  if (!r || r.previo === null) return null;
  return h("p", { class: "foto-comparado", id: "foto-comparado" },
    t("foto.trim_previo", { anio: trimestre.anio - 1 }), " ",
    h("strong", { class: `num ${r.previo < 0 ? "neg" : "pos"}` }, pct(r.previo, 1, true)), ".");
}

/** La frase en criollo debajo del número grande. */
function relato({ r, hc, moneda, i0, i1 }) {
  const perdio = r.ganancia < 0;
  const desdeAlta = i0 === 0 && i1 === hc.fechas.length - 1 && hc.completa;
  const clave = `foto.${desdeAlta ? "desde_alta" : "entre"}_${perdio ? "perdiste" : "ganaste"}`;
  const tono = perdio ? "neg" : "pos";
  return [
    t(clave, { mes: mesAnio(hc.alta), desde: fecha(hc.fechas[i0]), hasta: fecha(hc.fechas[i1]) }), " ",
    h("strong", { class: `num ${tono}`, id: "foto-relato-monto" }, dinero(Math.abs(r.ganancia), moneda, { completo: true })), ": ",
    h("strong", { class: `num ${r.rend < 0 ? "neg" : "pos"}`, id: "foto-relato-rend" }, pct(r.rend, 1, true)), " ",
    `${t("foto.neto")}.`,
  ];
}

function controles({ st, cambiarMoneda, enlace }) {
  const moneda = () => segmentado({
    etiqueta: t("foto.moneda"), idBase: "foto-moneda", activo: st.moneda, onCambio: cambiarMoneda,
    opciones: [{ valor: "USD", texto: "USD", titulo: t("moneda.dolares") }, { valor: "ARS", texto: "ARS", titulo: t("moneda.pesos") }],
  });
  const hostMoneda = h("div", {}, moneda());
  return {
    nodo: h("div", { class: "foto-controles" }, hostMoneda, enlace ? [selectorIdioma(), selectorTema()] : null),
    actualizar: () => montar(hostMoneda, moneda()),
  };
}

/**
 * Arma la foto de un cliente.
 * { id, enlace?: { aviso }, rango?(fechas) → [i0, i1] y tope, detalle: mostrar "Ver el detalle" }
 */
export function fotoCliente({ id, enlace = null, rango = null, detalle = false }) {
  const c = obtenerCliente(id);
  usarDolarDe(c);
  const hc = obtenerHistoriaCliente(c);
  // El cliente ve solo los períodos que eligió su asesor; si no ve «desde el alta», arranca en el primero que ve.
  const permitidos = estado.usuario?.rol === "cliente" ? periodosDe(c.id) : PERIODOS;
  const tope0 = hc.fechas.length - 1;
  const elegido = rango ? rango(hc.fechas) : (permitidos.includes("inicio") ? null : rangoDe(hc, permitidos[0], tope0));
  const tope = rango && elegido ? elegido[1] : tope0; // el enlace no muestra nada posterior al trimestre
  const st = estadoDe(`${id}|${enlace ? enlace.clave : "propio"}`, tope, elegido, comparacionInicial(c));

  const valor = h("span", { class: "foto-valor num", id: "foto-valor" });
  const frase = h("p", { class: "foto-relato", id: "foto-relato" });
  const comparado = h("div", {});
  const cepo = h("div", {});
  const tarjetas = h("div", { class: "grid foto-kpis" });
  const periodo = selectorPeriodo({
    fechas: hc.fechas, tope, permitidos, rango: (pid, hasta) => rangoDe(hc, pid, hasta),
    onCambio: (i0, i1) => { Object.assign(st, { i0, i1 }); pintar(); },
  });
  const grafico = graficoResumen({ estadoVista: st, onCambio: () => pintar() });
  const preguntas = preguntasResumen({ estadoVista: st });
  const barra = controles({
    st, enlace,
    cambiarMoneda: (m) => { st.moneda = m; barra.actualizar(); pintar(); document.getElementById(`foto-moneda-${m}`)?.focus(); },
  });

  function pintar() {
    const modelo = { c, hc, moneda: st.moneda, i0: st.i0, i1: st.i1, r: resumenPeriodo(hc, st.moneda, st.i0, st.i1) };
    montar(valor, conPunto(dinero(hc.valor[st.moneda][tope], st.moneda, { completo: true })));
    montar(frase, relato(modelo));
    montar(comparado, comparadoConElAnioAnterior(hc, enlace?.trimestre, st.moneda));
    montar(cepo, conCepo(hc, st.moneda, st.i0) ? notaCepo(hc.fechas[st.i0]) : null);
    montar(tarjetas, tarjetasResumen(modelo));
    periodo.actualizar(st.i0, st.i1);
    grafico.actualizar(modelo);
    preguntas.actualizar(modelo);
  }

  const nodo = h("div", { class: "vista-foto" },
    enlace ? h("p", { class: "enlace-aviso", id: "enlace-aviso" }, icono("candado", 16), enlace.aviso) : null,
    h("div", { class: "foto-logo" }, logoReporte()),
    h("header", { class: "foto-hero" },
      h("div", { class: "foto-arriba" },
        h("p", { class: "foto-nombre" }, t("foto.de", { nombre: c.nombre }), " · ", t("foto.al", { fecha: fecha(hc.fechas[tope]) })),
        barra.nodo),
      h("h1", {}, h("span", { class: "foto-antes" }, t("foto.vale")), " ", valor),
      frase,
      comparado,
      lineaDolar(c),
      cepo,
      hc.completa ? null : h("p", { class: "nota" }, icono("info", 14), t("foto.sin_historia", { fecha: fecha(hc.alta) }))),
    // El período va pegado al gráfico: se elige y se ve el resultado al lado. Los números, después.
    periodo.nodo,
    grafico.nodo,
    tarjetas,
    h("div", { class: "grid grid-2 foto-doble" }, loQueTenes(c), preguntas.nodo),
    tablaFondos(hc, tope),
    h("div", { class: "foto-acciones" },
      boton(t("foto.pdf"), { tono: "primario", id: "foto-pdf", icon: "descargar", onclick: () => imprimirComoPdf(t("foto.pdf_archivo", { nombre: c.nombre })) }),
      detalle ? h("a", { class: "btn btn-fantasma", id: "ver-detalle", href: `#cliente-${c.id}` }, t("foto.detalle"), icono("flecha", 16)) : null),
    h("p", { class: "foto-aviso" }, t("foto.aviso")));
  pintar();
  return nodo;
}

export const renderResumen = ({ id }) => fotoCliente({ id, detalle: estado.usuario.rol !== "cliente" });
