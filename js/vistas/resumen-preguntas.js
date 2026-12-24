// Preguntas frecuentes: respuestas armadas (sin IA) con los números de la cuenta y del período.
import { h, montar } from "../dom.js";
import { t } from "../i18n.js";
import { pct, dinero } from "../formato.js";
import { tarjeta } from "../componentes.js";
import { opcionesComparacion, mixtaDe } from "./resumen-series.js";

const PREGUNTAS = ["gane", "saldo", "contra", "sp500", "baja", "fondo"];

function datosRespuesta({ c, r, moneda, hc, i0, i1 }) {
  const monto = (v, extra) => dinero(v, moneda, { completo: true, ...extra });
  const opciones = opcionesComparacion(hc, moneda, i0, i1);
  const mixta = opciones.find((o) => o.id === mixtaDe(c))?.id;
  const frase = (id, clave) => {
    const serie = opciones.find((o) => o.id === id)?.serie;
    return serie ? t(clave, { valor: pct(serie[serie.length - 1] / 100 - 1, 1, true) }) : "";
  };
  return {
    ganancia: monto(r.ganancia, { signo: true }), rend: pct(r.rend, 1, true),
    ingresado: monto(r.ingresado), retirado: monto(r.retirado), inicial: monto(r.valorInicial), final: monto(r.valorFinal),
    caida: pct(r.caida.valor), sp: frase("sp500", "preg.contra.sp"), prom: mixta ? frase(mixta, `preg.contra.${mixta}`) : frase("promedio", "preg.contra.prom"),
    mixta: Boolean(mixta),
  };
}

export function preguntasResumen({ estadoVista }) {
  let modelo = null;
  const respuesta = h("p", { class: "foto-respuesta", id: "foto-respuesta", "aria-live": "polite" });
  const botones = PREGUNTAS.map((id) => h("button", {
    type: "button", class: "foto-chip", id: `preg-${id}`,
    onclick: () => { estadoVista.pregunta = estadoVista.pregunta === id ? null : id; pintar(); },
  }, t(`preg.${id}`)));

  function pintar() {
    const id = estadoVista.pregunta;
    const datos = id ? datosRespuesta(modelo) : null;
    montar(respuesta, id ? t(id === "contra" && datos.mixta ? "preg.contra.r_mixta" : `preg.${id}.r`, datos) : null);
    respuesta.hidden = !id;
    PREGUNTAS.forEach((p, k) => botones[k].setAttribute("aria-expanded", String(p === id)));
  }

  return {
    nodo: tarjeta({ titulo: t("preg.titulo"), nota: t("preg.nota"), id: "foto-preguntas" },
      h("div", { class: "foto-chips" }, botones), respuesta),
    actualizar: (nuevo) => { modelo = nuevo; pintar(); },
  };
}
