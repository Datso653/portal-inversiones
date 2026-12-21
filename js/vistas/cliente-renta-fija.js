// Renta fija de la ficha: una tarjeta por bono (tasa, resultado, contra la inflación, próximo pago, paridad)
// y la revisión del mes. Idea tomada de la pestaña "Bonos" del tablero de seguimiento de carteras.
import { h } from "../dom.js";
import { t } from "../i18n.js";
import { pct, dinero, fecha, numero } from "../formato.js";
import { aMoneda, ultimo, obtenerMercadoHoy } from "../datos.js";
import { badgeOrigen, tarjeta, tareaFila } from "../componentes.js";
import { fichasRentaFija, equilibrioCerTasaFija } from "../calculos-rf.js";
import { cuando } from "./panel-parte.js";

const signoClase = (v) => (v >= 0 ? "pos" : "neg");

function textoTasa(tasa) {
  if (tasa.tipo === "tasa_fija") return t("rf.tasa.tasa_fija", { tna: pct(tasa.tna, 1) });
  if (tasa.tipo === "cer") return t("rf.tasa.cer", { spread: pct(tasa.spread, 1) });
  return t("rf.tasa.cupon", { cupon: pct(tasa.cupon, 3) });
}

function textoPago(f) {
  const p = f.pago;
  const quien = t(`rf.pago.${p.tipo}`);
  const monto = p.monto === null ? t("rf.pago.cer") : `~${dinero(p.monto, p.moneda)}`;
  return `${fecha(p.fecha)} · ${cuando(p.dias)} · ${quien} · ${monto}`;
}

function ficha(f, moneda) {
  const fila = (etiqueta, valor, extra) => [h("dt", {}, etiqueta), h("dd", {}, valor, extra ? h("span", { class: "sub" }, ` ${extra}`) : null)];
  return h("article", { class: "ficha-bono", id: `bono-${f.id}` },
    h("div", { class: "ficha-bono-cab" }, h("strong", {}, f.nombre), badgeOrigen(f.origenFicha)),
    h("p", { class: "ficha-tasa" }, textoTasa(f.tasa)),
    f.tasa.tipo === "cupon_usd" && f.id === "gd35"
      ? h("p", { class: "sub" }, t("rf.corriente", { corriente: pct(f.tasa.corriente, 1) })) : null,
    h("dl", {},
      ...fila(t("rf.tienes"), dinero(aMoneda(f.valorARS, ultimo(), moneda), moneda)),
      ...fila(t("rf.resultado"), [
        h("span", { class: signoClase(f.resultadoARS) }, dinero(f.resultadoARS, "ARS", { signo: true })), " · ",
        h("span", { class: signoClase(f.resultadoUSD) }, dinero(f.resultadoUSD, "USD", { signo: true })),
      ]),
      ...fila(t("rf.contra_cer"), h("span", { class: signoClase(f.contraInflacion) }, pct(f.contraInflacion, 1, true))),
      ...fila(t("rf.proximo"), textoPago(f)),
      f.paridad ? fila(t("rf.paridad"), pct(f.paridad, 1), t("rf.paridad_nota")) : null,
      ...fila(t("rf.vence"), fecha(f.vencimiento))));
}

/** Lo que hay que mirar este mes en la renta fija de este cliente. */
function revision(fichas) {
  const items = [];
  for (const f of fichas) {
    if (f.pago.tipo === "vencimiento" && f.pago.dias <= 45) {
      items.push({ tipo: "alerta", titulo: t("rf.rev.vence", { bono: f.nombre, cuando: cuando(f.pago.dias) }), detalle: t("rf.rev.vence_det", { fecha: fecha(f.pago.fecha) }) });
    } else if (f.pago.tipo === "cupon" && f.pago.dias <= 45) {
      items.push({ tipo: "fecha", titulo: t("rf.rev.paga", { bono: f.nombre, monto: dinero(f.pago.monto, f.pago.moneda), cuando: cuando(f.pago.dias) }), detalle: t("rf.rev.paga_det", { fecha: fecha(f.pago.fecha) }) });
    }
    if (f.paridad) {
      items.push({ tipo: "ok", titulo: t("rf.rev.gd35", { precio: numero(obtenerMercadoHoy().gd35, 1), paridad: pct(f.paridad, 1) }), detalle: t("rf.rev.gd35_det") });
    }
  }
  if (fichas.some((f) => f.id === "boncer")) {
    const eq = equilibrioCerTasaFija();
    items.push({
      tipo: eq.ganaCer ? "ok" : "fecha",
      titulo: t("parte.cer", { eq: pct(eq.equilibrio, 2) }),
      detalle: t(eq.ganaCer ? "parte.cer_gana" : "parte.cer_pierde", { inf: pct(eq.inflacion, 1) }),
    });
  }
  return items;
}

export function rentaFija(c, moneda) {
  const fichas = fichasRentaFija(c);
  if (!fichas.length) return null;
  return tarjeta({ titulo: t("rf.titulo"), nota: t("rf.nota"), id: "cliente-renta-fija" },
    h("div", { class: "grid grid-fichas" }, fichas.map((f) => ficha(f, moneda))),
    h("h3", {}, t("rf.revision")),
    h("div", { class: "tareas" }, revision(fichas).map(tareaFila)));
}
