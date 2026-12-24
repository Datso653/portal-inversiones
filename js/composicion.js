// En qué está una cartera hoy, para elegir con qué compararla y para la línea del perfil.
const sumar = (tenencias, filtro) => tenencias.filter(filtro).reduce((t, x) => t + x.peso, 0);

/** Pesos de los dos fondos dedicados y de cada moneda. */
export function composicionDe(c) {
  const t = c.tenencias || [];
  return {
    fondoUsd: sumar(t, (x) => x.id === "fondo_usd"),
    fondoArs: sumar(t, (x) => x.id === "fondo_ars"),
    usd: sumar(t, (x) => x.moneda === "USD"),
    ars: sumar(t, (x) => x.moneda === "ARS"),
  };
}

/** ¿La cartera está mayormente en dólares (o en el Fondo Dólar)? */
export function mayormenteDolar(c) {
  const { fondoUsd, fondoArs, usd, ars } = composicionDe(c);
  return fondoUsd + fondoArs >= 0.5 ? fondoUsd >= fondoArs : usd >= ars;
}
