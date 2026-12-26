// Pasajes suaves entre pantallas del acceso simple. Si el navegador no los tiene (o la persona pidió
// menos movimiento), el cambio es directo.
import { accesoSimple } from "./marca.js";

export const sinMovimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let reloj;
/** Marca la página como «recién abierta» para que sus bloques entren de a uno. */
function anunciar() {
  document.body.dataset.recien = "";
  clearTimeout(reloj);
  const listo = () => { if (document.documentElement.dataset.entrada) reloj = setTimeout(listo, 300); else delete document.body.dataset.recien; };
  reloj = setTimeout(listo, 1600);
}

/** Aplica `cambio` con un fundido. `nueva`: es otra pantalla (no un cambio de moneda o de solapa). */
export function conTransicion(cambio, { nueva = false } = {}) {
  if (!accesoSimple()) return cambio();
  const aplicar = () => { if (nueva) anunciar(); cambio(); };
  if (!document.startViewTransition || sinMovimiento() || document.documentElement.dataset.entrada) return aplicar();
  const pasaje = document.startViewTransition(aplicar);
  pasaje.ready.catch(() => {}); // si otra la interrumpe, el cambio ya quedó hecho
  pasaje.finished.catch(() => {});
}
